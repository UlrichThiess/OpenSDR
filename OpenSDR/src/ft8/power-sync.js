import { FFT } from '@jtarrio/signals/dsp/fft.js';
import { costas, mask, spacing, symbol, hop, rate } from './sync.js';

const fft = FFT.ofLength(64),
    re = new Float32Array(64),
    im = new Float32Array(64);
const win = Float32Array.from({ length: 32 }, (_, i) => Math.min(1, i / 2, (32 - i) / 2));
const binHz = rate / 64;

// Bei Phasenspruengen verliert die kohaerente Suche ihr Maximum.
// Daher zusaetzlich die Leistung pro Symbol betrachten. Die 64er FFT
// liefert zwei Bins je Tonabstand. Die acht Toene teilen sich 32 Bins
// fuer alle Suchfrequenzen einschliesslich beider Randwerte.
function power(ch, start) {
    const id = (start & mask) / hop;
    if (ch.powerKeys[id] === start) return ch.levels[id];
    ch.powerKeys[id] = start;
    const row = (ch.levels[id] ??= new Float32Array(32));
    for (let i = 0; i < 32; i++) {
        const k = (start + i) & mask;
        re[i] = ch.re[k] * win[i];
        im[i] = ch.im[k] * win[i];
    }
    const [a, b] = fft.transform(re, im);
    for (let i = 0; i < 32; i++) {
        const j = (i + 48) & 63;
        row[i] = a[j] * a[j] + b[j] * b[j];
    }
    return row;
}

// Normierung pro Symbol, damit ein einzelner lauter Impuls nicht
// die gemeinsame Bewertung aller Costas-Folgen dominiert.
function score(ch, start, groups, s) {
    s.fill(0);
    for (let g = 0; g < groups; g++) {
        for (let i = 0; i < 7; i++) {
            const a = power(ch, start + spacing * g + i * symbol),
                q = costas[i] * 2;
            for (let f = 0; f < 18; f++) {
                const den = a[f] + a[f + 2] + a[f + 4] + a[f + 6] + a[f + 8] + a[f + 10] + a[f + 12] + a[f + 14];
                s[f] += a[f + q] / (den + 1e-30);
            }
        }
    }
}
const rows = [];
export function searchPower(ch, from, to, groups, peaks) {
    if (!ch.powerKeys) {
        ch.powerKeys = new Float64Array((mask + 1) / hop).fill(NaN);
        ch.levels = [];
    }
    const n = (to - from) / hop;
    const low = groups === 3 ? 5.25 : 4.15;
    for (let i = 0; i < n + 2; i++) score(ch, from + hop * (i - 1), groups, (rows[i] ??= new Float32Array(18)));
    for (let i = 1; i <= n; i++)
        for (let f = 1; f <= 16; f++) {
            const row = rows[i],
                s = row[f],
                prev = row[f - 1],
                next = row[f + 1],
                before = rows[i - 1][f],
                after = rows[i + 1][f];
            if (s < low || s < prev || s <= next || s < before || s <= after) continue;
            const dt = (after - before) / (2 * (2 * s - before - after));
            const df = (next - prev) / (2 * (2 * s - next - prev));
            const hz = ch.center + (f - 16 + df) * binHz;
            if (hz < 99 || hz > 2957) continue;
            peaks.push({
                channel: ch,
                hz,
                start: from + hop * (i - 1) + Math.round(hop * dt),
                score: s / (7 * groups),
                groups,
                powerOnly: true
            });
        }
}
