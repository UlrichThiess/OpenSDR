// OpenSDR, GPL-3.0-or-later. DVB-T2 Base, 8 MHz, 8 MS/s. EN 302 755, Abschnitte 8 und 9.
import { DVB_RATE } from './channels.js';
import { Transform } from './ofdm.js';
import { pilots } from './t2-tables.js';
import { permutation, rates } from './t2-fec.js';
import { preamble, signalling, guardUnits, guards } from './t2-signalling.js';

const tau=2*Math.PI;
const orders={
    8192:[[7,1,4,2,9,6,8,10,0,3,11,5],[11,4,9,3,1,2,5,0,6,7,10,8]],
    16384:[[9,7,6,10,12,5,1,11,0,2,3,4,8],[6,8,10,12,2,0,4,1,11,3,5,9,7]],
    32768:[[7,13,3,4,9,2,12,11,1,8,10,0,5,6]]
};
const signs=new Int8Array(27841);
for (let i=0,r=2047; i<signs.length; i++) {
    signs[i]=(r&1)?-1:1;
    r=(r>>1)|(((r^(r>>2))&1)<<10);
}

// C und B wiederholen Teile von A um einen P1-Traeger verschoben.
// Bei 8 MS/s sind die Verzoegerungen 474,25 und 421,75 Samples.
// Beide Korrelationen muessen dieselbe Praeambel anzeigen.
const cos=new Float32Array(896), sin=new Float32Array(896);
for (let i=0; i<896; i++) { cos[i]=Math.cos(tau*i/896); sin[i]=Math.sin(tau*i/896); }
export function findP1(I,Q,start,end) {
    let a=0,b=0,e=0,best=0,found=-1;
    const ring=new Float32Array(474*3);
    for (let k=start; k<=end-1792+473; k+=2) {
        const j=k+474, h=k%896, p=(k%474)*3;
        const x=I[k]*I[j]+Q[k]*Q[j], y=Q[k]*I[j]-I[k]*Q[j];
        const re=x*cos[h]+y*sin[h], im=y*cos[h]-x*sin[h];
        const energy=I[k]**2+Q[k]**2+I[j]**2+Q[j]**2;
        a+=re-ring[p]; b+=im-ring[p+1]; e+=energy-ring[p+2];
        ring[p]=re; ring[p+1]=im; ring[p+2]=energy;
        if (k<start+472 || e<1e-10 || a*a+b*b<.045*e*e) continue;
        const at=k-472;
        if (found>=0 && at>found+80) break;
        // Fuer den zweiten Abschnitt reicht eine Stichprobe.
        let u=0,v=0,w=0;
        for (let l=at+949; l<at+1369; l+=5) {
            const m=l+422, t=l%896;
            const r=I[l]*I[m]+Q[l]*Q[m], s=Q[l]*I[m]-I[l]*Q[m];
            u+=r*cos[t]-s*sin[t]; v+=s*cos[t]+r*sin[t];
            w+=I[l]**2+Q[l]**2+I[m]**2+Q[m]**2;
        }
        if (w<1e-10 || u*u+v*v<.04*w*w) continue;
        const score=(a*a+b*b)/(e*e)+(u*u+v*v)/(w*w);
        if (score>best) { best=score; found=at; }
    }
    return found;
}

// FFT in zwei bzw. vier Teilfolgen zerlegen. Die 7168er WASM-FFT aus DVB-T
// bleibt unveraendert. Kein Abschneiden der erweiterten Randtraeger.
export class T2Transform {
    constructor(fft) {
        const u=this.u=fft*7/8;
        this.base=new Transform(7168);
        if (u===7168) { this.X=this.base.X; this.Y=this.base.Y; return; }
        const {core}=this.base, buffer=core.memory.buffer;
        this.X=new Float32Array(buffer,core.wideOutput(),u);
        this.Y=new Float32Array(buffer,core.wideOutput()+4*u,u);
        for (let j=1; j<u/7168; j++) {
            const phase=new Float32Array(buffer,core.twiddles(j),2*7168);
            for (let k=0; k<7168; k++) {
                const a=-tau*(k-u/2)*j/u;
                phase[k]=Math.cos(a); phase[7168+k]=Math.sin(a);
            }
        }
    }
    run(I,Q,start,angle) {
        const {base,u}=this, step=u/7168;
        if (step===1) return base.run(I,Q,start,angle);
        const {input,core}=base, ca=Math.cos(angle/7168), sa=-Math.sin(angle/7168);
        for (let j=0; j<step; j++) {
            for (let k=0,p=start+j; k<7168; k++,p+=step) { input[k]=I[p]; input[7168+k]=Q[p]; }
            core.transform(ca,sa);
            core.combine(step,j,Math.cos(-angle*j/u),Math.sin(-angle*j/u));
        }
    }
}

const pattern=[[3,4],[6,2],[6,4],[12,2],[12,4],[24,2],[24,4],[6,16]];
function closing({fft,pp,gi}) {
    return pp!==8 && !(fft===32768 && pp===7) && !(pp===7 && gi===4) &&
        !(pp===4 && gi===0) && !(pp===2 && (gi===1 || gi===6));
}

export function layout(fft,ext,pp,symbol,tr=false,fc=false) {
    const extension=fft===8192?48:fft===16384?144:288, extra=ext?extension:0;
    const last=fft*213/256+extra*2, mode=fft/1024+'k';
    const gain=new Float32Array(last+1), prefix='pp'+pp+'_';
    if (!pp) {
        const dx=fft===32768?6:3, amplitude=5/Math.sqrt(dx===6?37:31);
        for (let i=0; i<=last; i+=dx) gain[i]=amplitude;
        gain.fill(amplitude,0,extra); gain.fill(amplitude,last+1-extra);
        for (const k of pilots['p2_papr_map_'+mode]) gain[k+extra]=-1;
    } else {
        const [dx,dy]=pattern[pp-1], amplitude=pp<3?.75:pp<5?4/7:3/7;
        if (!fc) {
            for (let j=1; j<=(fft===8192?4:fft===16384?5:6); j++) {
                for (const k of pilots[prefix+'cp'+j] || []) gain[fft===32768?k:k%(fft*51/64)]=.375;
            }
            if (ext) for (const k of pilots[prefix+mode] || []) gain[k]=.375;
        }
        const offset=(extra+dx*(symbol%dy))%(dx*dy);
        for (let i=fc?0:offset; i<=last; i+=fc?dx:dx*dy) gain[i]=amplitude;
        gain[0]=gain[last]=amplitude;
        if (tr) for (const k of pilots[(fc?'p2':'tr')+'_papr_map_'+mode]) gain[k+(fc?extra:offset)]=-1;
    }
    const refs=[],data=[];
    for (let k=0; k<=last; k++) {
        if (!gain[k]) data.push(k);
        if (gain[k]>0) { gain[k]*=signs[k+extension-extra]; refs.push(k); }
    }
    const order=orders[fft][(symbol&1)%orders[fft].length];
    const map=permutation(data.length,order,fft===32768 && !(symbol&1));
    const dest=new Int32Array(last+1).fill(-1);
    for (let i=0; i<data.length; i++) dest[data[i]]=2*map[i];
    return {weight:new Float32Array(data.length),gain,refs:Uint16Array.from(refs),dest,base:(fft*7/8-last)/2,values:new Float32Array(2*data.length)};
}

function equalize({X,Y},{refs,dest,base,gain,values,weight},symbol,shift) {
    const offset=base+shift, sign=pilots.pn_sequence_table[symbol>>3] & (128>>(symbol&7)) ? -1 : 1;
    let a=X[offset]*gain[0]*sign,b=Y[offset]*gain[0]*sign;
    for (let i=1; i<refs.length; i++) {
        const l=refs[i-1], r=refs[i];
        const x=X[offset+r]*gain[r]*sign, y=Y[offset+r]*gain[r]*sign;
        const da=(x-a)/(r-l),db=(y-b)/(r-l);
        for (let k=l+1; k<r; k++) {
            const j=dest[k];
            if (j<0) continue;
            const u=a+da*(k-l),v=b+db*(k-l),norm=1/(u*u+v*v+1e-18);
            weight[j>>1]=u*u+v*v;
            values[j]=(X[offset+k]*u+Y[offset+k]*v)*norm;
            values[j+1]=(Y[offset+k]*u-X[offset+k]*v)*norm;
        }
        a=x; b=y;
    }
    return values;
}

// PP2 (16K) und PP4 (32K) haben pro Datensymbol nur alle 12 bzw. 24
// Traeger einen verstreuten Piloten. P2 liefert das vierfach dichtere
// Kanalprofil. Phase und Zeitversatz an den Datenpiloten nachfuehren.
function pilotReference({X,Y},map,shift,extended,fft) {
    const dx=fft===32768 ? 6 : 3, extension=dx*48;
    const extra=extended ? extension : 0, last=fft*213/256+2*extra;
    const gain=Math.sqrt(dx===6 ? 37 : 31)/5;
    const base=map.base+shift-extra;
    const re=new Float32Array(last+1), im=new Float32Array(last+1);
    for (let k=0; k<=last; k+=dx) {
        const scale=signs[k+extension-extra]*gain;
        re[k]=X[base+k]*scale; im[k]=Y[base+k]*scale;
    }
    // Auf einem glatten Kanal ist die aktuelle Pilotmessung genauer.
    // Die Kruemmung ueber vier P2-Abstaende zeigt, ob die lineare Interpolation
    // der Datenpiloten zu grosse Fehler verursachen wuerde.
    let residual=0, nearby=0, energy=0;
    for (let k=2*dx; k<=last-2*dx; k+=dx) {
        const x=re[k]-.5*(re[k-2*dx]+re[k+2*dx]);
        const y=im[k]-.5*(im[k-2*dx]+im[k+2*dx]);
        residual+=x*x+y*y;
        if (fft===16384) {
            const a=re[k]-.5*(re[k-dx]+re[k+dx]);
            const b=im[k]-.5*(im[k-dx]+im[k+dx]);
            nearby+=a*a+b*b;
        }
        energy+=re[k]*re[k]+im[k]*im[k];
    }

    if (residual<.015*energy || !energy) return null;
    // Bei maessiger Kruemmung auch die P2-Piloten selbst glaetten.
    // Bei starken Echos das breite Fenster und die Originalpiloten
    // erhalten. Bei 16K die doppelt so dichten Piloten staerker glaetten.
    // Bei PP2 hebt eine Stoerung im P2-Symbol beide Restenergien an.
    // Den gemeinsamen Anteil teilweise abziehen, damit Rauschen die
    // Glaettung gerade bei einem gestoerten Referenzsymbol nicht abschaltet.
    const smooth=residual-.75*nearby<.08*energy;
    const width=smooth ? (dx===3 ? .35 : .52) : .88;
    const sourceRe=smooth ? re.slice() : re, sourceIm=smooth ? im.slice() : im;
    for (let m=smooth ? 0 : 1; m<dx; m++) {
        const taps=[];
        for (let j=-7; j<=8; j++) {
            const x=m/dx-j;
            taps.push(x===0 ? width : Math.sin(width*Math.PI*x)/(Math.PI*x)*(.5+.5*Math.cos(Math.PI*x/8)));
        }
        const total=taps.reduce((a,b)=>a+b,0);
        for (let k=0; k<last; k+=dx) {
            let a=0,b=0;
            for (let j=0; j<16; j++) {
                const l=Math.max(0,Math.min(last,k+dx*(j-7)));
                a+=taps[j]*sourceRe[l]; b+=taps[j]*sourceIm[l];
            }
            re[k+m]=a/total; im[k+m]=b/total;
        }
    }
    // Bei unkorreliertem Rauschen sind beide Restenergien etwa gleich.
    // Die Nachfuehrung bei PP2 kontinuierlich an den Ueberschuss
    // anpassen, statt bei einem festen Verhaeltnis umzuschalten.
    const excess=Math.max(0,residual-nearby);
    const local=fft===16384 ? Math.min(.75,2*excess/(nearby+1e-18)) : 0;
    const profile={ residual:round(residual/energy), nearby:fft===16384 ? round(nearby/energy) : null,
        width, local:round(local) };
    return {re,im,radius:16*dx,local,profile};
}

function trackReference({X,Y},map,symbol,shift,{re,im,radius,local}) {
    const {refs,gain,dest,values,weight}=map;
    const offset=map.base+shift, sign=pilots.pn_sequence_table[symbol>>3] & (128>>(symbol&7)) ? -1 : 1;
    let x=0,y=0,power=0,from=0,to=0,a=0,b=0,ex=0,ey=0;
    for (let i=0; i<refs.length; i++) {
        const r=refs[i];
        // Gemeinsamen komplexen Faktor im Umfeld jedes Piloten schaetzen.
        // Schwache Referenztraeger erhalten durch die Korrelation wenig Gewicht.
        while (to<refs.length && refs[to]<=r+radius) {
            const k=refs[to++], h=gain[k]*sign;
            x+=h*(X[offset+k]*re[k]+Y[offset+k]*im[k]);
            y+=h*(Y[offset+k]*re[k]-X[offset+k]*im[k]);
            power+=re[k]*re[k]+im[k]*im[k];
        }
        while (refs[from]<r-radius) {
            const k=refs[from++], h=gain[k]*sign;
            x-=h*(X[offset+k]*re[k]+Y[offset+k]*im[k]);
            y-=h*(Y[offset+k]*re[k]-X[offset+k]*im[k]);
            power-=re[k]*re[k]+im[k]*im[k];
        }
        const c=x/(power+1e-18), d=y/(power+1e-18);
        // Bei PP2 koennen sich einzelne Pfade innerhalb eines Rahmens
        // aendern. Der gemeinsame Faktor erfasst das nicht. Den komplexen
        // Rest am aktuellen Piloten zwischen Nachbarn interpolieren und
        // zur Rauschminderung nur anteilig uebernehmen.
        const dx=local*(X[offset+r]*gain[r]*sign-re[r]*c+im[r]*d);
        const dy=local*(Y[offset+r]*gain[r]*sign-re[r]*d-im[r]*c);
        if (i) {
            const l=refs[i-1], da=(c-a)/(r-l),db=(d-b)/(r-l);
            for (let k=l+1; k<r; k++) {
                const j=dest[k];
                if (j<0) continue;
                const f=a+da*(k-l),g=b+db*(k-l);
                const w=(k-l)/(r-l);
                const u=re[k]*f-im[k]*g+ex+w*(dx-ex),v=re[k]*g+im[k]*f+ey+w*(dy-ey);
                const norm=1/(u*u+v*v+1e-18);
                weight[j>>1]=u*u+v*v;
                values[j]=(X[offset+k]*u+Y[offset+k]*v)*norm;
                values[j+1]=(Y[offset+k]*u-X[offset+k]*v)*norm;
            }
        }
        a=c; b=d; ex=dx; ey=dy;
    }
    return values;
}

// Das innere P2-Raster ist in beiden Traegermodi gleich. Der Abstand
// benachbarter Piloten bestimmt den ganzzahligen Frequenzversatz.
function align({X,Y},fft) {
    const dx=fft===32768?6:3, base=fft*11/512, skip=fft===8192?48:fft===16384?144:288;
    let shift=null,best=.25;
    for (let d=-fft/256; d<=fft/256; d++) {
        let sum=0,power=0;
        for (let i=dx; i<fft*213/256; i+=dx*5) {
            const k=i+d+base;
            sum+=(X[k]*X[k-dx]+Y[k]*Y[k-dx])*signs[i+skip]*signs[i+skip-dx];
            power+=X[k]**2+Y[k]**2;
        }
        const score=sum/(power+1e-18);
        if (score>best) { best=score; shift=d; }
    }
    return shift;
}

// Vergleich zweier Praefixe trennt auch eng benachbarte Schutzintervalle.
function parameters(I,Q,at) {
    let best=.52, result=null;
    for (const fft of [16384,32768,8192]) for (let gi=0; gi<guards.length; gi++) {
        const u=fft*7/8,g=u*guardUnits[gi]/256;
        if (at+2*(u+g)>I.length) continue;
        let x=0,y=0,e=0;
        for (let b=0; b<2; b++) for (let k=0; k<g; k++) {
            const j=at+k+b*(u+g),l=j+u;
            x+=I[j]*I[l]+Q[j]*Q[l]; y+=I[j]*Q[l]-Q[j]*I[l];
            e+=I[j]**2+Q[j]**2+I[l]**2+Q[l]**2;
        }
        const score=2*Math.hypot(x,y)/(e+1e-16);
        if (score>best) { best=score; result={fft,u,gi,g,angle:Math.atan2(y,x)}; }
    }
    return result;
}

function timing(I,Q,at,{u,g,angle},margin) {
    const ca=Math.cos(angle),sa=Math.sin(angle);
    let s=0,best=-Infinity,delta=0,x=0,y=0,ax=0,ay=0,power=0,bestPower=0;
    for (let i=-margin; i<g+margin; i++) {
        const k=at+i,j=k+u;
        let a=I[k]*I[j]+Q[k]*Q[j],b=I[k]*Q[j]-Q[k]*I[j];
        let energy=I[k]**2+Q[k]**2+I[j]**2+Q[j]**2;
        if (i>=g-margin) {
            a-=I[k-g]*I[j-g]+Q[k-g]*Q[j-g]; b-=I[k-g]*Q[j-g]-Q[k-g]*I[j-g];
            energy-=I[k-g]**2+Q[k-g]**2+I[j-g]**2+Q[j-g]**2;
        }
        x+=a; y+=b; s+=4*(a*ca+b*sa)-energy;
        power+=energy;
        if (i>=g-margin-1 && s>best) { best=s; delta=i-g+1; ax=x; ay=y; bestPower=power; }
    }
    // Normierte Korrelation zwischen Schutzintervall und Symbolende.
    const weak=bestPower<1e-16 || 4*(ax*ax+ay*ay)<.04*bestPower*bestPower;
    return { delta,correlation:bestPower>0 ? 2*Math.hypot(ax,ay)/bestPower : 0,angle:angle+Math.atan2(ay*ca-ax*sa,ax*ca+ay*sa),weak };
}

const round = value=>Math.round(value*1000)/1000;

// Den mittleren Piloten aus seinen beiden Nachbarn vorhersagen. Die
// normierte Abweichung enthaelt auch Mehrwegeffekte, keine BER-Messung.
function pilotError({X,Y},{refs,base,gain},shift) {
    let residual=0, energy=0;
    const start=base+shift;
    for (let i=1;i<refs.length-1;i+=4) {
        const a=refs[i-1],b=refs[i],c=refs[i+1], t=(b-a)/(c-a);
        const x=X[start+b]*gain[b], y=Y[start+b]*gain[b];
        const left=(1-t)*gain[a], right=t*gain[c];
        const dx=x-left*X[start+a]-right*X[start+c];
        const dy=y-left*Y[start+a]-right*Y[start+c];
        residual+=dx*dx+dy*dy;
        energy+=x*x+y*y;
    }
    return energy>0 ? round(100*Math.sqrt(residual/energy)) : null;
}

// Verarbeitet die PLP in der Reihenfolge ihrer Zellen, auch wenn sie in
// Teilbereiche aufgeteilt ist. Nur den laufenden TI-Block im Speicher halten.
class Collector {
    constructor(plp,emit) {
        this.plp=plp; this.emit=emit; this.position=0; this.used=0;
        this.part=plp.blocks*plp.cells/plp.parts;
        this.groups=plp.ti || plp.blocks;
        this.small=Math.floor(plp.blocks/this.groups);
        this.largeStart=this.groups-plp.blocks%this.groups;
        this.group=0;
    }
    push(values,offset=0,weight,point,previous) {
        let i=offset;
        const {plp}=this;
        while (i<values.length && this.used<plp.blocks*plp.cells) {
            const slice=Math.floor(this.used/this.part), left=this.part-this.used%this.part;
            const start=plp.start+slice*plp.interval+this.used%this.part;
            if (this.position<start) {
                const skip=Math.min(start-this.position,(values.length-i)/2);
                this.position+=skip; i+=2*skip; continue;
            }
            if (!this.data) {
                while (!this.small && this.group<this.largeStart) this.group++;
                this.count=this.small+Number(this.group>=this.largeStart);
                this.weight=new Float32Array(this.count*plp.cells);
                this.data=new Float32Array(2*this.count*plp.cells); this.at=0;
                this.signal={ before:previous,first:point,worstPilot:point };
            }
            if (point.pilotErrorPct>this.signal.worstPilot.pilotErrorPct) this.signal.worstPilot=point;
            const n=Math.min(2*left,this.data.length-this.at,values.length-i);
            this.weight.set(weight.subarray(i/2,(i+n)/2),this.at/2);
            this.data.set(values.subarray(i,i+n),this.at);
            this.at+=n; i+=n; this.used+=n/2; this.position+=n/2;
            if (this.at===this.data.length) {
                this.signal.last=point;
                this.emit({signal:this.signal,data:this.data,weight:this.weight,blocks:this.count,interleaved:!!plp.ti});
                this.data=null; this.group++;
            }
        }
    }
}

export class Terrestrial2 {
    constructor(emit,status=()=>{},preferred=null) {
        this.emit=emit; this.status=status; this.preferred=preferred;
        this.I=new Float32Array(196608); this.Q=new Float32Array(this.I.length);
        this.maps=new Map();
        this.discontinuity();
    }
    discontinuity() {
        // FFT, Pilotpositionen und Permutationen sind vom Datenstrom unabhaengig.
        this.size=0; this.next=0; this.lock=null; this.frame=null; this.missing=0;
        this.baseSample=0; this.inputs=[]; this.previousPoint=null;
    }
    measure(at,c,h,map,symbol) {
        const {I,Q}=this;
        let power=0, n=0;
        const end=at+c.u+c.g-2;
        for (let i=end-c.u;i<end;i+=16) {
            power+=I[i]*I[i]+Q[i]*Q[i]; n++;
        }
        // Der FFT-Puffer kann Samples aus dem vorigen USB-Block enthalten.
        const sampleEnd=this.baseSample+end;
        const block=this.inputs.find(item=>item.end>=sampleEnd);
        let gain, estimatedUtc;
        if (block?.input) {
            const {from,length,receivedMs,gain:changes}=block.input;
            const pos=from+sampleEnd-block.start;
            if (Number.isFinite(receivedMs))
                estimatedUtc=new Date(receivedMs-(length-pos)*1000/DVB_RATE).toISOString();
            gain=changes?.findLast(change=>change.at<pos);
        }
        return { symbol,sampleEnd,estimatedUtc, gain,
            powerDbfs:power>0 ? round(10*Math.log10(power/n)) : null,
            prefixCorrelation:h.correlation==null ? null : round(h.correlation),
            pilotErrorPct:pilotError(this.transform,map,c.shift),
            frequencyOffsetHz:round((c.shift+c.angle/tau)*DVB_RATE/c.u) };
    }
    start(at) {
        const {I,Q}=this, c=parameters(I,Q,at);
        if (!c) return false;
        const {fft,g,u}=c;
        if (this.fft!==fft) {
            this.fft=fft; this.transform=new T2Transform(fft);
            this.pilots=Array.from({ length:fft===8192?2:1 },(_,i)=>layout(fft,false,0,i));
        }
        const p2=[],points=[];
        for (const map of this.pilots) {
            const h=timing(I,Q,at,c,48);
            at+=h.delta; c.angle=h.angle;
            this.transform.run(I,Q,at+g-2,c.angle);
            if (!p2.length) {
                c.shift=align(this.transform,fft);
                if (c.shift===null) return false;
            }
            points.push(this.measure(at,c,h,map,p2.length));
            p2.push(equalize(this.transform,map,p2.length,c.shift));
            at+=u+g;
        }
        const pre=preamble(p2);
        if (!pre || pre.fft!==fft || pre.gi!==c.gi) return false;
        const post=signalling(p2,pre);
        if (!post?.plps.length) return false;
        const plp=post.plps.find(p=>p.id===this.preferred) || post.plps[0];
        const key=[fft,pre.ext,pre.pp,pre.gi,pre.tr].join('/');
        if (this.key!==key) { this.maps.clear(); this.key=key; }
        const id=[key,pre.network,pre.system,plp.id,plp.mod,plp.cod,plp.rotation,plp.short].join('/');
        if (this.lock!==id) {
            this.lock=id;
            this.status({ standard:'DVB-T2',network:pre.network,system:pre.system,fft,guard:guards[c.gi],pp:pre.pp,plp:plp.id,ext:pre.ext,
                plps:post.plps.map(p=>p.id),qam:['QPSK','16-QAM','64-QAM','256-QAM'][plp.mod],rate:rates[plp.cod],config:plp });
        }
        const reference=(fft===32768 && pre.pp===4 && pre.gi===1) || (fft===16384 && pre.pp===2 && guards[c.gi]==='19/128')
            ? pilotReference(this.transform,this.pilots[0],c.shift,pre.ext,fft) : null;
        const collector=new Collector(plp,group=>{
            group.signal.p2=reference?.profile ?? null;
            this.emit(group);
        });
        p2.forEach((v,i)=>{
            collector.push(v,2*(1840+pre.post)/p2.length,this.pilots[i].weight,points[i],this.previousPoint);
            this.previousPoint=points[i];
        });
        this.next=at; this.missing=0;
        this.frame={ c,pre,collector,symbol:0,fc:closing(pre),reference };
        return true;
    }
    process() {
        const {I,Q,size}=this;
        while (true) {
            if (!this.frame) {
                // Genug Platz fuer beide Praefixe der groessten FFT vorhalten.
                if (size-this.next<74000) break;
                const at=findP1(I,Q,this.next,size-72100);
                if (at<0) {
                    const skip=size-74000+1-this.next;
                    this.missing+=skip; this.next+=skip;
                    if (this.lock && this.missing>2400000) { this.lock=null; this.previousPoint=null; this.status(null); }
                    break;
                }
                if (!this.start(at+1792)) { this.missing+=at+512-this.next; this.next=at+512; }
                continue;
            }
            const f=this.frame, {c,pre,collector}=f, {fft,u,g}=c;
            const last=f.symbol===pre.symbols-1, fc=last && f.fc;
            if (this.next+u+g+(last?-2:8)>size) break;
            // Das FFT-Fenster endet zwei Werte vor dem nominellen Symbolende.
            const h=this.next+u+g>size ? {delta:0,angle:c.angle} :
                timing(I,Q,this.next,c,last?0:Math.min(8,this.next));
            // Bei zwei unkorrelierten Praefixen in Folge nicht bis zum
            // alten Rahmenende weiterrechnen. Sonst geht das naechste P1
            // nach einem Sprung der Abtastposition ebenfalls verloren.
            if (h.weak && f.weak) {
                this.next=Math.max(0,this.next-u-g-16);
                this.frame=null; this.lock=null; this.previousPoint=null; this.status(null);
                continue;
            }
            f.weak=h.weak;
            this.next+=h.delta;
            c.angle+=(f.reference ? .1 : .45)*(h.angle-c.angle);
            const symbol=f.symbol+this.pilots.length;
            const phase=fc?-1:symbol%pattern[pre.pp-1][1];
            if (!this.maps.has(phase)) this.maps.set(phase,layout(fft,pre.ext,pre.pp,symbol,pre.tr,fc));
            this.transform.run(I,Q,this.next+g-2,c.angle);
            const map=this.maps.get(phase);
            const point=this.measure(this.next,c,h,map,symbol);
            collector.push(f.reference ? trackReference(this.transform,map,symbol,c.shift,f.reference)
                : equalize(this.transform,map,symbol,c.shift),0,map.weight,point,this.previousPoint);
            this.previousPoint=point;
            this.next+=u+g; f.symbol++;
            if (last) { this.frame=null; this.next-=64; }
        }
        const keep=this.frame?.weak ? this.frame.c.u+this.frame.c.g : 0;
        const consumed=Math.max(0,this.next-16-keep);
        if (consumed) {
            I.copyWithin(0,consumed,size); Q.copyWithin(0,consumed,size);
            this.size-=consumed; this.next-=consumed;
            this.baseSample+=consumed;
            while (this.inputs.length && this.inputs[0].end<=this.baseSample) this.inputs.shift();
        }
    }
    push(re,im,input) {
        if (input && re.length) {
            const start=this.baseSample+this.size;
            this.inputs.push({start,end:start+re.length,input});
        }
        for (let i=0; i<re.length;) {
            const count=Math.min(re.length-i,this.I.length-this.size);
            this.I.set(re.subarray(i,i+count),this.size);
            this.Q.set(im.subarray(i,i+count),this.size);
            this.size+=count; i+=count;
            this.process();
        }
    }
}
