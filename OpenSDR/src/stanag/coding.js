// STANAG 4285, Anhang E. Die Nutzdaten koennen beliebige Binaerdaten sein.
import { cos, sin, symbols } from './frame.js';

export const profiles = [75,150,300,600,1200,2400].flatMap(rate=>[rate+'S',rate+'L'])
    .concat(['1200U','2400U','3600U']);

function parity(x) {
    x ^= x>>>4;
    x ^= x>>>2;
    return (x^(x>>>1))&1;
}
const t1 = Int8Array.from({length:64},(_,i)=>1-2*parity(i&0o155));
const t2 = Int8Array.from({length:64},(_,i)=>1-2*parity(i&0o117));

// Kontinuierlicher Soft-Viterbi, K=7. Alle Startzustaende sind beim
// Einstieg in eine laufende Sendung moeglich. 48 Schritte Rueckverfolgung.
class Viterbi {
    metrics = new Float64Array(64);
    next = new Float64Array(64);
    paths = new Uint8Array(64*48);
    time = 0;
    push(a,b) {
        const {metrics,next,paths,time} = this;
        const row = time%48*64;
        let best = 0;
        for (let n=0;n<64;n++) {
            const delta = t1[n]*a+t2[n]*b;
            const prev = n>>1;
            const low = metrics[prev]+delta, high = metrics[prev+32]-delta;
            paths[row+n] = low>=high ? prev : prev+32;
            next[n] = Math.max(low,high);
            if (next[n]>next[best]) best = n;
        }
        this.gain = next[best];
        for (let i=0;i<64;i++) next[i] -= this.gain;
        this.metrics = next;
        this.next = metrics;
        this.time++;
        if (this.time<48) return -1;
        for (let i=time;i>time-47;i--) best = paths[i%48*64+best];
        return best&1;
    }
}

// Abstand zu den jeweils naechsten Punkten beider Bitklassen.
// Positive Werte stehen fuer Null. Auf der vierten (punktierten)
// Position bei 2400 bit/s liefert das Modem keine Beobachtung.
function demap(data,width,coded) {
    const map = symbols[width], out = new Float32Array(128*(coded && width===3 ? 4 : width));
    let pos = 0;
    for (let i=0;i<data.length;i+=2) {
        for (let bit=width-1;bit>=0;bit--) {
            let zero = -Infinity, one = -Infinity;
            for (let k=0;k<map.length;k++) {
                const s = map[k], dot = data[i]*cos[s]+data[i+1]*sin[s];
                if (k>>bit&1) one = Math.max(one,dot);
                else zero = Math.max(zero,dot);
            }
            out[pos++] = zero-one;
        }
        if (coded && width===3) pos++;
    }
    return out;
}

class Channel {
    constructor(profile) {
        this.profile = profile;
        const rate = parseInt(profile,10);
        this.width = rate===2400 ? 3 : rate===1200 ? 2 : 1;
        this.repeat = Math.max(1,600/rate);
        this.step = (profile.endsWith('L') ? 12 : 1)*(1<<(this.width-1));
        this.rows = 31*this.step+1;
        this.buffer = new Float32Array(this.rows*32);
        this.viterbi = new Viterbi();
        this.count = this.gain = this.weight = 0;
        this.pending = [];
    }
    push(soft) {
        const {buffer,rows,step,repeat,viterbi} = this;
        const bits = [];
        let gain = 0, weight = 0;
        for (let base=0;base<soft.length;base+=32) {
            buffer.set(soft.subarray(base,base+32),this.count%rows*32);
            const first = ++this.count-rows;
            if (first<0) continue;
            // Die 32 Zeilen werden in der Reihenfolge (9*i) mod 32
            // ausgelesen. Nur vollstaendig empfangene Zeilen verwenden.
            let a = 0, b = 0;
            for (let i=0;i<32;i++) {
                const row = i*9%32;
                const sample = buffer[(first+row*step)%rows*32+row];
                weight += Math.abs(sample);
                if (i%2===0) a += sample;
                else b += sample;
                if ((i+1)%(2*repeat)===0) {
                    const bit = viterbi.push(a,b);
                    gain += viterbi.gain;
                    if (bit>=0) bits.push(bit);
                    a = b = 0;
                }
            }
        }
        this.gain = this.gain*.9+gain;
        this.weight = this.weight*.9+weight;
        this.score = this.weight ? this.gain/this.weight : 0;
        return bits;
    }
}

export function constellation(data) {
    let second = 0, fourth = 0, power = 0;
    for (let i=0;i<data.length;i+=2) {
        const r=data[i], j=data[i+1], p=r*r+j*j, diff=r*r-j*j;
        if (!p) continue;
        second += diff;
        fourth += 2*diff*diff/p-p;
        power += p;
    }
    return second>.46*power ? 1 : fourth>.29*power ? 2 : 3;
}

export class DataDecoder {
    constructor(profile='auto') {
        this.auto = !profiles.includes(profile);
        this.profile = this.auto ? null : profile;
        this.channels = (this.auto ? profiles : [profile]).filter(p=>!p.endsWith('U')).map(p=>new Channel(p));
        this.votes = [0,0,0,0];
    }
    push(data) {
        if (this.profile?.endsWith('U')) {
            return Array.from(demap(data,parseInt(this.profile,10)/1200,false),x=>Number(x<0));
        }
        if (this.profile) {
            const channel = this.channels[0];
            const bits = channel.push(demap(data,channel.width,true));
            this.score = channel.score;
            return bits;
        }
        // Im Vorlauf des Interleavers koennen viele Nullsymbole auch
        // wie eine niedrigere PSK-Stufe aussehen. Alle Laufzeiten von
        // Anfang an puffern, die Rate erst bei genuegend Wechseln waehlen.
        const width = constellation(data);
        for (let i=1;i<=3;i++) this.votes[i] = this.votes[i]*.85+Number(i===width);
        this.width = this.votes.indexOf(Math.max(...this.votes));
        const values = [];
        let winner, balance;
        for (const channel of this.channels) {
            const soft = values[channel.width] ??= demap(data,channel.width,true);
            channel.pending.push(...channel.push(soft));
            if (channel.pending.length>8192) channel.pending.splice(0,channel.pending.length-8192);
            // Nur belastbare Bitentscheidungen zaehlen. In der Fuellphase
            // ist der lange Interleaver zum grossen Teil noch mit Nullen belegt.
            if (channel.width!==this.width) { channel.stable=0; continue; }
            balance ??= Math.abs(soft.reduce((sum,v)=>sum+v,0))/soft.reduce((sum,v)=>sum+Math.abs(v),0);
            const strong = channel.pending.length>=96 &&
                channel.score>(this.width===3 ? .96 : .94) && balance<.7;
            channel.stable = strong ? (channel.stable||0)+1 : 0;
            if (channel.stable>=3 && (!winner || channel.score>winner.score)) winner = channel;
        }
        if (!winner) return [];
        this.profile = winner.profile;
        this.channels = [winner];
        this.score = winner.score;
        const bits = winner.pending;
        winner.pending = [];
        return bits;
    }
}
