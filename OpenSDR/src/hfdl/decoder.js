import binary from './wasm.js';
import { parseFrame } from './packet.js';

let compiled;
const text=new TextDecoder();
const unsupported=()=>8;

export class HfdlDecoder {
    constructor(rate) {
        this.rate=rate;
        this.queue=[];
        compiled ??= new WebAssembly.Module(Uint8Array.from(atob(binary),c=>c.charCodeAt(0)));
        const frame=(ptr,len,format,offset,bad,total)=>{
            const bytes=new Uint8Array(this.wasm.memory.buffer,ptr,len).slice();
            const quality=total>0 ? Math.round(100*(total-bad)/total) : null;
            this.queue.push({bytes,quality,offset,bitRate:[300,600,1200,1800][format&3]});
        };
        this.wasm=new WebAssembly.Instance(compiled,{
            env:{frame}, wasi_snapshot_preview1:{
                fd_close:unsupported, fd_seek:unsupported, fd_write:unsupported,
                proc_exit(code) { throw Error('HFDL WASM exit '+code); }
            }
        }).exports;
        this.wasm._initialize();
        this.input=this.wasm.init(rate);
        if (!this.input) throw Error('HFDL sample rate '+rate);
    }
    decodeAcars(bytes,down) {
        if (bytes.length>256) return;
        new Uint8Array(this.wasm.memory.buffer,this.input,bytes.length).set(bytes);
        const ptr=this.wasm.decode_acars(bytes.length,Number(down),Math.floor(Date.now()/1000));
        if (!ptr) return;
        const mem=new Uint8Array(this.wasm.memory.buffer);
        const read=address=>{
            if (!address) return '';
            const end=mem.indexOf(0,address);
            return end>address ? text.decode(mem.subarray(address,end)) : '';
        };
        try {
            const msg=JSON.parse(read(ptr)).acars;
            if (msg) msg.plain=read(this.wasm.acars_text());
            return msg;
        } catch { return; }
    }
    push(samples) {
        const rows=[];
        for (let i=0;i<samples.length;i+=8192) {
            const block=samples.subarray(i,i+8192);
            new Float32Array(this.wasm.memory.buffer,this.input,block.length).set(block);
            this.wasm.feed(block.length);
            // libacars darf den Audiopuffer erst nach dem Aufruf von feed nutzen.
            for (const {bytes,...signal} of this.queue) {
                for (const item of parseFrame(bytes,(data,down)=>this.decodeAcars(data,down))) {
                    rows.push({...signal,...item});
                }
            }
            this.queue.length=0;
        }
        return rows;
    }
}
