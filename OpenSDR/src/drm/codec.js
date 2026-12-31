import { xhe } from './wasm.js';

export function instantiate(module, env = {}) {
    // WASI-Reaktor ohne Dateisystem, Terminal oder Uhr.
    const unavailable = () => 8;
    const api = new WebAssembly.Instance(module,{env,wasi_snapshot_preview1:{
        fd_close:unavailable, fd_seek:unavailable, fd_write:unavailable, poll_oneoff:unavailable
    }}).exports;
    api._initialize();
    return api;
}

export const compile = source => new WebAssembly.Module(
    Uint8Array.fromBase64 ? Uint8Array.fromBase64(source) : Uint8Array.from(atob(source),c=>c.charCodeAt(0)));

// ETSI ES 201 980, Tabellen 4-8. DRM uebertraegt einen kompakten
// xHEAACStaticConfig. libxaac erwartet die MPEG-4 AudioSpecificConfig.
export function xheConfig(rateCode, mode, bytes) {
    const rate = [0,0,16000,19200,24000,32000,38400,48000][rateCode];
    const sf = [0,0,8,23,6,5,18,3][rateCode];
    if (!rate || ![0,2].includes(mode)) throw new RangeError('xHE-AAC');
    const bits = [];
    let pos = 0;
    function read(count) {
        if (pos+count>bytes.length*8) throw new RangeError('SDC');
        let value = 0;
        while (count--) { value = value*2 + ((bytes[pos>>3] >> (7-(pos&7)))&1); pos++; }
        return value;
    }
    function put(value,count) {
        while (count--) bits.push((value>>count)&1);
        return value;
    }
    const copy = count => put(read(count),count);
    function escaped(get,...widths) {
        let sum = 0;
        for (const width of widths) {
            const n = get(width);
            sum += n;
            if (n !== (1<<width)-1) break;
        }
        return sum;
    }
    const channels = mode===0 ? 1 : 2, frame = read(2)+1;
    put(31,5); put(10,6); // AudioObjectType 42
    put(Math.min(sf,15),4);
    if (sf>=15) put(rate,24);
    put(channels,4); put(sf,5); put(frame,3); put(channels,5);
    const countOffset = bits.length;
    put(0,4); put(channels-1,2); put(0,1); copy(1);
    if (frame>1) {
        copy(11);
        const extra1 = copy(1), extra2 = copy(1);
        if (extra1) copy(5);
        if (extra2) copy(6);
        const stereo = mode===2 && copy(2);
        if (stereo) {
            copy(6); put(read(1)?3:0,2); put(0,2); copy(2);
            if (copy(1)) copy(5);
            if (stereo>1) copy(6);
        }
    }
    const extensions = escaped(read,2,4,8);
    if (extensions>14) throw new RangeError('USAC');
    for (let i=0;i<4;i++) bits[countOffset+i] = (extensions>>(3-i))&1;
    for (let i=0;i<extensions;i++) {
        put(3,2);
        escaped(copy,4,8,16);
        const length = escaped(copy,4,8,16);
        if (copy(1)) escaped(copy,8,16);
        copy(1);
        for (let j=0;j<length;j++) copy(8);
    }
    put(0,1); // optionale Lautheits-Metadaten
    const result = new Uint8Array(Math.ceil(bits.length/8));
    bits.forEach((v,i)=>{result[i>>3] |= v << (7-(i&7));});
    return result;
}

let usacModule;
export function usacBridge(memory) {
    let api, handle, input, address, config;
    function close() {
        api = config = null;
        handle = 0;
    }
    function open() {
        usacModule ??= compile(xhe);
        api = instantiate(usacModule);
        input = api.malloc(16384);
        address = api.malloc(4);
        new Uint8Array(api.memory.buffer,input,config.length).set(config);
        handle = api.xaac_open(input,config.length);
        return !!handle;
    }
    return {
        close,
        configure(rate,mode,ptr,n) {
            try {
                const asc = xheConfig(rate,mode,new Uint8Array(memory(),ptr,n));
                if (handle && config.length===asc.length && asc.every((v,i)=>config[i]===v)) return true;
                close();
                config = asc;
                return open();
            } catch { close(); return false; }
        },
        decode(ptr,n,out,channels,rate) {
            if (n<=0 || n>16384 || !config) return 0;
            try {
                const bytes = new Uint8Array(memory(),ptr,n);
                if (!handle && (!(bytes[0]&128) || !open())) return 0;
                new Uint8Array(api.memory.buffer,input,n).set(bytes);
                const count = api.xaac_decode(handle,input,n,address);
                if (count<=0 || count>32768) return 0;
                const src = new DataView(api.memory.buffer).getUint32(address,true);
                new Int16Array(memory(),out,count).set(new Int16Array(api.memory.buffer,src,count));
                const view = new DataView(memory());
                view.setInt32(channels,api.xaac_channels(handle),true);
                view.setInt32(rate,api.xaac_rate(handle),true);
                return count;
            } catch {
                // Neues Codec-Modul erst ab einem unabhaengigen Audioframe.
                api = null; handle = 0;
                return 0;
            }
        }
    };
}
