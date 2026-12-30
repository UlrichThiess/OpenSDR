import { APP_VERSION } from './version.js';
import { drawWaterways, unpackLine } from './waterways.js';

// Auch unter file: und im separaten Kartenfenster die lokalen Daten
// des Hauptfensters verwenden. Erst bei sichtbarer Ebene laden.
function localData(doc,refresh,file,key) {
    let loading=false;
    return ()=>{
        const data=doc.defaultView[key];
        if (data || loading || !doc.head) return data;
        loading=true;
        const script=doc.createElement('script');
        script.src='assets/'+file+'.js?v='+APP_VERSION;
        script.onload=()=>{ script.remove(); refresh(); };
        script.onerror=()=>{ script.remove(); loading=false; };
        doc.head.append(script);
    };
}

export function mapDetails(doc,refresh) {
    const getWater=localData(doc,refresh,'waterways','OpenSDRWaterways');
    const getRegions=localData(doc,refresh,'regions','OpenSDRRegions');
    const getCities=localData(doc,refresh,'metropolises','OpenSDRMetropolises');
    const cache=new WeakMap();
    return (ctx,view,{water,ports,regions,cities})=>{
        const borders=regions && getRegions();
        const waters=(water || (ports && view.zoom>=24)) && getWater();
        const places=cities && getCities();
        if (borders) {
            ctx.save();
            drawBorders(ctx,view,borders.lines,cache,false);
            if (view.zoom>=48) drawBorders(ctx,view,borders.districts,cache,true);
            ctx.restore();
        }
        if (waters) drawWaterways(ctx,view,waters,cache,ports,water);
        if (places || (borders && view.zoom>=6)) drawNames(ctx,view,places,borders?.labels);
    };
}

function drawBorders(ctx,view,lines,cache,district) {
    const {w,h,width,height,left,top,zoom}=view;
    const sx=w/360, sy=h/180;
    const south=(90-(height-top)/sy)*10000, north=(90+top/sy)*10000;
    ctx.strokeStyle=district ? '#a0b7ceac' : '#c1d0df99';
    ctx.lineWidth=district || zoom<6 ? .7 : 1;
    if (zoom>6) ctx.setLineDash(district ? [2,3] : [5,3]);
    ctx.beginPath();
    for (const origin of [left-w,left,left+w]) {
        if (origin>=width || origin+w<=0) continue;
        const west=(-origin/sx-180)*10000, east=((width-origin)/sx-180)*10000;
        for (const item of lines) {
            const [a,b,c,d,encoded]=item;
            if (c<west || a>east || d<south || b>north || Math.max((c-a)*sx,(d-b)*sy)<20000) continue;
            let path=cache.get(item);
            if (!path) { path=unpackLine(encoded); cache.set(item,path); }
            let px,py;
            for (let i=0;i<path.length;i+=2) {
                const x=origin+(path[i]+180)*sx, y=top+(90-path[i+1])*sy;
                if (i===0) ctx.moveTo(x,y);
                else if (i+2<path.length && Math.abs(px-x)<.8 && Math.abs(py-y)<.8) continue;
                else ctx.lineTo(x,y);
                px=x; py=y;
            }
        }
    }
    ctx.stroke();
}

function drawNames(ctx,view,cities,regions) {
    const {width,height,zoom}=view, boxes=[];
    ctx.save();
    ctx.lineWidth=3;
    ctx.lineJoin='round';
    ctx.strokeStyle='#091e33ec';
    ctx.textBaseline='middle';
    ctx.textAlign='left';
    function label(name,x,y,center=false) {
        const size=ctx.measureText(name).width;
        if (center) x-=size/2;
        else if (x+size>width) x-=size+12;
        const end=x+size;
        if (x<1 || end>width-1 || y<8 || y>height-8 ||
            boxes.some(b=>Math.abs(b.y-y)<15 && x<b.end+6 && b.x<end+6)) return;
        boxes.push({x,y,end});
        ctx.strokeText(name,x,y);
        ctx.fillText(name,x,y);
    }
    // Hauptstaedte haben Vorrang bei der Beschriftung. Die Markierungen
    // bleiben beim Herauszoomen auch dann sichtbar, wenn der Name entfaellt.
    if (cities) {
        ctx.font='600 11px system-ui';
        for (const [lon,lat,name,capital,population] of cities) {
            const [x,y]=view.project(lat,lon);
            if (x<0 || y<0 || x>width || y>height) continue;
            ctx.fillStyle=capital ? '#ffdd91' : '#f2f6ff';
            ctx.beginPath();
            ctx.arc(x,y,capital ? 2.7 : 1.8,0,Math.PI*2);
            ctx.lineWidth=1.5;
            ctx.stroke();
            ctx.fill();
            ctx.lineWidth=3;
            if (zoom>=4 || population>=5000000 || (capital && (zoom>=2 || population>1000000))) {
                label(name,x+6,y);
            }
        }
    }
    if (regions && zoom>=6) {
        ctx.font='italic 11px system-ui';
        for (const [lon,lat,name,district] of regions) {
            if (district && zoom<48) continue;
            const [x,y]=view.project(lat,lon);
            if (x<0 || x>width || y<0 || y>height) continue;
            ctx.fillStyle=district ? '#bdcddd' : '#d4e4f4';
            label(name,x,y,true);
        }
    }
    ctx.restore();
}
