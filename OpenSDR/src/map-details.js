import { APP_VERSION } from './version.js';
import { drawWaterways, unpackLine } from './waterways.js';

const REGIONAL_ZOOM=4, PROVINCE_ZOOM=24, DISTRICT_ZOOM=48;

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
    const getCities=localData(doc,refresh,'cities','OpenSDRCities');
    const cache=new WeakMap();
    return (ctx,view,{water,ports,regions,cities})=>{
        const borders=regions && view.zoom>=REGIONAL_ZOOM && getRegions();
        const waters=(water || (ports && view.zoom>=24)) && getWater();
        const places=cities && getCities();
        if (borders) {
            ctx.save();
            drawBorders(ctx,view,borders.lines,cache,0);
            if (view.zoom>=PROVINCE_ZOOM) drawBorders(ctx,view,borders.provinces,cache,1);
            if (view.zoom>=DISTRICT_ZOOM) drawBorders(ctx,view,borders.districts,cache,2);
            ctx.restore();
        }
        if (waters) drawWaterways(ctx,view,waters,cache,ports,water);
        if (places || (borders && view.zoom>=6)) drawNames(ctx,view,places,borders?.labels);
    };
}

function drawBorders(ctx,view,lines,cache,level) {
    const {w,h,width,height,left,top,zoom}=view;
    const sx=w/360, sy=h/180;
    const south=(90-(height-top)/sy)*10000, north=(90+top/sy)*10000;
    ctx.strokeStyle=['#c1d0dfb0','#b1c6dcac','#a0b7ceac'][level];
    ctx.lineWidth=level || zoom<6 ? .7 : 1;
    if (zoom>6) ctx.setLineDash([[6,3],[4,3],[2,3]][level]);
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

function cityMarker(ctx,x,y,population,capital) {
    ctx.fillStyle=capital ? '#ffdd91' : '#f2f6ff';
    ctx.beginPath();
    if (population>=1000000) {
        ctx.moveTo(x,y-4);
        ctx.lineTo(x+4,y);
        ctx.lineTo(x,y+4);
        ctx.lineTo(x-4,y);
        ctx.closePath();
    } else if (population>=500000) ctx.rect(x-2.5,y-2.5,5,5);
    else ctx.arc(x,y,capital ? 2.2 : 1.8,0,Math.PI*2);
    ctx.stroke();
    ctx.fill();
}

function drawNames(ctx,view,cities,regions) {
    const {width,height,zoom}=view, boxes=[];
    ctx.save();
    ctx.lineWidth=3;
    ctx.lineJoin='round';
    ctx.strokeStyle='#091e33ec';
    ctx.textBaseline='middle';
    ctx.textAlign='left';
    function label(name,cx,cy,level) {
        const size=ctx.measureText(name).width;
        // Staedte rechts oder links vom Symbol beschriften. Bei Regionen
        // und Provinzen darf die Beschriftung um eine Zeile ausweichen.
        const x0=cx-size/2;
        const candidates=level==null ? [[cx+7,cy],[cx-7-size,cy]] :
            level<=1 ? [[x0,cy],[x0,cy+16],[x0,cy-16]] : [[x0,cy]];
        for (const [x,y] of candidates) {
            const end=x+size;
            if (x<1 || end>width-1 || y<8 || y>height-8 ||
                boxes.some(b=>Math.abs(b.y-y)<b.height && x<b.end && b.x<end)) continue;
            boxes.push({x:x-6,y,end:end+6,height:15});
            ctx.strokeText(name,x,y);
            ctx.fillText(name,x,y);
            break;
        }
    }
    // Zuerst Platz fuer die sichtbaren Symbole reservieren. Die Hauptstaedte
    // stehen in den Daten vorne und erhalten bei den Namen Vorrang.
    if (cities) {
        const minimum=zoom<REGIONAL_ZOOM ? Infinity : zoom<PROVINCE_ZOOM ? 500000 : 250000;
        const places=[];
        ctx.font='600 11px system-ui';
        ctx.lineWidth=1.5;
        for (const [lon,lat,name,capital,population] of cities) {
            if (!capital && population<minimum) continue;
            const [x,y]=view.project(lat,lon);
            if (x<0 || y<0 || x>width || y>height) continue;
            boxes.push({x:x-6,y,end:x+6,height:11});
            places.push({x,y,name,capital,population});
        }
        for (let i=places.length-1;i>=0;i--) {
            const {x,y,population,capital}=places[i];
            cityMarker(ctx,x,y,population,capital);
        }
        ctx.lineWidth=3;
        for (const {x,y,name,capital} of places) {
            ctx.fillStyle=capital ? '#ffdd91' : '#f2f6ff';
            label(name,x,y);
        }
    }
    if (regions && zoom>=6) {
        ctx.font='italic 11px system-ui';
        const maxLevel=zoom>=DISTRICT_ZOOM ? 2 : zoom>=PROVINCE_ZOOM ? 1 : 0;
        for (const [lon,lat,name,level] of regions) {
            if (level>maxLevel) continue;
            const [x,y]=view.project(lat,lon);
            if (x<0 || x>width || y<0 || y>height) continue;
            ctx.fillStyle=level ? '#bdcddd' : '#d4e4f4';
            label(name,x,y,level);
        }
    }
    ctx.restore();
}
