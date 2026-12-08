// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
// ETSI EN 300 401 §§5.3,6.2,6.3; TS 103 551. Siehe TPEG.md.
import { TpegReader, tpegCrc, tpegHex } from './tpeg.js';

const packetGf = (() => {
    const exp = new Uint8Array(510), log = new Uint8Array(256);
    let value = 1;
    for (let i = 0; i < 255; i++) { exp[i] = value; log[value] = i; value <<= 1; if (value & 256) value ^= 0x11d; }
    exp.set(exp.subarray(0, 255), 255);
    return { exp, log };
})();
const packetMul = (a, b) => a && b ? packetGf.exp[packetGf.log[a] + packetGf.log[b]] : 0;
const packetDiv = (a, b) => a ? packetGf.exp[(packetGf.log[a] - packetGf.log[b] + 255) % 255] : 0;
const packetPow = n => packetGf.exp[(n % 255 + 255) % 255];

// RS(204,188), erste Nullstelle alpha^0. BM lokalisiert Fehler, ein kleines
// Gleichungssystem bestimmt ihre Betraege; abschliessende Syndrompruefung.
export function correctPacketRs(word) {
    if (word.length !== 204) return -1;
    const syndromes = () => Uint8Array.from({ length: 16 }, (_, n) => word.reduce((sum, byte) => packetMul(sum, packetPow(n)) ^ byte, 0));
    const s = syndromes();
    if (!s.some(Boolean)) return 0;
    let locator = [1], previous = [1], degree = 0, distance = 1, discrepancy = 1;
    for (let n = 0; n < 16; n++) {
        let delta = s[n];
        for (let i = 1; i <= degree; i++) delta ^= packetMul(locator[i] || 0, s[n - i]);
        if (!delta) { distance++; continue; }
        const old = locator.slice(), factor = packetDiv(delta, discrepancy);
        for (let i = 0; i < previous.length; i++) locator[i + distance] = (locator[i + distance] || 0) ^ packetMul(factor, previous[i]);
        if (2 * degree <= n) { degree = n + 1 - degree; previous = old; discrepancy = delta; distance = 1; } else distance++;
    }
    if (!degree || degree > 8) return -1;
    const positions = [];
    for (let p = 0; p < 204; p++) {
        const x = packetPow(p - 203);
        let value = 0;
        for (let n = locator.length - 1; n >= 0; n--) value = packetMul(value, x) ^ (locator[n] || 0);
        if (!value) positions.push(p);
    }
    if (positions.length !== degree) return -1;
    const matrix = Array.from({ length: degree }, (_, row) => [...positions.map(p => packetPow(row * (203 - p))), s[row]]);
    for (let col = 0; col < degree; col++) {
        const pivot = matrix.findIndex((row, i) => i >= col && row[col]);
        if (pivot < 0) return -1;
        [matrix[col], matrix[pivot]] = [matrix[pivot], matrix[col]];
        const divisor = matrix[col][col];
        for (let k = col; k <= degree; k++) matrix[col][k] = packetDiv(matrix[col][k], divisor);
        for (let row = 0; row < degree; row++) if (row !== col) {
            const factor = matrix[row][col];
            for (let k = col; k <= degree; k++) matrix[row][k] ^= packetMul(factor, matrix[col][k]);
        }
    }
    for (let i = 0; i < degree; i++) word[positions[i]] ^= matrix[i][degree];
    return syndromes().some(Boolean) ? -1 : degree;
}

export class DabPacketGroups {
    constructor(address, onGroup) {
        this.address = address; this.onGroup = onGroup;
        this.stats = { matched: 0, packetCrcErrors: 0, invalidPackets: 0, duplicates: 0, continuityErrors: 0,
            orphans: 0, complete: 0, headerErrors: 0, groupCrcErrors: 0, delivered: 0, oversized: 0 };
        this.lastGroup = null; this.reset();
    }
    reset() { this.parts = null; this.length = 0; this.index = null; this.last = null; }
    packet(packet) {
        if (packet.length < 24 || tpegCrc(packet.subarray(0, -2)) !== packet.at(-2) * 256 + packet.at(-1)) { this.stats.packetCrcErrors++; this.reset(); return; }
        if (((packet[0] & 3) * 256 + packet[1]) !== this.address) return;
        this.stats.matched++;
        const index = (packet[0] >> 4) & 3, first = !!(packet[0] & 8), last = !!(packet[0] & 4), length = packet[2] & 127;
        if (length > packet.length - 5 || packet[2] & 128) { this.stats.invalidPackets++; this.reset(); return; }
        if (this.index === index && this.last?.length === packet.length && this.last.every((v, i) => v === packet[i])) { this.stats.duplicates++; return; }
        if (this.index !== null && index !== ((this.index + 1) & 3)) { this.stats.continuityErrors++; this.parts = null; }
        this.index = index; this.last = packet.slice();
        if (first) { this.parts = []; this.length = 0; }
        if (!this.parts) { this.stats.orphans++; return; }
        this.length += length;
        if (this.length > 8200) { this.stats.oversized++; this.reset(); return; }
        this.parts.push(packet.slice(3, 3 + length));
        if (!last) return;
        const group = new Uint8Array(this.length);
        let offset = 0;
        for (const part of this.parts) { group.set(part, offset); offset += part.length; }
        this.parts = null;
        this.stats.complete++; this.lastGroup = { length: group.length, hex: tpegHex(group) };
        // Keine Segmentierung, Erweiterung oder User-Access-Felder fuer TPEG.
        if (group.length < 2 || (group[0] & 0xbf) !== 0 || (group[1] & 15)) { this.stats.headerErrors++; return; }
        const hasCrc = !!(group[0] & 64);
        if (hasCrc && (group.length < 4 || tpegCrc(group.subarray(0, -2)) !== group.at(-2) * 256 + group.at(-1))) { this.stats.groupCrcErrors++; return; }
        this.stats.delivered++;
        this.onGroup(group.subarray(2, group.length - (hasCrc ? 2 : 0)));
    }
}

export class DabPacketChannel {
    constructor(fec, onPacket, onLoss = () => {}) {
        this.fec = fec; this.onPacket = onPacket; this.onLoss = onLoss; this.buffer = new Uint8Array(); this.corrected = 0; this.failed = 0;
        this.bytes = 0; this.chunks = 0; this.packets = 0; this.fecBlocks = 0; this.discarded = 0; this.resets = 0; this.lastBytes = new Uint8Array();
    }
    reset() { if (this.buffer.length) this.resets++; this.buffer = new Uint8Array(); this.onLoss(); }
    emitPacket(packet) { this.packets++; this.onPacket(packet); }
    diagnostic() {
        return { bytes: this.bytes, chunks: this.chunks, packets: this.packets, fec: this.fec, fecBlocks: this.fecBlocks,
            corrected: this.corrected, failed: this.failed, discarded: this.discarded, resets: this.resets, pending: this.buffer.length, lastBytes: tpegHex(this.lastBytes) };
    }
    receive(bytes) {
        this.bytes += bytes.length; this.chunks++; this.lastBytes = bytes.slice(0, 48);
        const joined = new Uint8Array(this.buffer.length + bytes.length);
        joined.set(this.buffer); joined.set(bytes, this.buffer.length); this.buffer = joined;
        if (this.fec) this.receiveFec();
        else {
            let p = 0;
            while (p + 24 <= joined.length) {
                const length = ((joined[p] >> 6) + 1) * 24;
                if (p + length > joined.length) break;
                this.emitPacket(joined.subarray(p, p + length)); p += length;
            }
            this.buffer = joined.slice(p);
        }
    }
    receiveFec() {
        const bytes = this.buffer;
        let used = 0;
        // Neun FEC-Header erlauben den Einstieg mitten in den kontinuierlichen
        // Strom, auch wenn Paketlaengen im Nutzblock beschaedigt sind.
        for (let p = 2256; p + 216 <= bytes.length; p += 24) {
            let headers = 0;
            for (let n = 0; n < 9; n++) if (bytes[p + n * 24] === (n << 2 | 3) && bytes[p + n * 24 + 1] === 254) headers++;
            if (headers < 8) continue;
            this.fecBlocks++;
            const data = bytes.slice(p - 2256, p), parity = new Uint8Array(198);
            for (let n = 0; n < 9; n++) parity.set(bytes.subarray(p + n * 24 + 2, p + (n + 1) * 24), n * 22);
            let valid = true;
            for (let row = 0; row < 12; row++) {
                const word = Uint8Array.from({ length: 204 }, (_, col) => col < 188 ? data[col * 12 + row] : parity[(col - 188) * 12 + row]);
                const corrections = correctPacketRs(word);
                if (corrections < 0) { valid = false; break; }
                this.corrected += corrections;
                for (let col = 0; col < 188; col++) data[col * 12 + row] = word[col];
            }
            if (valid) {
                for (let q = 0; q < data.length;) {
                    const size = ((data[q] >> 6) + 1) * 24;
                    if (q + size > data.length) { this.onLoss(); break; }
                    this.emitPacket(data.subarray(q, q + size)); q += size;
                }
            } else { this.failed++; this.onLoss(); }
            used = p + 216; p = used + 2256 - 24;
        }
        // Bufferanfang bleibt am 24-Byte-Raster; maximal ein unvollstaendiger Block.
        const drop = Math.max(used, Math.floor(Math.max(0, bytes.length - 2471) / 24) * 24);
        if (drop > used) { this.discarded += drop - used; this.onLoss(); }
        this.buffer = bytes.slice(drop);
    }
}

export class DabTpegSignalling {
    constructor() {
        this.services = new Map(); this.components = new Map(); this.links = new Map(); this.apps = new Map(); this.fec = new Map(); this.ecc = null;
        this.fibs = 0; this.errors = 0; this.figCounts = {}; this.recentFigs = []; this.lastError = null;
    }
    diagnostic() {
        return { fibs: this.fibs, errors: this.errors, lastError: this.lastError, figCounts: { ...this.figCounts },
            services: [...this.services].filter(([, components]) => components.length).map(([sid, components]) => ({ sid, components })),
            components: [...this.components].map(([scid, data]) => ({ scid, ...data })),
            apps: [...this.apps].map(([key, types]) => ({ key, types })), links: [...this.links], fec: [...this.fec], ecc: this.ecc,
            recentFigs: this.recentFigs.map(row => ({ ...row })) };
    }
    receive(fib) {
        this.fibs++;
        for (let p = 0; p < Math.min(30, fib.length) && fib[p] !== 255;) {
            const type = fib[p] >> 5, size = fib[p++] & 31;
            if (!size || p + size > Math.min(30, fib.length)) { this.errors++; this.lastError = 'FIG length'; break; }
            const data = fib.subarray(p, p + size); p += size;
            if (type !== 0 || (data[0] & 0xc0)) continue; // Nur aktuelles Ensemble/aktuelle Konfiguration.
            const ext = data[0] & 31;
            this.figCounts[ext] = (this.figCounts[ext] || 0) + 1;
            if ([2, 3, 8, 9, 13, 14].includes(ext)) {
                const hex = tpegHex(data), old = this.recentFigs.find(row => row.hex === hex);
                if (old) old.count++;
                else { this.recentFigs.push({ ext, hex, count: 1 }); if (this.recentFigs.length > 64) this.recentFigs.shift(); }
            }
            try { this.fig(data); } catch (error) { this.errors++; this.lastError = `FIG 0/${ext}: ${error.message}`; }
        }
    }
    fig(bytes) {
        const r = new TpegReader(bytes), header = r.u8(), ext = header & 31, pd = !!(header & 32);
        const readSid = () => pd ? r.u32() : r.u16();
        if (ext === 9 && r.left >= 2) { r.u8(); this.ecc = r.u8(); }
        if (ext === 14) while (r.left) { const field = r.u8(); this.fec.set(field >> 2, field & 3); }
        if (ext === 2) while (r.left) {
            const sid = readSid(), count = r.u8() & 15, comps = [];
            for (let i = 0; i < count; i++) {
                const value = r.u16();
                if ((value >> 14) === 3) comps.push({ scid: (value >> 2) & 4095, primary: !!(value & 2), ca: !!(value & 1) });
            }
            this.services.set(sid, comps);
        }
        if (ext === 3) while (r.left) {
            const id = r.u16(), type = r.u8(), address = r.u16();
            if (id & 1) r.u16();
            this.components.set(id >> 4, { type: type & 63, groups: !(type & 128), sub: address >> 10, address: address & 1023 });
        }
        if (ext === 8) while (r.left) {
            const sid = readSid(), flags = r.u8(), link = r.u8();
            const scid = link & 128 ? ((link & 15) << 8) | r.u8() : null;
            if (flags & 128) r.u8();
            this.links.set(`${sid}:${flags & 15}`, scid);
        }
        if (ext === 13) while (r.left) {
            const sid = readSid(), field = r.u8(), apps = [];
            for (let n = 0; n < (field & 15); n++) { const app = r.u16(); apps.push(app >> 5); r.take(app & 31); }
            this.apps.set(`${sid}:${field >> 4}`, apps);
        }
    }
    channels() {
        const result = [];
        for (const [key, apps] of this.apps) {
            if (!apps.includes(4)) continue;
            const [sid, scids] = key.split(':').map(Number), comps = this.services.get(sid) || [];
            const scid = this.links.get(key), comp = scid == null ? (scids === 0 ? comps.find(c => c.primary) : null) : comps.find(c => c.scid === scid);
            const pc = comp && this.components.get(comp.scid);
            if (!pc || pc.type !== 5 || !pc.groups) continue;
            result.push({ ...pc, sid, scids, ca: comp.ca, fec: this.fec.get(pc.sub),
                ecc: sid > 65535 ? sid >>> 24 : this.ecc, country: sid > 65535 ? (sid >>> 20) & 15 : sid >>> 12 });
        }
        return result;
    }
}
