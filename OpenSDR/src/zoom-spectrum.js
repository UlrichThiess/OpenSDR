// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { Spectrum } from '@jtarrio/signals/demod/spectrum.js';

// CIC-Tiefpass vierter Ordnung. Die Integratoren nur ueber jeweils D
// Samples summieren, damit sie auch nach Stunden nicht ueberlaufen.
// Aus den vier Teilsummen die Beitraege zu den naechsten vier Ausgaben
// berechnen (vier gefaltete Rechteckfenster mit Laenge D).
class Cic {
    constructor(step) {
        this.d = step;
        this.cube = step ** 3;
        this.norm = 1 / (this.cube * step);
        this.reset();
    }
    reset() {
        this.s1 = this.s2 = this.s3 = this.s4 = 0;
        this.a = this.b = this.c = 0;
    }
    emit(s1, s2, s3, s4) {
        const d = this.d, k = 2 * d;
        const t1 = s4 + d * (s3 + (d + 1) / 2 * (s2 + (d + 2) / 3 * s1));
        const t2 = s4 + k * (s3 + (k + 1) / 2 * (s2 + (k + 2) / 3 * s1));
        const first = s4, second = t1 - 4 * s4, third = t2 - 4 * t1 + 6 * s4;
        const value = (this.a + first) * this.norm;
        this.a = this.b + second;
        this.b = this.c + third;
        this.c = this.cube * s1 - first - second - third;
        return value;
    }
}

class Decimator {
    constructor(step, offset, rate) {
        this.step = step;
        this.real = new Cic(step);
        this.imag = new Cic(step);
        this.angle = -2 * Math.PI * offset / rate;
        this.cos = Math.cos(this.angle);
        this.sin = Math.sin(this.angle);
        this.reset();
    }
    reset() {
        this.index = 0;
        this.phase = 0;
        this.real.reset();
        this.imag.reset();
    }
    process(I, Q) {
        const { step, cos, sin, angle, real, imag } = this;
        const length = Math.floor((I.length + this.index) / step);
        if (!this.I || this.I.length < length) {
            this.I = new Float32Array(length + 1);
            this.Q = new Float32Array(length + 1);
        }
        let re = Math.cos(this.phase), im = Math.sin(this.phase);
        let x1 = real.s1, x2 = real.s2, x3 = real.s3, x4 = real.s4;
        let y1 = imag.s1, y2 = imag.s2, y3 = imag.s3, y4 = imag.s4;
        let pos = 0, out = 0;
        while (pos < I.length) {
            const end = Math.min(I.length, pos + step - this.index);
            this.index += end - pos;
            for (; pos < end; pos++) {
                if (angle) {
                    x1 += I[pos] * re - Q[pos] * im;
                    y1 += I[pos] * im + Q[pos] * re;
                    const next = re * cos - im * sin;
                    im = im * cos + re * sin;
                    re = next;
                } else {
                    x1 += I[pos]; y1 += Q[pos];
                }
                x2 += x1; x3 += x2; x4 += x3;
                y2 += y1; y3 += y2; y4 += y3;
            }
            if (this.index === step) {
                this.I[out] = real.emit(x1, x2, x3, x4);
                this.Q[out++] = imag.emit(y1, y2, y3, y4);
                x1 = x2 = x3 = x4 = y1 = y2 = y3 = y4 = this.index = 0;
            }
        }
        real.s1 = x1; real.s2 = x2; real.s3 = x3; real.s4 = x4;
        imag.s1 = y1; imag.s2 = y2; imag.s3 = y3; imag.s4 = y4;
        this.phase = (this.phase + angle * I.length) % (2 * Math.PI);
        return { I: this.I.subarray(0, length), Q: this.Q.subarray(0, length) };
    }
}

// Nur fuer die Anzeige mischen und dezimieren. Pegelmesser, Suchlauf und
// Demodulator erhalten weiter das volle Spektrum bzw. die originalen I/Q-Daten.
export class ZoomSpectrum {
    reset() { this.filter = null; this.count = 0; }
    receive(block, rate, size, span, offset) {
        // Mindestens sechsfache Ueberdeckung gegen Aliasbilder. Maximal
        // 250 ms Messzeit, damit die Tastung eines CW-Signals sichtbar bleibt.
        const step = Math.floor(rate / Math.max(6 * span, 4 * size));
        if (!(step >= 4) || Math.abs(offset) + span / 2 > rate / 2 + .01) return this.reset();
        if (!this.filter || step !== this.filter.step || offset !== this.offset || rate !== this.rate) {
            this.filter = new Decimator(step, offset, rate);
            this.offset = offset; this.rate = rate;
            this.count = 0;
        }
        const center = block.frequency + offset;
        if (center !== this.center || block.data?.iqOffset !== this.iqOffset || block.data?.rspGapOffsets?.length) {
            this.filter.reset(); this.count = 0;
            this.center = center; this.iqOffset = block.data?.iqOffset;
        }
        if (!this.fft) this.fft = new Spectrum(size);
        if (this.fft.size !== size) this.fft.size = size;
        const samples = this.filter.process(block.I, block.Q);
        if (!samples.I.length) return;
        this.count += samples.I.length;
        this.fft.receiveSamples(samples);
    }
    get pending() { return !!this.filter && this.count < this.fft.size + 4; }
    frame() {
        if (!this.filter || this.pending) return null;
        const size = this.fft.size, n = size / 4;
        if (this.full?.length !== size) {
            this.full = new Float32Array(size);
            this.values = new Float32Array(n);
        }
        this.fft.getSpectrum(this.full);
        // Nur den mittleren, aliasarmen Teil in FFT-Reihenfolge weitergeben.
        this.values.set(this.full.subarray(0, n / 2));
        this.values.set(this.full.subarray(size - n / 2), n / 2);
        const rate = this.rate / this.filter.step / 4;
        const low = Math.max(-.5, -.5 + (this.iqOffset || 0)) * this.rate - this.offset;
        const high = Math.min(.5, .5 + (this.iqOffset || 0)) * this.rate - this.offset;
        if (low > -rate / 2 || high < rate / 2) {
            for (let i = 0; i < n; i++) {
                const hz = (i < n / 2 ? i : i - n) * rate / n;
                if (hz < low || hz >= high) this.values[i] = -Infinity;
            }
        }
        return { values: this.values, center: this.center, rate };
    }
}
