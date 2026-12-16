// OpenSDR, GPL-3.0-or-later. ETSI EN 300 744, Abschnitte 4.3.1 bis 4.3.3.
import wasm from './viterbi-wasm.js';

const exp = new Uint8Array(512), log = new Uint8Array(256);
for (let i = 0, v = 1; i < 255; i++) {
    log[v] = i; exp[i] = exp[i + 255] = v;
    v <<= 1;
    if (v & 256) v ^= 0x11d;
}
const mul = (a, b) => a && b ? exp[log[a] + log[b]] : 0;
const table = Uint8Array.from({ length: 4096 }, (_, i) => mul(i & 255, exp[i >> 8]));
function syndromes(word, s) {
    let bad = 0;
    for (let k = 0; k < 16; k++) {
        let v = 0;
        for (let j = 0; j < 204; j++) v = word[j] ^ table[(k << 8) | v];
        bad |= s[k] = v;
    }
    return bad;
}

// Verkuerzter RS(204,188). Berlekamp-Massey, Chien-Suche und Loesung der Fehlermagnituden.
export function correct(word, s = new Uint8Array(16)) {
    if (!syndromes(word, s)) return 0;
    let c = new Uint8Array(17), b = new Uint8Array(17), degree = 0, shift = 1, scale = 1;
    c[0] = b[0] = 1;
    for (let n = 0; n < 16; n++) {
        let delta = s[n];
        for (let i = 1; i <= degree; i++) delta ^= mul(c[i], s[n - i]);
        if (!delta) { shift++; continue; }
        const old = c.slice(), ratio = exp[255 + log[delta] - log[scale]];
        for (let j = shift; j <= 16; j++) c[j] ^= mul(ratio, b[j - shift]);
        if (2 * degree <= n) {
            degree = n + 1 - degree;
            if (degree > 8) return -1;
            b = old; scale = delta; shift = 1;
        } else shift++;
    }
    const positions = [];
    for (let i = 0; i < 204; i++) {
        let value = c[degree];
        for (let k = degree - 1; k >= 0; k--) value = mul(value, exp[255 - i]) ^ c[k];
        if (!value) positions.push(i);
    }
    if (positions.length !== degree) return -1;
    const rows = Array.from({ length: degree }, (_, k) => [...positions.map(p => exp[p * k % 255]), s[k]]);
    for (let k = 0; k < degree; k++) {
        const pivot = rows[k][k];
        if (!pivot) return -1;
        for (let j = k; j <= degree; j++) rows[k][j] = mul(rows[k][j], exp[255 - log[pivot]]);
        for (let i = 0; i < degree; i++) if (i !== k) {
            const factor = rows[i][k];
            for (let j = k; j <= degree; j++) rows[i][j] ^= mul(factor, rows[k][j]);
        }
    }
    positions.forEach((p, i) => { word[203 - p] ^= rows[i][degree]; });
    return syndromes(word, s) ? -1 : degree;
}

const mask = new Uint8Array(8 * 188);
for (let i = 1, r = 0x4a80; i < mask.length; i++) {
    for (let j = 0; j < 8; j++) {
        const bit = (r ^ (r >> 1)) & 1;
        mask[i] = (mask[i] << 1) | bit;
        r = (r >> 1) | (bit << 14);
    }
}
const punctures = ['11', '1101', '110110', '1101100110', '11010101100110'];
let module;
export class Fec {
    constructor(rate, packet) {
        this.packet = packet;
        this.pattern = punctures[rate];
        module ??= new WebAssembly.Module(Uint8Array.from(atob(wasm), c => c.charCodeAt(0)));
        const core = this.core = new WebAssembly.Instance(module).exports;
        core.reset();
        this.input = new Int8Array(core.memory.buffer, core.input(), 65536);
        this.output = new Uint8Array(core.memory.buffer, core.output(), 32768);
        this.delay = Array.from({ length: 12 }, (_, i) => new Uint8Array((11 - i) * 17));
        this.pending = new Uint8Array(65536);
        this.word = new Uint8Array(204);
        this.s = new Uint8Array(16);
        this.count = this.errors = this.cycles = this.bad = this.good = 0;
        this.sync = false; this.group = -1;
    }
    push(soft) {
        let n = 0;
        const p = this.pattern;
        for (let i = 0; i < soft.length;) {
            for (let j = 0; j < p.length; j++) this.input[n++] = p[j] === '1' ? soft[i++] : 0;
        }
        const length = this.core.decode(n / 2);
        this.pending.set(this.output.subarray(0, length), this.count);
        this.count += length;
        const bits = this.pending, step = 204 * 8;
        let pos = 0;
        while (pos + step <= this.count) {
            if (!this.sync) {
                if (pos + 3 * step + 8 > this.count) break;
                let found = true;
                for (let j = pos; j <= pos + 3 * step; j += step) {
                    let byte = 0;
                    for (let k = 0; k < 8; k++) byte = byte * 2 + bits[j + k];
                    if (byte !== 0x47 && byte !== 0xb8) { found = false; break; }
                }
                if (!found) { pos++; continue; }
                this.sync = true; this.cycles = this.bad = 0; this.group = -1;
            }
            for (let i = 0; i < 204; i++) {
                let v = 0;
                for (let j = 0; j < 8; j++) v = (v << 1) | bits[pos++];
                const d = this.delay[i % 12];
                if (d.length) {
                    const k = this.cycles % d.length;
                    this.word[i] = d[k]; d[k] = v;
                } else { this.word[i] = v; this.cycles++; }
            }
            if (this.cycles <= 187) continue;
            const word = this.word;
            if (this.group >= 0) this.group = (this.group + 1) % 8;
            if (correct(word, this.s) < 0 || (word[0] !== 0xb8 && word[0] !== 0x47)) {
                this.errors++; if (++this.bad >= 8) this.sync = false;
                continue;
            }
            this.bad = 0;
            if (word[0] === 0xb8) this.group = 0;
            if (this.group < 0) continue;
            word[0] = 0x47;
            for (let j = 1; j < 188; j++) word[j] ^= mask[this.group * 188 + j];
            this.good++;
            this.packet(word.subarray(0, 188));
        }
        bits.copyWithin(0, pos, this.count);
        this.count -= pos;
    }
}
