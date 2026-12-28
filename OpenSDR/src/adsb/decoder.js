import { DigitalPassband } from '../digital-passband.js';
import { extendedSquitter } from './messages.js';
import { uatMessage } from './uat.js';

const sync='111010101100110111011010010011100010'; // EACDDA4E2
const phases=[0,-.25,.25,-.5,.5,.75,-.75];
function at(a,t) {
    const i=Math.floor(t);
    return a[i]+(a[i+1]-a[i])*(t-i);
}

// Die beiden Halbbits dauern je 0,5 us. Auch bei einer nicht ganzzahligen
// Anzahl von Samples pro Bit immer vom selben Zeitursprung aus messen.
function ppm(a,stop,us,emit,k) {
    const b=Math.round(us), c=Math.round(3.5*us), d=Math.round(4.5*us);
    const g1=Math.round(2*us), g2=Math.round(2.5*us), g3=Math.round(5.5*us);
    const g4=Math.round(6*us),g5=Math.round(6.5*us),g6=Math.round(7*us);
    const frame=new Uint8Array(14);
    scan: for (;k<stop;k++) {
        if (a[k]<=1e-8 || a[k]<a[k+g1] || a[k]<a[k+g4]) continue;
        const p1=a[k],p2=Math.max(a[k+b],a[k+b+1]);
        const p3=Math.max(a[k+c],a[k+c+1]),p4=Math.max(a[k+d],a[k+d-1]);
        const sum=p1+p2+p3+p4;
        if (Math.min(p1,p2,p3,p4)<sum*.09 ||
            sum<1.7*(a[k+g1]+a[k+g2]+a[k+g3]+a[k+g4]+a[k+g5]+a[k+g6])) continue;
        for (const phase of phases) {
            const start=k+phase+8*us;
            for (let byte=0;byte<14;byte++) {
                let v=0;
                for(let bit=0;bit<8;bit++) {
                    const t=start+(8*byte+bit)*us;
                    v=2*v+Number(at(a,t)>at(a,t+us*.5));
                }
                frame[byte]=v;
                if (!byte && (v>>3)!==17 && (v>>3)!==18) break;
                if (byte===13) {
                    const row=extendedSquitter(frame);
                    if (row) {
                        // Kontrast der tatsaechlich abgetasteten Halbbits,
                        // nur fuer ein per CRC bestaetigtes Telegramm.
                        let contrast=0,total=0;
                        for (let i=0;i<112;i++) {
                            const t=start+i*us, x=at(a,t), y=at(a,t+.5*us);
                            contrast+=Math.abs(x-y);
                            total+=x+y;
                        }
                        emit(row,k,total ? Math.round(100*contrast/total) : 0);
                        k+=Math.floor(us*119);
                        continue scan;
                    }
                }
            }
        }
    }
    return k;
}

// 978 MHz: Phasendifferenz zwischen aufeinanderfolgenden I/Q-Samples.
// Das Synchronwort liefert auch die Schwelle bei einem kleinen Frequenzversatz.
function uat(a,stop,step,emit,k) {
    const frame=new Uint8Array(48);
    const offsets=Int32Array.from(sync,(_,i)=>Math.round(i*step));
    const signature=Uint8Array.from(sync,Number);
    for (;k<stop;k++) {
        let errors=0;
        for (let bit=0;bit<36;bit++) {
            if ((a[k+offsets[bit]]>0)!==!!signature[bit] && ++errors>4) break;
        }
        if (errors>4) continue;
        let hi=0,lo=0,n=0;
        for (let bit=0;bit<36;bit++) {
            if (signature[bit]) { hi+=a[k+offsets[bit]]; n++; }
            else lo+=a[k+offsets[bit]];
        }
        hi/=n; lo/=36-n;
        if (hi-lo<.65) continue;
        const center=(hi+lo)/2;
        for (const phase of phases) {
            for (let j=0;j<48;j++) {
                let v=0;
                for (let i=0;i<8;i++) v=2*v+Number(at(a,k+phase+(36+8*j+i)*step)>center);
                frame[j]=v;
            }
            const long=uatMessage(frame);
            const row=long || uatMessage(frame.subarray(0,30));
            if (row) {
                // Phasenabweichung vom naechsten der beiden gemessenen
                // Referenztoene relativ zum halben Tonabstand.
                const size=long ? 384 : 240;
                let error=0;
                for (let i=0;i<size;i++) {
                    const x=at(a,k+phase+(36+i)*step);
                    error+=Math.min(1,Math.min(Math.abs(x-hi),Math.abs(x-lo))*2/(hi-lo));
                }
                emit(row,k,Math.round(100*(1-error/size)));
                k+=Math.floor(step*272);
                break;
            }
        }
    }
    return k;
}

export class AdsbDecoder {
    filter=new DigitalPassband();
    samples=new Float32Array(0);
    next=1;
    used=1; // Platz vor der ersten Flanke fuer die fruehe Abtastphase.
    prevI=0;
    prevQ=0;
    constructor(rate,uatChannel=false) {
        this.rate=rate;
        this.uat=uatChannel;
        this.scale=uatChannel ? rate*24/25e6 : rate/1e6;
        this.tail=Math.ceil((uatChannel ? 420 : 120)*this.scale)+3;
    }
    // Der Worker besitzt die I/Q-Kopien. Fertige Telegramme nur einmal
    // melden, den unvollstaendigen Blockrand immer bis zum Folgetakt halten.
    push(I,Q,emit,width=this.rate) {
        this.filter.set(this.rate,width);
        this.filter.process(I,Q);
        const length=this.used+I.length;
        if (this.samples.length<length) {
            const next=new Float32Array(length+this.tail);
            next.set(this.samples.subarray(0,this.used));
            this.samples=next;
        }
        const a=this.samples;
        if (this.uat) {
            let x=this.prevI,y=this.prevQ;
            for(let i=0;i<I.length;i++) {
                const u=I[i],v=Q[i];
                a[this.used+i]=Math.atan2(x*v-y*u,x*u+y*v);
                x=u; y=v;
            }
            this.prevI=x; this.prevQ=y;
        } else {
            for(let i=0;i<I.length;i++) a[this.used+i]=Math.sqrt(I[i]*I[i]+Q[i]*Q[i]);
        }
        this.used=length;
        if (length<=this.tail+1) return;
        const stop=length-this.tail;
        // Ein gerade erkanntes Telegramm kann bis in den Restblock reichen.
        const next=(this.uat ? uat : ppm)(a,stop,this.scale,emit,this.next);
        this.next=next-(stop-1);
        a.copyWithin(0,stop-1,length);
        this.used=this.tail+1;
    }
}
