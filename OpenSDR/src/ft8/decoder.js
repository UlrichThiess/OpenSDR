import { FFT } from '@jtarrio/signals/dsp/fft.js';
import { correctFt8 } from './codec.js';
import { Ft8Calls, unpackFt8 } from './message.js';

// 6400 Hz ergeben genau 1024 Werte je FT8-Symbol. Die empfangenen
// USB-Daten sind bereits auf 3 kHz bandbegrenzt. 4 Schritte pro
// Symbol und 2 FFT-Bins pro Tonabstand arbeiten ohne UTC-Zwang.
const rate = 6400, symbol = 1024, step = symbol / 4, fftSize = 2 * symbol;
const binHz = rate / fftSize, bins = Math.round(3000 / binHz) + 1;
const first = Math.ceil(100 / binHz), last = bins - 15;
const costas = [3,1,4,0,6,5,2], gray = [0,1,3,2,5,6,4,7];
const span = 78 * 4;
const window = Float32Array.from({ length:symbol }, (_,i) => {
    const edge = Math.min(i,symbol-1-i) / symbol;
    return edge >= .14 ? 1 : .5 - .5*Math.cos(Math.PI*edge/.14);
});

// Vergleich innerhalb desselben Symbols. In jeder Costas-Gruppe
// kommt jeder Ton genau einmal vor. Dauertraeger heben sich damit auf.
function syncScore(rows) {
    const score = new Float32Array(bins);
    for (const base of [0,36,72]) {
        for (let k = 0; k < 7; k++) {
            const row = rows[(base+k)*4], offset = 2*costas[k];
            for (let f = first; f <= last; f++) {
                const mean = (row[f]+row[f+2]+row[f+4]+row[f+6]+row[f+8]+row[f+10]+row[f+12])/7;
                score[f] += row[f+offset] - mean;
            }
        }
    }
    return score;
}

// Die Frequenz des untersten Tons aus den 21 bekannten Symbolen
// schaetzen. Das Maximum des Sync-Kontrasts kann daneben liegen.
function toneFrequency(rows,bin) {
    const power = new Float64Array(5);
    for (const base of [0,36,72]) {
        for (let k = 0; k < 7; k++) {
            const row = rows[(base+k)*4], center = bin+2*costas[k];
            for (let i = 0; i < 5; i++) {
                const f = center+i-2;
                if (f >= first && f < bins) power[i] += 10**(row[f]/10);
            }
        }
    }
    const i = 1 + power.subarray(1,4).indexOf(Math.max(power[1],power[2],power[3]));
    const curvature = 2*power[i]-power[i-1]-power[i+1];
    const frac = curvature > 0 ? (power[i+1]-power[i-1])/(2*curvature) : 0;
    return Math.round((bin+i-2+Math.min(.5,Math.max(-.5,frac)))*binHz);
}

function readCandidate(rows,f) {
    // Die Daten bestehen aus zwei Bloecken zu 29 Symbolen. Fuer jedes
    // der drei Bits die staerksten Alternativen fuer 0 und 1 vergleichen.
    const soft = new Float32Array(174), tones = new Float32Array(8);
    let pos = 0;
    for (const start of [7,43]) {
        for (let j = start; j < start+29; j++) {
            const row = rows[j*4];
            for (let i = 0; i < 8; i++) tones[i] = row[f+gray[i]*2];
            const [a,b,c,d,e,g,h,k] = tones;
            soft[pos++] = Math.max(a,b,c,d) - Math.max(e,g,h,k);
            soft[pos++] = Math.max(a,b,e,g) - Math.max(c,d,h,k);
            soft[pos++] = Math.max(a,c,e,h) - Math.max(b,d,g,k);
        }
    }
    return correctFt8(soft);
}

// Verzerrungen beim Abtasten erzeugen bei starken FT8-Stationen
// dekodierbare Spiegelbilder. Tiefpass mit fraktionaler Verzoegerung.
function makeKernel(sampleRate) {
    const radius = Math.ceil(12 * sampleRate / rate);
    const cutoff = 3050 / sampleRate;
    return Array.from({length:257}, (_,phase) =>
        Float32Array.from({ length:2*radius }, (_,i) => {
            const x = i - radius + 1 - phase/256;
            const angle = Math.PI*x/radius;
            const weight = .42 + .5*Math.cos(angle) + .08*Math.cos(2*angle);
            return weight * (x ? Math.sin(2*Math.PI*cutoff*x)/(Math.PI*x) : 2*cutoff);
        }));
}

export class Ft8Decoder {
    constructor(sampleRate) {
        if (!(sampleRate >= rate && sampleRate <= 384000)) throw new RangeError('FT8 sample rate');
        this.stride = sampleRate / rate;
        this.kernel = makeKernel(sampleRate);
        this.history = new Float32Array(this.kernel[0].length);
        this.fft = FFT.ofLength(fftSize);
        this.audio = new Float32Array(symbol);
        this.frame = new Float32Array(fftSize);
        this.rows = [];
        this.calls = new Ft8Calls();
        this.recent = [];
        this.used = this.hops = this.phase = 0;
    }

    push(samples) {
        const results = [];
        const offset = this.history.length;
        const buffer = new Float32Array(samples.length + offset);
        buffer.set(this.history);
        buffer.set(samples,offset);
        this.history.set(buffer.subarray(samples.length));
        for (; this.phase < samples.length; this.phase += this.stride) {
            const begin = Math.floor(this.phase);
            const filter = this.kernel[Math.round((this.phase-begin)*256)];
            let sum = 0;
            for (let k = 0; k < offset; k++) sum += buffer[begin+k]*filter[k];
            this.audio[this.used++] = sum;
            if (this.used < symbol) continue;
            this.scan(results);
            this.audio.copyWithin(0,step);
            this.used -= step;
        }
        this.phase -= samples.length;
        return results;
    }

    scan(results) {
        for (let i = 0; i < symbol; i++) this.frame[i] = this.audio[i]*window[i];
        const [real,imag] = this.fft.transform(this.frame);
        const row = this.rows.length > span+1 ? this.rows.shift() : new Float32Array(bins);
        for (let i = first; i < bins; i++) row[i] = 10*Math.log10(real[i]**2 + imag[i]**2 + 1e-24);
        this.rows.push(row);
        if (this.rows.length < span+1) return;
        // Ein Folgeschritt genuegt, um ein lokales Zeitmaximum zu erkennen.
        const rows = this.rows.slice(-span-1);
        const next = syncScore(rows);
        if (this.score) {
            const time = this.hops * step / rate;
            this.recent = this.recent.filter(entry => time - entry.time < 1);
            const peaks = [];
            for (let f = first; f <= last; f++) {
                const s = this.score[f];
                if (s < 21*2.7 || s < this.score[f-1] || s <= this.score[f+1]
                    || s < (this.before?.[f] ?? 0) || s <= next[f]) continue;
                peaks.push(f);
            }
            peaks.sort((a,b) => this.score[b]-this.score[a]);
            for (const f of peaks.slice(0,32)) {
                if (this.recent.some(entry => Math.abs(entry.bin-f) <= 1)) continue;
                // Bei guter Synchronisation auch den staerkeren Nachbarbin
                // pruefen. Eng benachbarte Stationen koennen das Maximum verschieben.
                let bin = f, bits = readCandidate(this.rows,bin);
                if (!bits && this.score[f] > 21*3.1) {
                    bin = this.score[f-1] > this.score[f+1] ? f-1 : f+1;
                    if (bin >= first && bin <= last) bits = readCandidate(this.rows,bin);
                }
                if (!bits) continue;
                const text = unpackFt8(bits,this.calls);
                if (!text || this.recent.some(entry => entry.text === text && Math.abs(entry.bin-bin) < 5)) continue;
                this.recent.push({ time, bin, text });
                results.push({ time, hz: toneFrequency(this.rows,bin), text });
            }
            this.hops++;
        }
        this.before = this.score;
        this.score = next;
    }
}
