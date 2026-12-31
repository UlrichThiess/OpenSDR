import {bits,unpack,cach,golay,qr,encodeBptc,encodeEmbedded,parity} from './codec.js';
import {syncWords,levels,pulse} from './symbols.js';
import vowels from './vowels.js';

const sync=id=>Array.from(syncWords[id]).flatMap(c=>bits(parseInt(c,16),4));
export function controlBurst(lc,type,cc,id=1) {
    const payload=encodeBptc([...lc,...parity(lc,type)]);
    const slot=bits(golay.encode(cc*16+type),20);
    return [...payload.slice(0,98),...slot.slice(0,10),...sync(id),...slot.slice(10),...payload.slice(98)];
}
export function speechBurst(voice,fragment,cc,i,privacy=false,id=0) {
    const emb=bits(qr.encode((cc<<3)|(privacy?4:0)|[0,1,3,3,2,0][i]),16);
    const middle=i ? [...emb.slice(0,8),...fragment,...emb.slice(8)] : sync(id);
    return [...voice.slice(0,108),...middle,...voice.slice(108)];
}
export function demoBits() {
    // Zwei unabhaengige, rein synthetische Gruppenrufe. Kein Direktzugriff
    // auf den Decoder: auch das Testsignal durchlaeuft den I/Q-Empfaenger.
    const all=[], source=Uint8Array.from(atob(vowels),c=>c.charCodeAt(0));
    const calls=[[0,0,0,0,0,9,0,0,101],[0,0,0,0,1,6,0,0,102]];
    for (let frame=-3;frame<32;frame++) for (let slot=0;slot<2;slot++) {
        const lc=calls[slot];
        all.push(...cach(slot));
        if (frame<0 || frame>=30) {
            all.push(...controlBurst(lc,frame<0?1:2,1));
            continue;
        }
        const start=(slot*30+frame)*27, i=frame%6;
        const fragment=i===5?Array(32).fill(0):encodeEmbedded(lc).slice(32*(i-1),32*i);
        all.push(...speechBurst(unpack(source.subarray(start,start+27)),fragment,1,i));
    }
    return all;
}

export class DmrDemo {
    phase=0;
    pos=0;
    constructor(data=demoBits()) {
        // Acht Stuetzstellen pro Symbol, anschliessend auf die I/Q-Rate umsetzen.
        const n=data.length/2, wave=this.wave=new Float32Array(n*8);
        const shape=Array.from({length:81},(_,i)=>pulse((i-40)/8));
        for (let i=0;i<n;i++) {
            const level=levels[2*data[2*i]+data[2*i+1]];
            for (let j=0;j<shape.length;j++) wave[(8*i+j+wave.length-40)%wave.length]+=level*shape[j];
        }
    }
    read(I,Q,rate,offset=0) {
        const wave=this.wave, step=38400/rate, angle=2*Math.PI/rate;
        for (let i=0;i<I.length;i++) {
            const k=Math.floor(this.pos);
            const level=wave[k]+(this.pos-k)*(wave[(k+1)%wave.length]-wave[k]);
            this.phase+=angle*(648*level+offset);
            this.pos+=step;
            if (this.pos>=wave.length) this.pos-=wave.length;
            I[i]=.6*Math.cos(this.phase); Q[i]=.6*Math.sin(this.phase);
        }
        this.phase%=2*Math.PI;
    }
}
