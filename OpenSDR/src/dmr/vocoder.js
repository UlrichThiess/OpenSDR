import wasm from './wasm.js';

let module;
export class Vocoder {
    constructor() {
        module ??= new WebAssembly.Module(Uint8Array.from(atob(wasm),c=>c.charCodeAt(0)));
        const {exports:api}=new WebAssembly.Instance(module,{wasi_snapshot_preview1:{
            random_get:(ptr,n)=>{crypto.getRandomValues(new Uint8Array(api.memory.buffer,ptr,n)); return 0;}
        }});
        api._initialize();
        this.api=api;
        this.bits=new Uint8Array(api.memory.buffer,api.input(),72);
        this.pcm=new Float32Array(api.memory.buffer,api.output(),160);
        api.reset(0); api.reset(1);
    }
    reset(slot) { this.api.reset(slot); }
    decode(slot,bits) {
        this.bits.set(bits);
        const errors=this.api.decode(slot);
        return {errors,pcm:this.pcm};
    }
}
