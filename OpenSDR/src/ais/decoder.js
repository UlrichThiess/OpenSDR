import { shipMessage } from './messages.js';

// Die FCS wird inklusive der empfangenen beiden Pruefbytes geprueft.
function frame(bits, length) {
    const bytes = new Uint8Array(55);
    let count = 0, ones = 0, crc = 0xffff;
    for (let k = 0; k < length; k++) {
        const bit = bits[k];
        if (ones === 5) {
            if (bit) return;
            ones = 0;
            continue;
        }
        ones = bit ? ones+1 : 0;
        if (count >= bytes.length*8) return;
        bytes[count >> 3] |= bit << (count & 7);
        count++;
        crc = (crc >>> 1) ^ ((bit ^ crc) & 1 ? 0x8408 : 0);
    }
    if ((count & 7) || count < 112 || crc !== 0xf0b8) return;
    return shipMessage(bytes.subarray(0,count/8-2));
}

// Je Kanal fuenf Abtastphasen. Die alternierende Trainingsfolge hat
// nach NRZI die Periode vier. Ihr Mittelwert misst den Traegerversatz.
class Timing {
    constructor(centered=false) { this.centered = centered; }
    history = new Float32Array(32);
    raw = new Uint8Array(544);
    head = 0;
    count = -1;
    push(value) {
        const h = this.history, index = this.head++ & 31;
        h[index] = value;
        if (this.count < 0) {
            // 01111110 ergibt sieben gleiche Pegel und einen Wechsel.
            const high = h[(index-4)&31];
            if (Math.abs(high-value) < .22) return;
            let sum = 0, a = 0, b = 0, power = 0;
            for (let i=8; i<24; i++) {
                const v = h[(index-i)&31];
                sum += v;
                power += v*v;
                if (i & 1) a += i & 2 ? -v : v;
                else b += i & 2 ? -v : v;
            }
            const variance = power - sum*sum/16;
            if (variance < .09 || (a*a+b*b) < 4.5*variance) return;
            const bias = sum/16;
            if (Math.abs(bias) > .65 || (value-bias)*(high-bias) >= 0) return;
            for (let i=1; i<=7; i++) if ((h[(index-i)&31]-bias)*(high-bias) <= 0) return;
            // Bei gut abgeglichenem Empfaenger kann die Trainingsfolge
            // staerker verrauscht sein als der Rest des Telegramms.
            if (this.centered && Math.abs(bias) > .18) return;
            this.bias = this.centered ? 0 : bias;
            this.previous = value > this.bias;
            this.count = this.flag = this.error = 0;
            return;
        }
        const sign = value > this.bias;
        const bit = Number(sign === this.previous);
        this.previous = sign;
        this.raw[this.count++] = bit;
        this.error += Math.min(1,Math.abs(Math.abs(value-this.bias) / (Math.PI/10) - 1));
        this.flag = ((this.flag << 1) | bit) & 255;
        if (this.flag === 126) {
            const n = this.count;
            this.count = -1;
            const message = frame(this.raw,n-8);
            if (message) return {...message,quality:100*(1-this.error/n)};
        } else if ((this.flag & 127) === 127 || this.count === this.raw.length) {
            this.count = -1;
        }
    }
}

function lowpass(size, cutoff) {
    const taps = new Float64Array(size);
    let sum = 0;
    for (let n=0; n<size; n++) {
        const x = n - (size-1)/2;
        const win = .54 - .46*Math.cos(2*Math.PI*n/(size-1));
        taps[n] = win*(x ? Math.sin(2*Math.PI*x*cutoff)/(Math.PI*x) : 2*cutoff);
        sum += taps[n];
    }
    return taps.map(v=>v/sum);
}
const channelFilter = lowpass(41, 9000/96000);

export class Channel {
    phases = Array.from({length:5},()=>[new Timing(),new Timing(true)]);
    i = new Float32Array(64);
    q = new Float32Array(64);
    offset = 0;
    lastI = 0;
    lastQ = 0;
    sample = 0;
    constructor(channel) {
        this.channel = channel;
    }
    push(i,q,emit) {
        const p = this.offset++ & 63;
        this.i[p] = i;
        this.q[p] = q;
        if (p & 1) return;
        let I = 0, Q = 0;
        for (let j=0; j<channelFilter.length; j++) {
            const k = (p-j)&63;
            I += this.i[k]*channelFilter[j];
            Q += this.q[k]*channelFilter[j];
        }
        const fm = Math.atan2(Q*this.lastI-I*this.lastQ, I*this.lastI+Q*this.lastQ);
        this.lastI = I;
        this.lastQ = Q;
        this.demodulate(fm,emit);
    }
    demodulate(value,emit) {
        // Mittlere drei Phaseninkremente um den Symbolmittelpunkt.
        const fm = (value + (this.prev ?? 0) + (this.prev2 ?? 0))/3;
        this.prev2 = this.prev;
        this.prev = value;
        const [measured,centered] = this.phases[this.sample++ % 5];
        const m = measured.push(fm), c = centered.push(fm);
        const message = c && (!m || c.quality>m.quality) ? c : m;
        if (message) {
            if (!this.candidate) this.end = this.sample + 5;
            if (!this.candidate || this.candidate.quality < message.quality) this.candidate = message;
        }
        if (this.candidate && this.sample === this.end) {
            emit({...this.candidate,channel:this.channel});
            this.candidate = null;
        }
    }
}

// Gemeinsamer Dezimator 2,4 MS/s -> 96 kS/s. Danach zwei gegenlaeufige
// Mischer, getrennte Kanalfilter, FM-Diskriminatoren und Taktsuchen.

const cos = Float64Array.from({length:96},(_,n)=>Math.cos(2*Math.PI*n*25/96));
const sin = Float64Array.from({length:96},(_,n)=>Math.sin(2*Math.PI*n*25/96));
export class AisDecoder {
    constructor(width=100000) {
        this.width = width;
        // Vor der Reduktion auf 96 kS/s die gemeinsame Bandbreite filtern.
        this.filter = lowpass(151,Math.min(width/2,47000)/2400000);
    }
    a = new Channel(1);
    b = new Channel(2);
    i = new Float32Array(256);
    q = new Float32Array(256);
    count = 0;
    phase = 0;
    decimate = 0;
    push(I,Q,emit) {
        const rfFilter = this.filter;
        for (let n=0; n<I.length; n++) {
            const p = this.count++ & 255;
            this.i[p] = I[n];
            this.q[p] = Q[n];
            if (++this.decimate !== 25) continue;
            this.decimate = 0;
            let x = 0, y = 0;
            for (let j=0; j<rfFilter.length; j++) {
                const k = (p-j)&255;
                x += this.i[k]*rfFilter[j];
                y += this.q[k]*rfFilter[j];
            }
            const c = cos[this.phase], s = sin[this.phase];
            this.phase = (this.phase+1)%96;
            this.a.push(x*c-y*s,y*c+x*s,emit);
            this.b.push(x*c+y*s,y*c-x*s,emit);
        }
    }
}
