import { FFT } from '@jtarrio/signals/dsp/fft.js';
import { FtInput } from '../ft8/input.js';
import { Ft8Calls, unpackFt8, messageFields } from '../ft8/message.js';
import { sync, rate, symbol, mask, size, decodePeak, unpackWord } from './symbols.js';
import { subtract } from './subtract.js';

const inputRate = 8000,
    step = inputRate / rate,
    filterSize = 256;
const delay = filterSize / (2 * step) - 1;
const hop = 6,
    interval = 48,
    block = 4 * symbol,
    length = 256;
const tau = Math.PI * 2;
const kernel = Float32Array.from({ length: filterSize }, (_, i) => {
    const u = i - filterSize / 2,
        a = (tau * u) / filterSize;
    const low = 155 / inputRate;
    return (
        (u ? Math.sin(tau * u * low) / (Math.PI * u) : 2 * low) * (0.42 + 0.5 * Math.cos(a) + 0.08 * Math.cos(2 * a))
    );
});
const refs = sync.map(row => {
    const r = new Float32Array(block),
        j = new Float32Array(block);
    for (let i = 0; i < block; i++) {
        const a = (tau * row[Math.floor(i / symbol)] * (i % symbol)) / symbol;
        r[i] = Math.cos(a);
        j[i] = -Math.sin(a);
    }
    return { r, j };
});
const fft = FFT.ofLength(length),
    x = new Float32Array(length),
    y = new Float32Array(length);

// Alle vier unterschiedlichen Costas-Muster einzeln korrelieren.
// Phasenspruenge zwischen den Bloecken beeintraechtigen die Summe nicht.
function scores(ch, start, row, from = 0, to = 4) {
    row.fill(0);
    for (let g = from; g < to; g++) {
        let power = 0;
        const ref = refs[g],
            offset = start + g * 33 * symbol;
        for (let i = 0; i < block; i++) {
            const k = (offset + i) & mask,
                a = ch.r[k],
                b = ch.j[k];
            power += a * a + b * b;
            x[i] = a * ref.r[i] - b * ref.j[i];
            y[i] = a * ref.j[i] + b * ref.r[i];
        }
        if (power < 1e-24) continue;
        const [r, j] = fft.transform(x, y);
        const scale = (length * length) / (block * power);
        for (let f = 0; f < row.length; f++) {
            const bin = (f - 49 + length) % length;
            row[f] += (r[bin] ** 2 + j[bin] ** 2) * scale;
        }
    }
}

const rows = Array.from({ length: 3 }, () => new Float32Array(66));
// Eine einzelne kurze FT4-Gruppe reagiert auch auf Dauertraeger.
// Zwei aufeinanderfolgende Gruppen muessen bei derselben Frequenz passen.
function measureSync(channels, end) {
    const [a, b] = rows;
    let best = 0, hz;
    const last = end - block - 33 * symbol;
    for (let start = last - interval + hop; start <= last; start += hop) {
        if (start < 0) continue;
        for (const ch of channels) {
            scores(ch, start, a, 0, 1);
            let scanned = false;
            for (let f = 1; f <= 64; f++) {
                if (a[f] < 0.22) continue;
                if (!scanned) {
                    scores(ch, start, b, 1, 2);
                    scanned = true;
                }
                if (b[f] < 0.22 || a[f] * b[f] <= best) continue;
                const candidate = ch.center + (f - 49) * rate / length;
                if (candidate < 75 || candidate > 2950) continue;
                hz = candidate;
                best = a[f] * b[f];
            }
        }
    }
    if (best >= 0.45 ** 2) return { percent: Math.min(100, Math.round(100 * Math.sqrt(best))), hz: Math.round(hz) };
}

const interpolate = (left, mid, right) => (right - left) / (2 * (2 * mid - left - right)) || 0;
function search(ch, begin, end, peaks) {
    scores(ch, begin - hop, rows[0]);
    scores(ch, begin, rows[1]);
    for (let start = begin; start < end; start += hop) {
        const [prev, row, next] = rows;
        scores(ch, start + hop, next);
        for (let f = 1; f <= 64; f++) {
            const score = row[f];
            if (score < 0.27 || score < prev[f] || score <= next[f] || score < row[f - 1] || score <= row[f + 1])
                continue;
            const hz = ch.center + ((f - 49 + interpolate(row[f - 1], score, row[f + 1])) * rate) / length;
            if (hz < 75 || hz > 2950) continue;
            const dt = hop * interpolate(prev[f], score, next[f]);
            peaks.push({ ch, start: start + Math.round(dt), hz, score });
        }
        rows.push(rows.shift());
    }
}

export class Ft4Decoder {
    constructor(sampleRate, onSync) {
        this.onSync = onSync;
        this.input = new FtInput(sampleRate, inputRate, filterSize, step, 'FT4');
        this.fft = FFT.ofLength(64);
        this.frame = new Float32Array(64);
        this.channels = Array.from({ length: 24 }, (_, i) => ({
            center: 125 * (i + 1),
            r: new Float32Array(mask + 1),
            j: new Float32Array(mask + 1)
        }));
        this.calls = new Ft8Calls();
        this.recent = [];
        this.now = 0;
    }
    push(samples) {
        return this.input.push(samples, (audio, results) => this.add(audio, results));
    }
    add(audio, results) {
        // 8 kHz in 24 ueberlappende komplexe Teilbaender zerlegen.
        const frame = this.frame;
        frame.fill(0);
        const offset = ((this.now + 1) * step - filterSize) & 63;
        for (let i = 0; i < filterSize; i++) frame[(i + offset) & 63] += audio[i] * kernel[i];
        const [r, j] = this.fft.transform(frame);
        for (let k = 0; k < this.channels.length; k++) {
            this.channels[k].r[this.now & mask] = r[k + 1];
            this.channels[k].j[this.now & mask] = j[k + 1];
        }
        this.now++;
        if (this.now % interval) return;
        if (this.onSync) {
            const match = measureSync(this.channels, this.now);
            if (match) this.onSync(match);
        }
        if (this.now < size - 3 * symbol) return;
        this.recent = this.recent.filter(e => this.now - e.start < 7 * rate);
        const end = this.now - size - hop;
        for (let round = 0; round < 4; round++) {
            const peaks = [];
            for (const ch of this.channels) {
                if (round && !ch.dirty) continue;
                ch.dirty = false;
                search(ch, end - (round ? 5 : 1) * interval, end, peaks);
            }
            const before = results.length;
            peaks.sort((a, b) => b.score - a.score);
            for (const p of peaks.slice(0, 64)) this.tryPeak(p, results);
            if (results.length === before) break;
        }
    }
    tryPeak({ ch, start, hz }, results) {
        if (this.recent.some(e => Math.abs(e.hz - hz) < 3 && Math.abs(e.start - start) < 9)) return;
        const result = decodePeak(ch, start, hz);
        if (!result) return;
        const bits = unpackWord(result.word);
        const text = unpackFt8(bits, this.calls);
        if (
            !text ||
            this.recent.some(e => e.text === text && Math.abs(e.hz - hz) < 20 && Math.abs(e.start - start) < 2 * rate)
        )
            return;
        const signal = subtract(ch, result.start, result.hz, result.word);
        this.recent.push({ ...signal, text });
        results.push({
            time: (signal.start - delay - symbol) / rate,
            hz: Math.round(signal.hz),
            text,
            ...messageFields(text, bits)
        });
    }
}
