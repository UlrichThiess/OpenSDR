import { baud, carrier, frame, preamble, phase, sync, training, dataSlots, cos, sin } from './frame.js';
import { DataDecoder } from './coding.js';

const tau = 2*Math.PI, period = 2*frame;
const pn = Float64Array.from(phase,k=>cos[k]);

// Das reale Audiosignal direkt auf zwei komplexe Werte je Symbol bringen.
// 32 Teilphasen halten den Takt auch bei krummen Kiwi-Abtastraten ein.
function kernels(rate,radius) {
    return Array.from({length:32},(_,n)=>{
        const re = [], im = [];
        for (let k=-radius;k<=radius;k++) {
            const t = (k-n/32)/rate, x = Math.PI*t*baud;
            const weight = (x ? Math.sin(x)/x : 1)*(.5+.5*Math.cos(Math.PI*k/radius))*2*baud/rate;
            re.push(weight*Math.cos(tau*carrier*t));
            im.push(-weight*Math.sin(tau*carrier*t));
        }
        return {re,im};
    });
}

// Suche mit Phasendifferenzen. Ein konstanter Frequenzversatz dreht
// alle Differenzen gleich und verhindert deshalb keinen Treffer.
function search(r,j,last) {
    let best = .29*sync.length, pos = -1;
    for (let offset=0;offset<=last;offset++) {
        let x=0, y=0;
        for (let k=0;k<sync.length;k++) {
            const i = offset+2*k;
            const a=r[i], b=j[i], c=r[i+2], d=j[i+2];
            const w = 2*sync[k]/(a*a+b*b+c*c+d*d+1e-20);
            x += (a*c+b*d)*w;
            y += (a*d-b*c)*w;
        }
        const score = Math.sqrt(x*x+y*y);
        if (score>best) { best = score; pos = offset; }
    }
    return pos;
}

function offsetHz(r,j,at) {
    let best=0, hz=0;
    for (let f=-90;f<=90;f+=10) {
        let a=0, b=0;
        for (let k=0;k<preamble;k++) {
            const x=r[at+2*k], y=j[at+2*k], angle=tau*k*f/baud;
            const c=pn[k]*Math.cos(angle), s=pn[k]*Math.sin(angle);
            a += x*c+y*s;
            b += y*c-x*s;
        }
        if (a*a+b*b>best) { best = a*a+b*b; hz = f; }
    }
    // Feinabgleich aus der Wiederholung nach 31 Symbolen.
    let a=0, b=0;
    for (let k=0;k<preamble-31;k++) {
        const i=at+2*k;
        a += r[i]*r[i+62]+j[i]*j[i+62];
        b += r[i]*j[i+62]-j[i]*r[i+62];
    }
    const turns = Math.atan2(b,a)/tau;
    return (turns+Math.round(hz*31/baud-turns))*baud/31;
}

// Trainingssymbole ohne Nutzdaten auswerten. Die mittlere normierte
// Korrelation geht auch in die Anzeige ein, unabhaengig vom Datenformat.
function reference(r,j,from,to,side) {
    let a=0, b=0, power=0;
    for (let k=from;k<to;k++) {
        const c=cos[phase[k]], s=side*sin[phase[k]];
        const x=r[2*k], y=j[2*k];
        a += x*c+y*s;
        b += y*c-x*s;
        power += x*x+y*y;
    }
    return {angle:Math.atan2(b,a), level:Math.hypot(a,b)/(to-from),
        score:power ? Math.sqrt((a*a+b*b)/((to-from)*power)) : 0};
}

// Kurzer komplexer Entzerrer mit halbem Symbolabstand. Nur bekannte
// Zeichen zum Lernen verwenden, damit die PSK-Entscheidungen unabhaengig bleiben.
function equalize(r,j) {
    const wr=new Float64Array(9), wi=new Float64Array(9);
    wr[4]=1;
    let a,b;
    function apply(k,adapt) {
        a = b = 0;
        let energy=.01;
        for (let t=0;t<9;t++) {
            const p=2*k+t-4, x=r[p]||0, y=j[p]||0;
            a += wr[t]*x-wi[t]*y;
            b += wi[t]*x+wr[t]*y;
            energy += x*x+y*y;
        }
        if (!adapt) return;
        const u=(cos[phase[k]]-a)*.25/energy, v=(sin[phase[k]]-b)*.25/energy;
        for (let t=0;t<9;t++) {
            const p=2*k+t-4, x=r[p]||0, y=j[p]||0;
            wr[t] += x*u+y*v;
            wi[t] += x*v-y*u;
        }
    }
    for (let pass=0;pass<4;pass++) for (const k of training) if (k>=2) apply(k,true);
    const data=new Float32Array(2*dataSlots.length);
    let pos=0;
    for (const k of dataSlots) {
        apply(k,false);
        const c=cos[phase[k]], s=sin[phase[k]];
        data[pos++] = a*c+b*s;
        data[pos++] = b*c-a*s;
    }
    return data;
}

function demodulate(real,imag,start) {
    const hz=offsetHz(real,imag,start);
    if (Math.abs(hz)>100) return null;
    const r=new Float64Array(period), j=new Float64Array(period);
    for (let k=0;k<period;k++) {
        const angle=Math.PI*hz*k/baud, c=Math.cos(angle), s=Math.sin(angle);
        r[k]=real[start+k]*c+imag[start+k]*s;
        j[k]=imag[start+k]*c-real[start+k]*s;
    }
    const head=reference(r,j,0,preamble,1);
    if (head.score<.57) return null;
    const pilots=side=>[112,160,208].map(k=>reference(r,j,k,k+16,side));
    const direct=pilots(1), mirror=pilots(-1);
    const sum=refs=>refs.reduce((sum,v)=>sum+v.score,0);
    const side=sum(direct)>=sum(mirror) ? 1 : -1;
    const refs=side===1 ? direct : mirror;
    if (sum(refs)<1.65 || refs.some(v=>v.score<.32)) return null;
    const quality = (head.score*80+sum(refs)*16)/128;
    // Zwischen den Trainingsbloecken Phase und Pegel nachfuehren.
    const gains=[reference(r,j,0,40,1),reference(r,j,40,80,1),...refs];
    const centres=[39,119,239,335,431];
    for (let k=0,n=0;k<period;k++) {
        if (n<3 && k>centres[n+1]) n++;
        const left=gains[n], right=gains[n+1];
        const diff=right.angle-left.angle;
        const t=(k-centres[n])/(centres[n+1]-centres[n]);
        const angle=left.angle+t*Math.atan2(Math.sin(diff),Math.cos(diff));
        const scale=Math.max(head.level*.25,left.level+Math.max(0,Math.min(1,t))*(right.level-left.level));
        const c=Math.cos(angle)/scale, s=Math.sin(angle)/scale;
        const x=r[k], y=j[k];
        r[k]=x*c+y*s;
        j[k]=side*(y*c-x*s);
    }
    return {data:equalize(r,j),quality,hz};
}

export class StanagDecoder {
    constructor(rate,profile='auto') {
        if (!(rate>=7200 && rate<=192000)) throw Error('rate');
        this.rate=rate;
        this.requested=profile;
        this.radius=Math.ceil(4*rate/baud);
        this.filter=kernels(rate,this.radius);
        this.audio=new Float32Array(this.radius);
        this.next=this.radius;
        this.total=0;
        this.real=new Float32Array(period+16);
        this.imag=new Float32Array(period+16);
        this.used=0;
        this.reset();
    }
    reset() {
        // Bei Rauschen die leeren Interleaver-Puffer weiterverwenden.
        if (this.frames || !this.channel) this.channel=new DataDecoder(this.requested);
        this.frames=this.quality=0;
        this.locked=false;
        this.first=null;
    }
    advance() {
        const {real,imag,used}=this;
        const at=search(real,imag,this.frames ? 12 : used-2*preamble);
        if (at<0) {
            this.reset();
            return used-2*preamble;
        }
        if (at+period>used) return at-6;
        const block=demodulate(real,imag,at);
        if (!block) {
            this.reset();
            return at+2;
        }
        this.frames++;
        this.locked=this.frames>=2;
        this.quality=Math.round(this.frames===1 ? 100*block.quality : .75*this.quality+25*block.quality);
        this.offsetHz=block.hz;
        const bits=this.channel.push(block.data);
        if (!this.locked) this.first=bits;
        else {
            if (this.first) this.bits.push(...this.first);
            this.first=null;
            this.bits.push(...bits);
        }
        return at+period-6;
    }
    push(samples) {
        this.bits=[];
        const {rate,radius}=this;
        const audio=new Float32Array(this.audio.length+samples.length);
        audio.set(this.audio);
        audio.set(samples,this.audio.length);
        let pos=this.next;
        while (Math.floor(pos)+radius<audio.length) {
            const base=Math.floor(pos)-radius;
            const {re,im}=this.filter[Math.floor((pos%1)*32)];
            let x=0,y=0;
            for (let i=0;i<re.length;i++) {
                x += audio[base+i]*re[i];
                y += audio[base+i]*im[i];
            }
            const angle=tau*carrier*this.total/(2*baud), c=Math.cos(angle), s=Math.sin(angle);
            this.real[this.used]=x*c+y*s;
            this.imag[this.used]=y*c-x*s;
            this.total++;
            if (++this.used===this.real.length) {
                const skip=this.advance();
                this.real.copyWithin(0,skip);
                this.imag.copyWithin(0,skip);
                this.used-=skip;
            }
            pos += rate/(2*baud);
        }
        const keep=Math.floor(pos)-radius;
        this.audio=audio.slice(keep);
        this.next=pos-keep;
        return {locked:this.locked,quality:this.locked ? this.quality : 0,frames:this.frames,
            offsetHz:this.locked ? this.offsetHz : 0,profile:this.channel.profile,score:this.channel.score,bits:this.bits};
    }
}
