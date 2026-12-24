// Eigenstaendiger I/Q-Testtraeger. Start kurz vor der Minutenmarke,
// festes Winterdatum mit fortlaufenden Sendeminuten.
function minuteBits(date) {
    const bits = new Uint8Array(59);
    bits[18] = bits[20] = 1;
    for (const [pos,value] of [[21,date.getUTCMinutes()],[29,date.getUTCHours()],[36,date.getUTCDate()],
        [42,date.getUTCDay()||7],[45,date.getUTCMonth()+1],[50,date.getUTCFullYear()%100]]) {
        let bcd = 16*Math.floor(value/10) + value%10;
        for (let i=pos; bcd; i++, bcd >>= 1) bits[i] = bcd&1;
    }
    for (const [start,end] of [[21,28],[29,35],[36,58]]) {
        for (let i=start;i<end;i++) bits[end] ^= bits[i];
    }
    return bits;
}
export class Dcf77Demo {
    constructor() {
        this.time = Date.UTC(2026,11,24,12,34);
        this.second = 57;
        this.pos = 0;
        this.bits = minuteBits(new Date(this.time));
    }
    read(I,rate) {
        for (let i=0; i<I.length;) {
            const length = Math.min(I.length-i,rate-this.pos);
            const end = this.second === 59 ? 0 : (1+this.bits[this.second])*rate/10;
            const low = Math.min(length,Math.max(0,end-this.pos));
            I.fill(.09,i,i+low);
            I.fill(.6,i+low,i+length);
            i += length;
            this.pos += length;
            if (this.pos === rate) {
                this.pos = 0;
                if (++this.second === 60) {
                    this.second = 0;
                    this.time += 60000;
                    this.bits = minuteBits(new Date(this.time));
                }
            }
        }
    }
}
