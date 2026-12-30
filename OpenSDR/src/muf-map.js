import borders from './kiwi-country-regions.js';
import { wrapLongitude } from './muf.js';
import { mufNumber } from './muf-text.js';
import { drawLocatorGrid, drawLocatorLabels, locatorZoomLimit } from './muf-locators.js';

// Je eine Farbe zwischen zwei benachbarten Isolinien.
export const mufColors = ['#5450b6','#386bdd','#148ed7','#10b4bc','#23bf87','#a0cb53','#f3c044','#ff8241','#ed496a'];
export function mapColors(levels) {
    return Array.from({length:levels.length + 1}, (_,i) => mufColors[Math.round(i * (mufColors.length-1) / levels.length)]);
}

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const scale = 6;
function layer(createCanvas, width, height) {
    const canvas = createCanvas();
    canvas.width = width;
    canvas.height = height;
    return canvas.getContext('2d');
}

function geography(createCanvas) {
    const ctx = layer(createCanvas, 360 * scale, 180 * scale);
    ctx.scale(scale, scale);
    paintGeography(ctx, 1/scale);
    return ctx.canvas;
}

function paintGeography(ctx, unit, west = -180, south = -90, east = 180, north = 90) {
    ctx.fillStyle = '#091d32';
    ctx.fillRect(0,0,360,180);
    ctx.fillStyle = '#415976';
    ctx.lineWidth = .96 * unit;
    ctx.strokeStyle = '#96acc0';
    for (const [, [left,bottom,right,top], rings] of borders) {
        if (right < west || left > east || top < south || bottom > north) continue;
        ctx.beginPath();
        for (const ring of rings) {
            for (let i = 0; i < ring.length; i++) {
                const [lon,lat] = ring[i];
                if (!i) ctx.moveTo(lon+180,90-lat);
                else ctx.lineTo(lon+180,90-lat);
            }
            ctx.closePath();
        }
        ctx.fill('evenodd');
        ctx.stroke();
    }
    ctx.lineWidth = .84 * unit;
    for (let x = 0; x <= 360; x += 30) {
        ctx.strokeStyle = x === 180 ? '#bed8e890' : '#bed8e83f';
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x,180); ctx.stroke();
        if (x > 180) continue;
        ctx.beginPath(); ctx.moveTo(0,x); ctx.lineTo(360,x); ctx.stroke();
    }
}

// Beim Rueckgriff auf einzelne Sonden dieselben Schwellen wie bei KC2G
// verwenden. Die Dreiecke ergeben auch an Sattelpunkten eindeutige Linien.
export function stationGrid(field) {
    const lines = [], values = [];
    for (let y = 0; y <= 180; y++) {
        const row = [];
        for (let x = 0; x <= 360; x++) row.push(field.sample(90-y, x-180));
        values.push(row);
    }
    function triangle(a,b,c) {
        const low = Math.min(a[2],b[2],c[2]), high = Math.max(a[2],b[2],c[2]);
        for (const level of field.levels) {
            if (level <= low || level > high) continue;
            const path = [];
            for (const [p,q] of [[a,b],[b,c],[c,a]]) {
                if ((p[2] < level) === (q[2] < level)) continue;
                const f = (level-p[2]) / (q[2]-p[2]);
                path.push([p[0]+f*(q[0]-p[0])-180, 90-p[1]-f*(q[1]-p[1])]);
            }
            lines.push({level, path});
        }
    }
    for (let y = 0; y < 180; y++) for (let x = 0; x < 360; x++) {
        const a = [x,y,values[y][x].mhz], b = [x+1,y,values[y][x+1].mhz];
        const c = [x+1,y+1,values[y+1][x+1].mhz], d = [x,y+1,values[y+1][x].mhz];
        triangle(a,b,c); triangle(a,c,d);
    }
    return { lines, values };
}

function propagation(createCanvas, field) {
    const grid = field.lines ? null : stationGrid(field);
    const lines = field.lines || grid.lines;
    const steps = grid ? 1 : 3;
    const width = 360 * steps, height = 180 * steps;
    const ctx = layer(createCanvas, width, height);
    const image = ctx.createImageData(width, height);
    const rgb = mapColors(field.levels).map(c => [1,3,5].map(i => parseInt(c.slice(i,i+2),16)));
    for (let x = 0; x < width; x++) {
        const column = field.column?.((x+.5) / steps - 180);
        for (let y = 0; y < height; y++) {
            const value = grid?.values[y][x];
            const index = value ? value.index : column(90 - (y+.5) / steps);
            const offset = (y * width + x) * 4;
            image.data.set(rgb[index], offset);
            image.data[offset+3] = value ? clamp(300 - value.km / 25, 82, 255) : 255;
        }
    }
    ctx.putImageData(image,0,0);
    const stroke = layer(createCanvas, 360 * scale, 180 * scale);
    stroke.scale(scale, scale);
    paintContours(stroke,lines,1/scale);
    return { colors:ctx.canvas, contours:stroke.canvas, lines };
}

function paintContours(stroke, lines, unit) {
    stroke.beginPath();
    for (const {path} of lines) {
        for (let i = 0; i < path.length; i++) {
            const [x,y] = path[i];
            if (i) stroke.lineTo(x+180,90-y);
            else stroke.moveTo(x+180,90-y);
        }
    }
    stroke.lineJoin = 'round';
    stroke.lineCap = 'round';
    stroke.lineWidth = 4.62 * unit; stroke.strokeStyle = '#0413228a'; stroke.stroke();
    stroke.lineWidth = 1.92 * unit; stroke.strokeStyle = '#edffffdc'; stroke.stroke();
}

// Bei grossem Zoom die vorhandenen Vektorgrenzen direkt in den Ausschnitt
// zeichnen. Die Groesse der zwischengespeicherten Weltkarte bleibt konstant.
function drawDetail(ctx, view, x, overlay, opacity) {
    const {w,h,top,width,height} = view;
    const sx = w / 360, sy = h / 180, unit = 2 / (sx + sy);
    ctx.save();
    ctx.translate(x,top);
    ctx.scale(sx,sy);
    paintGeography(ctx,unit,-x/sx-180,90-(height-top)/sy,(width-x)/sx-180,90+top/sy);
    if (overlay) {
        ctx.globalAlpha = opacity;
        ctx.drawImage(overlay.colors,0,0,360,180);
        ctx.globalAlpha = 1;
        paintContours(ctx,overlay.lines,unit);
    }
    ctx.restore();
}

// Der kuerzeste Laengenbogen liegt gegenueber der groessten Luecke.
// Damit bleiben auch Positionen beiderseits der Datumsgrenze zusammen.
export function trafficOverview(rows, maxZoom) {
    let south=90, north=-90;
    const longitudes=[];
    for (const {lat,lon} of rows) {
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat)>90 || Math.abs(lon)>180) continue;
        south=Math.min(south,lat);
        north=Math.max(north,lat);
        longitudes.push(lon);
    }
    if (!longitudes.length) return null;
    longitudes.sort((a,b)=>a-b);
    let west=longitudes[0], span=longitudes.at(-1)-west;
    for (let i=1;i<longitudes.length;i++) {
        const arc=360-(longitudes[i]-longitudes[i-1]);
        if (arc<span) { span=arc; west=longitudes[i]; }
    }
    // Platz fuer die Beschriftung lassen. Einzelpositionen wie beim Zeilenklick.
    const zoom=Math.max(1,Math.min(maxZoom,360*.8/span,180*.8/(north-south)));
    return {lat:(south+north)/2,lon:wrapLongitude(west+span/2),zoom};
}

export function mapView(width, height, center, zoom = 1) {
    // Die ganze Erde beim Oeffnen, der Locator auf dem Mittelmeridian.
    // Beim Vergroessern auch die Breite zentrieren, ohne ueber die Pole zu schieben.
    const w = width * zoom, h = height * zoom;
    const limit = 90 * (1 - height / h);
    const lat = clamp(center.lat, -limit, limit), lon = wrapLongitude(center.lon);
    const left = width/2 - w * (lon + 180) / 360, top = height/2 - h * (90-lat) / 180;
    return { width, height, w, h, left, top, lat, lon, zoom,
        project:(lat0,lon0) => [width/2 + wrapLongitude(lon0-lon) * w / 360, height/2 - (lat0-lat) * h / 180],
        location:(x,y) => ({ lat:lat + (height/2-y)*180/h, lon:wrapLongitude(lon + (x-width/2)*360/w) })
    };
}

export function zoomAt(view, x, y, factor, { ais = false } = {}) {
    // Im Nahbereich sollen auch Schiffe in einem Hafen zu trennen sein.
    const limit = Math.max(locatorZoomLimit(view), ais ? 4096 : 0);
    const zoom = clamp(view.zoom * factor, 1, Math.max(view.zoom,limit));
    const anchor = view.location(x,y), ratio = view.zoom / zoom;
    return mapView(view.width, view.height, {
        lon:anchor.lon + (view.width/2-x)*360/view.w*ratio,
        lat:anchor.lat - (view.height/2-y)*180/view.h*ratio
    }, zoom);
}

const rad = Math.PI / 180;

// Sonnenstand nach USNO (https://aa.usno.navy.mil/faq/sun_approx).
// Der Sonnenhoechststand liegt um die Zeitgleichung westlich des mittleren Sonnenmeridians.
export function solarPosition(time) {
    const days = (time - Date.UTC(2000,0,1,12)) / 86400000;
    const anomaly = (357.529 + .98560028 * days) * rad;
    const mean = 280.459 + .98564736 * days;
    const ecliptic = (mean + 1.915 * Math.sin(anomaly) + .020 * Math.sin(2 * anomaly)) * rad;
    const tilt = (23.439 - .00000036 * days) * rad;
    const ascension = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic)) / rad;
    return {
        lat: Math.asin(Math.sin(tilt) * Math.sin(ecliptic)) / rad,
        lon: wrapLongitude(ascension - mean - (days % 1) * 360)
    };
}

export function drawDayNight(ctx, view, sun) {
    // Sonnenhoehe null am Horizont. Ueber die sichtbaren Spalten rechnen,
    // damit der Verlauf auch beim Verschieben ueber die Datumsgrenze stetig bleibt.
    const { width, height, w, h } = view;
    const tangent = Math.tan(sun.lat * rad) || Number.EPSILON;
    const equator = height / 2 + view.lat * h / 180;
    const angle = (view.lon - sun.lon) * rad;
    const nightEdge = sun.lat < 0 ? 0 : height;
    ctx.beginPath();
    for (let x = 0; x <= width; x++) {
        const hourAngle = angle + (x - width / 2) * 2 * Math.PI / w;
        const y = equator + Math.atan(Math.cos(hourAngle) / tangent) * h / Math.PI;
        if (!x) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#ffdb99';
    ctx.stroke();
    ctx.lineTo(width, nightEdge);
    ctx.lineTo(0, nightEdge);
    ctx.closePath();
    ctx.fillStyle = '#0109193b';
    ctx.fill();
    // Dasselbe Polygon vom Kartenrechteck abziehen, um nur den Tag aufzuhellen.
    ctx.rect(0, 0, width, height);
    ctx.fillStyle = '#fff4ce12';
    ctx.fill('evenodd');
}

// Die Naht verschiebt sich mit dem Mittelmeridian der Karte. Beim Uebertritt
// beide Randstuecke zeichnen und die Kartenmitte frei lassen.
export function drawRoute(ctx, view, points, { dashed = false, color = '#ffe684', width = 1.15, greatCircle = true } = {}) {
    if (!points.length) return;
    ctx.save();
    if (dashed) ctx.setLineDash([6, 4]);
    ctx.beginPath();
    let previous;
    for (const point of points) {
        const [x,y] = view.project(point.lat,point.lon);
        if (!previous) ctx.moveTo(x,y);
        else {
            const dx = x - previous.x;
            const shift = Math.round(dx / view.w) * view.w;
            if (greatCircle && Math.abs(dx-shift) > view.w / 4) {
                // Ein Grosskreis ueber einen Pol wechselt dort den Meridian.
                const pole = view.project(point.lat < 0 ? -90 : 90, 0)[1];
                ctx.lineTo(previous.x,pole);
                ctx.moveTo(x,pole);
            } else if (shift) {
                ctx.lineTo(x-shift,y);
                ctx.moveTo(previous.x+shift,previous.y);
            }
            ctx.lineTo(x,y);
        }
        previous = {x,y};
    }
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#09111fb0'; ctx.lineWidth = width + 1.35; ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
    ctx.restore();
}

function drawLabels(ctx, view, lines, pins, reserveLabels) {
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Beschriftungen in Bildschirmkoordinaten setzen, damit Schrift und Abstaende beim Zoomen bleiben.
    const positions = [];
    for (const {level,path} of lines) {
        for (let i = 0; i < path.length; i += 4) {
            const [x,y] = view.project(path[i][1],path[i][0]);
            if (x < 19 || y < 14 || x > view.width-19 || y > view.height-14) continue;
            if (pins.some(p => Math.abs(p.x-x)<p.r+9 && Math.abs(p.y-y)<20)) continue;
            if (positions.some(p => (p.x-x)**2 + (p.y-y)**2 < (level === p.level ? 210 : 45)**2)) continue;
            positions.push({x,y,level});
        }
    }
    for (const {x,y,level} of positions) {
        const text = mufNumber(level), w = ctx.measureText(text).width + 10;
        if (reserveLabels) pins.push({x,y,r:w/2+2});
        ctx.fillStyle = '#071523df';
        ctx.beginPath(); ctx.roundRect(x-w/2,y-8,w,16,5); ctx.fill();
        ctx.fillStyle = '#f3fbff';
        ctx.fillText(text,x,y);
    }
}

export function mufRenderer(createCanvas) {
    const base = geography(createCanvas);
    let last, overlay;
    return function draw(ctx, view, field, home, opacity, daylightTime = Date.now(), showLocators = false, drawDetails) {
        if (last !== field) {
            last = field;
            overlay = field ? propagation(createCanvas, field) : null;
        }
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        const {left,top,w,h,width,height} = view;
        // An der Kartennaht koennen Teilpixel der vorherigen Schattierung stehen bleiben.
        ctx.clearRect(0,0,width,height);
        for (const x of [left-w, left, left+w]) {
            if (x >= width || x+w <= 0) continue;
            if (view.zoom > 6) {
                drawDetail(ctx,view,x,overlay,opacity);
                continue;
            }
            ctx.drawImage(base,x,top,w,h);
            if (overlay) {
                ctx.globalAlpha = opacity;
                ctx.drawImage(overlay.colors,x,top,w,h);
                ctx.globalAlpha = 1;
                ctx.drawImage(overlay.contours,x,top,w,h);
            }
        }
        drawDetails?.(ctx,view);
        if (daylightTime != null) drawDayNight(ctx, view, solarPosition(daylightTime));
        const grid = showLocators && drawLocatorGrid(ctx,view);
        const pins = [];
        for (const p of field?.points || []) {
            const [x,y] = view.project(p.lat,p.lon);
            if (x < 0 || y < 0 || x > width || y > height) continue;
            pins.push({x,y,r:6});
            ctx.fillStyle = '#eafcff'; ctx.strokeStyle = '#08182b'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.arc(x,y,3.3,0,Math.PI*2); ctx.fill(); ctx.stroke();
        }
        if (home) {
            const [x,y] = view.project(home.lat,home.lon);
            if (x >= 0 && x <= width && y >= 0 && y <= height) {
                pins.push({x,y,r:10});
                ctx.fillStyle = '#101b2c'; ctx.strokeStyle = '#fff4bd'; ctx.lineWidth = 2.5;
                ctx.beginPath(); ctx.arc(x,y,7,0,Math.PI*2); ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#ffda63';
                ctx.beginPath(); ctx.arc(x,y,3,0,Math.PI*2); ctx.fill();
            }
        }
        if (overlay) drawLabels(ctx,view,overlay.lines,pins,showLocators);
        if (grid) drawLocatorLabels(ctx,view,grid,pins);
        ctx.restore();
    };
}
