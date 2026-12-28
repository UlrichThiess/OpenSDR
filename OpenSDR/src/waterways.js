import { APP_VERSION } from './version.js';

// Delta-Koordinaten in 1/10000 Grad, erst beim ersten sichtbaren
// Ausschnitt entpacken. Keine Netzabfrage pro Schiffsposition.
export function unpackLine(encoded) {
    let n=0, x=0, y=0;
    function delta() {
        let v=0, shift=0, d;
        do {
            d=encoded.charCodeAt(n++)-63;
            v |= (d&31)<<shift;
            shift+=5;
        } while (d>=32);
        return (v>>>1) ^ -(v&1);
    }
    const coords=[];
    while (n<encoded.length) {
        x+=delta(); y+=delta();
        coords.push(x/10000,y/10000);
    }
    return Float64Array.from(coords);
}

export function waterways(doc,refresh) {
    const win=doc.defaultView;
    let loading=false;
    const cache=new WeakMap();
    return (ctx,view,ports)=>{
        const data=win.OpenSDRWaterways;
        if (!data) {
            if (loading || !doc.head) return;
            loading=true;
            const script=doc.createElement('script');
            script.src='assets/waterways.js?v='+APP_VERSION;
            script.onload=()=>{ script.remove(); refresh(); };
            script.onerror=()=>{ script.remove(); loading=false; };
            doc.head.append(script);
            return;
        }
        drawWaterways(ctx,view,data,cache,ports);
    };
}

export function drawWaterways(ctx,view,data,cache,ports) {
    const {w,h,width,height,left,top,zoom}=view;
    const sx=w/360, sy=h/180;
    const south=(90-(height-top)/sy)*10000, north=(90+top/sy)*10000;
    ctx.save();
    ctx.lineJoin=ctx.lineCap='round';
    const labels=[], seen=new Set();
    function label(name,x,y,port) {
        if (!name || seen.has(name) || x<0 || y<8 || x>width || y>height-8) return;
        seen.add(name);
        labels.push({name,x,y,port});
    }
    for (const origin of [left-w,left,left+w]) {
        if (origin>=width || origin+w<=0) continue;
        const west=(-origin/sx-180)*10000, east=((width-origin)/sx-180)*10000;
        for (const item of data.shapes) {
            const [a,b,c,d,kind,rank,name,lines]=item;
            if (c<west || a>east || d<south || b>north || (rank>7 && zoom<18)) continue;
            const lake=kind==='lake', canal=kind==='canal';
            if (canal && zoom<32) continue;
            let paths=cache.get(item);
            if (!paths) { paths=lines.map(unpackLine); cache.set(item,paths); }
            ctx.beginPath();
            let nearest=Infinity, px, py;
            for (const path of paths) {
                for (let i=0; i<path.length; i+=2) {
                    const x=origin+(path[i]+180)*sx, y=top+(90-path[i+1])*sy;
                    if (i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
                    const center=(x-width/2)**2+(y-height/2)**2;
                    if (center<nearest) { px=x; py=y; nearest=center; }
                }
                if (lake) ctx.closePath();
            }
            if (lake) { ctx.fillStyle='#153654'; ctx.fill('evenodd'); }
            ctx.strokeStyle=canal ? '#65cef1' : '#69badebb';
            ctx.lineWidth=lake ? 1 : Math.min(canal ? 5 : 3,(canal ? 1.8 : rank<6 ? 1.35 : .8)+zoom/240);
            ctx.stroke();
            if (zoom>=64 && (c-a)*sx+(d-b)*sy>250000) label(name,px+5,py-10,false);
        }
    }
    if (ports && zoom>=24) {
        ctx.fillStyle='#ffd492';
        for (const [lon,lat,name] of data.ports) {
            const [x,y]=view.project(lat,lon);
            if (x<0 || y<0 || x>width || y>height) continue;
            ctx.fillRect(x-2,y-2,5,5);
            label(name,x+6,y,true);
        }
    }
    ctx.font='500 11px system-ui';
    ctx.textBaseline='middle';
    ctx.lineWidth=3;
    ctx.strokeStyle='#0a2033e0';
    const boxes=[];
    for (const {name,x,y,port} of labels.reverse()) {
        const right=x+ctx.measureText(name).width;
        if (right>width || boxes.some(b=>Math.abs(b.y-y)<16 && x<b.right+6 && b.x<right+6)) continue;
        boxes.push({x,y,right});
        ctx.fillStyle=port ? '#ffdb9d' : '#b4e8ff';
        ctx.strokeText(name,x,y);
        ctx.fillText(name,x,y);
    }
    ctx.restore();
}
