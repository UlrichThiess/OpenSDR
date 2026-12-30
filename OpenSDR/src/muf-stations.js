import areas from './dx-areas.js';
import { stationCountry } from './eibi-codes.js';
import { locatorCenter } from './locator.js';
import { dxPosition } from './muf-dx.js';
import { trafficOverview } from './muf-map.js';
import { hasPosition } from './station-location.js';
import { scrollReports } from './adsb/flight-tip.js';

// Dieselben Natural-Earth-Beschriftungspunkte wie bei den DX-Gebieten.
// Die Position bleibt getrennt von den Senderdaten und der Umkreisberechnung.
const centers = new Map();
for (const [lat,lon,iso] of Object.values(areas)) {
    if (iso?.length === 2) centers.set(iso,{lat,lon});
}
for (const [code,name] of [['ALS','ALASKA'],['AZR','AZORES'],['HWA','HAWAII']]) {
    const [lat,lon] = areas[name];
    centers.set(code,{lat,lon});
}

export function stationPositions(rows) {
    const points = new Map();
    function add(row,{lat,lon},country = false) {
        const key = lat+','+lon;
        let point = points.get(key);
        if (!point) {
            point = {lat,lon,country,rows:[]};
            points.set(key,point);
        }
        if (!country) point.country = false;
        // Mehrere Sendetermine am selben Standort ergeben nur eine Listenzeile.
        if (point.rows.at(-1) !== row) point.rows.push(row);
    }
    for (const row of rows) {
        let located = false, country = row.country;
        for (const source of row.sources || [row]) {
            country ||= source.country;
            for (const site of source.sites || []) {
                if (!hasPosition(site)) continue;
                add(row,site);
                located = true;
            }
        }
        if (located) continue;
        const place = row.band === 'dx' ? dxPosition(row) : locatorCenter(row.grid);
        if (place) add(row,place,!!place.approximate);
        else if (country) for (const code of country.split(/,\s*/)) {
            const center = centers.get(stationCountry(code) || code);
            if (center) add(row,center,true);
        }
    }
    return [...points.values()];
}

const color = point => point.country ? '#a2b8c9' : '#77dad2';

// Bei grossen Verzeichnissen pro Rasterzelle nur eine Beschriftung pruefen.
// Die Punkte bleiben einzeln erhalten und trennen sich beim Vergroessern.
function paint(ctx,view,points) {
    const {width,height} = view;
    const markers = [], step = 2, columns = Math.ceil(width/step)+4;
    const occupied = new Uint8Array(columns*(Math.ceil(height/step)+4));
    function reserve(left,top,w,h,force) {
        const first = Math.max(0,Math.floor(left/step)), last = Math.ceil((left+w)/step);
        const start = Math.max(0,Math.floor(top/step)), end = Math.ceil((top+h)/step);
        if (!force) for (let y=start;y<end;y++) {
            for (let x=first;x<last;x++) if (occupied[y*columns+x]) return false;
        }
        for (let y=start;y<end;y++) occupied.fill(1,y*columns+first,y*columns+last);
        return true;
    }
    ctx.clearRect(0,0,width,height);
    ctx.font = '600 12px system-ui';
    ctx.textBaseline = 'middle';
    for (const point of points) {
        const [x,y] = view.project(point.lat,point.lon);
        if (x>=0 && x<=width && y>=0 && y<=height) markers.push({x,y,point});
    }
    // Bei der Weltuebersicht tausende kleine Punkte ohne teure Einzelpfade
    // zeichnen. Erst im Nahbereich den Kreis mit dunklem Rand verwenden.
    const density = markers.length / (width*height);
    const size = density > 1/200 ? 2 : density > 1/500 ? 3 : 0;
    ctx.strokeStyle = '#06192f';
    ctx.lineWidth = 1.5;
    for (const {x,y,point} of markers) {
        ctx.fillStyle = color(point);
        if (size) {
            const left = Math.round(x-size/2), top = Math.round(y-size/2);
            reserve(left,top,size,size,true);
            ctx.fillRect(left,top,size,size);
            continue;
        }
        const radius = point.rows.length>1 ? 5 : 3.5;
        reserve(x-radius,y-radius,2*radius,2*radius,true);
        ctx.beginPath();
        ctx.arc(x,y,radius,0,Math.PI*2);
        ctx.fill();
        ctx.stroke();
    }
    const tried = new Set();
    for (const marker of markers) {
        const {point,x,y} = marker;
        const cell = Math.floor(y/8)*columns+Math.floor(x/8);
        if (tried.has(cell)) continue;
        tried.add(cell);
        const label = point.rows[point.index || 0].station;
        const w = Math.min(width-8,ctx.measureText(label).width+8);
        // Ober- und unterhalb darf ein langer Name nach innen ausweichen,
        // sodass auch ein Punkt am Kartenrand seine Beschriftung behaelt.
        const above = Math.max(4,Math.min(width-w-4,x-w/2));
        for (const [left,top] of [[x+12,y-9],[x-w-12,y-9],[above,y-30],[above,y+12]]) {
            if (left<0 || left+w>width || top<0 || top+18>height || !reserve(left,top,w,18,false)) continue;
            marker.box = {left,top,right:left+w,bottom:top+18};
            ctx.fillStyle = '#081a30ed';
            ctx.fillRect(left,top,w,18);
            ctx.fillStyle = color(point);
            ctx.fillText(label,left+4,top+9,w-8);
            break;
        }
    }
    return markers;
}

export function mapStations(canvas,tip,help) {
    let source, fit, points = [], markers = [], hovered, width, height;
    function update(rows) {
        if (source !== rows) {
            source = rows;
            points = stationPositions(rows);
            const maxZoom = !points.some(point=>!point.country) ? 10 : points.length === 1 ? 24 : 4096;
            fit = trafficOverview(points,maxZoom) || {lat:0,lon:0,zoom:1};
        }
        return fit;
    }
    function inspect(cursor) {
        let hit, distance = 9**2;
        if (cursor) for (const marker of markers) {
            const {x,y,box} = marker;
            if (box && cursor.x>=box.left && cursor.x<=box.right && cursor.y>=box.top && cursor.y<=box.bottom) {
                hit = marker;
                break;
            }
            const d = (x-cursor.x)**2 + (y-cursor.y)**2;
            if (d<distance) { hit=marker; distance=d; }
        }
        if (hit===hovered) return !!hit;
        hovered = hit;
        tip.hidden = !hit;
        if (!hit) return false;
        const {point,x,y} = hit, index = point.index || 0;
        tip.textContent = help(point.rows[index]);
        tip.scrollTop = 0;
        tip.toggleAttribute('data-country',point.country);
        if (point.rows.length>1) tip.dataset.count = (index+1)+' / '+point.rows.length;
        else delete tip.dataset.count;
        tip.style.left = x+'px';
        tip.style.top = y+'px';
        const side = x>width/2 ? 'calc(-100% - 14px)' : '14px';
        const offset = y>height/2 ? 'calc(-100% - 14px)' : '14px';
        tip.style.transform = 'translate('+side+', clamp('+(4-y)+'px, '+offset+', calc('+(height-y-4)+'px - 100%)))';
        return true;
    }
    function draw(view,ratio,enabled) {
        markers = [];
        hovered = undefined;
        tip.hidden = true;
        canvas.hidden = !enabled || !points.length;
        if (canvas.hidden) return;
        ({width,height} = view);
        const w = Math.round(width*ratio), h = Math.round(height*ratio);
        if (canvas.width!==w) canvas.width=w;
        if (canvas.height!==h) canvas.height=h;
        const ctx = canvas.getContext('2d');
        ctx.setTransform(ratio,0,0,ratio,0,0);
        markers = paint(ctx,view,points);
    }
    return {
        update,draw,inspect,
        clear() {
            source = hovered = undefined;
            points = [];
            markers = [];
            canvas.hidden = tip.hidden = true;
        },
        get empty() { return !points.length; },
        get group() { return hovered?.point.rows.length>1 ? hovered.point : null; },
        scroll:event=>!tip.hidden && scrollReports(tip,event)
    };
}
