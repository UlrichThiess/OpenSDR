import areas from './dx-areas.js';
import { locatorCenter, normalizeLocator } from './locator.js';
import { radioFrequency } from './frequency.js';
import { t } from './i18n.js';
import { mt } from './muf-text.js';

// QTH ist bei Cluster-Meldungen meist nur das DXCC-Gebiet. Freie Kommentare
// koennen die Locator beider Stationen enthalten und sind nicht eindeutig.
export function dxPosition(row) {
    const grid = normalizeLocator(row.dxGrid) || normalizeLocator(row.operator);
    if (grid) return { ...locatorCenter(grid), label:grid, approximate:false };
    const key = (row.operator || '').toUpperCase().normalize('NFD').replace(/\p{M}/gu,'')
        .replaceAll('&', ' AND ').replace(/[^A-Z0-9]+/g,' ').trim();
    if (!Object.hasOwn(areas,key)) return null;
    const [lat,lon] = areas[key];
    return { lat, lon, label:'≈ ' + row.operator, approximate:true };
}

// Erst identische Gebiete zusammenfassen, anschliessend bei der aktuellen
// Vergroesserung nahe Punkte gruppieren. Beim Zoomen trennen sie sich wieder.
export function dxMarkers(rows, view) {
    const points = new Map(), markers = [];
    let located = 0;
    for (const row of rows) {
        const place = dxPosition(row);
        if (!place) continue;
        located++;
        const [x,y] = view.project(place.lat,place.lon);
        if (x < 0 || y < 0 || x > view.width || y > view.height) continue;
        const key = place.lat + '/' + place.lon;
        if (!points.has(key)) points.set(key, { x,y,spots:[] });
        points.get(key).spots.push({row,place});
    }
    for (const point of [...points.values()].sort((a,b) => b.spots.length - a.spots.length)) {
        const near = markers.find(m => (m.x-point.x)**2 + (m.y-point.y)**2 < 23**2);
        if (near) near.spots.push(...point.spots);
        else markers.push(point);
    }
    for (const marker of markers) marker.spots.sort((a,b)=>b.row.at-a.row.at);
    return { markers, located };
}

export function paintDx(ctx, view, markers) {
    ctx.clearRect(0,0,view.width,view.height);
    ctx.save();
    ctx.font = 'bold 11px system-ui';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2;
    const occupied = markers.map(({x,y})=>[x-12,y-12,x+12,y+12]);
    for (const [index,{x,y,spots}] of markers.entries()) {
        const count = spots.length;
        ctx.fillStyle = '#55f4d0';
        ctx.strokeStyle = '#09202e';
        ctx.beginPath();
        ctx.arc(x,y,count > 1 ? 10 : 5,0,Math.PI*2);
        ctx.fill();
        ctx.stroke();
        if (count > 1) {
            ctx.fillStyle = '#062838';
            ctx.textAlign = 'center';
            ctx.fillText(String(count),x,y,17);
            continue;
        }
        // Wenn Platz ist, das Rufzeichen direkt neben den Punkt schreiben.
        const name = spots[0].row.station, width = ctx.measureText(name).width + 8;
        const left = x + 8 + width < view.width ? x + 8 : x - width - 8;
        if (left < 0 || y < 9 || y > view.height-9 ||
            occupied.some(([l,t,r,b],i) => i !== index &&
                left < r && left+width > l && y-9 < b && y+9 > t)) continue;
        occupied.push([left,y-9,left+width,y+9]);
        ctx.fillStyle = 'rgba(5,25,40,.90)';
        ctx.fillRect(left,y-8,width,16);
        ctx.fillStyle = '#86ffe4';
        ctx.textAlign = 'left';
        ctx.fillText(name,left+4,y);
    }
    ctx.restore();
}

export function dxMarkerText(marker) {
    const lines = marker.spots.slice(0,8).map(({row,place}) => [
        row.station, radioFrequency(row.khz*1000), row.format, row.utc + ' UTC', place.label
    ].filter(Boolean).join(' · '));
    if (marker.spots.length > lines.length) lines.push('+' + (marker.spots.length-lines.length));
    if (marker.spots.some(spot=>spot.place.approximate)) lines.push(mt('dxArea'));
    return lines.join('\n');
}

export function mapSpots(dialog, label, tip, canvas) {
    let markers = [], hovered, data = {rows:[]};
    let width = 0, height = 0;
    label.dataset.help = mt('dxCount') + '\n' + mt('dxArea');
    function inspect(cursor) {
        const hit = cursor && markers.find(m => (cursor.x-m.x)**2 + (cursor.y-m.y)**2 <= 11**2);
        if (hit === hovered) return;
        hovered = hit;
        tip.hidden = !hit;
        if (!hit) return;
        tip.textContent = dxMarkerText(hit);
        // Zur jeweils freien Seite hin oeffnen, ohne Layoutmessung im Mauspfad.
        tip.style.left = hit.x + 'px';
        tip.style.top = hit.y + 'px';
        tip.style.transform = 'translate(' + (hit.x > width/2 ? 'calc(-100% - 14px)' : '14px') +
            ',' + (hit.y > height/2 ? '-100%' : '0') + ')';
    }
    function draw(view, ratio, enabled, cursor) {
        canvas.hidden = label.hidden = !enabled;
        if (!enabled || !dialog.open || !view) {
            markers = [];
            inspect(null);
            return;
        }
        ({width,height} = view);
        const w = Math.round(width*ratio), h = Math.round(height*ratio);
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(ratio,0,0,ratio,0,0);
        const layout = dxMarkers(data.rows,view);
        markers = layout.markers;
        paintDx(ctx, view, markers);
        const count = layout.located + '/' + data.rows.length;
        const text = 'SpottedHam · ' + (data.error ? t('DX-Cluster vorübergehend nicht erreichbar') :
            data.last ? count : t('DX-Spots werden geladen …'));
        if (label.textContent !== text) label.textContent = text;
        inspect(cursor);
    }
    return { inspect, draw, update(rows,error,last) { data = {rows,error,last}; } };
}
