// Digital Mobile Radio, 4FSK: 4800 Symbole/s mit +/-648 und +/-1944 Hz.
// Jeweils Sprach- und Datensynchronisation von Basisstation, Mobilstation,
// Direktruf auf Zeitschlitz 1 und Direktruf auf Zeitschlitz 2.
export const syncWords=[
    '755fd7df75f7','dff57d75df5d','7f7d5dd57dfd','d5d7f77fd757',
    '5d577f7757ff','f7fdd5ddfd55','7dffd5f55d5f','d7557f5ff7f5'
];
export const levels=[1,3,-1,-3];
const templates=syncWords.map((word,id)=>{
    const signs=Array.from(word).flatMap(v=>[parseInt(v,16)>>2,parseInt(v,16)&3]).map(v=>levels[v]/3);
    const sum=signs.reduce((x,y)=>x+y);
    return {id,signs,sum,variance:24-sum*sum/24,mask:signs.reduce((a,b)=>a*2+(b>0),0)};
});
function fewErrors(n) {
    if (n) n&=n-1;
    return !(n&(n-1));
}

export function pulse(x) {
    const a=.2;
    if (Math.abs(x)<1e-8) return 1+a*(4/Math.PI-1);
    if (Math.abs(Math.abs(x)-1/(4*a))<1e-8)
        return a/Math.SQRT2*((1+2/Math.PI)*Math.sin(Math.PI/(4*a))+(1-2/Math.PI)*Math.cos(Math.PI/(4*a)));
    return (Math.sin(Math.PI*x*(1-a))+4*a*x*Math.cos(Math.PI*x*(1+a)))/(Math.PI*x*(1-16*a*a*x*x));
}
const taps=Float32Array.from({length:51},(_,i)=>pulse((i-25)/5)/5);

// Die Symboluhr laeuft mit 24 kHz. So bleiben auch 44,1 und 96 kHz
// Eingaberate unabhaengig von Blockgroesse und Zeitschlitzgrenzen.
export class Symbols {
    time=0;
    phase=0;
    previous=0;
    filter=new Float32Array(64);
    ring=new Float32Array(2048);
    sync=new Float32Array(24);
    nextSearch=648;
    constructor(rate,receive) {
        this.step=rate/24000;
        this.receive=receive;
    }
    write(sample) {
        while (this.phase<1) {
            this.tick(this.previous+(sample-this.previous)*this.phase);
            this.phase+=this.step;
        }
        this.previous=sample;
        this.phase--;
    }
    tick(v) {
        const t=++this.time, f=this.filter;
        f[t&63]=v;
        let y=0;
        for (let i=0;i<taps.length;i++) y+=taps[i]*f[(t-i)&63];
        this.ring[t&2047]=y;
        if (t<this.nextSearch) return;
        // Auch die letzten Sprachsymbole hinter der Synchronfolge abwarten.
        const match=this.correlate(t);
        if (match && (!this.best || match.score>this.best.score)) {
            if (!this.best) this.decide=t+5;
            this.best=match;
        }
        if (this.best && t>=this.decide) {
            const best=this.best;
            this.best=null;
            const burst=this.slice(best);
            if (burst.quality>=48 && this.receive(burst)!==false) this.nextSearch=best.t+625;
        }
    }
    correlate(t) {
        let sum=0,power=0,mask=0;
        for (let i=0;i<24;i++) {
            const x=this.sync[i]=this.ring[(t+(i-77)*5)&2047];
            sum+=x; power+=x*x;
        }
        const mean=sum/24, variance=power-sum*mean;
        if (!(variance>1e-7)) return;
        for (let i=0;i<24;i++) mask=(mask<<1)|(this.sync[i]>mean);
        for (const ref of templates) {
            if (!fewErrors(ref.mask^mask)) continue;
            let cross=-mean*ref.sum;
            for (let i=0;i<24;i++) cross+=this.sync[i]*ref.signs[i];
            const score=cross*cross/(variance*ref.variance);
            if (score<.79 || cross<=0) return;
            const unit=cross/ref.variance/3;
            return {t,id:ref.id,score,unit,center:mean-unit*ref.sum/8};
        }
    }
    // Bei Sprachbloecken B bis F fehlt die normale Synchronfolge. Die
    // Nachfuehrung benutzt den kleinsten Abstand zu den vier Sollpegeln.
    follow(lock,t) {
        let best;
        for (let dt=-1;dt<=1;dt++) {
            const candidate=this.slice({...lock,t:t+dt});
            if (!best || candidate.quality>best.quality) best=candidate;
        }
        return best;
    }
    slice(lock) {
        const {unit,center,t}=lock, all=Array(288);
        let error=0;
        for (let i=0;i<144;i++) {
            const x=(this.ring[(t+(i-143)*5)&2047]-center)/unit;
            const value=x>2?1:x>=0?0:x< -2?3:2;
            all[2*i]=value>>1; all[2*i+1]=value&1;
            if (i>=12) error+=(x-levels[value])**2;
        }
        const quality=Math.max(0,Math.round(100-45*Math.sqrt(error/132)));
        return {...lock,bits:all.slice(24),cach:all.slice(0,24),quality};
    }
}
