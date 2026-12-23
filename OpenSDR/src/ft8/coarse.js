import { FFT } from '@jtarrio/signals/dsp/fft.js';
import { decodeWord } from './codec.js';
import { costas, gray, rate as subrate, channelDelay, inputRate as rate } from './sync.js';

// Zusaetzliche Suche im unveraenderten Leistungsspektrum. Sie
// bleibt bei Phasenspruengen und schnellem Schwund wirksam.
// 6400 Hz ergeben genau 1024 Werte je FT8-Symbol. Die empfangenen
// USB-Daten sind bereits auf 3 kHz bandbegrenzt. 4 Schritte pro
// Symbol und 2 FFT-Bins pro Tonabstand arbeiten ohne UTC-Zwang.
const symbol = 1024,
    step = symbol / 4,
    fftSize = 2 * symbol;
export const powerStep = step;
const binHz = rate / fftSize,
    bins = Math.round(3000 / binHz) + 1;
const first = Math.ceil(100 / binHz),
    last = bins - 15;

const span = 78 * 4;
const window = Float32Array.from({ length: symbol }, (_, i) => {
    const edge = Math.min(i, symbol - 1 - i) / symbol;
    return edge >= 0.14 ? 1 : 0.5 - 0.5 * Math.cos((Math.PI * edge) / 0.14);
});

// Vergleich innerhalb desselben Symbols. In jeder Costas-Gruppe
// kommt jeder Ton genau einmal vor. Dauertraeger heben sich damit auf.
function syncScore(rows) {
    const score = new Float32Array(bins);
    for (const base of [0, 36, 72]) {
        for (let k = 0; k < 7; k++) {
            const row = rows[(base + k) * 4],
                offset = 2 * costas[k];
            for (let f = first; f <= last; f++) {
                const mean =
                    (row[f] + row[f + 2] + row[f + 4] + row[f + 6] + row[f + 8] + row[f + 10] + row[f + 12]) / 7;
                score[f] += row[f + offset] - mean;
            }
        }
    }
    return score;
}

// Die Frequenz des untersten Tons aus den 21 bekannten Symbolen
// schaetzen. Das Maximum des Sync-Kontrasts kann daneben liegen.
function toneFrequency(rows, bin) {
    const power = new Float64Array(5);
    for (const base of [0, 36, 72]) {
        for (let k = 0; k < 7; k++) {
            const row = rows[(base + k) * 4],
                center = bin + 2 * costas[k];
            for (let i = 0; i < 5; i++) {
                const f = center + i - 2;
                if (f >= first && f < bins) power[i] += 10 ** (row[f] / 10);
            }
        }
    }
    const i = 1 + power.subarray(1, 4).indexOf(Math.max(power[1], power[2], power[3]));
    const curvature = 2 * power[i] - power[i - 1] - power[i + 1];
    const frac = curvature > 0 ? (power[i + 1] - power[i - 1]) / (2 * curvature) : 0;
    return Math.round((bin + i - 2 + Math.min(0.5, Math.max(-0.5, frac))) * binHz);
}

function readCandidate(rows, f) {
    let hits = 0;
    for (const base of [0, 36, 72]) {
        for (let i = 0; i < 7; i++) {
            const row = rows[(base + i) * 4],
                peak = row[f + costas[i] * 2];
            if (
                peak >=
                Math.max(row[f], row[f + 2], row[f + 4], row[f + 6], row[f + 8], row[f + 10], row[f + 12], row[f + 14])
            )
                hits++;
        }
    }
    if (hits < 7) return;
    // Die Daten bestehen aus zwei Bloecken zu 29 Symbolen. Fuer jedes
    // der drei Bits die staerksten Alternativen fuer 0 und 1 vergleichen.
    const soft = new Float32Array(174),
        tones = new Float32Array(8);
    let pos = 0;
    for (const start of [7, 43]) {
        for (let j = start; j < start + 29; j++) {
            const row = rows[j * 4];
            for (let i = 0; i < 8; i++) tones[i] = row[f + gray[i] * 2];
            const [a, b, c, d, e, g, h, k] = tones;
            soft[pos++] = Math.max(a, b, c, d) - Math.max(e, g, h, k);
            soft[pos++] = Math.max(a, b, e, g) - Math.max(c, d, h, k);
            soft[pos++] = Math.max(a, c, e, h) - Math.max(b, d, g, k);
        }
    }
    return decodeWord(soft);
}

export class PowerScan {
    constructor() {
        this.fft = FFT.ofLength(fftSize);
        this.audio = new Float32Array(symbol);
        this.frame = new Float32Array(fftSize);
        this.rows = [];
        this.count = this.hops = 0;
    }
    push(samples, recent, emit) {
        this.audio.copyWithin(0, step);
        this.audio.set(samples, symbol - step);
        if (++this.count < 4) return;
        for (let i = 0; i < symbol; i++) this.frame[i] = this.audio[i] * window[i];
        const [real, imag] = this.fft.transform(this.frame);
        const row = this.rows.length > span + 1 ? this.rows.shift() : new Float32Array(bins);
        for (let i = first; i < bins; i++) row[i] = 10 * Math.log10(real[i] ** 2 + imag[i] ** 2 + 1e-24);
        this.rows.push(row);
        if (this.rows.length < span + 1) return;
        // Ein Folgeschritt genuegt, um ein lokales Zeitmaximum zu erkennen.
        const rows = this.rows.slice(-span - 1);
        const next = syncScore(rows);
        if (this.score) {
            const time = (this.hops * step) / rate;

            const peaks = [];
            for (let f = first; f <= last; f++) {
                const s = this.score[f];
                if (
                    s < 21 * 2.7 ||
                    s < this.score[f - 1] ||
                    s <= this.score[f + 1] ||
                    s < (this.before?.[f] ?? 0) ||
                    s <= next[f]
                )
                    continue;
                peaks.push(f);
            }
            peaks.sort((a, b) => this.score[b] - this.score[a]);
            for (const f of peaks.slice(0, 32)) {
                if (recent.some(e => Math.abs(e.hz - f * binHz) < 4 && Math.abs(e.start - time * subrate) < 100))
                    continue;
                // Bei guter Synchronisation auch den staerkeren Nachbarbin
                // pruefen. Eng benachbarte Stationen koennen das Maximum verschieben.
                let bin = f,
                    bits = readCandidate(this.rows, bin);
                if (!bits && this.score[f] > 21 * 3.1) {
                    bin = this.score[f - 1] > this.score[f + 1] ? f - 1 : f + 1;
                    if (bin >= first && bin <= last) bits = readCandidate(this.rows, bin);
                }
                if (!bits) continue;
                emit({ start: Math.round(time * subrate) + channelDelay, hz: toneFrequency(this.rows, bin), bits });
            }
            this.hops++;
        }
        this.before = this.score;
        this.score = next;
    }
}
