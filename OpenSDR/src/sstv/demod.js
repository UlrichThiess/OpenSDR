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
            accept(re*re+im*im > 1e-14 ? phase*rate/(2*Math.PI) : 0,re,im);
        }
    }
}

// Bei schwachen Signalen sind einzelne Phasenspruenge unzuverlaessig.
// In einem kurzen Hann-Fenster die Bildtoene 1500 bis 2300 Hz und je
// einen Nachbarn messen. Die Parabel am Maximum liefert Zwischenwerte.
export class ColorDetector {
    constructor(rate,length) {
        this.rate = rate;
        this.half = Math.round(.0013*rate);
        this.i = new Float32Array(length);
        this.q = new Float32Array(length);
        this.power = new Float64Array(7);
        this.cos = new Float32Array(7*(2*this.half+1));
        this.sin = new Float32Array(this.cos.length);
    }

    push(n,re,im) {
        const k = n%this.i.length;
        this.i[k] = re;
        this.q[k] = im;
    }

    tune(offset) {
        if (offset===this.offset) return;
        this.offset = offset;
        let p = 0;
        for (let hz=1300; hz<=2500; hz+=200) {
            for (let j=-this.half; j<=this.half; j++) {
                const angle = 2*Math.PI*j*(hz+offset)/this.rate;
                const window = 1+Math.cos(Math.PI*j/this.half);
                this.cos[p] = window*Math.cos(angle);
                this.sin[p++] = window*Math.sin(angle);
            }
        }
    }

    tone(center,now) {
        const {i,q,power,cos,sin,half} = this;
        const start = Math.round(center)-half;
        const lo = Math.max(start,now-i.length,0), hi = Math.min(start+2*half+1,now);
        for (let f=0; f<power.length; f++) {
            let a=0, b=0, p=f*(2*half+1)+lo-start;
            for (let j=lo; j<hi; j++,p++) {
                const k = j%i.length;
                a += i[k]*cos[p]+q[k]*sin[p];
                b += q[k]*cos[p]-i[k]*sin[p];
            }
            power[f] = a*a+b*b;
        }
        let best = 1;
        for (let j=2; j<=5; j++) if (power[j]>power[best]) best=j;
        const l=power[best-1], v=power[best], r=power[best+1];
        if (v<1e-12) return 0;
        const fine = v>Math.max(l,r) ? 100*(r-l)/(2*v-l-r) : 0;
        return 1300+this.offset+200*best+fine;
    }
}
