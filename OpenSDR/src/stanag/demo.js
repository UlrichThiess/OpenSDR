import { baud, carrier, cos, sin, phase, dataSlots, symbols } from './frame.js';
import { stanagChannels, stanagScheme } from './channels.js';

// An den ITA2-Kanaelen zwei 600-L-Rahmen, sonst das bisherige ASCII-Signal.
// Die Modulation erhaelt keinen Zugang zum Textdecoder.
function testBits(format) {
    const bits=[];
    if (format==='5N1' || format==='5E1') {
        // LTRS, OPENSDR, Leerzeichen, FIGS, 4285, CR LF.
        for (const code of [31,24,22,1,12,5,9,10,4,27,10,19,6,16,8,2]) {
            bits.push(0);
            let odd=0;
            for (let i=0;i<5;i++) {
                const bit=code>>i&1;
                bits.push(bit);
                odd^=bit;
            }
            if (format==='5E1') bits.push(odd);
            bits.push(1);
        }
        while (bits.length<128) bits.push(1);
    } else {
        for (const byte of new TextEncoder().encode('OPENSDR 4285  \r\n')) {
            for (let n=7;n>=0;n--) bits.push(byte>>n&1);
        }
    }
    return bits;
}

function demoFrames(format) {
    const bits=testBits(format);
    const ita=format==='5N1' || format==='5E1';
    const width=ita ? 1 : 2, step=ita ? 12 : 2;
    const coded=[];
    let register=0;
    for (let pass=0;pass<2;pass++) {
        coded.length=0;
        for (const bit of bits) {
            register=((register<<1)|bit)&127;
            for (const mask of [0o155,0o117]) {
                let v=0;
                for (let x=register&mask;x;x>>=1) v^=x&1;
                coded.push(v);
            }
        }
    }
    const tx=new Uint8Array(256);
    for (let i=0;i<tx.length;i++) {
        const row=(i*9)%32;
        tx[((i&~31)+row*step*32+row)%tx.length]=coded[i];
    }
    const frames=new Uint8Array(phase.length*2/width);
    let pos=0;
    for (let start=0;start<frames.length;start+=phase.length) {
        frames.set(phase,start);
        for (const slot of dataSlots) {
            const index=ita ? tx[pos++] : 2*tx[pos++]+tx[pos++];
            frames[start+slot]=(phase[slot]+symbols[width][index])%8;
        }
    }
    return frames;
}

export class StanagDemo {
    constructor(hz) {
        this.frame=demoFrames(stanagChannels.find(c=>c.hz===hz)?.frame);
        this.side=stanagScheme(hz)==='LSB' ? -1 : 1;
        this.time=0;
    }
    read(I,Q,rate) {
        const step=2*Math.PI*carrier/rate, c=Math.cos(step), s=Math.sin(step);
        let x=Math.cos(2*Math.PI*carrier*this.time), y=Math.sin(2*Math.PI*carrier*this.time);
        for (let i=0;i<I.length;i++) {
            const p=this.frame[Math.floor((this.time+i/rate)*baud)%this.frame.length];
            I[i]=.35*(cos[p]*x-sin[p]*y);
            Q[i]=this.side*.35*(sin[p]*x+cos[p]*y);
            const next=x*c-y*s;
            y=x*s+y*c;
            x=next;
        }
        this.time+=I.length/rate;
    }
}
