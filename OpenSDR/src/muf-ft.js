import { locatorCenter } from './locator.js';
import { radioFrequency } from './frequency.js';

// Nur selbst empfangene Locator. Der Standort ist jeweils die Mitte
// des angegebenen Maidenhead-Feldes, unabhaengig vom Locator-Raster.
export function ftMarkers(stations, view) {
    const points = new Map();
    for (const station of stations) {
        const { grid, sender } = station;
        const center = locatorCenter(grid);
        if (!center || !sender || sender === '<...>' || grid === 'RR73') continue;
        const [x, y] = view.project(center.lat, center.lon);
        if (x < 0 || y < 0 || x > view.width || y > view.height) continue;
        if (!points.has(grid)) points.set(grid, { x, y, stations: [] });
        points.get(grid).stations.push(station);
    }
    return [...points.values()];
}

const colors = { FT8: '#ffde7f', FT4: '#d4b0ff' };
function paint(ctx, view, points) {
    ctx.clearRect(0, 0, view.width, view.height);
    ctx.font = 'bold 12px system-ui';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2;
    const boxes = points.map(({ x, y }) => [x - 5, y - 5, x + 5, y + 5]);
    for (const point of points) {
        const { x, y, stations } = point;
        const color = colors[stations[0].mode];
        ctx.fillStyle = color;
        ctx.strokeStyle = '#091927';
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();
        const calls = [...new Map(stations.map(s => [s.sender, s])).values()];
        const shown = calls.slice(0, 3).map(s => s.sender);
        if (calls.length > shown.length) shown[2] += ' +' + (calls.length - 3);
        const width = Math.max(...shown.map(call => ctx.measureText(call).width)) + 10;
        const height = 16 * shown.length + 2;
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
                ctx.fillStyle = '#061827ee';
                ctx.fillRect(left, top, width, height);
                shown.forEach((call, i) => {
                    ctx.fillStyle = colors[calls[i].mode];
                    ctx.fillText(call, left + 5, top + 9 + i * 16);
                });
                break;
            }
            if (point.box) break;
        }
    }
}

export function mapFt(canvas, tip) {
    const data = { FT8: [], FT4: [] };
    let markers = [],
        view,
        hover;
    function inspect(cursor) {
        const point =
            cursor &&
            markers.find(
                ({ x, y, box }) =>
                    (cursor.x - x) ** 2 + (cursor.y - y) ** 2 < 81 ||
                    (box && cursor.x >= box[0] && cursor.x <= box[2] && cursor.y >= box[1] && cursor.y <= box[3])
            );
        if (point === hover) return !!point;
        hover = point;
        tip.hidden = !point;
        if (!point) return false;
        tip.textContent = point.stations
            .map(s => [s.sender, s.grid, s.mode, radioFrequency(s.hz), s.utc + ' UTC'].join(' · '))
            .join('\n');
        tip.style.left = point.x + 'px';
        tip.style.top = point.y + 'px';
        tip.style.transform =
            'translate(' +
            (point.x > view.width / 2 ? 'calc(-100% - 14px)' : '14px') +
            ',' +
            (point.y > view.height / 2 ? '-100%' : '0') +
            ')';
        return true;
    }
    function draw(map, ratio, ft8, ft4) {
        view = map;
        canvas.hidden = !ft8 && !ft4;
        if (canvas.hidden || !view) {
            markers = [];
            inspect(null);
            return;
        }
        const w = Math.round(view.width * ratio),
            h = Math.round(view.height * ratio);
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        markers = ftMarkers([...(ft8 ? data.FT8 : []), ...(ft4 ? data.FT4 : [])], view);
        paint(ctx, view, markers);
    }
    return {
        inspect,
        draw,
        update(mode, stations) {
            data[mode] = stations;
        }
    };
}
