import { FFT } from '@jtarrio/signals/dsp/fft.js';

export const costas = [3, 1, 4, 0, 6, 5, 2],
    gray = [0, 1, 3, 2, 5, 6, 4, 7];
export const rate = 200,
    symbol = 32,
    block = 7 * symbol,
    spacing = 36 * symbol;
// Zeiteinheit im Teilband: 5 ms, 32 Werte pro Symbol. Die Suche
// prueft alle 20 ms, danach werden Zeit und Frequenz interpoliert.
export const frameSize = 79 * symbol;
export const inputRate = 6400,
    inputStep = inputRate / rate,
    filterSize = 768;
export const channelDelay = filterSize / (2 * inputStep) - 1;
// Suchfenster alle 200 ms. Die letzten Nutzdaten liegen nach 72
// Symbolen vor. Jeweils etwas Platz fuer die Feinsuche lassen.
export const interval = rate / 5;
export const earlyWindow = 2 * spacing + 16;
export const fullWindow = frameSize + 12;

export const hop = 4;
const circle = 2 * Math.PI;
export const mask = 4095; // Ringspeicher fuer 20,48 s
const length = 256;
const width = rate / length;
const table = Array.from({ length: 8 }, (_, tone) => {
    const re = new Float32Array(symbol),
        im = new Float32Array(symbol);
    for (let i = 0; i < symbol; i++) {
        const angle = (circle * i * tone) / symbol;
        const w = Math.min(1, Math.min(i, symbol - i) / 3);
        re[i] = Math.cos(angle) * w;
        im[i] = -Math.sin(angle) * w;
    }
    return { re, im };
});

const syncRe = new Float32Array(block),
    syncIm = new Float32Array(block);
for (let i = 0; i < 7; i++) {
    syncRe.set(table[costas[i]].re, i * symbol);
    syncIm.set(table[costas[i]].im, i * symbol);
}

// Quadratische Norm der geglaetteten Referenz fuer die Anzeige.
// Die Suchschwellen des Decoders bleiben davon unabhaengig.
const referencePower = syncRe.reduce((p, x, i) => p + x*x + syncIm[i]**2, 0);
const fft = FFT.ofLength(length);
const x = new Float32Array(length),
    y = new Float32Array(length);
class Channel {
    constructor(center) {
        this.center = center;
        this.re = new Float32Array(mask + 1);
        this.im = new Float32Array(mask + 1);
        this.cache = new Array((mask + 1) / hop);
        this.keys = new Float64Array(this.cache.length).fill(NaN);
    }

    invalidate() {
        this.keys.fill(NaN);
        this.powerKeys?.fill(NaN);
        if (this.tried) this.tried.length = 0;
        this.dirty = true;
    }

    // Den bekannten Tonverlauf einer Costas-Gruppe herausdrehen.
    // Ein passendes Signal addiert sich in der FFT phasenrichtig.
    // Die drei Gruppen koennen dieselben Zwischenergebnisse nutzen.
    sync(start) {
        const index = (start & mask) / hop;
        if (this.keys[index] === start) return this.cache[index];
        this.keys[index] = start;
        const score = (this.cache[index] ??= new Float32Array(66));
        let energy = 0;
        for (let i = 0; i < block; i++) {
            const n = (start + i) & mask;
            const a = this.re[n],
                b = this.im[n];
            x[i] = a * syncRe[i] - b * syncIm[i];
            y[i] = a * syncIm[i] + b * syncRe[i];
            energy += a * a + b * b;
        }
        if (energy > 1e-25) {
            const [r, j] = fft.transform(x, y);
            const scale = (length * length) / (block * energy);
            for (let f = 0; f < 66; f++) {
                const b = (f - 61 + length) % length;
                score[f] = (r[b] * r[b] + j[b] * j[b]) * scale;
            }
        } else score.fill(0);
        return score;
    }

    // 64 Suchbins decken 50 Hz ab. Ein Randbin auf jeder Seite
    // erlaubt die Interpolation auch an den Teilbandgrenzen.
    find(from, to, groups, peaks) {
        const scores = [];
        for (let start = from - hop; start <= to; start += hop) {
            const a = this.sync(start),
                b = this.sync(start + spacing),
                c = groups === 3 ? this.sync(start + 2 * spacing) : null;
            const row = new Float32Array(66);
            for (let f = 0; f < 66; f++) row[f] = a[f] + b[f] + (c ? c[f] : 0);
            scores.push(row);
        }
        for (let i = 1; i < scores.length - 1; i++) {
            const row = scores[i];
            for (let f = 1; f <= 64; f++) {
                const s = row[f];
                if (
                    s < (groups === 3 ? 0.2 : 0.155) ||
                    s < row[f - 1] ||
                    s <= row[f + 1] ||
                    s < scores[i - 1][f] ||
                    s <= scores[i + 1][f]
                )
                    continue;
                const d = (row[f + 1] - row[f - 1]) / (2 * (2 * s - row[f + 1] - row[f - 1]));
                const hz = this.center + (f - 61 + d) * width;
                if (hz < 99 || hz > 2957) continue;
                const dt = (scores[i + 1][f] - scores[i - 1][f]) / (2 * (2 * s - scores[i + 1][f] - scores[i - 1][f]));
                peaks.push({ groups, channel: this, start: from + (i - 1) * hop + Math.round(dt * hop), hz, score: s });
            }
        }
    }

    // Komplexe Tonamplituden in der Reihenfolge der Datenwerte.
    // Vor dem letzten Sync-Block keine kuenftigen Ringdaten lesen.
    symbols(start, hz, groups) {
        const r = new Float32Array(79 * 8),
            j = new Float32Array(79 * 8);
        const delta = (-circle * (hz - this.center)) / rate,
            cr = Math.cos(delta),
            ci = Math.sin(delta);
        let cos = 1,
            sin = 0;
        const a = new Float32Array(symbol),
            b = new Float32Array(symbol);
        for (let k = 0; k < (groups === 3 ? 79 : 72); k++) {
            for (let i = 0; i < symbol; i++) {
                const pos = (start + k * symbol + i) & mask;
                const x = this.re[pos],
                    y = this.im[pos];
                a[i] = x * cos - y * sin;
                b[i] = x * sin + y * cos;
                const t = cos * cr - sin * ci;
                sin = cos * ci + sin * cr;
                cos = t;
            }
            for (let m = 0; m < 8; m++) {
                const { re, im } = table[gray[m]];
                let u = 0,
                    v = 0;
                for (let i = 0; i < symbol; i++) {
                    u += a[i] * re[i] - b[i] * im[i];
                    v += a[i] * im[i] + b[i] * re[i];
                }
                r[k * 8 + m] = u;
                j[k * 8 + m] = v;
            }
        }
        return { r, j };
    }
}

// 6400-Hz-Eingang in ueberlappende komplexe Teilbaender zerlegen.
const kernel = Float32Array.from({ length: filterSize }, (_, i) => {
    const u = i - filterSize / 2;
    const a = (circle * u) / filterSize;
    return (
        (u ? Math.sin((Math.PI * u) / 55) / (Math.PI * u) : 1 / 55) *
        (0.42 + 0.5 * Math.cos(a) + 0.08 * Math.cos(2 * a))
    );
});
export class ChannelBank {
    constructor() {
        this.fft = FFT.ofLength(128);
        this.frame = new Float32Array(128);
        this.channels = Array.from({ length: 59 }, (_, i) => new Channel(100 + 50 * i));
    }
    // Bereits nach sieben Toenen ist eine erste Messung moeglich.
    // Die spaetere Nachrichtensuche nutzt denselben Korrelationscache.
    measureSync(end, span) {
        let best = 0, hz;
        for (let start = end - block - span + hop; start <= end - block; start += hop) {
            if (start < 0) continue;
            for (const channel of this.channels) {
                const scores = channel.sync(start);
                for (let i = 1; i <= 64; i++) {
                    if (scores[i] <= best) continue;
                    const f = channel.center + (i - 61) * width;
                    if (f < 99 || f > 2957) continue;
                    best = scores[i];
                    hz = f;
                }
            }
        }
        const match = best * block / referencePower;
        // Niedrige Zufallstreffer in belegten Kanaelen nicht anzeigen.
        if (match >= 0.23) return { percent: Math.min(100, Math.round(100 * match)), hz: Math.round(hz) };
    }

    forFrequency(hz) {
        // Mitte der acht Toene liegt 21,875 Hz ueber dem Grundton.
        const bin = Math.round((hz + 22) / 50) - 2;
        return this.channels[Math.max(0, Math.min(this.channels.length - 1, bin))];
    }

    add(buffer, count, mirror) {
        const input = this.frame;
        input.fill(0);
        const offset = ((count + 1) * inputStep - filterSize) & 127;
        for (let i = 0; i < filterSize; i++) input[(i + offset) & 127] += kernel[i] * buffer[i];
        const [r, j] = this.fft.transform(input);
        for (let k = 0; k < this.channels.length; k++) {
            const ch = this.channels[k];
            ch.re[count & mask] = r[k + 2];
            ch.im[count & mask] = j[k + 2];
            // Beide Suchen erhalten die gleichen Messwerte, danach
            // entfernen sie bestaetigte Signale mit eigener Zeitaufloesung.
            if (mirror) {
                mirror.channels[k].re[count & mask] = r[k + 2];
                mirror.channels[k].im[count & mask] = j[k + 2];
            }
        }
    }
}
