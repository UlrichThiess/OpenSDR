import { parseFrame } from './packet.js';
import { hdlcPayload } from '../hdlc.js';

// Gleitender Tonvergleich ueber ein Symbol. Die Teilintegrale bleiben
// auch bei 44,1 kHz und unterschiedlich langen Audiobloecken taktrichtig.
const phases=8;
class Tone {
    constructor(hz,rate) {
        this.c=Math.cos(2*Math.PI*hz/rate);
        this.s=Math.sin(2*Math.PI*hz/rate);
        this.x=1;
        this.y=this.i=this.q=this.re=this.im=0;
        this.real=new Float64Array(phases);
        this.imag=new Float64Array(phases);
    }
    add(sample) {
        this.i+=sample*this.x;
        this.q+=sample*this.y;
        const x=this.x*this.c-this.y*this.s;
        this.y=this.y*this.c+this.x*this.s;
        this.x=x;
    }
    power(slot) {
        this.re+=this.i-this.real[slot];
        this.im+=this.q-this.imag[slot];
        this.real[slot]=this.i;
        this.imag[slot]=this.q;
        this.i=this.q=0;
        return this.re*this.re+this.im*this.im;
    }
}

class Channel {
    // Bis 10 Adressen, Steuerbyte, PID, 256 Nutzbytes und FCS mit Stopfbits.
    bits=new Uint8Array(3200);
    count=-1;
    flag=0;
    previous=false;
    contrast=0;
    push(level,confidence) {
        const bit=Number(this.previous===level);
        this.previous=level;
        this.flag=((this.flag<<1)|bit)&255;
        if (this.count>=0) {
            this.bits[this.count++]=bit;
            this.contrast+=confidence;
            if (this.count===this.bits.length || (this.flag&127)===127) this.count=-1;
        }
        if (this.flag!==126) return;
        const n=this.count;
        this.count=0;
        const quality=Math.round(100*this.contrast/n);
        this.contrast=0;
        if (n<160) return;
        const payload=hdlcPayload(this.bits,n-8,330,19);
        if (!payload) return;
        const packet=parseFrame(payload);
        if (packet) return {...packet,quality};
    }
}

export class AprsDecoder {
    constructor(rate,baud,emit) {
        this.rate=rate;
        this.baud=baud;
        this.emit=emit;
        this.low=new Tone(baud===300?1600:1200,rate);
        this.high=new Tone(baud===300?1800:2200,rate);
        // Mehrere Bitphasen und Schwellen gleichen unterschiedlich starke
        // Toene aus. Pro ausgestrahltem Paket nur den besten Treffer melden.
        this.lanes=Array.from({length:phases},()=>[new Channel(),new Channel(),new Channel()]);
        this.ticks=this.fraction=0;
    }
    push(samples) {
        for (const sample of samples) {
            this.low.add(sample);
            this.high.add(sample);
            this.fraction+=this.baud*phases;
            if (this.fraction<this.rate) continue;
            this.fraction-=this.rate;
            const slot=this.ticks++%phases;
            const a=this.low.power(slot), b=this.high.power(slot);
            const level=(a-b)/(a+b+1e-12);
            const confidence=Math.abs(level);
            const lanes=this.lanes[slot];
            for (let k=0;k<lanes.length;k++) {
                const packet=lanes[k].push(level>(k-1)*.32,confidence);
                if (packet && (!this.best || packet.quality>this.best.quality)) {
                    if (!this.best) this.until=this.ticks+phases;
                    this.best=packet;
                }
            }
            if (this.best && this.ticks>=this.until) {
                this.emit(this.best);
                this.best=null;
            }
        }
    }
}
