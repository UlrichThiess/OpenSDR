// OpenSDR, GPL-3.0-or-later. LOAS/LATM, ein Programm und eine AAC-Schicht.
// AudioSpecificConfig und Nutzdaten sind im Multiplex nicht byteausgerichtet.
class Bits {
    constructor(bytes) { this.bytes=bytes; this.pos=0; }
    get(n) {
        if (this.pos+n>this.bytes.length*8 || n>32) throw RangeError('LATM');
        let value=0;
        while (n--) { value=2*value+((this.bytes[this.pos>>3]>>(7-this.pos%8))&1); this.pos++; }
        return value;
    }
    value() { return this.get(8*(1+this.get(2))); }
    copy(n) {
        if (n>65536 || this.pos+n>this.bytes.length*8) throw RangeError('LATM');
        const result=new Uint8Array(Math.ceil(n/8));
        for (let i=0; i<result.length; i++) {
            const count=Math.min(8,n-8*i);
            result[i]=this.get(count)<<(8-count);
        }
        return result;
    }
}

function config(b) {
    const version=b.get(1);
    if (version && b.get(1)) throw Error('audioMuxVersionA');
    if (version) b.value();
    if (!b.get(1)) throw Error('LATM framing');
    const frames=b.get(6)+1;
    if (b.get(4) || b.get(3)) throw Error('LATM layers');
    let asc;
    if (version) {
        const length=b.value();
        if (!length || length>512) throw Error('LATM ASC');
        asc=b.copy(length);
    } else {
        const start=b.pos;
        let type=b.get(5);
        if (b.get(4)===15) b.get(24);
        if (!b.get(4)) throw Error('AAC PCE');
        if (type===5 || type===29) {
            if (b.get(4)===15) b.get(24);
            type=b.get(5);
        }
        if (type!==2) throw Error('AAC object type');
        b.get(1);
        if (b.get(1)) b.get(14);
        if (b.get(1)) b.get(1);
        const length=b.pos-start;
        b.pos=start; asc=b.copy(length);
    }
    if (b.get(3)!==0) throw Error('LATM frameLengthType');
    b.get(8);
    if (b.get(1)) {
        if (version) b.value();
        else { let more; do { more=b.get(1); b.get(8); } while (more); }
    }
    if (b.get(1)) b.get(8);
    return {frames,asc};
}

export class Latm {
    constructor(module,send,fallback) {
        this.fallback=fallback;
        this.module=module; this.send=send;
        this.tail=new Uint8Array(0);
    }
    push(bytes) {
        const buf=new Uint8Array(this.tail.length+bytes.length);
        buf.set(this.tail); buf.set(bytes,this.tail.length);
        let at=0;
        while (at+3<=buf.length) {
            if (buf[at]!==0x56 || (buf[at+1]&0xe0)!==0xe0) { at++; continue; }
            const end=at+3+((buf[at+1]&31)<<8)+buf[at+2];
            if (end>buf.length) break;
            const b=new Bits(buf.subarray(at+3,end)); at=end;
            try {
                if (!b.get(1)) this.format=config(b);
                if (!this.format) continue;
                for (let i=0; i<this.format.frames; i++) {
                    let len=0,n;
                    do { n=b.get(8); len+=n; } while (n===255);
                    if (len) this.decode(this.format.asc,b.copy(len*8));
                }
            } catch (e) {
                this.format=null;
                if (!(e instanceof RangeError)) throw e;
            }
        }
        this.tail=buf.slice(at);
    }
    decode(asc,bytes) {
        const key=asc.join(',');
        if (this.native===key || !this.module) return this.fallback(asc,bytes);
        if (this.key!==key) {
            const imports={};
            for (const item of WebAssembly.Module.imports(this.module)) (imports[item.module] ??= {})[item.name]=()=>0;
            const x=this.x=new WebAssembly.Instance(this.module,imports).exports;
            this.handle=x.NeAACDecOpen();
            const p=x.malloc(64),rate=x.malloc(8),channels=x.malloc(4);
            new Uint8Array(x.memory.buffer,p,asc.length).set(asc);
            if (x.NeAACDecInit2(this.handle,p,asc.length,rate,channels)<0) {
                this.native=key;
                return this.fallback(asc,bytes);
            }
            this.info=x.malloc(512); this.ptr=x.malloc(8192); this.key=key;
        }
        const {x,handle,ptr,info}=this;
        new Uint8Array(x.memory.buffer,ptr,bytes.length).set(bytes);
        const result=x.NeAACDecDecode(handle,info,ptr,bytes.length);
        const frame=new DataView(x.memory.buffer,info,16);
        // Die mit DAB ausgelieferte FAAD2-Variante lehnt u.a. PNS ab.
        if (frame.getUint8(9)) {
            this.native=key;
            return this.fallback(asc,bytes);
        }
        if (!result) return;
        const count=frame.getUint32(4,true), channels=frame.getUint8(8), rate=frame.getUint32(12,true);
        if (!count || !channels || !rate || count%channels || count/channels>4096) return;
        const input=new Int16Array(x.memory.buffer,result,count), pcm=new Float32Array(2*count/channels);
        for (let i=0,j=0; i<count; i+=channels) {
            pcm[j++]=input[i]/32768;
            pcm[j++]=input[channels>1?i+1:i]/32768;
        }
        this.send({pcm,rate},[pcm.buffer]);
    }
}
