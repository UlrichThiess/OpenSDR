// Synthetische RTCM-2-Woerter aus test/dgnss-signal.js. D29*/D30*
// am Ende wie am Anfang 00. Der Test durchlaeuft den I/Q-Empfangsweg.
const words = [
    0x1989fa74,0xf6041a,0x1ffe721,0x3c3b2ab6,
    0x1990fa71,0x3f09b7f7,0x2c2beeb5,0x2c6b2ed3,0x2b77eae9,0x2eab2ac7,
    0x2676058b,0x3f097bfa,0x1ffe721,0x3c3b2ab6,
    0x1990fa71,0x3f0937e8,0x13d4114a,0x1394d12c,0x14881516,0x1154d538,
    0x1989fa74,0xf70424,0x1ffe708,0x3c4d560,
    0x1990fa58,0xf7481f,0x2c2beeb5,0x2c6b2ed3,0x2b77eae9,0x2eab2ac7,
    0x2676058b,0x3f087bc4,0x1ffe708,0x3c4d560,
    0x1990fa58,0xf7c800,0x13d4114a,0x1394d12c,0x14881516,0x1154d538
];
const bits = words.flatMap(word=>Array.from({length:30},(_,i)=>(word >>> (29-i)) & 1));

export class DgnssDemo {
    phase = 0;
    clock = 0;
    bit = 0;
    read(I,Q,sampleRate,hz) {
        const rate = hz === 293500 ? 100 : hz === 284000 ? 200 : 0;
        if (!rate) return;
        const step = Math.PI*rate/(2*sampleRate);
        for (let k=0;k<I.length;k++) {
            this.phase += bits[this.bit] ? step : -step;
            I[k] = .45*Math.cos(this.phase);
            Q[k] = .45*Math.sin(this.phase);
            this.clock += rate;
            if (this.clock >= sampleRate) {
                this.clock -= sampleRate;
                this.bit = (this.bit+1)%bits.length;
            }
        }
    }
}
