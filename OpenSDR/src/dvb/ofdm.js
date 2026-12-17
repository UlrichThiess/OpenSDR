// OpenSDR, GPL-3.0-or-later. DVB-T, EN 300 744, 4.3.4 bis 4.6.
// Eingang: komplexe 8 MS/s, Kanalmitte, 8 MHz, native 2K- und 8K-Verschachtelung.

import fftWasm from './fft-wasm.js';

const continual = [0,48,54,87,141,156,192,201,255,279,282,333,432,450,483,525,531,618,636,714,759,765,780,804,873,888,918,939,942,969,984,1050,1101,1107,1110,1137,1140,1146,1206,1269,1323,1377,1491,1683,1704];
const signalling = [34,50,209,346,413,569,595,688,790,901,1073,1219,1262,1286,1469,1594,1687];
const twopi = 2 * Math.PI;
const pilots = new Int8Array(6817);
for (let k = 0, r = 2047; k < pilots.length; k++) {
    pilots[k] = r & 1 ? -1 : 1;
    r = (r >> 1) | (((r ^ (r >> 2)) & 1) << 10);
}

function carriers(n, phase) {
    const last = 1704 * n / 2048;
    const type = new Uint8Array(last + 1);
    for (let k = 3 * phase; k <= last; k += 12) type[k] = 1;
    for (let base = 0; base < last; base += 1704) {
        for (const k of continual) type[base + k] = 1;
        for (const k of signalling) type[base + k] = 2;
    }
    const indices = value => Uint16Array.from(Array.from(type.keys()).filter(k => type[k] === value));
    return { data: indices(0), pilot: indices(1), tps: indices(2) };
}

function permutation(n, bits, odd) {
    const map = n === 2048 ? [4,3,9,6,2,8,1,5,7,0] : [7,1,4,2,9,6,8,10,0,3,11,5];
    const count = 1512 * n / 2048;
    const order = new Uint16Array(count);
    for (let i = 0, q = 0, r = 0; i < n; i++) {
        const f = n === 2048 ? r ^ (r >> 3) : r ^ (r >> 1) ^ (r >> 4) ^ (r >> 6);
        if (i === 2) r = 1;
        else if (i > 2) r = (r >> 1) | ((f & 1) << (map.length - 1));
        let v = (i & 1) * (n / 2);
        for (let j = 0; j < map.length; j++) v |= ((r >> j) & 1) << map[j];
        if (v >= count) continue;
        if (odd) order[v] = q; else order[q] = v;
        q++;
    }
    const shifts = [0,63,105,42,21,84];
    const result = new Uint16Array(count * bits);
    for (let k = 0; k < count; k++) for (let j = 0; j < bits; j++) {
        const bit = (j >= bits / 2 ? 1 : 0) + 2 * (j % (bits / 2));
        const cell = k - k % 126 + (k + 126 - shifts[bit]) % 126;
        result[k * bits + j] = order[cell] * bits + bit;
    }
    return result;
}

// Zyklisches Praefix ueber mehrere Symbole korrelieren. Nutzdauer bei 8 MS/s: 1792 bzw. 7168 Abtastwerte.
export function acquire(I, Q, scratch = {}) {
    const size = 80000;
    let best = .36, lock = null;
    const a = scratch.a ??= new Float64Array(size + 1);
    const b = scratch.b ??= new Float64Array(size + 1);
    const e = scratch.e ??= new Float64Array(size + 1);
    for (const u of [1792, 7168]) {
        for (let j = 0; j < size; j++) {
            const x = I[j], y = Q[j], z = I[j+u], w = Q[j+u];
            a[j+1] = a[j] + x*z + y*w;
            b[j+1] = b[j] + x*w - y*z;
            e[j+1] = e[j] + x*x + y*y + z*z + w*w;
        }
        for (const divisor of [32,16,8,4]) {
            const g = u / divisor, length = u + g;
            for (let i = 0; i < length; i++) {
                let x = 0, y = 0, energy = 0;
                for (let j = i; j < i + 7 * length; j += length) {
                    x += a[j+g] - a[j]; y += b[j+g] - b[j]; energy += e[j+g] - e[j];
                }
                const score = 2 * Math.sqrt(x*x+y*y) / (energy + 1e-16);
                if (score > best) { best = score; lock = { u, g, start: i, angle: Math.atan2(y,x) }; }
            }
        }
    }
    return lock;
}

// Exakte 7 x 2^m FFT: kein Ratenwechsel, keine Interpolationsfehler an den Bandraendern.
let fftModule;
export class Transform {
    constructor(u) {
        fftModule ??= new WebAssembly.Module(Uint8Array.from(atob(fftWasm), c => c.charCodeAt(0)));
        const core = this.core = new WebAssembly.Instance(fftModule).exports;
        this.u = u;
        const buffer = core.memory.buffer;
        this.input = new Float32Array(buffer,core.input(),2*u);
        this.X = new Float32Array(buffer,core.output(),u);
        this.Y = new Float32Array(buffer,core.output()+4*u,u);
        const roots = new Float32Array(buffer,core.roots(),2*u);
        for (let k=0; k<u; k++) {
            roots[k] = Math.cos(twopi*k/u);
            roots[u+k] = -Math.sin(twopi*k/u);
        }
        core.init(u);
    }
    run(I, Q, start, angle) {
        const { input, core, u } = this;
        input.set(I.subarray(start,start+u));
        input.set(Q.subarray(start,start+u),u);
        core.transform(Math.cos(angle/u),-Math.sin(angle/u));
    }
}

const weight = v => Math.max(-3, Math.min(3, Math.round(v * 2)));
class Symbols {
    constructor(u, g, makeFec, status) {
        this.n = u * 8 / 7; this.divisor = u/g;
        this.fft = new Transform(u);
        this.layout = Array.from({ length: 4 }, (_, i) => carriers(this.n, i));
        this.makeFec = makeFec; this.status = status;
        this.offset = null; this.phase = 0; this.age = 0;
        this.bits = []; this.previous = null; this.fec = null;
    }
    align() {
        const { X, Y, u } = this.fft;
        let score = 0;
        for (let shift = -32; shift <= 32; shift++) for (let p = 0; p < 4; p++) {
            const offset = u/2 - this.n * 852/2048 + shift, indices = this.layout[p].pilot;
            let a = 0, energy = 0;
            for (let j = 1; j < indices.length; j++) {
                const k = indices[j], h = indices[j-1], x = X[offset+k], y = Y[offset+k];
                a += pilots[k]*pilots[h]*(x*X[offset+h] + y*Y[offset+h]);
                energy += x*x+y*y;
            }
            if (a > .42*energy && a > score) { this.offset = offset; this.phase = p; score = a; }
        }
        return score > 0;
    }
    signal(value) {
        if (this.previous !== null) this.bits.push(value !== this.previous ? 1 : 0);
        this.previous = value;
        if (this.bits.length < 67) return;
        const field = (start, length) => {
            let v = 0;
            for (let i = 0; i < length; i++) v = 2*v + this.bits[start-1+i];
            return v;
        };
        const sync = field(1,16), mode = field(38,2), qam = field(25,2), rate = field(30,3);
        if ((sync === 0x35ee || sync === 0xca11) && this.phase === 3 && mode === (this.n === 2048 ? 0 : 1)
            && (32 >> field(36,2)) === this.divisor && qam < 3 && rate < 5 && field(27,3) === 0) {
            const bits = 2 + qam*2;
            if (!this.fec || this.rate !== rate || this.width !== bits) {
                this.width = bits; this.rate = rate;
                this.map = [false,true].map(odd => permutation(this.n, bits, odd));
                this.values = new Int8Array(this.map[0].length); this.soft = new Int8Array(this.values.length);
                this.fec = this.makeFec(rate);
                this.status({ fft: this.n, guard: this.divisor, qam: ['QPSK','16-QAM','64-QAM'][qam], rate: ['1/2','2/3','3/4','5/6','7/8'][rate] });
            }
            this.age = 0;
        }
        this.bits.shift();
    }
    read(I, Q, start, angle) {
        this.fft.run(I,Q,start,angle);
        if (this.offset === null && !this.align()) return false;
        const { X, Y } = this.fft, { offset, phase, width, values } = this;
        const { pilot, tps, data } = this.layout[phase];
        const norm = width === 6 ? Math.sqrt(42) : width === 4 ? Math.sqrt(10) : Math.sqrt(2);
        let sum = 0, index = 0, ti = 0, di = 0;
        for (let i = 1; i < pilot.length; i++) {
            const l = pilot[i-1], r = pilot[i];
            let a = X[offset+l]*pilots[l]*.75, b = Y[offset+l]*pilots[l]*.75;
            const da = (X[offset+r]*pilots[r]*.75-a)/(r-l), db = (Y[offset+r]*pilots[r]*.75-b)/(r-l);
            for (let k = l+1; k < r; k++) {
                a += da; b += db;
                const x = X[offset+k], y = Y[offset+k], re = x*a+y*b;
                if (tps[ti] === k) { sum += pilots[k]*re; ti++; continue; }
                if (!width) continue;
                const gain = norm / (a*a+b*b+1e-20);
                const u = re*gain, v = (y*a-x*b)*gain;
                values[index++] = weight(u); values[index++] = weight(v);
                if (width > 2) {
                    const m = width === 6 ? 4 : 2;
                    values[index++] = weight(Math.abs(u)-m); values[index++] = weight(Math.abs(v)-m);
                    if (width === 6) {
                        values[index++] = weight(Math.abs(Math.abs(u)-4)-2);
                        values[index++] = weight(Math.abs(Math.abs(v)-4)-2);
                    }
                }
                di++;
            }
        }
        if (width && di === data.length) {
            const order = this.map[phase & 1];
            for (let j = 0; j < order.length; j++) this.soft[j] = values[order[j]];
            this.fec.push(this.soft);
        }
        this.signal(sum < 0);
        this.phase = (phase+1)%4;
        return ++this.age < 205;
    }
}

export class Terrestrial {
    constructor(makeFec, status = () => {}) {
        this.makeFec = makeFec; this.status = status;
        this.I = new Float32Array(131072); this.Q = new Float32Array(131072);
        this.size = 0; this.lock = null; this.scratch = {};
    }
    push(re, im) {
        const { I, Q } = this;
        for (let pos = 0; pos < re.length;) {
            const count = Math.min(I.length-this.size, re.length-pos);
            I.set(re.subarray(pos,pos+count),this.size); Q.set(im.subarray(pos,pos+count),this.size);
            this.size += count; pos += count;
            let i = 0;
            if (!this.lock && this.size >= 88000) {
                this.lock = acquire(I,Q,this.scratch);
                if (this.lock) {
                    const { u, g, start } = this.lock;
                    this.symbols = new Symbols(u,g,this.makeFec,this.status);
                    i = start + u + g; this.lost = 0;
                } else i = this.size - 10000;
            }
            if (this.lock) {
                const { u, g } = this.lock;
                while (i + u + g + 16 <= this.size) {
                    // Taktfehler nachfuehren, komplexe Korrelation liefert den Bruchteil des Traegerabstands.
                    let best = -Infinity, delta = 0, ax = 0, ay = 0, energy = 0;
                    let a = 0, b = 0, e = 0;
                    for (let k = -Math.min(i,8); k < g+8; k++) {
                        const j = i+k, l = j-g;
                        a += I[j]*I[j+u]+Q[j]*Q[j+u]; b += I[j]*Q[j+u]-Q[j]*I[j+u];
                        e += I[j]**2+Q[j]**2+I[j+u]**2+Q[j+u]**2;
                        if (l >= i-Math.min(i,8)) {
                            a -= I[l]*I[l+u]+Q[l]*Q[l+u]; b -= I[l]*Q[l+u]-Q[l]*I[l+u];
                            e -= I[l]**2+Q[l]**2+I[l+u]**2+Q[l+u]**2;
                        }
                        if (k < g-Math.min(i,8)-1) continue;
                        const score = 2*Math.sqrt(a*a+b*b)-e;
                        if (score > best) { best = score; delta = k-g+1; ax = a; ay = b; energy = e; }
                    }
                    i += delta;
                    this.lost = best < -.65*energy || energy < 1e-16 ? this.lost+1 : 0;
                    const error = Math.atan2(ay,ax) - this.lock.angle;
                    this.lock.angle += .25*Math.atan2(Math.sin(error),Math.cos(error));
                    if (this.lost > 4 || !this.symbols.read(I,Q,i+g-2,this.lock.angle)) {
                        this.lock = null; this.status(null); i += u+g; break;
                    }
                    i += u+g;
                }
            }
            if (i) { I.copyWithin(0,i,this.size); Q.copyWithin(0,i,this.size); this.size -= i; }
        }
    }
}
