// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { makeLowPassKernel } from '@jtarrio/signals/dsp/coefficients.js';
import { DigitalPassband } from './digital-passband.js';

// Erst nach dem Einschwingen des neuen Filters ueberblenden. Die Zeitachse
// zaehlt Samples, damit auch kurze und unregelmaessige Bloecke funktionieren.
export class FilterTransition {
    constructor(previous, rate, settle) {
        this.previous = previous;
        this.position = -settle;
        this.length = Math.ceil(rate * .006);
    }
    get remaining() { return this.length - this.position; }
    mix(left, right, oldLeft, oldRight) {
        const count = Math.min(this.remaining, left.length, oldLeft.length);
        for (let i = 0; i < count; i++) {
            const x = Math.max(0, ++this.position / this.length);
            const weight = x*x*(3-2*x);
            left[i] = oldLeft[i] + weight*(left[i]-oldLeft[i]);
            if (right) right[i] = oldRight[i] + weight*(right[i]-oldRight[i]);
        }
    }
}

// Nur beim Verstellen laufen zwei Filter kurz auf denselben Eingangsdaten.
// Mischer, Abtastratenwandler, Pegelregelung und Decoder laufen weiter.
export class ChannelFilter {
    constructor(Filter, rate, taps) {
        this.Filter = Filter;
        this.rate = rate;
        this.taps = taps;
    }
    set(cutoff) {
        this.target = cutoff;
        if (!this.filter) this.start();
    }
    start() {
        this.cutoff = this.target;
        // Unterhalb der Aufloesung des endlichen FIR-Kerns ist der
        // Butterworth-Filter auch bei wenigen Hertz noch trennscharf.
        if (2 * this.cutoff < this.rate / this.taps) {
            const passband = new DigitalPassband();
            passband.set(this.rate, 2 * this.cutoff);
            this.filter = {
                getDelay: () => 0,
                inPlace: (I, Q) => passband.process(I, Q)
            };
        } else {
            this.filter = new this.Filter(makeLowPassKernel(this.rate, this.cutoff, this.taps));
        }
    }
    inPlace(I, Q) {
        if (this.target !== this.cutoff && !this.transition) {
            const old = this.filter;
            this.start();
            this.transition = new FilterTransition(old, this.rate, this.filter.getDelay() + (this.taps-1)/2);
        }
        const fade = this.transition;
        if (!fade) return this.filter.inPlace(I, Q);
        const oldI = I.slice(0, fade.remaining), oldQ = Q?.slice(0, fade.remaining);
        fade.previous.inPlace(oldI, oldQ);
        this.filter.inPlace(I, Q);
        fade.mix(I, Q, oldI, oldQ);
        if (!fade.remaining) this.transition = null;
    }
}

// Die Traegerschaetzung bei AM darf nach einem Wechsel der Zwischenrate
// nicht bei Null beginnen. Den Startpegel aus dem ersten Signalblock gewinnen.
export class AmEnvelope {
    constructor(rate) {
        this.alpha = -Math.expm1(-2/rate);
        this.carrier = 0;
    }
    demodulate(I, Q, out) {
        let carrier = this.carrier;
        if (!carrier) {
            let power = 0;
            for (let i = 0; i < I.length; i++) power += I[i]*I[i]+Q[i]*Q[i];
            if (!power) return out.fill(0);
            carrier = Math.sqrt(power/I.length);
        }
        for (let i = 0; i < I.length; i++) {
            const amplitude = Math.sqrt(I[i]*I[i]+Q[i]*Q[i]);
            carrier += this.alpha*(amplitude-carrier);
            out[i] = amplitude/carrier-1;
        }
        this.carrier = carrier;
    }
}
