import { Symbols } from './symbols.js';
import { read, timeSlot, qr, dataBurst, embedded } from './codec.js';
import { Vocoder } from './vocoder.js';

const fresh=()=>({until:0,next:0,sequence:0,parts:[],call:null,blocked:false});
const duration=1440; // 60 ms pro Zeitschlitz bei 24 kHz
const sameCall=(a,b)=>a?.source===b?.source && a?.target===b?.target && a?.group===b?.group;

// Die Sprachrahmen eines Bursts ergeben 3 x 20 ms bei 8 kHz.
// Die Ausgabe bleibt auch ohne Synchronisation exakt so lang wie der Eingang.
export class DmrDecoder {
    slots=[fresh(),fresh()];
    events=[];
    selected=0;
    active=-1;
    buffer=new Float32Array(4096);
    head=0;
    tail=0;
    constructor(rate) {
        this.rate=rate;
        this.symbols=new Symbols(rate,b=>this.burst(b));
    }
    resetVoice(i) {
        if (this.active===i) {
            this.active=-1;
            this.tail=this.head=0;
        }
        this.voice?.reset(i);
    }
    setCall(i,lc) {
        const s=this.slots[i];
        if (!sameCall(s.call,lc)) this.resetVoice(i);
        s.call=lc;
        if (lc?.privacy) this.block(i);
    }
    block(i) {
        this.slots[i].blocked=true;
        this.resetVoice(i);
    }
    report(i,b,kind,extra) {
        const s=this.slots[i];
        this.events.push({slot:i+1,cc:s.cc,quality:b.quality,kind,direct:s.direct,
            ...s.call,...extra,privacy:s.blocked});
    }
    burst(b) {
        const i=b.id<2 ? timeSlot(b.cach) : b.id<4 ? 0 : (b.id-4)>>1;
        const s=this.slots[i];
        const data=b.id&1 ? dataBurst(b.bits) : null;
        if (b.id&1 && !data) return false;
        if (s.until<b.t || (data && s.cc!=null && s.cc!==data.cc)) {
            this.resetVoice(i);
            Object.assign(s,fresh(),{cc:null});
        }
        s.direct=b.id>=2 && b.id<4;
        s.parts=[];
        s.until=b.t+2*duration;
        if (data) {
            s.cc=data.cc;
            s.next=0;
            if (data.type===1) {
                s.blocked=false;
                this.setCall(i,data.lc);
                this.report(i,b,'start');
            } else if (data.type===0) {
                this.block(i);
                this.report(i,b,'privacy');
            } else {
                if (data.type===2 && data.lc) this.setCall(i,data.lc);
                this.report(i,b,data.type===2?'end':data.type===9?'idle':'data',{...data.address,type:data.type});
                s.call=null;
                s.blocked=false;
                if (this.active===i) this.active=-1;
                this.voice?.reset(i);
            }
            return;
        }
        s.next=b.t+duration;
        s.sequence=0;
        s.lock=b;
        this.speech(i,b);
    }
    follow(i) {
        const s=this.slots[i], b=this.symbols.follow(s.lock,s.next);
        s.next=++s.sequence<5 ? b.t+duration : 0;
        const code=qr.decode((read(b.bits,108,8)<<8)|read(b.bits,148,8));
        if (b.quality<45 || code==null) { s.parts=[]; return; }
        if (s.cc!=null && s.cc!==(code>>3)) { s.parts=[]; return; }
        s.cc=code>>3;
        if (code&4) this.block(i);
        const lcss=code&3, part=b.bits.slice(116,148);
        if (lcss===1) s.parts=part;
        else if (lcss===3 && (s.parts.length===32 || s.parts.length===64)) s.parts.push(...part);
        else if (lcss===2 && s.parts.length===96) {
            const lc=embedded(s.parts.concat(part));
            if (lc) this.setCall(i,lc);
            s.parts=[];
        } else s.parts=[];
        s.until=b.t+2*duration;
        this.speech(i,b);
    }
    speech(i,b) {
        const s=this.slots[i];
        // Erst nach gepruefter Header- oder eingebetteter Rufinformation
        // abspielen. Keine Annahme ueber den Schutz bei Einstieg mitten im Ruf.
        const eligible=s.call && !s.blocked && (!this.selected || this.selected===i+1);
        if (eligible && (this.active<0 || this.slots[this.active].until<b.t)) {
            this.active=i;
            this.voice ??= new Vocoder();
            this.voice.reset(i);
        }
        const audible=!!eligible && this.active===i;
        let errors;
        if (audible) {
            const bits=b.bits.slice(0,108).concat(b.bits.slice(156));
            errors=0;
            if (this.tail-this.head>960) this.tail=this.head=0;
            if (this.tail<=this.head) this.tail=this.head=0;
            for (let k=0;k<216;k+=72) {
                const frame=this.voice.decode(i,bits.slice(k,k+72));
                errors+=frame.errors;
                // Laute Silben weich begrenzen, bevor der Audiofilter greift.
                for (const sample of frame.pcm) this.buffer[this.tail++&4095]=Number.isFinite(sample)?Math.tanh(sample/9000):0;
            }
        }
        this.report(i,b,'voice',{audible,errors});
    }
    process(samples,select=0) {
        if (select!==this.selected) {
            this.selected=select;
            // Beim Wechsel auf Auto einen laufenden Ruf nicht unterbrechen.
            if (select && this.active!==select-1) {
                this.tail=this.head=0;
                this.active=-1;
            }
        }
        this.events=[];
        const out=new Float32Array(samples.length), step=8000/this.rate;
        for (let n=0;n<out.length;n++) {
            this.symbols.write(samples[n]);
            for (let i=0;i<2;i++) {
                const next=this.slots[i].next;
                if (next && this.symbols.time>=next+2) this.follow(i);
            }
            if (this.head>=this.tail) continue;
            const p=Math.floor(this.head), value=this.buffer[p&4095];
            const next=p+1<this.tail ? this.buffer[(p+1)&4095] : value;
            out[n]=value+(this.head-p)*(next-value);
            this.head+=step;
        }
        return out;
    }
}
