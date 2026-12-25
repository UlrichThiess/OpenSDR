// Den Traeger zunaechst im Spektrum suchen, dann phasenrichtig auf 0 Hz
// mischen. Die Huelle bleibt so auch in kurzen Einbruechen messbar, ohne
// in den Tastpausen auf die jeweils lauteste Rauschspitze zu springen.
export class CwTracker {
    constructor(rate,hop,timing) {
        this.timing = timing;
        this.hop = hop;
        this.ms = hop*1000/rate;
        this.step = 2*Math.PI/rate;
        this.phase = this.level = this.noise = this.stable = this.sustained = 0;
        this.hz = this.frequency = this.start = null;
        this.i = new Float64Array(64);
        this.q = new Float64Array(64);
        this.position = 0;
    }

    push(buffer,now,hz,amp,fraction,rms) {
        // Bei geringerem Kontrast erst nach mehreren stabilen Fenstern
        // einrasten. Das schuetzt auch vor Rauschspitzen beim Start.
        const near = Math.abs(hz-this.candidate) < 14;
        const strong = fraction > .61 && amp > this.noise*2.15;
        this.stable = strong ? (near ? this.stable+1 : 1) : 0;
        this.sustained = fraction > .45 && amp>0 && near ? this.sustained+1 : 0;
        this.candidate = hz;
        if (this.hz === null || (now-this.lastMatch > 350 && Math.abs(hz-this.hz)>30)) {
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
            this.hz += (hz-this.hz)*.02;
            this.level = Math.max(this.level,amp);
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
        this.i[p] = re/this.hop;
        this.q[p] = im/this.hop;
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
        // Bei kraeftigen Signalen muss die Phase nach einer Pause nicht
        // gleich sein. Nur schwache Signale auf Phasenkonstanz pruefen.
        const strong = peak > this.noise*width*1.25;
        const value = strong ? Math.sqrt(re*re+im*im) : level;
        const threshold = Math.max(peak*(strong ? .48 : .42),this.noise*width*.30,this.level*width*.32);
        const on = strong ? value>threshold : coherence>.55 && value>threshold*(1.7-coherence);
        const time = now-(center+width/2)*ms;
        if (on) {
            if (this.start===null) {
                this.start=time;
                this.score=this.count=this.strength=0;
            }
            if (time-this.start > 900) {
                if (timing.history.length) timing.reset();
                this.frequency = null;
                return;
            }
            this.last=time;
            this.score+=strong ? Math.max(coherence,.92) : coherence;
            this.strength=Math.max(this.strength,value/width);
            this.count++;
            return;
        }
        if (this.start!==null) {
            if (time-this.last < Math.min(15,timing.dot*.25)) return;
            const end=this.last+ms, duration=end-this.start;
            const clarity = this.score/this.count;
            const minimum = timing.quality ? Math.min(timing.dot*.48,40) : 15;
            const connected = timing.lastEnd !== null && this.start-timing.lastEnd < timing.letterGap;
            const credible = this.strength>this.noise*.58 || connected;
            if (duration>=minimum && time-this.start<=900 && clarity>.68 && credible) {
                this.frequency = Math.round(this.hz);
                // Phasenkonstanz allein reicht im Rauschen nicht aus.
                const contrast = this.noise ? Math.min(1,this.strength/(2*this.noise)) : 1;
                timing.mark(this.start,end,clarity*contrast);
            }
            this.start=null;
        }
        timing.silence(time);
        if (now-this.lastMatch>3000) {
            this.frequency=this.hz=null;
            timing.reset();
        }
    }
}
