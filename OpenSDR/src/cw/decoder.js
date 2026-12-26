import { CwTracker } from './tracker.js';
import { MorseTiming } from './timing.js';

// Schmalbandige Pegelmessung auf ueberlappenden Hann-Fenstern. Im AM-Betrieb
// nur die beiden Kennungstoene nach ICAO Annex 10, Vol. I, 3.4.5 untersuchen.
export class CwDecoder {
    constructor(rate, { ndb = false, tone = 600, bandwidth = 500, searchRadius = 350, onText, onWord }) {
        this.ndb = ndb;
        this.timing = new MorseTiming(ndb,onText);
        this.timing.onWord = onWord;
        this.divisor = Math.max(1, Math.floor(rate/8000));
        const reduced = rate/this.divisor;
        this.hop = Math.round(reduced * (ndb ? .010 : .005));
        this.ms = this.hop*1000/reduced;
        this.buffer = new Float32Array(this.hop*4);
        this.frame = new Float32Array(this.buffer.length);
        this.window = Float32Array.from(this.buffer,(_,i) => 1-Math.cos(2*Math.PI*i/this.buffer.length));
        this.step = reduced/this.buffer.length;
        this.bins = [];
        const add = (center, width) => {
            const count = Math.ceil(width/this.step)+1;
            for (let i=-count;i<=count;i++) {
                const hz = center+i*this.step;
                this.bins.push({ hz, center, width, coeff:2*Math.cos(2*Math.PI*hz/reduced), power:0 });
            }
        };
        if (ndb) { add(400,25); add(1020,50); }
        else {
            // Der reale Durchlass des Empfangsfilters endet nicht abrupt an
            // der Nennbreite. Auch daneben noch hoerbare CW-Toene erfassen.
            add(tone, Math.min(searchRadius, tone-100, Math.max(150,bandwidth/2)));
            this.tracker = new CwTracker(reduced,this.hop,this.timing,bandwidth);
        }
        this.now = this.sum = this.count = this.used = this.peak = this.lastTone = 0;
        this.start = null;
        this.frequency = null;
    }

    get wpm() { return this.quality ? Math.round(1200/this.timing.dot) : null; }
    get quality() { return Math.round(this.timing.quality); }

    push(samples) {
        for (let i=0;i<samples.length;i++) {
            this.sum += samples[i];
            if (++this.count < this.divisor) continue;
            this.buffer[this.used++] = this.sum/this.divisor;
            this.sum = this.count = 0;
            if (this.used < this.buffer.length) continue;
            this.now += this.ms;
            this.measure();
            this.buffer.copyWithin(0,this.hop);
            this.used -= this.hop;
        }
    }

    measure() {
        const {buffer,frame,window,bins} = this;
        const n = buffer.length;
        let mean = 0, energy = 0;
        for (let i=0;i<n;i++) mean += buffer[i];
        mean /= n;
        for (let i=0;i<n;i++) {
            const sample = buffer[i]-mean;
            frame[i] = sample*window[i];
            energy += sample*frame[i];
        }
        let best = 0;
        if (energy > 1e-13*n) {
            // Goertzel statt FFT. Die Koeffizienten entstehen nur beim Abstimmen.
            for (let j=0;j<bins.length;j++) {
                const bin = bins[j], k = bin.coeff;
                let a = 0, b = 0;
                for (let i=0;i<n;i++) {
                    const value = frame[i]+k*a-b;
                    b = a;
                    a = value;
                }
                bin.power = a*a + b*b - k*a*b;
                if (bin.power > bins[best].power) best = j;
            }
        }
        const bin = bins[best];
        const power = energy > 1e-13*n ? bin.power : 0;
        // Interpolation zwischen den Nachbarfrequenzen. Die aeusseren
        // Stuetzstellen verhindern, dass ein Nachbarton als Kennung gilt.
        const left = Math.sqrt(bins[best-1]?.power || 0);
        const right = Math.sqrt(bins[best+1]?.power || 0);
        const middle = Math.sqrt(power);
        const hz = bin.hz + this.step*2*(right-left)/(left+right+2*middle || 1);
        const fraction = Math.min(1,2*power/(n*energy || 1));
        const inside = Math.abs(hz-bin.center) <= bin.width+2;
        const amplitude = inside ? middle/n : 0;
        if (this.tracker) {
            this.tracker.push(buffer,this.now,hz,amplitude,fraction,Math.sqrt(energy/(2*n)));
            this.frequency = this.tracker.frequency;
            return;
        }
        // Schmitt-Trigger mit langsam abfallendem Spitzenwert. Ein einzelnes
        // schwaches Fenster soll eine Tastung nicht zerschneiden.
        // Ein Pegelsprung beim Einsetzen des Senders beendet einen
        // scheinbaren Ton aus dem vorangegangenen Schmalbandrauschen.
        if (amplitude > 3*this.peak) {
            this.start = null;
            if (!this.timing.quality && this.timing.history.length) this.timing.reset();
        }
        this.peak = Math.max(amplitude,this.peak*.993);
        const keyed = this.start !== null;
        const clear = fraction >= .12*(keyed ? .65 : 1);
        const on = clear && amplitude > this.peak*(keyed ? .34 : .54);
        if (on) {
            if (!keyed) {
                this.start = this.now;
                this.sumSquares = 0;
                this.tones = this.score = this.totalHz = 0;
            }
            this.lastTone = this.now;
            this.tones++;
            this.totalHz += hz;
            this.sumSquares += hz*hz;
            this.score += Math.min(1, fraction*1.3);
            if (this.now-this.start > 900 && this.timing.history.length) {
                this.timing.reset();
                this.frequency = null;
            }
            return;
        }
        if (keyed) {
            if (this.now-this.lastTone < 2*this.ms-.001) return;
            const end = this.lastTone + this.ms;
            const meanHz = this.totalHz/this.tones;
            const spread = Math.sqrt(Math.max(0,this.sumSquares/this.tones - meanHz*meanHz));
            const clarity = this.score/this.tones * Math.max(0,1-spread/this.step);
            if (clarity > .36 && end-this.start <= 900) {
                this.frequency = Math.round(meanHz);
                this.timing.mark(this.start,end,clarity);
            }
            this.start = null;
        }
        this.timing.silence(this.now);
        if (this.now-this.lastTone > 3000) this.frequency = null;
    }
}
