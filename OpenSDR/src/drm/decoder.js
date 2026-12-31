import { radio } from './wasm.js';
import { compile, instantiate, usacBridge } from './codec.js';

let receiver;
const utf8 = new TextDecoder();
const empty = () => ({ services:[], quality:null, locked:false });

// Pro Superframe nur den verbrauchten Anteil abwerfen. Die Piloten des
// vorigen und des naechsten Rahmens bleiben fuer die Nachfuehrung erhalten.
export class DrmDecoder {
    constructor() {
        receiver ??= compile(radio);
        this.api = instantiate(receiver,usacBridge(()=>this.api.memory.buffer));
        this.buffer = new Float32Array(2*192000);
        this.reset();
    }
    reset() {
        this.count = this.phase = 0;
        this.previous = null;
        this.api.reset();
        if (this.program != null) this.api.selectProgram(this.program);
    }
    select(id) {
        this.program = id;
        this.api.selectProgram(id);
    }
    push(I,Q,rate=48000,emit) {
        if (I.length!==Q.length || !(rate>=8000 && rate<=48000)) throw new RangeError('DRM I/Q');
        if (this.rate && this.rate!==rate) this.reset();
        this.rate = rate;
        const {api,buffer} = this;
        const step = rate/48000;
        let need = api.needed();
        if (need<=0 || need*2>buffer.length) throw new RangeError('DRM I/Q');
        // Bei KiwiSDR dieselbe Zeitbasis fuer I und Q, auch am Paketuebergang.
        for (let i=0;i<I.length;i++) {
            if (this.previous) {
                while (this.phase<1) {
                    const k = this.count++ * 2;
                    buffer[k] = this.previous.i + this.phase*(I[i]-this.previous.i);
                    buffer[k+1] = this.previous.q + this.phase*(Q[i]-this.previous.q);
                    this.phase += step;
                    // Beim ersten Einrasten kann bereits ein zweiter
                    // vollstaendiger Superframe im Suchpuffer liegen.
                    while (this.count>=need) {
                        new Float32Array(api.memory.buffer,api.input(),2*this.count).set(buffer.subarray(0,2*this.count));
                        const used = api.process(this.count);
                        if (used<=0 || used>this.count) throw new RangeError('DRM frame');
                        buffer.copyWithin(0,2*used,2*this.count);
                        this.count -= used;
                        need = api.needed();
                        if (need<=0 || 2*need>buffer.length) throw new RangeError('DRM sync');
                        emit(this.read());
                    }
                }
                this.phase -= 1;
            } else this.previous = {};
            this.previous.i = I[i]; this.previous.q = Q[i];
        }
    }
    read() {
        const a = this.api, info = (field,i=0)=>a.info(field,i);
        if (info(0)<0) return empty();
        const text = (field,i=0)=>{
            const ptr = a.description(field,i);
            const bytes = new Uint8Array(a.memory.buffer,ptr,Math.min(4096,a.memory.buffer.byteLength-ptr));
            const end = bytes.indexOf(0);
            return utf8.decode(end<0 ? bytes : bytes.subarray(0,end));
        };
        const services = [];
        for (let i=0;i<4;i++) {
            const id = info(20,i);
            if (id<0) continue;
            const data = !!info(21,i), restricted = !!info(22,i), coding = info(24,i);
            const codec = data ? 'Data' : coding===3 ? 'xHE-AAC' : coding===0 ?
                (info(25,i) ? (info(26,i)===1 ? 'HE-AAC v2' : 'HE-AAC') : 'AAC') : '—';
            services.push({id, data, restricted, codec, playable:!data && !restricted && [0,3].includes(coding),
                name:text(1,i), language:text(2,i), country:text(3,i), bitrate:info(27,i)});
        }
        let picture;
        for (let i=info(16)-1;i>=0;i--) {
            const n = info(17,i);
            if (n<8 || n>2*1024*1024) continue;
            const bytes = new Uint8Array(a.memory.buffer,a.picture(i),n);
            const type = bytes[0]===255 && bytes[1]===216 ? 'image/jpeg' :
                bytes[0]===137 && bytes[1]===80 && bytes[2]===78 && bytes[3]===71 ? 'image/png' : null;
            if (type) { picture = new Blob([bytes],{type}); break; }
        }
        const decoded = info(8), concealed = info(9), invalid = info(13);
        const total = decoded+concealed;
        // Anteil der tatsaechlich dekodierten Audioframes, ohne Ersatzton.
        const quality = total ? Math.round(100*decoded/total) : invalid ? 0 : null;
        const count = info(12);
        const pcm = count>0 ? new Int16Array(a.memory.buffer,a.output(),count).slice() : null;
        return {locked:true, mode:'ABCDE'[info(0)], bandwidth:info(1), fac:info(2), sdc:info(3), msc:!!info(4),
            qam:info(5), mer:info(6)===-999 ? null : info(6)/10, selected:info(7), offset:info(14),
            rate:info(10), channels:info(11), decoded, concealed, invalid, quality, services, message:text(0), picture, pcm};
    }
}
