import { identity, velocity } from './messages.js';

// UAT-Downlink nach ICAO Annex 10 Vol. III, Kurz- und Langtelegramme.
// Verkuerzte RS(30,18) und RS(48,34) ueber GF(256), Nullstellen ab 120.
const exp=new Uint8Array(510), log=new Uint8Array(256);
for (let i=0,v=1;i<255;i++) {
    exp[i]=exp[i+255]=v;
    log[v]=i;
    v=(v<<1)^(v&128 ? 0x187 : 0);
}
const mul=(a,b)=>a && b ? exp[log[a]+log[b]] : 0;
const div=(a,b)=>a ? exp[255+log[a]-log[b]] : 0;
function syndromes(data,n) {
    return Uint8Array.from({length:n},(_,k)=>{
        let s=0;
        for (const byte of data) s=mul(s,exp[120+k])^byte;
        return s;
    });
}
function correct(data,n) {
    const s=syndromes(data,n);
    if (!s.some(Boolean)) return true;
    // Berlekamp-Massey und Chien-Suche im uebertragenen Teil.
    let c=new Uint8Array(n+1), b=c.slice(), degree=0, step=1, prev=1;
    c[0]=b[0]=1;
    for (let k=0;k<n;k++) {
        let d=s[k];
        for(let i=1;i<=degree;i++) d^=mul(c[i],s[k-i]);
        if (d) {
            const save=c.slice(), scale=div(d,prev);
            for (let i=step;i<=n;i++) c[i]^=mul(scale,b[i-step]);
            if (degree*2<=k) {
                degree=k+1-degree;
                prev=d; b=save; step=0;
            }
        }
        step++;
    }
    if (!degree || degree*2>n) return false;
    const powers=[];
    for (let j=0;j<data.length;j++) {
        let v=c[degree];
        for (let i=degree-1;i>=0;i--) v=mul(v,exp[255-j])^c[i];
        if (!v) powers.push(j);
    }
    if (powers.length!==degree) return false;
    // Die ersten Syndrome liefern die Fehlerwerte an den gefundenen Stellen.
    const rows=powers.map((_,i)=>[...powers.map(j=>exp[(120+i)*j%255]),s[i]]);
    for (let k=0;k<degree;k++) {
        const pivot=rows[k][k];
        if (!pivot) return false;
        for (let j=k;j<=degree;j++) rows[k][j]=div(rows[k][j],pivot);
        for (let i=0;i<degree;i++) if (i!==k) {
            const factor=rows[i][k];
            for (let j=k;j<=degree;j++) rows[i][j]^=mul(factor,rows[k][j]);
        }
    }
    powers.forEach((j,i)=>{data[data.length-1-j]^=rows[i][degree];});
    return !syndromes(data,n).some(Boolean);
}

function callsign(bytes) {
    const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ    ';
    let value='';
    for (let pos=17;pos<23;pos+=2) {
        const v=bytes[pos]*256+bytes[pos+1];
        if (pos!==17) value+=alphabet[Math.floor(v/1600)%40];
        value+=alphabet[Math.floor(v/40)%40]+alphabet[v%40];
    }
    return value.trim();
}
export function uatMessage(frame) {
    const data=new Uint8Array(frame), short=data.length===30;
    if ((!short && data.length!==48) || !correct(data,short?12:14)) return;
    const type=data[0]>>3, qualifier=data[0]&7;
    // Keine Uplink-, TIS-B-, Fahrzeug- oder Bodenstationsdaten.
    if ((type===0)!==short || type>10 || qualifier>1) return;
    const address=identity(data);
    if (address==='000000' || address==='FFFFFF') return;
    const row={address,other:qualifier===1};
    const lat=(data[4]*65536+data[5]*256+data[6])>>1;
    const lon=((data[6]&1)<<23)+(data[7]<<15)+(data[8]<<7)+(data[9]>>1);
    if (lat || lon || (data[11]&15)) {
        row.lat=(lat>=4194304 ? lat-8388608 : lat)*360/16777216;
        row.lon=(lon>=8388608 ? lon-16777216 : lon)*360/16777216;
    }
    const altitude=data[10]*16+(data[11]>>4);
    if (altitude) row.altitude=(altitude-1)*25-1000;
    const state=data[12]>>6, ns=((data[12]&31)<<6)+(data[13]>>2);
    const ew=((data[13]&3)<<9)+(data[14]<<1)+(data[15]>>7);
    if (state<2) velocity(row,ew,ns,state===1 ? 4 : 1);
    if (state===2) {
        row.ground=true;
        if (ns&1023) row.speed=(ns&1023)-1;
        if (ew>>9) row.track=(ew&511)*360/512;
    } else row.ground=false;
    if ((type===1 || type===3) && (data[26]&2)) {
        const call=callsign(data);
        if (call) row.call=call;
    }
    return row;
}
