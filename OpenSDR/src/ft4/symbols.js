import { decodeWord } from '../ft8/codec.js';
import { orderedDecode } from '../ft8/osd.js';

// FT4 nach Franke, Somerville und Taylor (QEX 2020). Ohne die
// beiden Randrampen beginnen die Costas-Folgen bei 0, 33, 66 und 99.
export const sync = [
    [0, 1, 3, 2],
    [1, 0, 2, 3],
    [2, 3, 1, 0],
    [3, 2, 0, 1]
];
export const gray = [0, 1, 3, 2];
const scramble = [0x4a, 0x5e, 0x89, 0xb4, 0xb0, 0x8a, 0x79, 0x55, 0xbe, 0x28];
export const rate = 500,
    symbol = 24,
    size = 103 * symbol,
    mask = 4095;
const tau = 2 * Math.PI;
const position = i => 4 + i + 4 * Math.floor(i / 29);
export function unpackWord(word) {
    // Die CRC bezieht sich bei FT4 auf die noch verwuerfelten Nutzbits.
    return word.slice(0, 77).map((bit, i) => bit ^ ((scramble[i >> 3] >> (7 - (i & 7))) & 1));
}
export function tones(word) {
    const out = new Uint8Array(103);
    sync.forEach((v, g) => out.set(v, 33 * g));
    for (let i = 0; i < 87; i++) out[position(i)] = gray[word[2 * i] * 2 + word[2 * i + 1]];
    return out;
}

const refs = gray.map(tone => {
    const r = new Float32Array(symbol),
        j = new Float32Array(symbol);
    for (let i = 0; i < symbol; i++) {
        const w = Math.min(1, (i + 0.5) / 3, (symbol - i - 0.5) / 3);
        r[i] = w * Math.cos((tau * tone * i) / symbol);
        j[i] = -w * Math.sin((tau * tone * i) / symbol);
    }
    return { r, j };
});

function correlate(ch, start, hz) {
    const r = new Float32Array(412),
        j = new Float32Array(412);
    const delta = (tau * (hz - ch.center)) / rate,
        cr = Math.cos(delta),
        ci = -Math.sin(delta);
    let x = 1,
        y = 0;
    for (let n = 0; n < size; n++) {
        const i = n % symbol,
            k = (start + n) & mask,
            off = 4 * Math.floor(n / symbol);
        const a = ch.r[k] * x - ch.j[k] * y,
            b = ch.r[k] * y + ch.j[k] * x;
        for (let m = 0; m < 4; m++) {
            const u = refs[m].r[i],
                v = refs[m].j[i];
            r[off + m] += a * u - b * v;
            j[off + m] += a * v + b * u;
        }
        const t = x * cr - y * ci;
        y = x * ci + y * cr;
        x = t;
    }
    return { r, j };
}

// Alle moeglichen Tonfolgen innerhalb eines gleitenden Fensters
// kohaerent auswerten. Je Bit die besten beiden Alternativen vergleichen.
function likelihood({ r, j }, group, log = false) {
    const soft = new Float32Array(174);
    const best = new Float64Array(2 * group),
        other = new Float64Array(2 * group);
    for (let base = 0; base < 3; base++) {
        for (let pos = 0; pos <= 29 - group; pos++) {
            const index = 4 * (base * 33 + 4 + pos);
            best.fill(0);
            other.fill(0);
            let a = 0,
                b = 0;
            // Bekannte Toene an den Raendern liefern einen Phasenbezug.
            if (group > 1 && (pos === 0 || pos === 29 - group)) {
                const i = pos === 0 ? index - 4 + gray[sync[base][3]] : index + 4 * group + gray[sync[base + 1][0]];
                a = r[i];
                b = j[i];
            }
            for (let w = 0; w < 1 << (group * 2); w++) {
                let x = a,
                    y = b;
                for (let k = 0; k < group; k++) {
                    const t = index + 4 * k + ((w >> (2 * (group - k - 1))) & 3);
                    x += r[t];
                    y += j[t];
                }
                const power = x * x + y * y;
                for (let k = 0; k < 2 * group; k++) {
                    const arr = w & (1 << (2 * group - k - 1)) ? other : best;
                    if (power > arr[k]) arr[k] = power;
                }
            }
            for (let k = 0; k < 2 * group; k++) {
                const v = log
                    ? Math.log((best[k] + 1e-25) / (other[k] + 1e-25))
                    : Math.sqrt(best[k]) - Math.sqrt(other[k]);
                const i = pos + (k >> 1);
                soft[base * 58 + pos * 2 + k] += v / Math.min(group, 1 + i, 29 - i);
            }
        }
    }
    return soft;
}

function matches({ r, j }, index, tone) {
    const k = 4 * index,
        selected = k + gray[tone];
    const v = r[selected] ** 2 + j[selected] ** 2;
    if (!v) return false;
    for (let i = k; i < k + 4; i++) if (r[i] ** 2 + j[i] ** 2 > v) return false;
    return true;
}

function syncHits(z) {
    let count = 0;
    for (let g = 0; g < 4; g++) {
        for (let i = 0; i < 4; i++) if (matches(z, g * 33 + i, sync[g][i])) count++;
    }
    return count;
}

function readWord(z, group, log) {
    const soft = likelihood(z, group, log);
    const word = decodeWord(soft) || orderedDecode(soft);
    if (!word) return;
    const expected = tones(word);
    let count = 0;
    for (let i = 0; i < 87; i++) if (matches(z, position(i), expected[position(i)])) count++;
    if (count >= 41) return word;
}

export function decodePeak(ch, start, hz) {
    const center = correlate(ch, start, hz);
    const hits = syncHits(center);
    if (hits < 7) return;
    for (const group of [1, 2, 3]) {
        const word = readWord(center, group, false);
        if (word) return { start, hz, word };
    }
    // Nur bei zuverlaessigen Synchronisationstoenen lohnt die feinere
    // Suche mit 1024 moeglichen Kombinationen pro Symbolfenster.
    if (hits < 9) return;
    for (const dt of [0, -2, 2]) {
        for (const df of [0, -1.5, 1.5]) {
            const z = dt || df ? correlate(ch, start + dt, hz + df) : center;
            if (syncHits(z) < 11) continue;
            const word = readWord(z, 1, true) || readWord(z, 5, false);
            if (word) return { start: start + dt, hz: hz + df, word };
        }
    }
}
