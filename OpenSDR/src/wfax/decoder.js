import { ToneDetector } from '../sstv/demod.js';
import { faxTone } from './channels.js';
import { previewLength, runningImage, speeds } from './image-lock.js';

export { speeds };
const apt = [300,675,450];
const maxRows = 6000;

// Messung auf dem demodulierten Frequenzverlauf. Ein Dauerton bei
// 1500/2300 Hz ist Bildinhalt, kein Start- oder Stoppsignal.
function aptTone(samples, rate) {
    let sum = 0, power = 0;
    for (const x of samples) { sum += x; power += x*x; }
    const n = samples.length, mean = sum/n;
    power -= mean*sum;
    if (power < n*90**2) return 0;
    for (const hz of apt) {
        const c = 2*Math.cos(2*Math.PI*hz/rate);
        let a = 0, b = 0;
        for (const x of samples) {
            const v = x-mean+c*a-b;
            b = a;
            a = v;
        }
        if (2*(a*a+b*b-c*a*b) > .42*n*power) return hz;
    }
    return 0;
}

export class WfaxDecoder {
    constructor(rate, emit, deviation=400) {
        this.nominalDeviation = deviation;
        this.emit = emit;
        this.detector = new ToneDetector(rate, faxTone);
        this.rate = this.detector.rate;
        this.buffer = new Float32Array(Math.ceil(this.rate*4));
        this.weights = new Float32Array(this.buffer.length);
        this.block = new Float32Array(Math.round(this.rate*.08));
        this.preview = new Float32Array(previewLength);
        this.time = this.position = 0;
        this.reset();
    }

    reset() {
        this.stage = 'waiting';
        this.ioc = 576;
        this.offset = 0;
        this.deviation = this.nominalDeviation;
        this.sync = [];
        this.speed = null;
        this.pulse = null;
        this.phaseLevel = 0;
        this.next = null;
        this.rows = this.bad = this.streak = this.tone = this.missed = 0;
        this.lastPower = 0;
        this.lastBlack = this.time;
        this.aptStart = null;
        this.listenFrom = this.time;
        this.checkAt = this.time;
    }

    finish(reason) {
        if (this.stage !== 'waiting') this.emit({type:'end',reason,rows:this.rows});
        this.reset();
    }

    join() {
        // APT und echte Phasenimpulse haben Vorrang. Schlechte Bloecke
        // vor der Ankunft eines Signals nicht als Bildzeilen ausgeben.
        let good = 0;
        for (const f of this.block) if (f && Math.abs(f)<570) good++;
        if (this.tone || good<this.block.length*.62) this.listenFrom = this.time;
        if (this.time-this.listenFrom<this.rate || this.time<this.checkAt) return;
        if (this.sync.length>=2 && this.time-this.sync.at(-1)<this.rate*60/this.speed) return;
        this.checkAt = this.time+3*this.block.length;
        const match = runningImage(this,this.preview);
        if (!match) return;
        this.speed = match.speed;
        this.period = this.rate*60/this.speed;
        this.next = match.begin;
        this.start((this.time-match.begin)/this.rate);
    }

    start(buffered) {
        this.stage = 'image';
        this.width = Math.round(Math.PI*this.ioc);
        const event = {type:'start',width:this.width,ioc:this.ioc,speed:this.speed};
        if (buffered) event.buffered = buffered;
        this.emit(event);
    }

    push(samples) {
        // Bei Einbruechen der Amplitude springt die Momentanphase.
        // Die beiden an der Differenz beteiligten Messpunkte gewichten.
        this.detector.push(samples, (hz,re,im) => {
            const power = re*re+im*im;
            this.sample(hz,Math.sqrt(Math.min(power,this.lastPower)));
            this.lastPower = power;
        });
    }

    gap(seconds) {
        if (this.stage !== 'image') {
            this.finish('gap');
            return;
        }
        if (seconds > 10) return this.finish('gap');
        const end = this.time+Math.round(this.rate*seconds);
        while (this.time<end) this.sample(0);
    }

    sample(hz,weight=0) {
        const f = hz > 900 && hz < 2900 ? hz : 0;
        const at = this.time++ % this.buffer.length;
        this.buffer[at] = f;
        this.weights[at] = f ? weight : 0;
        this.block[this.position++] = f ? f-faxTone : 0;
        if (this.stage !== 'image') this.phase(f);
        if (this.position === this.block.length) {
            this.position = 0;
            const tone = aptTone(this.block,this.rate);
            // Einen ausgefallenen 80-ms-Block je APT-Folge tolerieren.
            // Bei einem Aussetzer keine Stoppraster ins Bild freigeben.
            if (!tone && this.tone && !this.missed) {
                this.missed = 1;
            } else if (tone && tone===this.tone) {
                this.streak++;
                if (this.streak>=6) this.missed = 0;
            } else {
                this.tone = tone;
                this.streak = tone ? 1 : 0;
                this.missed = 0;
                this.aptStart = this.time-this.block.length;
            }
            if (tone && this.streak===6) {
                // Eine vollstaendige letzte Bildzeile kann noch in der
                // Warteschlange stehen. Toleranz fuer den ersten Mischblock.
                this.flush(this.aptStart+.6*this.block.length);
                this.finish(tone===450 ? 'stop' : 'restart');
                if (tone!==450) {
                    this.ioc = tone===675 ? 288 : 576;
                    this.stage = 'sync';
                    this.emit({type:'sync',ioc:this.ioc});
                }
                this.tone = tone;
                this.streak = 6;
            }
            // Erst nach der APT-Pruefung freigeben, damit kein Stoppraster
            // in der exportierten Karte landet.
            if (this.next==null) this.join();
            if (!this.tone) this.flush(this.time-2*this.block.length);
            if (this.stage==='sync' && this.time-this.lastBlack>this.rate*90) this.finish('timeout');
        }
    }

    // Der 5%-Weissimpuls liegt mittig auf der Zeilengrenze. Kurze
    // Stoerimpulse ausblenden und die Taktrate aus mehreren Zeilen messen.
    phase(f) {
        // Nur fuer das Phasensignal mitteln. Kurze Rauschspitzen sollen
        // keinen ganzen Weissimpuls ausloesen oder in zwei Teile trennen.
        const rate = this.rate, t = this.time-Math.round(.001*rate);
        const level = f ? Math.max(-1,Math.min(1,(f-faxTone)/400)) : 0;
        this.phaseLevel += (level-this.phaseLevel)/(.001*rate);
        if (this.phaseLevel > (this.pulse ? -.15 : .15)) {
            if (!this.pulse) this.pulse = {begin:t,end:t};
            this.pulse.end = t;
        } else if (this.pulse && t-this.pulse.end > .002*rate) {
            const {begin,end} = this.pulse;
            this.pulse = null;
            const length = end-begin;
            if (length < rate*.009 || length > rate*.065 || begin<rate*.20) return;
            let good = 0, black = 0, white = 0, count = 0;
            const window = Math.round(rate*.19);
            for (let i=begin-window; i<begin; i++) {
                const x = this.buffer[i%this.buffer.length];
                if (Math.abs(x-1500)<240) { good++; black+=x; }
            }
            const locked = this.stage==='sync';
            if (good < (locked ? .68 : .86)*window) return;
            for (let i=begin; i<end; i++) {
                const x = this.buffer[i%this.buffer.length];
                if (Math.abs(x-2300)<240) { count++; white+=x; }
            }
            if (count < (locked ? .6 : .75)*length) return;
            const mid = (begin+end)/2, last = this.sync.at(-1);
            // Auch beim spaeten Einstieg die schwarzen Vorlaufzeilen
            // aus der Vorschau fuer die Bilderkennung heraushalten.
            if (this.next==null) this.listenFrom = this.time;
            const speed = speeds.find(lpm=>Math.abs((mid-last)*lpm/(rate*60)-1)<.01);
            if (speed && Math.abs(length*speed/(rate*60)-.05)<.014) {
                if (this.speed!==speed) this.sync = [last];
                this.speed = speed;
                this.sync.push(mid);
                if (this.sync.length<4) return;
                if (this.sync.length>90) this.sync.shift();
                this.lastBlack = t;
                const origin = this.sync[0], n = this.sync.length-1;
                const nominal = rate*60/speed;
                this.period = nominal;
                // Kleine Messfehler der Impulsflanken sollen sich nicht
                // ueber tausende Bildzeilen zu einer Schraeglage summieren.
                if (n>=10) {
                    let covariance = 0, variance = 0;
                    for (let i=0; i<=n; i++) {
                        covariance += (i-n/2)*(this.sync[i]-origin);
                        variance += (i-n/2)**2;
                    }
                    const slope = covariance/variance;
                    if (Math.abs(slope-nominal)<.002*nominal) this.period = slope;
                }
                this.next = this.sync.reduce((sum,v,i)=>sum+v+(n-i)*this.period,0)/(n+1);
                const center = (white/count+black/good)/2;
                const weight = n===3 ? 1 : .15;
                this.offset += weight*(center-faxTone-this.offset);
                this.deviation += weight*((white/count-black/good)/2-this.deviation);
                if (n===3) {
                    this.stage = 'sync';
                    this.emit({type:'sync',speed,ioc:this.ioc});
                }
            } else if (!last || mid-last > .2*rate) this.sync = [mid];
        }
    }

    flush(limit) {
        while (this.next!=null && this.next+this.period<=limit) {
            const from = this.next;
            this.next += this.period;
            const {period,buffer,weights,offset,deviation} = this;
            const center = faxTone+offset;
            let ok = 0, white = 0;
            const first = Math.round(from), end = Math.round(this.next);
            for (let i=first; i<end; i++) {
                const v = buffer[i%buffer.length]-center;
                if (Math.abs(v)<deviation+130) ok++;
                if (v>150) white++;
            }
            if (this.stage==='sync') {
                // Letzte schwarze Phasenzeile und weisse Trennzeile.
                if (white<period*.12) continue;
                this.start();
                if (white>period*.90) continue;
            }
            const pixels = new Uint8ClampedArray(this.width);
            for (let x=0, i=first; x<this.width; x++) {
                const stop = Math.round(from+(x+1)*period/this.width);
                let sum = 0, weight = 0;
                for (; i<stop; i++) {
                    const at = i%buffer.length;
                    sum += buffer[at]*weights[at];
                    weight += weights[at];
                }
                if (weight) pixels[x] = 127.5*(1+(sum/weight-center)/deviation);
            }
            const quality = Math.round(100*ok/(end-first));
            this.emit({type:'row',pixels,quality,row:this.rows++});
            this.bad = quality<35 ? this.bad+period : 0;
            if (this.bad>this.rate*10 || this.rows>=maxRows) this.finish('limit');
        }
    }
}
