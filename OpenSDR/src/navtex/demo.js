import { alphabet } from './decoder.js';

// Testsender mit kontinuierlicher Phase, inklusive Vorlauf und Zeitdiversitaet.
export function navtexBits(text) {
    const codes = [0x5a];
    let figures = false;
    for (const ch of text) {
        if (ch===' ') codes.push(0x5c);
        else if (ch==='\r' || ch==='\n') codes.push(ch==='\r' ? 0x78 : 0x6c);
        else {
            const numeric = !(ch>='A' && ch<='Z');
            if (figures!==numeric) codes.push(numeric ? 0x36 : 0x5a);
            figures = numeric;
            const index = (numeric ? "-?:$3!&#8\x07().,9014'57=2/6+" : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ').indexOf(ch);
            if (index<0) throw new Error('NAVTEX '+ch);
            codes.push(alphabet[index]);
        }
    }
    const words = [];
    for (let i=-12; i<codes.length+4; i++) words.push(codes[i] ?? 0x66,codes[i-2] ?? 0x0f);
    return words.flatMap(word=>Array.from({length:7},(_,bit)=>(word>>bit)&1));
}

export class NavtexDemo {
    constructor() {
        this.phase = this.bit = 0;
        this.bits = navtexBits('ZCZC ZE01\r\nOPENSDR NAVTEX TEST 12345\r\nNNNN\r\n');
    }
    read(I,Q,rate) {
        const step = 2*Math.PI*85/rate;
        for (let i=0; i<I.length; i++) {
            this.phase += this.bits[Math.floor(this.bit)] ? step : -step;
            I[i] = .4*Math.cos(this.phase);
            Q[i] = .4*Math.sin(this.phase);
            this.bit += 100/rate;
            if (this.bit>=this.bits.length) this.bit -= this.bits.length;
        }
    }
}
