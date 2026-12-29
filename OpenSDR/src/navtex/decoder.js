// ITU-R M.476-5, Tabellen 1/2. B = oberer Ton, erstes Bit im LSB.
// Bei SITOR-B sind immer vier der sieben Elemente eines Zeichens B.
export const navtexTone = 1700;
export const navtexWidth = 340;
export const alphabet = [
    0x47, 0x72, 0x1d, 0x53, 0x56, 0x1b, 0x35, 0x69, 0x4d, 0x17, 0x1e, 0x65, 0x39,
    0x59, 0x71, 0x2d, 0x2e, 0x55, 0x4b, 0x74, 0x4e, 0x3c, 0x27, 0x3a, 0x2b, 0x63,
    0x78, 0x6c, 0x5a, 0x36, 0x5c, 0x6a
];
const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ\r\n';
const figures = "-?:$3!&#8\x07().,9014'57=2/6+\r\n";
const alpha = 0x0f, rep = 0x66, beta = 0x33;
const valid = new Uint8Array(128);
for (const code of [...alphabet,alpha,rep,beta]) valid[code] = 1;

// Gleitende Korrelation ueber ein Bit. Zehn Teilintegrale halten das
// Zeitraster auch bei nicht ganzzahligen Samples/ms und beliebigen Paketen.
class Tone {
    constructor(hz,rate) {
        this.cos = Math.cos(2*Math.PI*hz/rate);
        this.sin = Math.sin(2*Math.PI*hz/rate);
        this.x = 1;
        this.y = this.i = this.q = this.re = this.im = 0;
        this.real = new Float64Array(10);
        this.imag = new Float64Array(10);
    }
    add(v) {
        this.i += v*this.x;
        this.q += v*this.y;
        const x = this.x*this.cos - this.y*this.sin;
        this.y = this.y*this.cos + this.x*this.sin;
        this.x = x;
    }
    power(slot) {
        this.re += this.i-this.real[slot];
        this.im += this.q-this.imag[slot];
        this.real[slot] = this.i;
        this.imag[slot] = this.q;
        this.i = this.q = 0;
        return this.re*this.re + this.im*this.im;
    }
}

export class NavtexDecoder {
    constructor(rate, emit) {
        this.rate = rate;
        this.emit = emit;
        this.low = new Tone(navtexTone-85,rate);
        this.high = new Tone(navtexTone+85,rate);
        this.ms = this.fraction = 0;
        this.bits = new Float32Array(2048);
        this.unlock();
    }
    unlock() {
        this.next = this.candidate = null;
        this.locked = this.figures = this.cr = false;
        this.score = this.quality = this.misses = 0;
        this.line = '';
        this.ended = false;
        this.since = this.ms;
    }
    push(samples) {
        for (const sample of samples) {
            this.low.add(sample);
            this.high.add(sample);
            this.fraction += 1000;
            if (this.fraction < this.rate) continue;
            this.fraction -= this.rate;
            const t = ++this.ms;
            const a = this.high.power(t%10), b = this.low.power(t%10);
            this.bits[t&2047] = (a-b)/(a+b+1e-12);
            if (!this.locked) this.search(t);
            else if (t >= this.next+2) this.receive(this.next);
        }
    }
    word(end) {
        let code = 0;
        for (let i=0; i<7; i++) code = (code<<1) | (this.bits[(end-i*10)&2047]>0);
        return code;
    }
    contrast(t,count) {
        let sum = 0;
        for (let i=0; i<count; i++) sum += Math.abs(this.bits[(t-10*i)&2047]);
        return sum/count;
    }
    // Eine komplette DX/RX-Phase pro 140 ms. Einstieg auch mitten in
    // einer Sendung, aber nur bei mehreren verschiedenen bestaetigten Zeichen.
    search(t) {
        const c = this.candidate;
        if (c && t>=c.until) {
            this.locked = true;
            this.mask = c.mask;
            this.next = c.end+140;
            this.quality = Math.round(100*c.score);
            this.score = c.score;
            return;
        }
        const elapsed = t-this.since;
        if (elapsed < 420) return;
        const rx = this.word(t);
        const mask = valid[rx] ? 0 : 127;
        if (!valid[rx^mask]) return;
        let preamble = (rx^mask)===alpha;
        for (let i=0; preamble && i<3; i++) {
            preamble = (this.word(t-i*140)^mask)===alpha && (this.word(t-70-i*140)^mask)===rep;
        }
        if (!preamble) {
            if (elapsed<1260 || rx!==this.word(t-350)) return;
            let good = 1, different = false;
            for (let i=1; i<=6; i++) {
                const b = this.word(t-i*140);
                if (b===this.word(t-i*140-350) && valid[b^mask]) {
                    good++;
                    if (b!==rx) different = true;
                }
            }
            if (good<6 || !different) return;
        }
        const score = this.contrast(t,preamble ? 42 : 126);
        if (score>.55 && (!c || score>c.score)) this.candidate = {end:t,mask,score,until:c?.until ?? t+10};
    }
    receive(t) {
        // Zwischen Erstsendung und Wiederholung stehen vier weitere
        // Zeichen. Der Abstand gleicher Bitpositionen betraegt 350 ms.
        const dx = this.word(t-350)^this.mask, rx = this.word(t)^this.mask;
        const contrast = this.contrast(t,14);
        const early = this.contrast(t-2,14), late = this.contrast(t+2,14);
        this.next = t+140+(late>early+.035 ? 1 : early>late+.035 ? -1 : 0);
        const phase = rx===alpha && dx===rep;
        const confirmed = phase || (valid[dx] && dx===rx);
        const recovered = !!valid[dx] !== !!valid[rx];
        const weight = confirmed ? 1 : recovered ? .5 : 0;
        this.score = .8*this.score+.2*weight*contrast;
        this.quality = Math.round(100*this.score);
        if (confirmed) this.misses = 0;
        else if (++this.misses>=6) return this.unlock();
        const code = confirmed || recovered ? (valid[rx] ? rx : dx) : null;
        if (code===alpha || code===rep || code===beta) {
            this.figures = false;
            return;
        }
        const index = alphabet.indexOf(code);
        if (index===28 || index===29) {
            this.figures = index===29;
            return;
        }
        if (index===31) return;
        const ch = index<0 ? '�' : index===30 ? ' ' : (this.figures ? figures : letters)[index];
        if (ch==='\x07' || (ch==='\n' && this.cr)) return;
        this.cr = ch==='\r';
        if (this.cr || ch==='\n') {
            if (this.line.trim()==='NNNN') this.ended = true;
            if (this.line) this.emit('\n');
            this.line = '';
        } else {
            // Im Nachlauf gibt es keine Nutzzeichen mehr. Die FEC darf
            // das Abschalten des Traegers nicht als Textfehler ausgeben.
            if (this.ended && (!confirmed || ch===' ')) return;
            this.ended = false;
            if (this.line.length<12) this.line += ch;
            this.emit(ch);
        }
    }
}
