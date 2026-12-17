// OpenSDR, GPL-3.0-or-later. EN 302 755, L1-pre und L1-post, ein RF-Kanal.
import { Bch, Ldpc, demap, hardBytes, randomBits } from './t2-fec.js';
import { l1 } from './t2-tables.js';

export const guards = ['1/32','1/16','1/8','1/4','1/128','19/128','19/256'];
export const guardUnits = [8,16,32,64,2,38,19];

function valid(bits) {
    let crc=-1;
    for (const bit of bits) crc=(crc<<1)^(((crc>>>31)^bit) ? 0x04c11db7 : 0);
    return crc===0;
}

function read(bits) {
    let index=0;
    return n=>{
        if (index+n>bits.length) { index=bits.length; return NaN; }
        let v=0;
        while (n--) v=2*v+bits[index++];
        return v;
    };
}

let bch, preCode, postCode;
function signal(soft, size, scrambled, mod=null) {
    const bits=new Uint8Array(size);
    for (let i=0; i<size; i++) bits[i]=(soft[i]<0) ^ (scrambled ? randomBits[i] : 0);
    if (valid(bits)) return bits;

    // Die gekuerzten Stellen sind bekannte Nullen, punktierte Bits sind unbekannt.
    const pre=mod===null, code=pre ? preCode ??= new Ldpc('S14') : postCode ??= new Ldpc('S12');
    const k=code.k-168, llr=new Float32Array(16200), indices=new Uint16Array(size);
    const suffix=mod===2 ? '16qam' : mod===3 ? '64qam' : 'bqpsk';
    if (pre) llr.fill(100,size,k);
    else {
        const padding=l1['post_padding_'+suffix];
        for (let i=0, left=k-size; left>0; i++) {
            const end=Math.min(k,360*(padding[i]+1)), count=Math.min(left,end-360*padding[i]);
            llr.fill(100,end-count,end); left-=count;
        }
    }
    let at=0;
    for (let i=0; i<k; i++) if (!llr[i]) { indices[at]=i; llr[i]=soft[at++]; }
    llr.set(soft.subarray(size,size+168),k);
    at+=168;
    const q=(16200-code.k)/360, puncture=pre ? l1.pre_puncture : l1['post_puncture_'+suffix];
    const skip=new Uint16Array(q);
    for (let i=0, count=16200-code.k-(soft.length-at); count>0; i++,count-=360) skip[puncture[i]]=Math.min(count,360);
    for (let i=code.k; i<16200; i++) {
        const j=(i-code.k)%q;
        if (skip[j]) skip[j]--; else llr[i]=soft[at++];
    }
    bch ??= new Bch(true,12);
    const bytes=new Uint8Array(code.k/8);
    for (let iteration=0; iteration<=24; iteration++) {
        if (iteration) code.step(llr,iteration===1);
        if (iteration%4 || !bch.correct(hardBytes(llr,bytes))) continue;
        for (let i=0; i<size; i++) {
            const j=indices[i];
            bits[i]=((bytes[j>>3]>>(7-j%8))&1) ^ (scrambled ? randomBits[i] : 0);
        }
        if (valid(bits)) return bits;
        return null;
    }
    return null;
}

export function preamble(p2) {
    const soft=new Float32Array(1840);
    for (let i=0; i<soft.length; i++) soft[i]=p2[i%p2.length][2*Math.floor(i/p2.length)];
    const bits=signal(soft,200,false);
    if (!bits) return null;
    const get=read(bits);
    const type=get(8), ext=!!get(1), s1=get(3), fft=[2048,8192,4096,1024,16384,32768,8192,32768][get(3)];
    const mixed=get(1), repeat=get(1), gi=get(3), papr=get(4), mod=get(4), coding=get(4);
    const post=get(18), info=get(18), pp=get(4)+1;
    get(8);
    const cell=get(16), network=get(16), system=get(16);
    get(8);
    const symbols=get(12);
    get(4);
    const rf=get(3);
    get(3);
    const version=get(4), scrambled=version>=2 && !!get(1);
    const count=fft===8192 ? 2 : 1;
    if (type>2 || s1!==0 || gi>6 || coding || rf!==1 || pp>8 || mod>3 || !symbols ||
        symbols>Math.floor(2300000/fft) || info<318 || info>7000 || count!==p2.length ||
        post%count || 1840+post>count*p2[0].length/2) return null;
    return { fft,ext,mixed,repeat,gi,tr:!!(papr&2),mod,post,info,pp,cell,network,system,symbols,scrambled };
}

export function signalling(p2, pre) {
    const {mod,post,info,scrambled,mixed}=pre, width=[1,2,4,6][mod], size=post*width;
    if (size<info+200 || size>info+9200 || (mod>=2 && post%2)) return null;
    const soft=new Float32Array(size), norm=[1,Math.SQRT2,Math.sqrt(10),Math.sqrt(42)][mod];
    const mux=mod>=2 ? l1[mod===2?'mux16':'mux64'] : [0], rows=size/mux.length;
    const map=Uint16Array.from({ length:size },(_,i)=>mux.length===1 ? i : mux[i%mux.length]*rows+Math.floor(i/mux.length));
    for (let i=0; i<post; i++) {
        const values=p2[i%p2.length], at=2*Math.floor((1840+i)/p2.length);
        if (width===1) soft[i]=values[at];
        else demap(soft,map,i*width,width,values[at]*norm,values[at+1]*norm);
    }
    const bits=signal(soft,info+32,scrambled,mod);
    if (!bits) return null;

    const get=read(bits), slices=get(15), count=get(8), aux=get(4);
    if (!count || 70+count*137+111+aux*80+mixed*34>info) return null;
    // AUX_CONFIG_RFU, RF_IDX und FREQUENCY
    get(8); get(35);
    if (mixed) get(34);
    const streams=new Map();
    for (let i=0; i<count; i++) {
        const id=get(8), type=get(3), payload=get(5);
        // FF_FLAG, FIRST_RF_IDX, FIRST_FRAME_IDX und PLP_GROUP_ID
        get(4); get(8); get(8);
        const cod=get(3), mod=get(3), rotation=!!get(1), fec=get(2), max=get(10);
        get(8);
        const ti=get(8), across=get(1);
        get(17);
        if (streams.has(id)) return null;
        streams.set(id,{ id,type,payload,cod,mod,rotation,short:fec===0,fec,max,ti,across });
    }
    // Reservierte Felder und AUX-Konfiguration vor den dynamischen Daten.
    get(32+aux*32);
    const index=get(8), interval=get(22);
    get(22+8+3+8);
    const plps=[];
    for (let i=0; i<count; i++) {
        const id=get(8), start=get(22), blocks=get(10), plp=streams.get(id);
        get(8);
        if (!plp || blocks>plp.max) return null;
        streams.delete(id);
        if (!blocks || plp.payload!==3 || plp.type<1 || plp.type>2 || plp.across || plp.fec>1 || plp.mod>3 || plp.cod>5) continue;
        const cells=(plp.short?16200:64800)/(2+2*plp.mod);
        const parts=plp.type===2 ? slices : 1;
        if (!parts || blocks*cells%parts || (parts>1 && interval<blocks*cells/parts)) continue;
        if (start+(parts-1)*interval+blocks*cells/parts>pre.fft*(pre.symbols+p2.length)) continue;
        plps.push({ ...plp,start,blocks,cells,parts,interval });
    }
    return { index,plps };
}
