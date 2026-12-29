import { aprsScheme } from './channels.js';

// UI-Testframes mit erfundenen Kennungen. Das Testsignal durchlaeuft
// dieselbe Demodulation, Filterung und Frame-Pruefung wie der Empfang.
export function aprsBits(source,text,destination='APRS') {
    function address(call,last) {
        const [name,ssid]=call.split('-');
        return [...Array.from(name.padEnd(6),c=>c.charCodeAt(0)<<1),0x60|(+ssid<<1)|Number(last)];
    }
    const bytes=[...address(destination,false),...address(source,true),3,240,...Array.from(text,c=>c.charCodeAt(0))];
    let crc=65535;
    for (const b of bytes) {
        crc^=b;
        for (let k=0;k<8;k++) crc=(crc&1)?(crc>>>1)^0x8408:crc>>>1;
    }
    bytes.push(~crc&255,(~crc>>>8)&255);
    const flag=[0,1,1,1,1,1,1,0];
    const bits=Array(22).fill(flag).flat();
    let ones=0;
    for (const b of bytes) for (let k=0;k<8;k++) {
        const bit=(b>>k)&1;
        bits.push(bit);
        ones=bit?ones+1:0;
        if (ones===5) { bits.push(0); ones=0; }
    }
    bits.push(...flag,...flag,...flag);
    let tone=0;
    return bits.map(bit=>tone^=1-bit);
}

export class AprsDemo {
    constructor(hz) {
        this.scheme=aprsScheme(hz);
        this.fm=this.scheme==='NBFM';
        this.baud=this.fm?1200:300;
        this.audio=this.phase=this.bit=this.sequence=0;
        this.next();
    }
    next() {
        const i=this.sequence++%24;
        const minutes=(35+Math.min(i,24-i)*.04).toFixed(2);
        this.bits=i%2 ? aprsBits('TEST2','!4755.20N/00741.40E-Test B') :
            aprsBits('TEST1-9','=4756.80N/007'+minutes+'E>'+(i<12?'090':'270')+'/021Test A');
    }
    read(I,Q,rate) {
        const step=2*Math.PI/rate;
        for (let k=0;k<I.length;k++) {
            if (this.bit>=this.baud*3) {
                this.bit-=this.baud*3;
                this.next();
            }
            if (this.bit<this.bits.length) {
                const high=this.bits[Math.floor(this.bit)];
                if (this.fm) {
                    this.audio+=step*(high?2200:1200);
                    this.phase+=step*2600*Math.sin(this.audio);
                } else this.phase+=step*(high?1800:1600)*(this.scheme==='LSB'?-1:1);
                I[k]=.45*Math.cos(this.phase);
                Q[k]=.45*Math.sin(this.phase);
            } else I[k]=Q[k]=0;
            this.bit+=this.baud/rate;
        }
    }
}
