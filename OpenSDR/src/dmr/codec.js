// ETSI TS 102 361-1, Anhaenge B bis E. Auf der Luftschnittstelle MSB zuerst.
export const bits = (n,length)=>Array.from({length},(_,i)=>n>>>(length-1-i)&1);
export const unpack = bytes=>Array.from(bytes,b=>bits(b,8)).flat();
export const read = (a,p,n)=>{
    let v=0;
    for (let i=p;i<p+n;i++) v=v*2+a[i];
    return v;
};
const pack = a=>Array.from({length:a.length/8},(_,i)=>read(a,8*i,8));
function weight(n) {
    let count=0;
    while (n) { n&=n-1; count++; }
    return count;
}
function cyclic(data,poly,degree) {
    let r=data<<degree;
    for (let bit=31-Math.clz32(r);bit>=degree;bit--) if (r & (1<<bit)) r^=poly<<(bit-degree);
    const word=(data<<degree)|r;
    return word*2+(weight(word)&1);
}
function codebook(size,encode,limit) {
    const words=Array.from({length:size},(_,i)=>encode(i));
    return {
        encode:n=>words[n],
        decode(word) {
            for (let i=0;i<size;i++) if (weight(word^words[i])<=limit) return i;
            return null;
        }
    };
}
export const golay=codebook(256,n=>cyclic(n,0xc75,11),3);
export const qr=codebook(128,n=>cyclic(n,0x139,8),2);
const tact=codebook(16,n=>(n<<3)^((n&8)?5:0)^((n&4)?7:0)^((n&2)?6:0)^((n&1)?3:0),1);
const positions=[0,4,8,12,14,18,22];
export function cach(slot) {
    const a=Array(24).fill(0), b=bits(tact.encode(slot<<2),7);
    positions.forEach((p,i)=>{a[p]=b[i];});
    return a;
}
export const timeSlot=a=>tact.decode(positions.reduce((n,i)=>2*n+a[i],0))>>2&1;

// Positionsmasken der Pruefbits fuer die systematischen Hamming-Codes.
function hamming(checks) {
    const data=1+Math.max(...checks.flat()), length=data+checks.length;
    const syndromes=Array.from({length},(_,i)=>i>=data ? 1<<(i-data) :
        checks.reduce((v,row,k)=>row.includes(i)?v|1<<k:v,0));
    return (block,start,step,encode=false)=>{
        let s=0;
        for (let i=0;i<length;i++) if (block[start+i*step]) s^=syndromes[i];
        if (!s) return true;
        if (encode) {
            for (let k=0;k<checks.length;k++) block[start+(data+k)*step]^=s>>k&1;
        } else {
            const i=syndromes.indexOf(s);
            if (i<0) return false;
            block[start+i*step]^=1;
        }
        return true;
    };
}
const rowChecks=[[0,1,2,3,5,7,8],[1,2,3,4,6,8,9],[2,3,4,5,7,9,10],[0,1,2,4,6,7,10]];
const rowCode=hamming(rowChecks);
const extended=hamming([...rowChecks,[0,2,5,6,8,9,10]]);
const columnCode=hamming([[0,1,3,5,6],[0,1,2,4,6,7],[0,1,2,3,5,7,8],[0,2,4,5,8]]);

function productCode(a,encode) {
    const columns=()=>{ for (let c=0;c<15;c++) columnCode(a,1+c,15,encode); };
    const rows=()=>{ for (let r=0;r<9;r++) rowCode(a,1+15*r,1,encode); };
    if (encode) { rows(); columns(); }
    else for (let i=0;i<3;i++) { columns(); rows(); }
}
const dataPosition=i=>4+i+4*Math.floor((i+3)/11);
export function encodeBptc(bytes) {
    const a=Array(196).fill(0), raw=a.slice();
    unpack(bytes).forEach((v,i)=>{a[dataPosition(i)]=v;});
    productCode(a,true);
    a.forEach((v,i)=>{raw[i*181%196]=v;});
    return raw;
}
export function decodeBptc(raw) {
    const a=Array.from({length:196},(_,i)=>raw[i*181%196]);
    productCode(a,false);
    return pack(Array.from({length:96},(_,i)=>a[dataPosition(i)]));
}

function multiply(a,b) {
    let v=0;
    for (;b;b>>=1) {
        if (b&1) v^=a;
        a=(a<<1)^(a&128 ? 0x11d : 0);
    }
    return v;
}
export function parity(bytes,type) {
    let a=0,b=0,c=0;
    for (const byte of bytes) {
        const f=byte^a;
        a=b^multiply(f,14); b=c^multiply(f,56); c=multiply(f,64);
    }
    return [a,b,c].map(x=>x^(type===1?0x96:0x99));
}
export function linkControl(bytes) {
    const opcode=bytes[0]&63;
    if (opcode!==0 && opcode!==3 || bytes[0]&128) return null;
    const id=i=>bytes[i]*65536+bytes[i+1]*256+bytes[i+2];
    return {source:id(6),target:id(3),group:opcode===0,privacy:!!(bytes[2]&64),emergency:!!(bytes[2]&128)};
}
function crc16(bytes,mask) {
    let r=0;
    for (const byte of bytes.slice(0,10)) {
        r^=byte<<8;
        for (let i=0;i<8;i++) r=(r<<1)^(r&0x8000 ? 0x1021 : 0);
    }
    return ((~r^mask)&65535)===(bytes[10]<<8|bytes[11]);
}
export function dataBurst(a) {
    const slot=golay.decode(read(a,98,10)*1024+read(a,156,10));
    if (slot==null) return;
    const cc=slot>>4,type=slot&15;
    if (type>11) return;
    const result={cc,type};
    if (![1,2,3,6].includes(type)) return result;
    const b=decodeBptc(a.slice(0,98).concat(a.slice(166)));
    if (type===1 || type===2) {
        if (!parity(b.slice(0,9),type).every((v,i)=>v===b[9+i])) return;
        result.lc=linkControl(b);
    } else {
        if (!crc16(b,type===3?0xa5a5:0xcccc)) return;
        if (type===6 && [2,3].includes(b[0]&15)) {
            result.address={source:read(unpack(b),40,24),target:read(unpack(b),16,24),group:!!(b[0]&128)};
        }
    }
    return result;
}

// In den Sprachbloecken B bis E wird die Rufinformation wiederholt.
const checksum=bytes=>bytes.reduce((a,b)=>a+b,0)%31;
const embeddedPosition=i=>i===127 ? 127 : i*16%127;
export function embedded(raw) {
    const a=Array(128), payload=[];
    raw.forEach((bit,i)=>{a[embeddedPosition(i)]=bit;});
    let crc=0;
    for (let i=0;i<112;i+=16) {
        if (!extended(a,i,1)) return null;
        payload.push(...a.slice(i,i+(i<32?11:10)));
        if (i>=32) crc=crc*2+a[i+10];
    }
    let errors=0;
    for (let i=0;i<16;i++) {
        let v=0;
        for (let j=i;j<128;j+=16) v^=a[j];
        errors+=v;
    }
    const bytes=pack(payload);
    return errors<=1 && checksum(bytes)===crc ? linkControl(bytes) : null;
}
export function encodeEmbedded(bytes) {
    const a=Array(128).fill(0), payload=unpack(bytes), crc=bits(checksum(bytes),5);
    for (let i=0;i<112;i+=16) {
        a.splice(i,11,...payload.splice(0,i<32?11:10),...(i<32?[]:[crc.shift()]));
        extended(a,i,1,true);
        for (let c=0;c<16;c++) a[112+c]^=a[i+c];
    }
    return a.map((_,i)=>a[embeddedPosition(i)]);
}
