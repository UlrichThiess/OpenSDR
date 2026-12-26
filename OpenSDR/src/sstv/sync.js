import { sstvTolerance } from './channels.js';

// Zweiter Weg fuer verrauschte Zeilen: den Anteil des 1200-Hz-Tons
// im komplexen Signal messen. Einzelne fehlerhafte Phasenwerte zerlegen
// damit einen Synchronimpuls nicht mehr in zu kurze Teilstuecke.
export class SyncTracker {
    constructor(rate, shift = 0) {
        this.shift = shift;
        this.pulses = [];
        this.ms = rate/1000;
        this.step = 2*Math.round(this.ms/4);
        this.angle = 2*Math.PI*(1200+shift)/rate;
        this.size = 4*this.step;
        this.i = new Float32Array(this.size);
        this.q = new Float32Array(this.size);
        this.power = new Float32Array(this.size);
        this.halfI = new Float64Array(4);
        this.halfQ = new Float64Array(4);
        this.halfPower = new Float64Array(4);
        this.re = this.im = this.energy = 0;
        // Sieben Impulse auch beim laengsten Verfahren (Scottie DX).
        this.history = new Float32Array(Math.ceil(7200*this.ms/this.step));
        this.since = 0;
        this.offsets = new Float32Array(this.history.length);
    }

    reset(now) {
        this.low = null;
        this.pulses.length = 0;
        this.since = now;
        this.history.fill(0);
    }

    push(n, real, imag) {
        const c = Math.cos(n*this.angle), s = Math.sin(n*this.angle);
        const j = n%this.size, power = real*real+imag*imag;
        this.re -= this.i[j];
        this.im -= this.q[j];
        this.energy -= this.power[j];
        this.re += (this.i[j] = real*c+imag*s);
        this.im += (this.q[j] = imag*c-real*s);
        this.energy += (this.power[j] = power);
        if (n%this.step) return;
        // Zwei Haelften zu je 2 ms. Ihr Phasenabstand liefert den Tonversatz.
        const k = n/this.step%this.history.length;
        const old = (n/this.step)%4;
        const a = this.halfI[old], b = this.halfQ[old], total = this.halfPower[old]+this.energy;
        this.halfI[old] = this.re;
        this.halfQ[old] = this.im;
        this.halfPower[old] = this.energy;
        const dot = a*this.re+b*this.im;
        const cross = a*this.im-b*this.re;
        this.history[k] = total > 1e-12 ? ((a+this.re)**2+(b+this.im)**2)/(2*this.size*total) : 0;
        this.offsets[k] = Math.atan2(cross,dot)*1000*this.ms/(2*Math.PI*4*this.step);
    }

    index(n) {
        return Math.round(n/this.step)%this.history.length;
    }

    // Messfenster im Impuls, bei langen Impulsen auch an beiden Enden.
    strength(end, sync) {
        const mid = this.history[this.index(end-(sync/2-2)*this.ms)];
        if (sync < 6) return mid;
        return (mid + this.history[this.index(end)] +
            this.history[this.index(end-(sync-4)*this.ms)])/3;
    }

    // Ausserhalb des Impulses muss die Energie sinken. Dauertoene sollen
    // weder als Bildanfang noch als fortlaufender Zeilentakt gelten.
    contrast(end, sync) {
        const before = this.history[this.index(end-(sync+1)*this.ms)];
        const after = this.history[this.index(end+5*this.ms)];
        return this.strength(end,sync) - (before+after)/2;
    }

    // Nur ein wiederkehrendes Muster ueber mehrere unabhaengige Zeilen
    // kann ohne VIS ein Bild starten.
    acquire(now, modes) {
        const end = now-9*this.ms;
        for (const mode of modes) {
            const period = mode.period*this.ms;
            if (end-this.since < 6*period+(mode.sync+5)*this.ms || this.strength(end,mode.sync)<.27) continue;
            let good = 0, sum = 0;
            for (let i=0; i<7; i++) {
                const value = this.contrast(end-i*period,mode.sync);
                if (value>.19) good++;
                sum += value;
                if (i+1-good>1) break;
            }
            if (good<6 || sum<7*.28) continue;
            let best = end, peak = sum;
            for (let j=-6; j<=6; j++) {
                const at = end+j*this.step;
                let score = 0;
                for (let i=0; i<7; i++) score += this.contrast(at-i*period,mode.sync);
                if (score>peak) { best=at; peak=score; }
            }
            const offsets = [];
            for (let i=0; i<7; i++) {
                const at = best-i*period;
                if (this.strength(at,mode.sync)>.2)
                    offsets.push(this.offsets[this.index(at-(mode.sync/2-2)*this.ms)]);
            }
            offsets.sort((a,b)=>a-b);
            const offset = offsets[Math.floor(offsets.length/2)];
            if (!Number.isFinite(offset) || Math.abs(offset)>=125 || Math.abs(this.shift+offset)>sstvTolerance+10) continue;
            // Die zur Erkennung benoetigten Zeilen liegen noch im Ring.
            // Bei einem schwachen Bildanfang auch fruehere, zum Takt
            // passende Impulse nutzen, aber nie ueber eine Luecke hinweg.
            const pre = mode.family==='scottie' ? 10.5+2*mode.scan : mode.sync;
            const earliest = Math.max(this.since,now-7100*this.ms)+pre*this.ms;
            let first = best-6*period, misses = 0;
            for (let at=first-period; at>=earliest; at-=period) {
                if (this.contrast(at,mode.sync)<.13 || this.strength(at,mode.sync)<.2) {
                    if (++misses>4) break;
                    continue;
                }
                first = at;
                misses = 0;
            }
            return {mode,anchor:first<earliest ? first+period : first,offset:this.shift+offset};
        }
    }
}
