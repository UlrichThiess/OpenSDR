import { locatorCenter, greatCircleRoute } from './locator.js';
import { drawRoute } from './muf-map.js';
import { radioFrequency } from './frequency.js';

// Nur selbst empfangene Locator. Der Standort ist jeweils die Mitte
// des angegebenen Maidenhead-Feldes, unabhaengig vom Locator-Raster.
function location({grid, sender}) {
    return sender && sender !== '<...>' && grid !== 'RR73' ? locatorCenter(grid) : null;
}

export function ftMarkers(stations, view) {
    const points = new Map();
    for (const station of stations) {
        const { grid } = station;
        const center = location(station);
        if (!center) continue;
        const [x, y] = view.project(center.lat, center.lon);
        if (x < 0 || y < 0 || x > view.width || y > view.height) continue;
        if (!points.has(grid)) points.set(grid, { x, y, stations: [] });
        points.get(grid).stations.push(station);
    }
    return [...points.values()];
}

const colors = { FT8: '#ffde7f', FT4: '#d4b0ff' };
const linkColor = '#5cf5df';
const rowHeight = 16;

// Die Positionen nur bei Karten- oder Datenwechsel bestimmen. Beim
// Wechsel der Zeile unter der Maus bleiben alle Beschriftungen stehen.
function arrange(ctx, view, points) {
    ctx.font = 'bold 12px system-ui';
    const boxes = points.map(({ x, y }) => [x - 5, y - 5, x + 5, y + 5]);
    for (const point of points) {
        const { x, y, stations } = point;
        const calls = [...new Map(stations.map(s => [s.sender, s])).values()];
        point.labels = calls.slice(0, 3).map(s => ({ ...s, text: s.sender }));
        if (calls.length > 3) point.labels[2].text += ' +' + (calls.length - 3);
        const width = Math.max(...point.labels.map(label => ctx.measureText(label.text).width)) + 10;
        const height = rowHeight * point.labels.length + 2;
        // An dichten Stellen auch die linke Seite und mehrere Hoehen testen.
        for (const dy of [0, -11, 11, -22, 22]) {
            for (const left of [x + 8, x - 8 - width]) {
                const top = y + dy - height / 2;
                if (
                    left < 0 ||
                    top < 0 ||
                    left + width > view.width ||
                    top + height > view.height ||
                    boxes.some(([l, t, r, b]) => left < r && left + width > l && top < b && top + height > t)
                )
                    continue;
                point.box = [left, top, left + width, top + height];
                boxes.push(point.box);
                break;
            }
            if (point.box) break;
        }
    }
}

function hitTest(points, cursor) {
    if (!cursor) return {};
    const {x,y} = cursor;
    for (const point of points) {
        const {box,labels} = point;
        if (!box || x < box[0] || x > box[2] || y < box[1] || y > box[3]) continue;
        const row = Math.floor((y - box[1] - 1) / rowHeight);
        return {point, label: labels[Math.max(0, Math.min(row, labels.length - 1))]};
    }
    const point = points.find(p => (x - p.x) ** 2 + (y - p.y) ** 2 < 81);
    // Ein gemeinsamer Punkt ist kein bestimmtes Rufzeichen.
    return {point, label: point?.labels.length === 1 ? point.labels[0] : undefined};
}

function paint(ctx, view, points, stations, label) {
    ctx.clearRect(0, 0, view.width, view.height);
    const linked = new Set(label?.contacts);
    const drawn = new Set();
    if (linked.size) {
        const start = location(label);
        // Auch Ziele ausserhalb des Zoomausschnitts einbeziehen. Die
        // Kartenprojektion trennt den Grosskreis am Kartenrand auf.
        for (const station of stations) {
            if (!linked.has(station.sender) || station.grid === label.grid || drawn.has(station.grid)) continue;
            const target = location(station);
            if (!target) continue;
            const route = greatCircleRoute(start, target);
            if (!route.points.length) continue;
            drawRoute(ctx, view, route.points, {color:linkColor, width:2});
            drawn.add(station.grid);
        }
    }
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2;
    for (const point of points) {
        const { x, y, stations, labels, box } = point;
        ctx.fillStyle = colors[stations[0].mode];
        ctx.strokeStyle = '#091927';
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();
        if (linked.size && (stations[0].grid === label.grid || drawn.has(stations[0].grid))) {
            ctx.strokeStyle = linkColor;
            ctx.beginPath();
            ctx.arc(x, y, 7, 0, 2 * Math.PI);
            ctx.stroke();
        }
        if (!box) continue;
        const [left,top,right,bottom] = box;
        ctx.fillStyle = '#061827ee';
        ctx.fillRect(left, top, right - left, bottom - top);
        labels.forEach((item, i) => {
            const y = top + 1 + i * rowHeight;
            if ((label && item.sender === label.sender && item.grid === label.grid) || linked.has(item.sender)) {
                ctx.fillStyle = '#12625c';
                ctx.fillRect(left, y, right - left, rowHeight);
            }
            ctx.fillStyle = colors[item.mode];
            ctx.fillText(item.text, left + 5, y + rowHeight / 2);
        });
    }
    return drawn.size > 0;
}

export function mapFt(canvas, tip) {
    const data = { FT8: [], FT4: [] };
    let markers = [], stations = [], view, ctx, hover, selected, filteredStation, hasPaths = false;
    function inspect(cursor, redraw = false) {
        const {point, label} = hitTest(markers, cursor);
        if (!redraw && point === hover && label === selected) return !!point;
        // Die Maus hat nur ueber einem Rufzeichen Vorrang. Der Filter
        // zeichnet die Linien auch ohne Maus und ohne Hinweisfenster.
        if (redraw || label !== selected) hasPaths = paint(ctx, view, markers, stations, label ?? filteredStation);
        hover = point;
        selected = label;
        tip.hidden = !point;
        if (!point) return false;
        tip.textContent = point.stations
            .filter(s => !label || s.sender === label.sender)
            .map(s => [s.sender, s.grid, s.mode, radioFrequency(s.hz), s.utc + ' UTC'].join(' · '))
            .join('\n');
        const above = point.y > view.height / 2;
        // Den Hinweis bei sichtbaren Verbindungen an den Rand verlegen,
        // damit er die abgehenden Linien nicht verdeckt.
        if (hasPaths) {
            tip.style.left = '10px';
            tip.style.top = (above ? 10 : view.height - 10) + 'px';
            tip.style.transform = above ? 'none' : 'translateY(-100%)';
            return true;
        }
        tip.style.left = point.x + 'px';
        tip.style.top = (above ? Math.min(point.y, point.box?.[1] ?? point.y) - 6 :
            Math.max(point.y, point.box?.[3] ?? point.y) + 6) + 'px';
        tip.style.transform =
            'translate(' +
            (point.x > view.width / 2 ? 'calc(-100% - 14px)' : '14px') +
            ',' +
            (above ? '-100%' : '0') +
            ')';
        return true;
    }
    function draw(map, ratio, enabled, cursor, call) {
        view = map;
        canvas.hidden = !enabled;
        hover = selected = filteredStation = undefined;
        hasPaths = false;
        tip.hidden = true;
        if (canvas.hidden || !view) {
            markers = stations = [];
            return;
        }
        const w = Math.round(view.width * ratio),
            h = Math.round(view.height * ratio);
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
        }
        ctx = canvas.getContext('2d');
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        stations = [...data.FT8, ...data.FT4];
        if (call) filteredStation = stations.find(s => s.sender === call && location(s));
        markers = ftMarkers(stations, view);
        arrange(ctx, view, markers);
        inspect(cursor, true);
    }
    return {
        inspect,
        draw,
        get hoveredCall() { return selected?.sender; },
        get hasPaths() { return hasPaths; },
        update(mode, stations) {
            data[mode] = stations;
        }
    };
}
