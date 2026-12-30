import { baud, carrier, cos, sin, phase, dataSlots, symbols } from './frame.js';

// Periodisches 1200-S-Testsignal. Der echte Empfangsweg erhaelt nur I/Q.
function demoFrame() {
    const bytes = new TextEncoder().encode('OPENSDR 4285  \r\n');
    const coded=[];
    let register=0;
    for (let pass=0;pass<2;pass++) {
        coded.length=0;
        for (const byte of bytes) for (let n=7;n>=0;n--) {
            register=((register<<1)|(byte>>n&1))&127;
            for (const mask of [0o155,0o117]) {
                let bit=0;
                for (let x=register&mask;x;x>>=1) bit^=x&1;
                coded.push(bit);
            }
        }
    }
    const tx=new Uint8Array(256);
    for (let i=0;i<256;i++) {
        const row=(i*9)%32;
        tx[((i&~31)+row*64+row)%256]=coded[i];
    }
    const frame=phase.slice();
    dataSlots.forEach((slot,i)=>{frame[slot]=(frame[slot]+symbols[2][2*tx[i*2]+tx[i*2+1]])%8;});
    return frame;
}

export class StanagDemo {
    frame=demoFrame();
    time=0;
    read(I,Q,rate) {
        const step=2*Math.PI*carrier/rate, c=Math.cos(step), s=Math.sin(step);
        let x=Math.cos(2*Math.PI*carrier*this.time), y=Math.sin(2*Math.PI*carrier*this.time);
        for (let i=0;i<I.length;i++) {
            const p=this.frame[Math.floor((this.time+i/rate)*baud)%256];
            I[i]=.35*(cos[p]*x-sin[p]*y);
            Q[i]=.35*(sin[p]*x+cos[p]*y);
            const next=x*c-y*s;
            y=x*s+y*c;
            x=next;
        }
        this.time+=I.length/rate;
    }
}
