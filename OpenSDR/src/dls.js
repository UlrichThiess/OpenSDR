// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
// DLS/DL+: ETSI EN 300 401 und TS 102 980 V2.1.2, Abschnitte 6 und 7.
export class DlsDecoder {
    constructor(crc, decodeText) {
        this.crc = crc; this.crcErrors = 0; this.decodeText = decodeText;
        this.segments = new Map(); this.commands = new Map();
        this.toggle = -1; this.commandKey = ''; this.charset = 0;
        this.label = ''; this.complete = false; this.plusDetected = false;
        this.itemToggle = null; this.itemId = 0; this.plus = null;
        this.classified = new Set(); this.music = new Set(); this.revision = 0;
    }

    receive(start, bytes) {
        if (start) this.group = [];
        if (!this.group) return;
        this.group.push(...bytes);
        if (this.group.length > 256) { this.group = null; return; }
        if (this.group.length < 2) return;
        const [prefix, second] = this.group, command = !!(prefix & 16), type = prefix & 15;
        if (command && type !== 1 && type !== 2) { this.group = null; return; }
        const length = command ? (type === 1 ? 0 : (second & 15) + 1) : type + 1;
        if (this.group.length < length + 4) return;
        const group = Uint8Array.from(this.group.slice(0, length + 4)); this.group = null;
        if (this.crc(group, length + 2) !== ((group[length + 2] << 8) | group[length + 3])) { this.crcErrors++; return; }
        const body = group.slice(2, length + 2);
        if (command && type === 1) {
            this.label = ''; this.complete = false; this.plus = null; this.segments.clear(); this.commands.clear(); this.revision++;
        } else if (command) this.command(prefix, second, body);
        else this.segment(prefix, second, body);
    }

    assemble(parts) {
        const bytes = [];
        for (let n = 0; n < 8; n++) {
            const part = parts.get(n);
            if (!part) return null;
            bytes.push(...part.bytes);
            if (part.last) return Uint8Array.from(bytes);
        }
        return null;
    }

    segment(prefix, second, bytes) {
        const toggle = prefix >> 7, first = !!(prefix & 64);
        if (toggle !== this.toggle) {
            this.toggle = toggle; this.segments.clear(); this.commands.clear(); this.complete = false; this.plus = null;
        }
        if (first) this.charset = second >> 4;
        this.segments.set(first ? 0 : (second >> 4) & 7, { bytes, last: !!(prefix & 32) });
        // Segment 0 muss wirklich als erstes Segment mit Zeichensatz empfangen sein.
        if (first) this.segments.get(0).first = true;
        if (!this.segments.get(0)?.first) return;
        const all = this.assemble(this.segments);
        if (!all || all.length > 128) return;
        const text = this.decodeText(all, this.charset);
        if (!this.complete || text !== this.label) {
            this.label = text; this.complete = true; this.plus = null; this.revision++;
        }
    }

    command(prefix, second, bytes) {
        const first = !!(prefix & 64), link = second >> 7;
        if (!this.complete || link !== this.toggle) return;
        const key = `${prefix >> 7}:${link}`;
        if (key !== this.commandKey || first) { this.commands.clear(); this.commandKey = key; }
        const number = first ? 0 : (second >> 4) & 7;
        if (!first && number === 0) return;
        this.commands.set(number, { bytes, last: !!(prefix & 32) });
        const all = this.assemble(this.commands);
        if (!all || all[0] >> 4) return;
        const count = (all[0] & 3) + 1;
        if (all.length < 1 + count * 3) return;
        const chars = Array.from(this.label), fields = new Map([[1, 'title'], [4, 'artist'], [25, 'weather'], [26, 'traffic']]);
        const values = {}, types = [];
        for (let n = 0; n < count; n++) {
            const [type, start, length] = all.slice(1 + n * 3, 4 + n * 3);
            if ((type | start | length) & 128) return;
            if (type !== 0 && start + length >= chars.length) return;
            types.push(type);
            if (fields.has(type)) values[fields.get(type)] = chars.slice(start, start + length + 1).join('').trim();
        }
        const itemToggle = !!(all[0] & 8);
        if (this.itemToggle !== itemToggle) { this.itemToggle = itemToggle; this.itemId++; }
        const text = this.label.trim();
        this.plusDetected = true; this.classified.add(text);
        if (types.some(type => type === 1 || type === 4)) this.music.add(text);
        for (const set of [this.classified, this.music]) while (set.size > 64) set.delete(set.values().next().value);
        const plus = { itemId: this.itemId, running: !!(all[0] & 4), ...values,
            classifiedTexts: [...this.classified], musicTexts: [...this.music] };
        if (JSON.stringify(plus) !== JSON.stringify(this.plus)) { this.plus = plus; this.revision++; }
    }

    snapshot() {
        return { text: this.label.trim(), textComplete: this.complete, rtPlusDetected: this.plusDetected, rtPlus: this.plus };
    }
}

export class DlsHistory {
    constructor(view, onIdentity = () => {}, onText = () => {}) {
        this.view = view; this.onIdentity = onIdentity; this.onText = onText;
        this.stations = new Map(); this.sid = null;
    }

    select(hz, sid, source = 'usb', force = false) {
        if (!force && hz === this.hz && sid === this.sid && source === this.source) return;
        if (force || hz !== this.hz || source !== this.source) this.stations.clear();
        this.hz = hz; this.sid = sid; this.source = source; this.text = null; this.last = '';
        const preview = this.view.beginDab(hz, sid, source);
        this.onIdentity(preview, this.programId()); this.render();
    }

    programId() { return Number.isInteger(this.sid) ? this.sid.toString(16).toUpperCase().padStart(4, '0') : '—'; }

    receive(data) {
        if (data.reset) { this.select(this.hz, this.sid, this.source, true); return; }
        if (data.stations) this.stations = new Map(data.stations.map(station => [station.sid, station.label.trim()]));
        if (data.dls?.sid === this.sid) this.text = data.dls;
        this.render();
    }

    render() {
        if (!Number.isInteger(this.sid)) return;
        const name = this.stations.get(this.sid) || '', pi = this.programId();
        const data = { stationName: name, pi, ...this.text, textSource: 'DLS' };
        const key = JSON.stringify(data);
        if (key === this.last) return;
        this.last = key; this.view.update(data); this.onIdentity(name, pi);
        if (data.textComplete && data.text) this.onText();
    }
}
