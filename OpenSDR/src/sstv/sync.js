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
    contrast(end, sync, both = false) {
        const before = this.history[this.index(end-(sync+1)*this.ms)];
        const after = this.history[this.index(end+5*this.ms)];
        // Bei der Suche beide Flanken verlangen. Sonst kann ein langer
        // CW-Strich auf 1200 Hz an einer Kante wie ein PD-Impuls wirken.
        return this.strength(end,sync) - (both ? Math.max(before,after) : (before+after)/2);
    }

    // Auch bei verrauschter Phase den Zeitpunkt aus der gesamten
    // Impulsform bestimmen. Schwerpunkt statt des hoechsten Einzelwerts.
    locate(predicted, sync) {
        const center = Math.round(predicted/this.step)*this.step;
        let weight = 0, sum = 0, peak = 0;
        for (let j=-7; j<=7; j++) {
            const at = center+j*this.step;
            const score = this.contrast(at,sync);
            if (!(score>=.14)) continue;
            const w = score**3;
            peak = Math.max(peak,score);
            weight += w;
            sum += w*j;
        }
        if (peak<(sync<6 ? .32 : .22)) return;
        return center+this.step*sum/weight;
    }

    // Nur ein wiederkehrendes Muster ueber mehrere unabhaengige Zeilen
    // kann ohne VIS ein Bild starten.
    acquire(now, modes) {
        const end = now-15*this.ms;
        for (const mode of modes) {
            const nominal = mode.period*this.ms;
            if (end-this.since < 6*nominal*.998+mode.sync*this.ms ||
                this.strength(end,mode.sync)<.27 || this.contrast(end,mode.sync,true)<.1) continue;
            // Kleine Taktfehler verschieben die aeltesten Impulse schon
            // bei der Suche um mehrere ms. Phase und Takt zusammen suchen.
            let best, period, peak = 0;
            for (let drift=-2; drift<=2; drift++) {
                const span = nominal*(1+drift*.001);
                if (end-this.since<6*span+mode.sync*this.ms) continue;
                if (this.contrast(end-span,mode.sync)<.12 && this.contrast(end-2*span,mode.sync)<.12) continue;
                for (let j=-2; j<=16; j++) {
                    const at = end+j*this.step;
                    let good = 0, score = 0;
                    for (let i=0; i<7; i++) {
                        const t = at-i*span;
                        if (t<this.since+(mode.sync+1)*this.ms) continue;
                        const value = this.contrast(t,mode.sync);
                        if (value>.19 && this.contrast(t,mode.sync,true)>.09) good++;
                        score += value;
                        if (i+1-good>1) break;
                    }
                    const rank = score-.14*Math.abs(drift);
                    if (good>=6 && score>7*.28 && rank>peak) { best=at; period=span; peak=rank; }
                }
            }
            if (!best) continue;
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
            if (first<earliest-2*this.ms) first+=period;
            return {mode,period,anchor:Math.max(earliest,first),offset:this.shift+offset};
        }
    }
}

// Gerade durch die letzten Synchronpunkte. Die laufende Zeilennummer
// zaehlt auch fehlende Impulse und bleibt unabhaengig von Robot-/PD-Paaren.
// Ein einzelner Stoerimpuls darf die weitere Bildlage nicht verziehen.
export class LineClock {
    constructor(nominal, ms) {
        this.nominal = nominal;
        this.ms = ms;
        this.points = [];
        this.line = 0;
    }

    adjust(frame, measured) {
        const {points,ms,nominal} = this;
        const x = this.line++;
        if (!Number.isFinite(measured)) return;
        const error = measured-frame.anchor;
        if (points.length>=5 && Math.abs(error)>2*ms) {
            // Ein dauerhafter Phasensprung (z.B. nach einer Audioluecke)
            // muss sich an der naechsten Zeile bestaetigen.
            const last = this.outlier;
            this.outlier = {x,error};
            if (last?.x!==x-1 || Math.abs(last.error-error)>ms) return;
            points.length = 0;
        }
        this.outlier = null;
        points.push({x,y:measured});
        if (points.length>24) points.shift();
        if (points.length===1) {
            frame.anchor = measured;
            return;
        }
        let sx=0, sy=0, xx=0, xy=0;
        for (const point of points) {
            const dx=point.x-x, dy=point.y-frame.anchor;
            sx+=dx; sy+=dy; xx+=dx*dx; xy+=dx*dy;
        }
        const n = points.length;
        const slope = (n*xy-sx*sy)/(n*xx-sx*sx);
        const correction = (sy-slope*sx)/n;
        if (x-points[0].x>=4) {
            const limit = nominal*.003;
            frame.period = Math.max(nominal-limit,Math.min(nominal+limit,slope));
        }
        frame.anchor += correction*(n<5 ? .5 : .85);
    }
}
