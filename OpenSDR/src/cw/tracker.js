// Auch bei 5 WPM (720 ms Zeichenpause) die erste Tastung aufbewahren.
const acquisitionGap = 850;

// Den Traeger zunaechst im Spektrum suchen, dann phasenrichtig auf 0 Hz
// mischen. Die Huelle bleibt so auch in kurzen Einbruechen messbar, ohne
// in den Tastpausen auf die jeweils lauteste Rauschspitze zu springen.
export class CwTracker {
    constructor(rate,hop,timing,bandwidth) {
        this.narrow = bandwidth < 150;
        this.timing = timing;
        this.hop = hop;
        this.ms = hop*1000/rate;
        this.step = 2*Math.PI/rate;
        this.phase = this.level = this.noise = this.stable = this.sustained = 0;
        this.hz = this.frequency = this.start = null;
        this.i = new Float64Array(64);
        this.q = new Float64Array(64);
        this.position = 0;
        this.base = new Float64Array(64);
        this.tone = new Float64Array(64);
        this.pending = [];
        this.confirmed = -Infinity;
    }

    push(buffer,now,hz,amp,fraction,rms) {
        // Auch vermeintlich reine Toene einbeziehen. Hinter schmalen Filtern
        // kann schon Rauschen fast die gesamte Energie in einem Bin haben.
        this.background = this.background ? this.background+.03*(rms-this.background) : rms;
        const near = Math.abs(hz-this.candidate) < 14;
        const strong = fraction > .61 && amp > this.noise*2.15;
        this.stable = strong ? (near ? this.stable+1 : 1) : 0;
        this.sustained = fraction > .45 && amp>0 && near ? this.sustained+1 : 0;
        this.candidate = hz;
        if (this.hz === null || (now-this.lastMatch > 230 && Math.abs(hz-this.hz)>13)) {
            const settled = this.sustained >= 10 && fraction>.75 && amp>this.noise*.9;
            if (this.stable >= (this.noise ? 3 : 7) || settled) {
                this.start = null;
                this.i.fill(0);
                this.q.fill(0);
                this.hz = hz;
                this.level = amp;
                this.lastMatch = now;
                // Den Tonanfang aus dem Suchfenster mitnehmen.
                for (let offset=0;offset<buffer.length-this.hop;offset+=this.hop) this.mix(buffer,offset);
            } else if (this.hz === null) {
                if (!strong) this.noise = this.noise ? .93*this.noise+.07*rms : rms;
                return;
            }
        }
        if (fraction<.45 || Math.abs(hz-this.hz)>35) this.noise += .018*(rms-this.noise);
        this.level *= .993;
        if (fraction > .64 && Math.abs(hz-this.hz)<20 && amp > this.level*.5) {
            this.lastMatch = now;
            const rising = this.stable>=3 && amp>this.background*1.6 && Math.abs(hz-this.hz)>4;
            this.hz += (hz-this.hz)*(rising ? .25 : .02);
            this.level = Math.max(this.level,amp);
        }
        // Bei einem neuen stabilen Nachbarton den Oszillator nachziehen,
        // ohne die noch nicht ausgewerteten Samples der alten Station zu verlieren.
        if (this.stable>=3 && amp>this.level*.8 && Math.abs(hz-this.hz)>16) {
            this.hz += (hz-this.hz)*.82;
        }
        this.mix(buffer,buffer.length-this.hop);
        this.detect((this.position-1)&63,now);
    }

    // Ein komplexer Wert je 5 ms, mit durchlaufender Phase.
    mix(buffer,offset) {
        const omega = this.step*this.hz, c=Math.cos(omega), s=Math.sin(omega);
        let x=Math.cos(this.phase), y=Math.sin(this.phase), re=0, im=0;
        for (let j=offset;j<offset+this.hop;j++) {
            re += buffer[j]*x;
            im += buffer[j]*y;
            const next=x*c-y*s;
            y = y*c+x*s;
            x = next;
        }
        this.phase = (this.phase+omega*this.hop)%(2*Math.PI);
        const p = this.position++ & 63;
        this.base[p] = this.background;
        this.tone[p] = this.hz;
        this.i[p] = re/this.hop;
        this.q[p] = im/this.hop;
    }

    // Innerhalb jeder Tastung die Phasendrehung benachbarter Werte messen.
    // 8 komplexe Werte entsprechen 40 ms.
    sampleTone(k) {
        const x=this.i[k], y=this.q[k], energy=x*x+y*y;
        if (this.count) {
            this.sumReal += x*this.prevX+y*this.prevY;
            this.sumImag += y*this.prevX-x*this.prevY;
        }
        this.prevX=x;
        this.prevY=y;
        this.sumHz += this.tone[k]*energy;
        this.sumLevel += energy;
        this.sx += x;
        this.sy += y;
        this.power += energy;
        if (++this.samples===8) this.measureTone();
    }

    // Anteil der phasenstabilen Energie, gewichtet mit der Blocklaenge.
    measureTone() {
        this.purity += (this.sx*this.sx+this.sy*this.sy)/(this.power || 1);
        this.power=this.samples=this.sx=this.sy=0;
    }

    // Vor der ersten Ausgabe mehrere zusammenpassende Tastungen
    // auf derselben Frequenz verlangen.
    acquire(end,quality,coherent,ratio,clear) {
        const {start,purity,pending} = this;
        const duration = end-start;
        if (duration<19 || quality<.6 || purity<.66 || !this.sumLevel) return false;
        // Die Oszillatorfrequenz kann sich waehrend der Tastung aendern.
        // Der gemessene Phasengang liefert den verbleibenden Versatz.
        const offset = Math.atan2(this.sumImag,this.sumReal)*1000/(2*Math.PI*this.ms);
        const hz = this.sumHz/this.sumLevel-offset;
        const prev = pending.at(-1);
        if (prev && (start-prev.end>acquisitionGap || Math.abs(prev.hz-hz)>4)) pending.length=0;
        // Rauschspitzen unter 40 ms sehen leicht wie schnelle Punkte aus.
        if (!pending.length && duration<40 && (purity<.95 || coherent<.75)) return false;
        pending.push({start,end,quality,hz,clear,ratio,purity,strength:this.strength});
        if (pending.length>(this.narrow ? 4 : 3)) pending.shift();
        if (pending.length<2 || !pending.some(p=>p.clear)) return false;
        // Auch reines Rauschen kann hinter einem sehr schmalen Filter wie
        // ein phasenstabiler Ton wirken. Zusaetzlich den Morse-Takt pruefen.
        if (this.narrow) {
            if (pending.length<4 || !this.timing.matchesRhythm(pending)) return false;
            const levels = pending.map(p=>p.strength);
            if (!pending.every(p=>p.clear) && Math.max(...levels)>1.2*Math.min(...levels)) return false;
        } else {
            const distinct = pending.every(p=>p.clear || (p.purity>.84 && p.ratio>1.6));
            const consistent = pending.length===3 && pending.every(p=>p.ratio>1.35 && p.end-p.start>=40);
            if (!distinct && !consistent) return false;
        }
        for (let j=0;j<pending.length-1;j++) {
            const mark = pending[j];
            this.timing.mark(mark.start,mark.end,mark.quality);
        }
        pending.length=0;
        return true;
    }

    qualify(end,quality,coherent) {
        const {timing,start,purity} = this;
        const duration = end-start;
        const ratio = Math.sqrt(this.sumLevel/this.count)/(this.floor || 1e-10);
        const strong = ratio>2.25 && purity>.68 && quality>.62;
        const pure = purity>.92 && coherent>.82;
        const clear = duration>=40 ? pure || (strong && coherent>.55) : pure && ratio>1.8;
        if (start-this.confirmed >= Math.max(acquisitionGap,7*timing.dot)) {
            if (!this.acquire(end,quality,coherent,ratio,clear)) return;
            this.confirmed = end;
        } else {
            // Im laufenden Wort auch Pegelabfaelle zulassen. Nach einer Pause
            // muss sich der Traeger wieder deutlich vom Rauschen abheben.
            const gap = start-timing.lastEnd;
            const stable = purity>.88 && (coherent>.8 || (duration<40 && ratio>1.6));
            const sustained = coherent>.88 && duration>timing.dot*1.6;
            if (gap>=timing.wordGap && !strong && !stable && !sustained) return;
            if (gap>3*timing.dot && quality<.45 && coherent<.85) return;
            const plausible = coherent>=.70 || (ratio>1.3 && purity>.74);
            if (!strong && (duration<timing.dot*.55 || !plausible)) return;
            if (clear || (coherent>.85 && duration>=45)) this.confirmed = end;
        }
        this.frequency = Math.round(this.hz);
        timing.mark(start,end,quality);
    }

    detect(p,now) {
        const {i,q,timing,ms} = this;
        const width = timing.dot < 48 || !timing.quality ? 4 : 7;
        let x=0, y=0, sumX=0, sumY=0, total=0, peak=0, re=0, im=0;
        // 41 ueberlappende Messungen mit 100 ms Vorlauf. Die mittlere
        // liefert den Tastzustand, die Nachbarn Spitzenwert und Bezugsphase.
        // Bei schnellen Punkten die Messdauer von 35 auf 20 ms reduzieren.
        const center = 20;
        for (let j=0;j<2*center+width;j++) {
            x += i[(p-j)&63];
            y += q[(p-j)&63];
            if (j<width-1) continue;
            const n = j-width+1;
            if (n>0) {
                x -= i[(p-n+1)&63];
                y -= q[(p-n+1)&63];
            }
            const amplitude = Math.sqrt(x*x+y*y);
            if (amplitude>peak) peak=amplitude;
            if (n===center) { re=x; im=y; }
            if (Math.abs(n-center)<=15) {
                sumX+=x; sumY+=y;
                total+=amplitude;
            }
        }
        const magnitude = Math.sqrt(sumX*sumX+sumY*sumY);
        const coherence = magnitude/(total || 1);
        const level = (re*sumX+im*sumY)/(magnitude || 1);
        // Bei kraeftigen Signalen darf sich die Phase zwischen zwei
        // Tastungen aendern. Die Tonreinheit wird separat geprueft.
        const strong = peak > this.noise*width*1.25;
        const value = strong ? Math.sqrt(re*re+im*im) : level;
        const threshold = Math.max(peak*(strong ? .48 : .42),this.noise*width*.30,this.level*width*.32);
        const on = strong ? value>threshold : coherence>.55 && value>threshold*(1.7-coherence);
        const time = now-(center+width/2)*ms;
        if (on) {
            if (this.start===null) {
                this.start=time;
                this.score=this.count=this.strength=0;
                this.sx=this.sy=this.power=this.samples=this.purity=0;
                this.sumHz = this.sumReal = this.sumImag = this.sumLevel = 0;
                this.floor = Math.max(this.base[(p-center)&63],this.background*.8);
            }
            if (time-this.start > 900) {
                this.pending.length=0;
                this.confirmed = -Infinity;
                if (timing.history.length) timing.reset();
                this.frequency = null;
                return;
            }
            this.last=time;
            this.sampleTone((p-center-Math.floor(width/2))&63);
            this.score+=coherence;
            this.strength=Math.max(this.strength,value/width);
            this.count++;
            return;
        }
        if (this.start!==null) {
            if (time-this.last < Math.min(15,timing.dot*.25)) return;
            const end=this.last+ms, duration=end-this.start;
            const coherent = this.score/this.count;
            const minimum = timing.quality ? Math.min(timing.dot*.48,40) : 15;
            const connected = timing.lastEnd !== null && this.start-timing.lastEnd < timing.letterGap;
            // Einen kurzen Restblock nicht als sicheren Ton werten.
            if (this.samples>=4 || this.count<8) this.measureTone();
            this.purity /= this.count-this.samples;
            const clarity = Math.max(coherent,this.purity);
            const credible = this.strength>this.noise*.58 || connected;
            if (duration>=minimum && time-this.start<=900 && clarity>.68 && credible) {
                const contrast = this.noise ? Math.min(1,this.strength/(2*this.noise)) : 1;
                this.qualify(end,clarity*contrast,coherent);
            }
            this.start=null;
        }
        // Solange die erste Tastung noch aussteht, darf die Zeichenuhr
        // deren Anfang nicht ueberholen.
        if (this.pending.length && time-this.pending.at(-1).end>acquisitionGap) this.pending.length=0;
        timing.silence(this.pending[0]?.start ?? time);
        if (now-this.lastMatch>3000) {
            this.pending.length=0;
            this.confirmed = -Infinity;
            this.frequency=this.hz=null;
            timing.reset();
        }
    }
}
