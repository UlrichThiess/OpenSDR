// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
// TPEG2-SFW/SNI/MMC/TEC/LRC: strikt begrenzte binaere Leser; keine geratenen AIDs.
// Quellen und unterstuetzter Umfang: TPEG.md.
export function tpegCrc(bytes) {
    let crc = 0xffff;
    for (const byte of bytes) {
        crc ^= byte << 8;
        for (let bit = 0; bit < 8; bit++) crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
    }
    return crc ^ 0xffff;
}

export const tpegHex = (bytes, limit = 48) => Array.from(bytes.subarray(0, limit), n => n.toString(16).padStart(2, '0')).join(' ');

export class TpegReader {
    constructor(bytes) { this.bytes = bytes; this.offset = 0; }
    get left() { return this.bytes.length - this.offset; }
    take(size) {
        if (!Number.isInteger(size) || size < 0 || size > this.left) throw new RangeError('Truncated TPEG field');
        const value = this.bytes.subarray(this.offset, this.offset + size); this.offset += size; return value;
    }
    u8() { return this.take(1)[0]; }
    u16() { return this.u8() * 256 + this.u8(); }
    u32() { return this.u16() * 65536 + this.u16(); }
    mb() {
        let value = 0;
        for (let n = 0; n < 5; n++) {
            const byte = this.u8(); value = value * 128 + (byte & 127);
            if (value > 0xffffffff) throw new RangeError('TPEG integer overflow');
            if (!(byte & 128)) return value;
        }
        throw new RangeError('TPEG integer too long');
    }
    flags() {
        const flags = [];
        for (let n = 0; n < 5; n++) {
            const byte = this.u8();
            for (let bit = 0; bit < 7; bit++) flags.push(!!(byte & (64 >> bit)));
            if (!(byte & 128)) return flags;
        }
        throw new RangeError('TPEG selector too long');
    }
    component() {
        const id = this.u8(), body = new TpegReader(this.take(this.mb()));
        const attributes = new TpegReader(body.take(body.mb()));
        return { id, attributes, children: body };
    }
}

function tpegMmc(reader) {
    const id = reader.mb(), version = reader.u8(), expires = reader.u32() * 1000, flags = reader.flags();
    return { id, version, expires, cancelled: flags[0] };
}

function tpegLocation(container) {
    let fallback = { type: 'unknown' };
    while (container.children.left) {
        const method = container.children.component(), a = method.attributes;
        if (method.id === 2) {
            const code = a.u16(), country = a.u8(), table = a.u8(), flags = a.flags();
            const extent = flags[2] ? a.u8() : 0;
            const ecc = flags[3] ? a.u8() : null;
            const tableVersion = flags[4] ? a.mb() : null;
            if (country < 1 || country > 15 || table > 63 || !code) continue;
            return { type: 'tmc', code, country, table, positive: flags[0], both: flags[1], extent,
                ...(ecc !== null ? { ecc } : {}), ...(tableVersion !== null ? { tableVersion } : {}) };
        }
        // OpenLR 1.0: Anfangskoordinate einer linearen Referenz. Ohne
        // Strassenkartendaten keine vermeintlich genaue Strassen-/Regionszuordnung.
        if (method.id === 8 && a.left && a.u8() === 0x10 && method.children.left) {
            const line = method.children.component();
            if (line.id !== 0 || line.attributes.left < 6) continue;
            const coord = () => {
                let raw = line.attributes.u8() * 65536 + line.attributes.u16();
                if (raw & 0x800000) raw -= 0x1000000;
                return (raw - Math.sign(raw) * .5) * 360 / 0x1000000;
            };
            const longitude = coord(), latitude = coord();
            if (Math.abs(latitude) <= 90) fallback = { type: 'openlr', latitude, longitude };
        } else if (fallback.type === 'unknown') fallback.method = method.id;
    }
    return fallback;
}

function tpegEvent(component) {
    const a = component.attributes, effect = a.u8(), flags = a.flags(), event = { effect, causes: [] };
    if (flags[0]) event.start = a.u32() * 1000;
    if (flags[1]) event.stop = a.u32() * 1000;
    if (flags[2]) event.tendency = a.u8();
    if (flags[3]) event.length = a.mb();
    // Weitere optionale Attribute sind durch die Attributlaenge begrenzt.
    while (component.children.left) {
        const cause = component.children.component();
        if (cause.id !== 4) continue;
        event.causes.push({ code: cause.attributes.u8(), warning: cause.attributes.u8() });
    }
    return event;
}

export class TpegDecoder {
    constructor() {
        this.services = new Map(); this.frames = 0; this.errors = 0; this.encrypted = false; this.unsupported = new Set();
        this.groups = 0; this.bytes = 0; this.sniTables = 0; this.decoded = 0; this.lastMessage = null;
        this.errorCounts = {}; this.frameTypes = {}; this.unknownComponents = {}; this.lastError = null; this.samples = [];
    }
    error(stage, error) {
        this.errors++; this.errorCounts[stage] = (this.errorCounts[stage] || 0) + 1;
        this.lastError = { stage, detail: String(error?.message || error || '').slice(0, 160) };
    }
    diagnostic() {
        return { groups: this.groups, bytes: this.bytes, frames: this.frames, errors: this.errors, sniTables: this.sniTables, decoded: this.decoded,
            encrypted: this.encrypted, unsupported: [...this.unsupported], frameTypes: { ...this.frameTypes },
            unknownComponents: { ...this.unknownComponents }, errorCounts: { ...this.errorCounts }, lastError: this.lastError, lastMessage: this.lastMessage,
            services: [...this.services].map(([sid, service]) => ({ sid, name: service.name,
                components: [...service.components].map(([scid, definition]) => ({ scid, ...definition })) })), samples: this.samples.slice() };
    }
    receive(bytes) {
        this.groups++; this.bytes += bytes.length;
        const hex = tpegHex(bytes, 1024);
        if (!this.samples.some(sample => sample.hex === hex && sample.length === bytes.length)) {
            this.samples.push({ length: bytes.length, truncated: bytes.length > 1024, hex });
            if (this.samples.length > 3) this.samples.shift();
        }
        const messages = [];
        // TS 103 551: vollstaendige Transportframes, dahinter optional Nullpadding.
        for (let offset = 0; offset < bytes.length;) {
            if (bytes[offset] === 0 && bytes.subarray(offset).every(value => value === 0)) break;
            if (offset + 7 > bytes.length || bytes[offset] !== 255 || bytes[offset + 1] !== 15) { this.error('transport-sync', `offset=${offset}`); break; }
            const size = bytes[offset + 2] * 256 + bytes[offset + 3], end = offset + 7 + size;
            if (end > bytes.length) { this.error('transport-length', `need=${end}, available=${bytes.length}`); break; }
            const header = [...bytes.subarray(offset, offset + 4), ...bytes.subarray(offset + 6, Math.min(end, offset + 18))];
            const crc = bytes[offset + 4] * 256 + bytes[offset + 5];
            if (tpegCrc(header) !== crc) { this.error('transport-crc'); offset = end; continue; }
            this.frames++;
            const type = bytes[offset + 6];
            this.frameTypes[type] = (this.frameTypes[type] || 0) + 1;
            try {
                if (type === 1) messages.push(...this.service(new TpegReader(bytes.subarray(offset + 7, end))));
                else this.unsupported.add(`SFW/${type}`);
            } catch (error) { this.error('service-frame', error); }
            offset = end;
        }
        this.decoded += messages.length;
        if (messages.length) {
            const last = messages.at(-1);
            this.lastMessage = { service: last.service, id: last.id, version: last.version, expires: last.expires, cancelled: last.cancelled };
        }
        return messages;
    }
    service(r) {
        const sid = [r.u8(), r.u8(), r.u8()].map(n => n.toString(16).padStart(2, '0')).join('');
        if (r.u8() !== 0) { this.encrypted = true; return []; }
        if (!this.services.has(sid)) {
            if (this.services.size >= 32) this.services.delete(this.services.keys().next().value);
            this.services.set(sid, { components: new Map(), name: '' });
        }
        const service = this.services.get(sid), frames = [], messages = [];
        while (r.left) {
            const scid = r.u8(), length = r.u16(), crc = r.u16(), payload = r.take(length);
            if (length < 2 || tpegCrc([scid, length >> 8, length & 255, ...payload.subarray(0, 13)]) !== crc) { this.error('component-crc', `SCID=${scid}`); continue; }
            frames.push({ scid, payload });
        }
        // SNI kann im selben Transportframe nach den Anwendungsdaten stehen.
        for (const { scid, payload } of frames) if (scid === 0) {
            try { this.sni(this.protectedPayload(payload), service); this.sniTables++; } catch (error) { this.error('sni', error); }
        }
        for (const { scid, payload } of frames) {
            if (!scid) continue;
            const definition = service.components.get(scid);
            if (!definition) { this.unknownComponents[scid] = (this.unknownComponents[scid] || 0) + 1; continue; } // Kein SCID=AID-Raten.
            if (definition.encrypted) { this.encrypted = true; continue; }
            if (definition.aid !== 5) { this.unsupported.add(`AID/${definition.aid}`); continue; }
            try {
                const content = this.protectedPayload(payload);
                content.u8(); // Gruppenprioritaet.
                const count = content.u8();
                for (let i = 0; i < count; i++) {
                    const message = content.component();
                    if (message.id !== 0) continue;
                    try {
                        let mmc = null, event = null, location = null;
                        while (message.children.left) {
                            const part = message.children.component();
                            if (part.id === 1) mmc = tpegMmc(part.attributes);
                            else if (part.id === 3) event = tpegEvent(part);
                            else if (part.id === 2) location = tpegLocation(part);
                        }
                        if (mmc && (mmc.cancelled || event)) messages.push({ ...mmc, event, location,
                            service: definition.origin || sid, component: scid, coid: definition.coid, provider: service.name });
                    } catch (error) { this.error('tec-message', error); }
                }
                if (content.left) this.error('tec-trailing', `${content.left} bytes`);
            } catch (error) { this.error('tec-payload', error); }
        }
        return messages;
    }
    protectedPayload(payload) {
        const n = payload.length;
        if (n < 2 || tpegCrc(payload.subarray(0, n - 2)) !== payload[n - 2] * 256 + payload[n - 1]) throw new RangeError('TPEG data CRC');
        return new TpegReader(payload.subarray(0, n - 2));
    }
    sni(r, service) {
        const count = r.u8(); let definitions = service.components;
        let name = service.name;
        for (let i = 0; i < count; i++) {
            const id = r.u8(), table = new TpegReader(r.take(r.u16()));
            if (id === 0) {
                // Kurz-/Langname sind laengenpraefixiert. ASCII bleibt in den
                // SNI-Zeichensaetzen gleich; unbekannte Zeichen nicht umdeuten.
                const length = table.u8(), label = table.take(length);
                if (label.every(byte => byte >= 32 && byte < 127)) name = String.fromCharCode(...label);
            }
            if (id !== 1) continue;
            definitions = new Map();
            table.u8(); table.u8(); // Tabellenfassung und Zeichensatz.
            while (table.left) {
                const scid = table.u8(), selector = table.u8();
                const origin = selector & 1 ? Array.from(table.take(3), n => n.toString(16).padStart(2, '0')).join('') : null;
                const coid = table.u8(), aid = table.u16();
                if (selector & 4) table.take(10);
                const encrypted = !!(selector & 8) && table.u8() !== 0;
                definitions.set(scid, { coid, aid, encrypted, origin });
            }
        }
        if (r.left) throw new RangeError('TPEG SNI trailing data');
        service.components = definitions; service.name = name;
    }
}
