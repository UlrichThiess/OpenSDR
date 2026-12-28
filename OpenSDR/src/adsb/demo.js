// Kuenstliche, lokal erzeugte Telegramme fuer TEST1234. Keine Live-Position.
const frames=[
    '8dabcdef085054d4c72cf4636825','8dabcdef583783f5c3b4e817c820',
    '8dabcdef5837876d67a9fc3bcf2b','8dabcdef9900790ca00000a8db54'
];
const uat='eacdda4e208abcdef442e6c0aec341b9801943c8000e596b3890cfc000000020000000000000044d110e1457bbc937ec6e8284ef3';
const binary=hex=>Array.from(hex,s=>parseInt(s,16).toString(2).padStart(4,'0')).join('');

export function demoBurst(hex,rate,uatChannel=false,delay=0) {
    const data=binary(hex);
    const bits=uatChannel ? data : '1010000101000000'+Array.from(data,x=>x==='1'?'10':'01').join('');
    const step=rate*(uatChannel ? 24/25e6 : .5e-6);
    const I=new Float32Array(Math.ceil(bits.length*step+delay)),Q=new Float32Array(I.length);
    let angle=0;
    for(let i=0;i<I.length;i++) {
        const bit=bits[Math.floor((i-delay)/step)];
        if (bit==null) continue;
        if (uatChannel) angle+=(bit==='1' ? 1 : -1)*Math.PI*.6/step;
        if (uatChannel || bit==='1') {
            I[i]=.6*Math.cos(angle);
            Q[i]=.6*Math.sin(angle);
        }
    }
    return {I,Q};
}

export class AdsbDemo {
    constructor(rate,hz) {
        this.rate=rate;
        this.hz=hz;
        const isUat=hz===978e6;
        this.bursts=(isUat ? [uat] : frames).map(hex=>demoBurst(hex,rate,isUat));
        this.index=0;
        this.offset=-100;
    }
    read(I,Q) {
        if (this.hz!==978e6 && this.hz!==1090e6) return;
        for(let i=0;i<I.length;) {
            const burst=this.bursts[this.index];
            if (this.offset<0) {
                const skip=Math.min(I.length-i,-this.offset);
                this.offset+=skip;
                i+=skip;
                continue;
            }
            const n=Math.min(I.length-i,burst.I.length-this.offset);
            I.set(burst.I.subarray(this.offset,this.offset+n),i);
            Q.set(burst.Q.subarray(this.offset,this.offset+n),i);
            i+=n;
            this.offset+=n;
            if (this.offset===burst.I.length) {
                this.index=(this.index+1)%this.bursts.length;
                this.offset=-Math.round(this.rate*.2);
            }
        }
    }
}
