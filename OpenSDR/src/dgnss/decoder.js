import { RtcmStream } from './rtcm.js';

export const dgnssTone = 600;
export const dgnssWidth = 500;
const clock = 1600;

// ITU-R M.823: MSK aendert die Phase je Bit um +/-90 Grad.
// Die komplexen Mittelwerte beider Bithaelften liegen also +/-45 Grad
// auseinander. Das Kreuzprodukt liefert das Vorzeichen ohne Phasenbezug.
class MskChannel {
    constructor(rate, report) {
        this.rate = rate;
        this.report = report;
        this.period = clock / rate;
        this.paths = Array.from({length:this.period},()=>({ stream:new RtcmStream(), score:0 }));
        this.i = new Float64Array(this.period);
        this.q = new Float64Array(this.period);
        this.tick = 0;
    }

    push(i,q) {
        const n = this.period, slot = this.tick++ % n;
        this.i[slot] = i;
        this.q[slot] = q;
        let ia=0, qa=0, ib=0, qb=0;
        for (let k=1; k<=n/2; k++) {
            const a = (slot+k)%n, b = (a+n/2)%n;
            ia += this.i[a]; qa += this.q[a];
            ib += this.i[b]; qb += this.q[b];
        }
        const cross = ia*qb - qa*ib;
        const power = ia*ia+qa*qa+ib*ib+qb*qb;
        const path = this.paths[slot];
        const contrast = Math.min(1,2*Math.SQRT2*Math.abs(cross)/(power+1e-16));
        path.score += (contrast-path.score)/24;
        const event = path.stream.push(Number(cross>0));
        // Die Phasen laufen fortlaufend parallel. Je Telegramm nur den besten
        // gueltigen Kandidaten ausgeben, auch bei wanderndem Symboltakt.
        // Randphasen koennen trotz fehlerfreiem Signal einzelne Bits verlieren.
        // Nach dem Einrasten nur Fehler des zuletzt besten Pfades zaehlen.
        const reliable = this.lock ? path === this.lock : event?.confirmed && path.score > .7;
        if (event && (!event.error || reliable)) {
            if (!this.pending) this.deadline = this.tick+n;
            if (!this.pending || (this.pending.event.error && !event.error) ||
                (!!this.pending.event.error === !!event.error && path.score > this.pending.score)) {
                this.pending = { event, path, score:path.score };
            }
        }
        if (this.pending && this.tick >= this.deadline) {
            const { event, score, path } = this.pending;
            this.lock = event.error ? null : path;
            this.pending = null;
            this.report({ ...event, rate:this.rate, contrast:score });
        }
    }
}

export class DgnssDecoder {
    constructor(sampleRate, report) {
        this.channels = [100,200].map(rate=>new MskChannel(rate,report));
        this.sampleRate = sampleRate;
        this.step = 2*Math.PI*dgnssTone/sampleRate;
        this.phase = this.time = this.i = this.q = 0;
    }

    push(samples) {
        for (let k=0; k<samples.length; k++) {
            const s = samples[k];
            this.i += s*Math.cos(this.phase);
            this.q -= s*Math.sin(this.phase);
            this.phase += this.step;
            if (this.phase >= 2*Math.PI) this.phase -= 2*Math.PI;
            this.time += clock;
            if (this.time < this.sampleRate) continue;
            this.time -= this.sampleRate;
            for (const channel of this.channels) channel.push(this.i,this.q);
            this.i = this.q = 0;
        }
    }
}
