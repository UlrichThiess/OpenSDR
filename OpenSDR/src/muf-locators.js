import { locatorAt } from './locator.js';

// Weltweit 18 Felder je Achse, dann je 10 Quadrate und je 24 Kleinfelder.
const levels = [
    { count:18, length:2, width:24, height:15 },
    { count:180, length:4, width:40, height:19 },
    { count:4320, length:6, width:56, height:22 }
];

export function locatorLevel(view) {
    return levels.findLast(level => view.w >= level.count * level.width && view.h >= level.count * level.height) || levels[0];
}

// Auch auf schmalen Karten Platz fuer die sechsstelligen Locator lassen.
export function locatorZoomLimit(view) {
    const fine = levels.at(-1);
    return 2 * fine.count * Math.max(fine.width / view.width, fine.height / view.height);
}

function locatorGrid(view) {
    const level = locatorLevel(view);
    const next = levels[levels.indexOf(level) + 1];
    const minor = next && view.w / next.count >= 13 && view.h / next.count >= 9 ? next.count : 0;
    const cols = [], rows = [];
    // Die Spalten laufen ueber die Datumsgrenze weiter. view.location wickelt die Laenge um.
    function cells(origin, size, extent, target, minSize) {
        const step = size / level.count;
        const stride = Math.ceil(minSize / step);
        for (let i = Math.floor(-origin / step); i < (extent - origin) / step; i++) {
            if (i % stride) continue;
            const start = origin + i * step;
            const left = Math.max(0, start), right = Math.min(extent, start + step);
            if (right - left >= Math.min(step, minSize) - 1e-6) target.push({ center:(left + right) / 2, size:right - left });
        }
    }
    cells(view.left,view.w,view.width,cols,level.width);
    cells(view.top,view.h,view.height,rows,level.height);
    return { level, minor, cols, rows };
}

export function drawLocatorGrid(ctx, view) {
    const grid = locatorGrid(view);
    function lines(count, color) {
        const dx = view.w / count, dy = view.h / count;
        ctx.beginPath();
        for (let i = Math.ceil(-view.left / dx); i <= (view.width - view.left) / dx; i++) {
            const x = view.left + i * dx;
            ctx.moveTo(x, 0); ctx.lineTo(x, view.height);
        }
        for (let i = Math.ceil(-view.top / dy); i <= (view.height - view.top) / dy; i++) {
            const y = view.top + i * dy;
            ctx.moveTo(0, y); ctx.lineTo(view.width, y);
        }
        ctx.lineWidth = 1;
        ctx.strokeStyle = color;
        ctx.stroke();
    }
    if (grid.minor) lines(grid.minor, '#d4efff32');
    lines(grid.level.count, '#d4efff64');
    return grid;
}

export function drawLocatorLabels(ctx, view, { level, cols, rows }, pins) {
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#061629ad';
    ctx.fillStyle = '#e0f5ffcc';
    const half = level.length * 3.5;
    const free = (x,y) => !pins.some(p => Math.abs(p.x-x) < p.r + half && Math.abs(p.y-y) < 16);
    for (const col of cols) for (const row of rows) {
        let x = col.center, y = row.center;
        // Bei Standortmarken oder Frequenzwerten innerhalb der Zelle ausweichen.
        if (!free(x,y)) {
            const dx = Math.max(0, col.size/2 - half - 2), dy = Math.max(0, row.size/2 - 8);
            const place = [[x,y+dy],[x,y-dy],[x-dx,y],[x+dx,y]].find(([u,v]) => free(u,v));
            if (!place) continue;
            [x,y] = place;
        }
        const code = locatorAt(view.location(col.center,row.center),level.length);
        ctx.strokeText(code,x,y);
        ctx.fillText(code,x,y);
    }
}
