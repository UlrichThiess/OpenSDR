import { PowerScan, powerStep } from './coarse.js';
import { subtract, subtractTail } from './subtract.js';
import {
    ChannelBank,
    rate as subrate,
    channelDelay,
    inputRate as rate,
    filterSize,
    inputStep,
    frameSize,
    spacing
} from './sync.js';
import { decode } from './metrics.js';
import { Ft8Calls, unpackFt8 } from './message.js';

// Suchfenster alle 200 ms. Die letzten Nutzdaten liegen nach 72
// Symbolen vor. Jeweils etwas Platz fuer die Feinsuche lassen.
const interval = subrate / 5;
const earlyWindow = 2 * spacing + 16;
const fullWindow = frameSize + 12;

// Verzerrungen beim Abtasten erzeugen bei starken FT8-Stationen
// dekodierbare Spiegelbilder. Tiefpass mit fraktionaler Verzoegerung.
function makeKernel(sampleRate) {
    const radius = Math.ceil((12 * sampleRate) / rate);
    const cutoff = 3050 / sampleRate;
    return Array.from({ length: 257 }, (_, phase) =>
        Float32Array.from({ length: 2 * radius }, (_, i) => {
            const x = i - radius + 1 - phase / 256;
            const angle = (Math.PI * x) / radius;
            const weight = 0.42 + 0.5 * Math.cos(angle) + 0.08 * Math.cos(2 * angle);
            return weight * (x ? Math.sin(2 * Math.PI * cutoff * x) / (Math.PI * x) : 2 * cutoff);
        })
    );
}

export class Ft8Decoder {
    constructor(sampleRate) {
        if (!(sampleRate >= rate && sampleRate <= 768000)) throw new RangeError('FT8 sample rate');
        this.stride = sampleRate / rate;
        this.kernel = makeKernel(sampleRate);
        this.history = new Float32Array(this.kernel[0].length);
        this.bank = new ChannelBank();
        this.power = new PowerScan();
        this.audio = new Float32Array(filterSize);
        this.calls = new Ft8Calls();
        this.recent = [];
        this.used = filterSize - inputStep;
        this.changed = false;
        this.hops = this.phase = 0;
    }

    push(samples) {
        const results = [];
        const offset = this.history.length;
        const buffer = new Float32Array(samples.length + offset);
        buffer.set(this.history);
        buffer.set(samples, offset);
        this.history.set(buffer.subarray(samples.length));
        for (; this.phase < samples.length; this.phase += this.stride) {
            const begin = Math.floor(this.phase);
            const filter = this.kernel[Math.round((this.phase - begin) * 256)];
            let sum = 0;
            for (let k = 0; k < offset; k++) sum += buffer[begin + k] * filter[k];
            this.audio[this.used++] = sum;
            if (this.used < filterSize) continue;
            this.scan(results);
            this.audio.copyWithin(0, inputStep);
            this.used -= inputStep;
        }
        this.phase -= samples.length;
        return results;
    }

    scan(results) {
        this.bank.add(this.audio, this.hops++);
        if (this.hops % (powerStep / inputStep) === 0) {
            this.power.push(this.audio.subarray(-powerStep), this.recent, ({ start, hz, bits }) => {
                if (this.recent.some(e => Math.abs(e.hz - hz) < 2 && Math.abs(e.start - start) < interval)) return;
                this.emit(this.bank.forFrequency(hz), start, hz, bits, results);
            });
        }
        if (this.hops % interval || this.hops < 11 * subrate) return;
        this.recent = this.recent.filter(e => this.hops - e.start < 17 * subrate);
        for (const signal of this.recent) {
            if (signal.bits && this.hops - signal.start >= frameSize) {
                subtractTail(this.bank.channels, signal);
                signal.bits = null;
                this.changed = true;
            }
        }

        // Nach einem Abzug nur die betroffenen Teilbaender erneut
        // untersuchen. Der Rueckblick erfasst versetzte Stationen.
        for (let round = 0; round < 4; round++) {
            const peaks = [];
            const span = round ? 14 * interval : interval;
            for (const channel of this.bank.channels) {
                if (round > 0 && !channel.dirty) continue;
                if (round > 0) channel.dirty = false;
                const end = this.hops - fullWindow,
                    early = this.hops - earlyWindow;
                channel.find(end - span, end, 3, peaks);
                channel.find(early - span, early, 2, peaks);
            }
            peaks.sort((a, b) => b.score - a.score);
            for (const peak of peaks.slice(0, 32)) this.tryPeak(peak, results);
            if (!this.changed) break;
            this.changed = false;
        }
    }

    tryPeak({ channel, start, hz, groups, score }, results) {
        // Bei guter Synchronisation auch die benachbarten Zeitlagen
        // pruefen. Eine zweite Station kann das Maximum verschieben.
        for (const dt of score > 0.38 ? [0, -2, 2] : [0]) {
            const bits = decode(channel.symbols(start + dt, hz, groups), score);
            if (!bits) continue;
            this.emit(channel, start, hz, bits, results);
            return;
        }
    }

    emit(channel, start, hz, bits, results) {
        const text = unpackFt8(bits, this.calls);
        if (
            !text ||
            this.recent.some(
                e => e.text === text && Math.abs(e.hz - hz) < 14 && Math.abs(start - e.start) < 3 * subrate
            )
        )
            return;
        const { time, freq } = subtract(this.bank.channels, { channel, start, hz, bits }, this.hops);
        this.recent.push({
            start: time,
            hz: freq,
            text,
            channel,
            bits: time + frameSize > this.hops ? bits : null,
            stop: this.hops
        });
        results.push({ time: (time - channelDelay) / subrate, hz: Math.round(freq), text });
        this.changed = true;
    }
}
