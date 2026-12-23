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
    for (let i = 0; i < 29; i++) if ((i === 26) === (soft[i] < 0)) matched++;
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

export function decode(peaks, score) {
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
