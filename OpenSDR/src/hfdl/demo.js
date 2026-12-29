// SPDX-License-Identifier: GPL-3.0-or-later
// Synthetisches Testsignal, BPSK 600 bit/s, Einzelschlitz.
// Referenzfolgen und Interleaver nach dumphfdl/src/hfdl.c (Tomasz Lemiech).
const sync='0101101110111100011101000101011100000011110110011000100100111001111100100000100011010101001101101001010000101100001100101111111';
const mode='1010110100100101001111001000110101000011111110111011011110100010110010111110001000000110011011000111001110101110000100110000010';
const training='000100110101111';
const parity=n=>{
    n^=n>>4;
    n^=n>>2;
    return (n^(n>>1))&1;
};
export function withFcs(bytes) {
    let crc=65535;
    for (const byte of bytes) {
        crc^=byte;
        for (let i=0;i<8;i++) crc=crc&1 ? (crc>>1)^0x8408 : crc>>1;
    }
    return [...bytes,(~crc)&255,(~crc>>8)&255];
}

export function demoPacket(lat=48,lon=7.6,utcSeconds=0) {
    const report=new Uint8Array(48);
    report.set([0x0d,0xff,0xd1,...new TextEncoder().encode('TST001')]);
    const a=Math.round(lat*0x7ffff/180), b=Math.round(lon*0x7ffff/180);
    report.set([a,a>>8,((a>>16)&15)|(b<<4),b>>4,b>>12],9);
    report.set([utcSeconds>>1,utcSeconds>>9],14);
    const packet=withFcs(report);
    return Uint8Array.from([...withFcs([7,0x87,42,0,3,0,packet.length-1]),...packet]);
}

// ADS-C-Basisbericht und Erdbezug im Testsignal. Auch die Flugwerte
// durchlaufen den Modem-, ACARS- und ADS-C-Decoder samt Pruefsummen.
function demoFlight(seconds) {
    const lon=(7.6+seconds*.00332+180)%360-180; // 480 kn ostwaerts bei 48 Grad Nord
    const bits=(n,width)=>(Math.round(n)&((1<<width)-1)).toString(2).padStart(width,'0');
    const basic=bits(7,8)+bits(48*2**20/180,21)+bits(lon*2**20/180,21)+bits(35000/4,16)+bits(seconds%3600*8,15)+bits(0,7);
    const earth=bits(14,8)+bits(1024,13)+bits(480*2,13)+bits(0,14);
    const report=(basic+earth).match(/.{8}/g).map(s=>parseInt(s,2));
    const encode=s=>new TextEncoder().encode(s);
    const hex=(n,width)=>n.toString(16).padStart(width,'0').toUpperCase();
    let crc=65535;
    for (const byte of [...encode('ADS.D-TEST'),...report]) {
        crc^=byte<<8;
        for (let i=0;i<8;i++) crc=((crc<<1)^((crc&0x8000)?0x1021:0))&65535;
    }
    const body='TEST.ADS.D-TEST'+report.map(n=>hex(n,2)).join('')+hex(~crc&65535,4);
    const acars=encode('2.D-TEST!B61\x02001ATST001'+body+'\x03');
    crc=0;
    for (const byte of acars) {
        crc^=byte;
        for (let i=0;i<8;i++) crc=crc&1 ? (crc>>1)^0x8408 : crc>>1;
    }
    const packet=withFcs([0x1d,255,255,1,...acars,crc&255,crc>>8,127]);
    return Uint8Array.from([...withFcs([7,0x87,42,0,3,0,packet.length-1]),...packet]);
}

function symbols(packet) {
    const coded=new Uint8Array(2160);
    let shift=0;
    for (let i=0;i<1080;i++) {
        shift=(shift<<1 | ((packet[i>>3]>>(i&7))&1))&127;
        for (let k=0;k<2;k++) {
            const j=i*2+k;
            coded[Math.floor(j/40)*40+(9*j)%40]=parity(shift&(k ? 0x4f : 0x6d));
        }
    }
    let bits='0'.repeat(448)+sync+sync+mode+mode.slice(0,15)+training.repeat(9);
    let lfsr=0;
    for (let i=0;i<coded.length;i++) {
        if (i%120===0) lfsr=0x4d4b;
        const bit=((lfsr>>14)^lfsr)&1;
        lfsr=(lfsr<<1 | bit)&0x7fff;
        const col=(Math.floor(i/40)+54-(17*i)%54)%54;
        bits+=coded[40*col+i%40]^bit;
        if (i%30===29) bits+=training;
    }
    return Float32Array.from(bits,b=>b==='1' ? -.55 : .55);
}

export class HfdlDemo {
    clock=0;
    phase=0;
    frame=0;
    data=symbols(demoFlight(0));
    read(I,Q,rate) {
        const step=2*Math.PI*1440/rate;
        for (let i=0;i<I.length;i++) {
            const v=this.data[Math.floor(this.clock/rate)] || 0;
            I[i]=v*Math.cos(this.phase);
            Q[i]=v*Math.sin(this.phase);
            this.phase+=step;
            if (this.phase>=2*Math.PI) this.phase-=2*Math.PI;
            this.clock+=1800;
            if (this.clock>=5400*rate) {
                this.clock-=5400*rate;
                this.data=symbols(demoFlight(++this.frame*3));
            }
        }
    }
}
