// Analytisches Bandpassfilter um 1750 Hz. Die Faltung wird nur an
// den Ausgabepositionen ausgefuehrt. Keine FFT und kein Bildpuffer
// voller Audiodaten. Die Phase bleibt ueber Blockgrenzen erhalten.
export class ToneDetector {
    constructor(rate) {
        this.step = Math.max(1,Math.floor(rate/11025));
        this.rate = rate/this.step;
        const center = Math.round(rate*.001);
        const length = center*2+1;
        this.i = new Float32Array(length);
        this.q = new Float32Array(length);
        this.buffer = new Float32Array(length*2);
        for (let k = -center; k <= center; k++) {
            const t = 2*Math.PI*k/rate;
            const window = .5+.5*Math.cos(Math.PI*k/center);
            const gain = window * (k ? Math.sin(1350*t)/(Math.PI*k) : 2700/rate);
            this.i[k+center] = gain*Math.cos(1750*t);
            this.q[k+center] = gain*Math.sin(1750*t);
        }
        this.pos = this.count = this.lastI = this.lastQ = 0;
    }

    push(samples, accept) {
        const {buffer,i,q,step,rate} = this;
        const n = i.length;
        for (let j = 0; j < samples.length; j++) {
            if (--this.pos < 0) this.pos = n-1;
            buffer[this.pos] = buffer[this.pos+n] = samples[j];
            if (++this.count < step) continue;
            this.count = 0;
            let re = 0, im = 0;
            for (let k = 0; k < n; k++) {
                const x = buffer[this.pos+k];
                re += i[k]*x;
                im += q[k]*x;
            }
            const phase = Math.atan2(im*this.lastI-re*this.lastQ, re*this.lastI+im*this.lastQ);
            this.lastI = re;
            this.lastQ = im;
            accept(re*re+im*im > 1e-14 ? phase*rate/(2*Math.PI) : 0);
        }
    }
}
