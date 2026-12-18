// OpenSDR, GPL-3.0-or-later. EN 302 755, Abschnitte 5.2, 6 und 7.3.
import ldpcWasm from './t2-ldpc-wasm.js';
import { codes, bitOrder } from './t2-tables.js';

export const rates = ['1/2','3/5','2/3','3/4','4/5','5/6'];
const taps = { 11:[0,3], 12:[0,2], 13:[0,1,4,6], 14:[0,1,4,5,9,11], 15:[0,1,2,12] };

// Gemeinsamer Adressgenerator fuer Zell- und Frequenzentflechtung.
export function permutation(length, order, inverse = false) {
    const degree = Math.ceil(Math.log2(length)), msb = 1 << (degree-1);
    const map = new Uint16Array(length);
    let r = 0, pos = 0;
    for (let i=0; i<msb*2; i++) {
        if (i === 2) r = 1;
        if (i > 2) {
            let bit = 0;
            for (const k of taps[degree]) bit ^= r >> k;
            r = (r >> 1) | ((bit & 1) << (degree-2));
        }
        let address = (i&1)*msb;
        if (order) for (let j=0; j<order.length; j++) address |= ((r >> j)&1) << order[j];
        else address |= r;
        if (address >= length) continue;
        if (inverse) map[address] = pos; else map[pos] = address;
        pos++;
    }
    return map;
}

export const randomBits = new Uint8Array(54000);
for (let i=0, r=0x4a80; i<randomBits.length; i++) {
    const b = (r ^ (r >> 1)) & 1;
    randomBits[i] = b; r = (r >> 1) | (b << 14);
}

// GF(2^14) bzw. GF(2^16). Das Generatorpolynom entsteht aus den Nullstellen
// alpha^1 ... alpha^(2t) und ihren Konjugierten. Byteweise Division im Normalfall.
export class Bch {
    constructor(short, t) {
        const m = short ? 14 : 16, period = this.period = (1<<m)-1;
        this.t = t;
        const exp = this.exp = new Uint16Array(period*2), log = this.log = new Int32Array(period+1);
        for (let i=0, x=1; i<period; i++) {
            exp[i] = exp[i+period] = x; log[x] = i;
            x <<= 1;
            if (x > period) x ^= short ? 0x402b : 0x1002d;
        }
        const roots = new Set(), poly = [1];
        for (let i=1; i<=2*t; i++) for (let j=i; !roots.has(j); j=j*2%period) {
            roots.add(j);
            poly.push(0);
            for (let k=poly.length-1; k>0; k--) poly[k] ^= poly[k-1] ? exp[log[poly[k-1]]+j] : 0;
        }
        const bits = this.bits = m*t, words = Math.ceil(bits/32);
        const table = this.table = new Uint32Array(4*256*words), generator = new Uint32Array(words);
        this.reg = new Uint32Array(words);
        for (let i=0; i<bits; i++) generator[i>>5] |= poly[i+1] << (31-i%32);
        for (let v=1; v<256; v++) {
            const row = table.subarray(v*words,(v+1)*words);
            row[0] = v << 24;
            for (let i=0; i<8; i++) {
                const mask = row[0] >> 31;
                for (let j=0; j<words; j++) row[j] = ((row[j]<<1) | (row[j+1]>>>31)) ^ (mask & generator[j]);
            }
        }
        // Je vier Bytes auf einmal dividieren. Die weiteren Tabellen enthalten
        // den Rest nach jeweils einem zusaetzlichen Nullbyte.
        for (let i=256*words; i<table.length; i+=words) {
            const a=i-256*words, k=(table[a]>>>24)*words;
            for (let j=0; j<words; j++) {
                const next=j+1<words ? table[a+j+1]>>>24 : 0;
                table[i+j]=((table[a+j]<<8)|next)^table[k+j];
            }
        }
    }
    valid(bytes) {
        const {reg,table} = this, n = reg.length;
        reg.fill(0);
        let i=0;
        // Fuer 192 Pruefbits bleiben die sechs Worte in Registern.
        // Der letzte, unvollstaendige Viererblock wird unten verarbeitet.
        if (n===6) {
            let r0=0,r1=0,r2=0,r3=0,r4=0,r5=0;
            for (; i+4<=bytes.length; i+=4) {
                const a=(768+((r0>>>24)^bytes[i]))*6;
                const b=(512+(((r0>>>16)&255)^bytes[i+1]))*6;
                const c=(256+(((r0>>>8)&255)^bytes[i+2]))*6;
                const d=((r0&255)^bytes[i+3])*6;
                r0=r1^table[a]^table[b]^table[c]^table[d];
                r1=r2^table[a+1]^table[b+1]^table[c+1]^table[d+1];
                r2=r3^table[a+2]^table[b+2]^table[c+2]^table[d+2];
                r3=r4^table[a+3]^table[b+3]^table[c+3]^table[d+3];
                r4=r5^table[a+4]^table[b+4]^table[c+4]^table[d+4];
                r5=table[a+5]^table[b+5]^table[c+5]^table[d+5];
            }
            reg[0]=r0; reg[1]=r1; reg[2]=r2; reg[3]=r3; reg[4]=r4; reg[5]=r5;
        }
        for (; i+4<=bytes.length; i+=4) {
            const first=reg[0], a=(768+((first>>>24)^bytes[i]))*n;
            const b=(512+(((first>>>16)&255)^bytes[i+1]))*n;
            const c=(256+(((first>>>8)&255)^bytes[i+2]))*n;
            const d=((first&255)^bytes[i+3])*n;
            for (let j=0; j<n; j++) {
                const next=j+1<n ? reg[j+1] : 0;
                reg[j]=next^table[a+j]^table[b+j]^table[c+j]^table[d+j];
            }
        }
        for (; i<bytes.length; i++) {
            const k = ((reg[0]>>>24)^bytes[i])*n;
            for (let j=0; j<n-1; j++) reg[j] = ((reg[j]<<8) | (reg[j+1]>>>24)) ^ table[k+j];
            reg[n-1] = (reg[n-1]<<8) ^ table[k+n-1];
        }
        return !reg.some(Boolean);
    }
    correct(bytes) {
        this.corrected=0;
        if (this.valid(bytes)) return true;
        const {exp,log,period,t,reg,bits} = this;
        const mul = (a,b) => a && b ? exp[log[a]+log[b]] : 0;
        const s = new Uint16Array(2*t);
        // Syndrome des Divisionsrests reichen aus.
        for (let i=0; i<2*t; i++) {
            // Im binaeren Code gilt S(2j) = S(j)^2.
            if (i&1) {
                const half=s[i>>1];
                s[i]=half ? exp[2*log[half]] : 0;
                continue;
            }
            let v=0;
            for (let k=0; k<bits; k++) v = (v ? exp[log[v]+i+1] : 0) ^ ((reg[k>>5]>>>(31-k%32))&1);
            s[i] = v;
        }
        const locator = new Uint16Array(2*t+1);
        locator[0] = 1;
        let old=locator.slice(), l=0, gap=1, scale=1;
        for (let i=0; i<s.length; i++) {
            let d=s[i];
            for (let j=1; j<=l; j++) d ^= mul(locator[j],s[i-j]);
            if (!d) { gap++; continue; }
            const before=locator.slice(), factor=exp[log[d]+period-log[scale]];
            for (let j=gap; j<locator.length; j++) locator[j] ^= mul(factor,old[j-gap]);
            if (2*l <= i) { l=i+1-l; scale=d; old=before; gap=1; } else gap++;
        }
        if (!l || l>t) return false;
        const errors=this.locations(locator.subarray(0,l+1),bytes.length*8);
        if (!errors) return false;
        for (const k of errors) bytes[k>>3] ^= 128>>(k&7);
        if (!this.valid(bytes)) return false;
        this.corrected=errors.length;
        return true;
    }
    // Berlekamp-Spurverfahren: Die Fehlerpositionen aus den Nullstellen
    // bestimmen, statt jede Bitposition des Blocks einzeln zu pruefen.
    locations(locator,n) {
        const {exp,log,period,bits}=this, l=locator.length-1, m=Math.log2(period+1);
        const mul=(a,b)=>a && b ? exp[log[a]+log[b]] : 0;
        const errors=[];
        const factors=[locator];
        if (l>1) {
            // X, X^2, X^4, ... modulo Fehlerortpolynom vorberechnen.
            const powers=new Uint16Array(m*l), rem=new Uint16Array(2*l);
            const inverse=exp[period-log[locator[l]]];
            rem[1]=1;
            for (let i=0; i<m; i++) {
                powers.set(rem.subarray(0,l),i*l);
                for (let j=l-1; j>=0; j--) {
                    rem[2*j]=mul(rem[j],rem[j]);
                    rem[2*j+1]=0;
                }
                for (let j=2*l-2; j>=l; j--) {
                    const factor=mul(rem[j],inverse);
                    for (let h=0; h<l; h++) rem[j-l+h]^=mul(factor,locator[h]);
                }
            }
            // Nur Polynome mit l verschiedenen Wurzeln teilen X^(2^m)-X.
            for (let j=0; j<l; j++) if (rem[j]!==Number(j===1)) return null;
            const trace=new Uint16Array(l);
            for (let i=0; i<m && factors.length<l; i++) {
                // Tr(alpha^i X) ist an jeder Wurzel entweder 0 oder 1.
                trace.fill(0);
                let a=exp[i];
                for (let j=0; j<m; j++) {
                    for (let h=0; h<l; h++) trace[h]^=mul(a,powers[j*l+h]);
                    a=mul(a,a);
                }
                for (let j=factors.length-1; j>=0; j--) {
                    const f=factors[j];
                    if (f.length===2) continue;
                    const left=gcd(f,trace);
                    if (left.length<=1 || left.length===f.length) continue;
                    factors[j]=left;
                    trace[0]^=1;
                    factors.push(gcd(f,trace));
                    trace[0]^=1;
                }
            }
        }
        if (factors.length!==l) return null;
        for (const f of factors) {
            if (f.length!==2 || !f[0]) return null;
            // Die Divisionsreste enthalten die zusaetzliche Verschiebung um bits.
            const k=(log[f[1]]-log[f[0]]-bits+2*period)%period;
            if (k>=n) return null;
            errors.push(n-1-k);
        }
        return errors;

        function gcd(f,g) {
            let x=f.slice(), y=g.slice(), dx=x.length-1, dy=y.length-1;
            while (true) {
                while (dy>=0 && !y[dy]) dy--;
                if (dy<0) return x.subarray(0,dx+1);
                const inv=exp[period-log[y[dy]]];
                for (let i=dx; i>=dy; i--) {
                    const factor=mul(x[i],inv);
                    for (let j=0; j<dy; j++) x[i-dy+j]^=mul(factor,y[j]);
                }
                const tmp=x; x=y; y=tmp;
                const end=Math.min(dx,dy-1);
                dx=dy; dy=end;
            }
        }
    }
}

// Pro Zeile der DVB-Paritaetstabelle liegen die naechsten acht Bits
// nebeneinander. Auch der Paritaetsanteil wird in 360er-Gruppen abgelegt.
let module;
export class Ldpc {
    constructor(key) {
        const table=codes[key], k=this.k=table.length*360;
        const n=this.n=key[0]==='S' ? 16200 : 64800, q=(n-k)/360;
        module ??= new WebAssembly.Module(Uint8Array.from(atob(ldpcWasm),c=>c.charCodeAt(0)));
        const core=this.core=new WebAssembly.Instance(module).exports;
        const memory=core.memory.buffer;
        const layers=Array.from({length:q},()=>[]);
        table.forEach((row,group)=>{
            for (const a of row) layers[a%q].push([group,Math.floor(a/q)]);
        });
        const base=g=>8+368*g;
        const matrix=new Uint32Array(memory,core.matrix(),94208);
        let cursor=0, edges=0, wrap=false;
        const add=(g,i)=>{
            if (i>352) wrap=true;
            matrix[cursor++]=base(g)+i;
            matrix[cursor++]=i>352 ? base(g)+360 : 0;
            edges++;
        };
        for (let r=0; r<q; r++) for (let i=0; i<360; i+=8) {
            const start=cursor++;
            wrap=false;
            for (const [g,d] of layers[r]) add(g,(i+360-d)%360);
            add(table.length+r,i);
            add(table.length+(r+q-1)%q,r?i:i-1);
            const degree=(cursor-start-1)/2;
            if (degree>22) throw Error('DVB-T2 LDPC degree');
            matrix[start]=wrap ? degree|0x80000000 : degree;
        }
        if (cursor>matrix.length || edges>36000) throw Error('DVB-T2 LDPC');
        this.end=cursor;
        this.soft=new Float32Array(memory,core.softInput(),n);
        // initial und hard schreiben in denselben WASM-Ausgabepuffer.
        this.hard=new Uint8Array(memory,core.initial(0),k/8);
        this.llr=new Int16Array(memory,core.input(),147456/2);
        this.messages=new Uint8Array(memory,core.memoryBase(),edges*16);
        this.frozen=base(n/360-1)-1;
        this.index=Uint32Array.from({length:n},(_,i)=>i<k ? base(Math.floor(i/360))+i%360 :
            base(table.length+(i-k)%q)+Math.floor((i-k)/q));
    }
    step(llr,first,bytes=null) {
        const {index,llr:values,k}=this;
        if (first) {
            this.messages.fill(0);
            // Nutzdaten direkt als Int16 quantisieren. Bei L1 wie bisher runden.
            if (bytes) {
                if (llr!==this.soft) this.soft.set(llr);
                this.core.prepare(k,this.n);
            } else {
                for (let i=0; i<llr.length; i++) values[index[i]]=Math.max(-12000,Math.min(12000,Math.round(64*llr[i])));
            }
        }
        values[this.frozen]=16000;
        this.core.step(this.end);
        if (bytes) {
            this.core.hard(k/8);
            if (bytes!==this.hard) bytes.set(this.hard);
        } else for (let i=0; i<k; i++) llr[i]=values[index[i]];
    }
}

export function hardBytes(llr, bytes) {
    for (let i=0, j=0; i<bytes.length; i++) {
        let v = 0;
        for (let b=0; b<8; b++) v=2*v+(llr[j++]<0);
        bytes[i]=v;
    }
    return bytes;
}

function bitMap(n, k, width, rate) {
    const result = new Uint16Array(n);
    if (width===2) return result.map((_,i)=>i);
    const qam=1<<width, short=n===16200;
    const variant=short ? (width===8 ? 's' : '') : rate===1 ? '_35' : rate===2 && width===8 ? '_23' : '';
    const mux=bitOrder['mux'+qam+variant], twist=bitOrder['twist'+qam+(short?'s':'n')];
    const inverse=mux.map((_,i)=>mux.indexOf(i));
    const rows=n/mux.length, q=(n-k)/360;
    for (let j=0; j<n; j++) {
        const col=inverse[j%mux.length], row=Math.floor(j/mux.length);
        const w=col*rows+(row+rows-twist[col])%rows;
        result[j]=w<k ? w : k+((w-k)%360)*q+Math.floor((w-k)/360);
    }
    return result;
}

export function demap(llr, map, at, width, x, y, reliability=1) {
    llr[map[at]]=x*reliability; llr[map[at+1]]=y*reliability;
    for (let j=2, m=1<<((width>>1)-1); j<width; j+=2,m>>=1) {
        x=Math.abs(x)-m; y=Math.abs(y)-m;
        llr[map[at+j]]=x*reliability; llr[map[at+j+1]]=y*reliability;
    }
}

const regularSteps=10, extraSteps=4, maxSteps=regularSteps+extraSteps;

export class PlpDecoder {
    constructor({ mod, cod, short, rotation }) {
        const key=(short?'S':'N')+rates[cod].replace('/','');
        const {n,k} = this.ldpc = new Ldpc(key);
        this.bch = new Bch(short,!short && (cod===2 || cod===5) ? 10 : 12);
        this.bytes = this.ldpc.hard;
        this.llr = this.ldpc.soft;
        const width=this.width=2+2*mod;
        this.map=bitMap(n,k,width,cod);
        this.cells=permutation(n/width);
        this.rotation=rotation;
        this.normal35=!short && cod===1;
        const a=rotation ? [29,16.8,8.6,3.576334375][mod]*Math.PI/180 : 0;
        const norm=Math.sqrt([2,10,42,170][mod]);
        this.c=norm*Math.cos(a); this.s=norm*Math.sin(a);
    }
    // Ein TI-Block besteht aus mehreren FEC-Bloecken. Die Q-Komponente ist bei
    // Rotation um eine Zelle innerhalb des jeweiligen FEC-Blocks verzoegert.
    decode(data, blocks, interleaved, emit, weight, reserve=false) {
        const {cells,map,width,llr,c,s,rotation}=this, length=cells.length;
        const degree=Math.ceil(Math.log2(length)), rows=length/5, cols=blocks*5;
        // Nach der Entzerrung ist das Rauschen in schwachen Traegern stark
        // vergroessert. Die Kanalenergie relativ zum TI-Block gewichten.
        // Die Kubikwurzel begrenzt den Einfluss verrauschter Pilotschaetzungen.
        const limit=(1<<(width/2))-1;
        // Je TI-Block ein festes Zusatzbudget. Bei Totalausfall darf die
        // Fehlerkorrektur den folgenden Empfang nicht dauerhaft aufstauen.
        this.extra=Math.max(extraSteps+maxSteps,blocks*2);
        this.stats={ldpcIterations:0,bchCorrected:0,bchCorrectedBits:0,
            fecExtended:0,fecExtendedRecovered:0,fecReweighted:0,fecReweightedRecovered:0,
            fecBudgetExhausted:0,fecUncorrectable:0};
        let scale=0, alternate=0, limitPeaks=false;
        if (weight) {
            let energy=0, peak=0;
            for (let j=0; j<weight.length; j++) {
                energy+=weight[j];
                if (weight[j]>peak) peak=weight[j];
            }
            const mean=energy/weight.length+1e-18;
            // Einzelne gestoerte Piloten koennen die geschaetzte Leistung
            // um mehr als 12 dB anheben. Solche Traeger sind keine
            // zuverlaessigen Referenzen fuer die gesamte LDPC-Korrektur.
            limitPeaks=this.normal35 && peak>=16*mean;
            scale=5/Math.cbrt(mean);
            alternate=5/Math.sqrt(mean);
        }
        // Fuenf benachbarte Zellen des TI-Blocks ohne Zwischenpuffer
        // direkt in die richtige Bitreihenfolge einsortieren.
        const packed=interleaved && weight && !rotation && width===6;
        if (packed) this.inverse ??= permutation(length,undefined,true);
        // Bei Ausreissern das Normalgewicht 5 auf hoechstens 6 erhoehen.
        // Der zweite Versuch begrenzt auf 4 und gilt nur fuer diesen Block.
        // Sonst zeigt bei 3/5 der erste Block, ob schwache Traeger staerker
        // abzuwerten sind. Ab acht Runden mit der Kanalamplitude gewichten.
        // Ein zweiter LDPC-Start kostet bis zu 16 Runden. Nach einem
        // Fehlversuch zuerst den restlichen Bloecken Zusatzrunden lassen.
        let seq=0, stronger=false;
        // Reserve erst nach erfolgreichen Zusatzrunden einsetzen.
        // Ein vollstaendiger Signalausfall erhaelt kein groesseres Budget.
        const adaptive=reserve && packed && this.normal35 && blocks>=16;
        let extended=false;
        const frames=[], pending=[];
        this.failures=[];
        const retry=(b,shift,useRoot)=>{
            this.stats.fecReweighted++;
            this.qam64(data,weight,useRoot ? alternate : scale,shift,rows,cols,b,useRoot,limitPeaks ? 4 : 20);
            // Bei Leistungsspitzen zwei weitere Runden nur aus dem
            // vorhandenen Restbudget und nur beim zweiten Versuch.
            const result=this.recover(true,limitPeaks && this.extra>=maxSteps+2 ? maxSteps+2 : maxSteps);
            if (result) this.stats.fecReweightedRecovered++;
            return result;
        };
        for (let b=0; b<blocks; b++) {
            let shift;
            do {
                shift=0;
                for (let j=0; j<degree; j++) shift=(shift|((seq>>j)&1))<<1;
                seq++;
            } while (shift>=length);
            if (packed) {
                if (b===1 && this.normal35 && !limitPeaks && this.extra>=maxSteps && this.steps>=8) stronger=true;
                this.qam64(data,weight,stronger ? alternate : scale,shift,rows,cols,b,stronger,limitPeaks ? 6 : 20);
                if (adaptive && !extended && this.stats.fecExtendedRecovered>=2) {
                    extended=true;
                    this.extra+=2*blocks;
                }
                // Lieber einen aussichtsreichen Durchlauf fortsetzen als
                // die komplette LDPC-Rechnung von vorn zu beginnen.
                const rounds=extended && this.extra>=maxSteps+10 ? 20 : maxSteps;
                let result=this.recover(false,rounds);
                if (result && this.steps>maxSteps)
                    this.stats.fecReserveRecovered=(this.stats.fecReserveRecovered || 0)+1;
                if (!result) {
                    const steps=this.steps;
                    if (this.extra>=maxSteps && this.stats.fecReweighted===this.stats.fecReweightedRecovered) {
                        result=retry(b,shift,!stronger);
                        if (result) stronger=!limitPeaks && !stronger;
                        else this.failures.push({offset:b,steps,retrySteps:this.steps});
                    } else pending.push({offset:b,steps,shift,useRoot:!stronger});
                }
                frames.push(result);
                continue;
            }
            const at = i => {
                let k=cells[i]+shift;
                if (k>=length) k-=length;
                return interleaved ? (k%rows)*cols+5*b+Math.floor(k/rows) : b*length+k;
            };
            let pos=at(0);
            for (let i=0; i<length; i++) {
                const next=at(i===length-1?0:i+1);
                const x=data[pos*2], y=data[(rotation?next:pos)*2+1];
                const a=x*c+y*s, d=y*c-x*s;
                const power=weight && (rotation ? Math.min(weight[pos],weight[next]) : weight[pos]);
                const reliability=weight ? Math.min(20,scale*Math.cbrt(power)) : 1;
                demap(llr,map,i*width,width,Math.min(limit,Math.max(-limit,a)),
                    Math.min(limit,Math.max(-limit,d)),reliability);
                pos=next;
            }
            const result=this.recover();
            if (!result) {
                this.failures.push({offset:b,steps:this.steps,budget:this.limited});
                if (this.limited) this.stats.fecBudgetExhausted++;
            }
            emit(result);
        }
        // Verbleibendes Budget in Eingangsreihenfolge verwenden. Erst
        // danach ausgeben, damit die TS-Reihenfolge erhalten bleibt.
        for (const {offset,steps,shift,useRoot} of pending) {
            if (this.extra>=maxSteps) {
                frames[offset]=retry(offset,shift,useRoot);
                if (!frames[offset]) this.failures.push({offset,steps,retrySteps:this.steps});
            } else {
                this.stats.fecBudgetExhausted++;
                this.failures.push({offset,steps,budget:true});
            }
        }
        this.stats.fecUncorrectable=this.failures.length;
        for (const frame of frames) emit(frame);
    }
    qam64(data,weight,scale,shift,rows,cols,block,stronger=false,cap=20) {
        const {inverse,c,map,llr}=this, length=inverse.length;
        for (let j=0,p=5*block; j<rows; j++,p+=cols) {
            for (let k=0; k<5; k++) {
                const cell=j+k*rows-shift;
                const at=6*inverse[cell<0 ? cell+length : cell];
                const x=Math.min(7,Math.max(-7,data[2*(p+k)]*c));
                const y=Math.min(7,Math.max(-7,data[2*(p+k)+1]*c));
                const r=Math.min(cap,scale*(stronger ? Math.sqrt(weight[p+k]) : Math.cbrt(weight[p+k])));
                // Drei Bitpaare der 64-QAM direkt in LDPC-Reihenfolge.
                const a=Math.abs(x)-4, b=Math.abs(y)-4;
                llr[map[at]]=x*r; llr[map[at+1]]=y*r;
                llr[map[at+2]]=a*r; llr[map[at+3]]=b*r;
                llr[map[at+4]]=(Math.abs(a)-2)*r; llr[map[at+5]]=(Math.abs(b)-2)*r;
            }
        }
    }
    recover(retry=false,rounds=maxSteps) {
        const { bch,ldpc,bytes,llr,stats }=this;
        // Ab der vierten Runde auch die aeussere BCH-Korrektur nutzen.
        // Ein Block wird nur mit geprueftem BCH-Rest freigegeben.
        this.limited=false; this.steps=0;
        for (let iteration=retry ? 1 : 0; iteration<=rounds; iteration++) {
            if (!retry && iteration===regularSteps+1) {
                if (this.extra<2) { this.limited=true; return null; }
                stats.fecExtended++;
            }
            if (iteration) {
                if (retry || iteration>regularSteps) {
                    if (!this.extra) { this.limited=true; return null; }
                    this.extra--;
                }
                this.steps=iteration;
                ldpc.step(llr,iteration===1,bytes);
                stats.ldpcIterations++;
            } else ldpc.core.initial(bytes.length);
            const check=iteration>=4 && !(iteration%2);
            if (check ? bch.correct(bytes) : bch.valid(bytes)) {
                if (check && bch.corrected) {
                    stats.bchCorrected++;
                    stats.bchCorrectedBits+=bch.corrected;
                }
                if (!retry && iteration>regularSteps) stats.fecExtendedRecovered++;
                const out=bytes.slice(0,bytes.length-bch.bits/8);
                for (let i=0; i<out.length; i++) out[i]^=scrambler[i];
                return out;
            }
        }
        return null;
    }
}

const scrambler = new Uint8Array(randomBits.length/8);
for (let i=0; i<randomBits.length; i++) scrambler[i>>3] |= randomBits[i] << (7-i%8);
