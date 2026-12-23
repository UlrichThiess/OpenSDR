import { orderedDecode } from './osd.js';
import { decodeWord } from './codec.js';
import { costas, gray } from './sync.js';

const syncTones = costas.map(tone => gray.indexOf(tone));

// Je ein bis drei aufeinanderfolgende Symbole kohaerent auswerten.
// Pro Bit die staerkste Folge mit 0 und die mit 1 vergleichen.
// Keine Gruppe darf ueber einen der beiden Datenbloecke hinausreichen.
function likelihood({ r, j }, group, log = false) {
    const soft = new Float32Array(174);
    const maxima = new Float64Array(24);
    let pos = 0;
    for (const base of [7, 43]) {
        for (let k = base; k < base + 29; k += group) {
            maxima.fill(0);
            const size = Math.min(group, base + 29 - k);
            for (let a = 0; a < 8; a++) {
                const index = k * 8;
                const ar = r[index + a],
                    aj = j[index + a];
                if (size === 1) {
                    maxima[a] = ar * ar + aj * aj;
                    continue;
                }
                for (let b = 8; b < 16; b++) {
                    const br = ar + r[index + b],
                        bj = aj + j[index + b];
                    let power = 0;
                    if (size === 2) power = br * br + bj * bj;
                    else {
                        for (let c = 16; c < 24; c++) {
                            const x = br + r[index + c],
                                y = bj + j[index + c];
                            const p = x * x + y * y;
                            if (p > maxima[c]) maxima[c] = p;
                            if (p > power) power = p;
                        }
                    }
                    if (power > maxima[a]) maxima[a] = power;
                    if (power > maxima[b]) maxima[b] = power;
                }
            }
            for (let z = 0; z < size * 8; z += 8) {
                const a = maxima[z],
                    b = maxima[z + 1],
                    c = maxima[z + 2],
                    d = maxima[z + 3];
                const e = maxima[z + 4],
                    f = maxima[z + 5],
                    g = maxima[z + 6],
                    h = maxima[z + 7];
                soft[pos++] = diff(Math.max(a, b, c, d), Math.max(e, f, g, h), log);
                soft[pos++] = diff(Math.max(a, b, e, f), Math.max(c, d, g, h), log);
                soft[pos++] = diff(Math.max(a, c, e, g), Math.max(b, d, f, h), log);
            }
        }
    }
    return soft;
}

function diff(a, b, log) {
    return log ? Math.log((a + 1e-25) / (b + 1e-25)) : Math.sqrt(a) - Math.sqrt(b);
}

// Zusaetzlicher Versuch bei einem wahrscheinlichen CQ-Ruf
// (Rufzeichenwert 2, kein Suffix, Nachrichtentyp 1). Auch dieser
// Versuch muss alle LDPC-Gleichungen und die CRC erfuellen.
function tryCq(soft) {
    let matched = 0;
    for (let i = 0; i < 29; i++) if ((i === 26) === soft[i] < 0) matched++;
    if (matched < 19) return;
    let max = 0;
    for (const value of soft) max = Math.max(max, Math.abs(value));
    if (!max) return;
    const withCq = soft.slice();
    withCq.fill(2 * max, 0, 29);
    withCq[26] *= -1;
    withCq[74] = withCq[75] = 2 * max;
    withCq[76] = -2 * max;
    return decodeWord(withCq);
}

// Toene mit dauerhaft hoher Amplitude im zweiten Versuch abwerten.
function whiten({ r, j }) {
    const energy = new Float64Array(8);
    for (let i = 0; i < r.length; i++) energy[i % 8] += Math.sqrt(r[i] * r[i] + j[i] * j[i]);
    const avg = energy.reduce((s, n) => s + n, 0) / 8;
    for (let i = 0; i < r.length; i++) {
        const gain = (avg + 1e-20) / (0.5 * avg + energy[i % 8] + 1e-20);
        r[i] *= gain;
        j[i] *= gain;
    }
}

function syncQuality(peaks) {
    let hits = 0,
        expected = 0,
        n = 0;
    for (const start of [0, 36, 72]) {
        for (let i = 0; i < 7; i++) {
            const t = (start + i) * 8;
            let peak = 0,
                p = 0,
                sum = 0;
            for (let k = 0; k < 8; k++) {
                const v = peaks.r[t + k] ** 2 + peaks.j[t + k] ** 2;
                if (v > peak) peak = v;
                if (k === syncTones[i]) p = v;
                sum += v;
            }
            if (sum > 1e-24) {
                if (p === peak) hits++;
                expected += p / sum;
                n++;
            }
        }
    }
    return { hits, n, expected };
}

export function decode(peaks, score) {
    const { hits, n, expected } = syncQuality(peaks);
    // Nur plausible Synchronisationen rechtfertigen die aufwendige
    // Suche ueber Gruppen von bis zu 512 Tonkombinationen.
    if (!n) return;
    const quality = expected / n;
    if (hits < 0.29 * n && quality < 0.22 && score < 0.5) return;
    const weak = hits < 0.32 * n && quality < 0.27;
    for (let stage = 0; stage < 2; stage++) {
        if (stage) whiten(peaks);
        for (const [g, l] of [
            [1, true],
            [1, false],
            [2, false],
            [3, false]
        ]) {
            if (weak && g >= 2) break;
            const soft = likelihood(peaks, g, l);
            const bits = decodeWord(soft) || (score > 0.26 && tryCq(soft));
            if (bits) return bits;
        }
        if (weak || score < 0.35) break;
    }
}

// Je nach Schwund sind lineare, logarithmische oder mit der
// Spitzenamplitude gewichtete Zuverlaessigkeiten besser geeignet.
function deepTry(z) {
    const linear = likelihood(z, 1, false);
    const log = likelihood(z, 1, true);
    const triple = likelihood(z, 3, false);
    const dual = likelihood(z, 2, false);
    const weighted = linear.slice();
    for (let i = 0; i < 58; i++) {
        const t = (i + (i < 29 ? 7 : 14)) * 8;
        let peak = 0;
        for (let m = 0; m < 8; m++) peak = Math.max(peak, z.r[t + m] ** 2 + z.j[t + m] ** 2);
        for (let k = 0; k < 3; k++) weighted[3 * i + k] *= Math.sqrt(peak);
    }
    for (const soft of [linear, log, triple, dual, weighted]) {
        const bits = decodeWord(soft) || tryCq(soft);
        if (bits) return bits;
    }
    for (const soft of [triple, linear, log, dual, weighted]) {
        const bits = orderedDecode(soft);
        if (bits) return bits;
    }
}

// Vor dem Versuch die Tonkonzentration messen. Danach das gepruefte
// Codewort nochmals mit den 58 empfangenen Datensymbolen vergleichen.
function confidence({ r, j }, bits) {
    let count = 0,
        fraction = 0,
        ratio = 0;
    for (let i = 0; i < 58; i++) {
        const offset = (i + (i < 29 ? 7 : 14)) * 8;
        let sum = 0,
            top = 0;
        for (let k = offset; k < offset + 8; k++) {
            const power = r[k] * r[k] + j[k] * j[k];
            sum += power;
            top = Math.max(top, power);
        }
        if (!top) continue;
        if (!bits) {
            fraction += top / sum;
            continue;
        }
        const q = offset + bits[i * 3] * 4 + bits[i * 3 + 1] * 2 + bits[i * 3 + 2];
        const selected = r[q] * r[q] + j[q] * j[q];
        if (selected === top) count++;
        fraction += selected / sum;
        ratio += selected / top;
    }
    return bits ? count >= 26 && fraction > 58 * 0.285 && ratio > 58 * 0.62 : fraction > 58 * 0.373;
}

export function deepDecode(z, groups) {
    const { hits, n, expected } = syncQuality(z);
    if (!n || hits < (groups === 3 ? 9 : 7) || expected < (groups === 3 ? 5.48 : 4.16)) return;
    if (!confidence(z)) return;
    for (let i = 0; i < 2; i++) {
        if (i) whiten(z);
        const bits = deepTry(z);
        if (bits && confidence(z, bits)) return bits;
    }
}
