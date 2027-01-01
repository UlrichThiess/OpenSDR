import { levelFraction } from './level-scale.js';
import { signalContour, signalFill, spectrum3DStroke } from './spectrum-style.js';
import { Spectrum3DRenderer } from './spectrum-3d-renderer.js';

export const spectrum3DHeight = 1;
export function spectrum3DPlane(width, height, depth, perspective = 0) {
    const scale = 1 - .18 * depth;
    const angle = Number.isFinite(perspective) ? Math.max(-45, Math.min(45, perspective)) : 0;
    const vanishingPoint = .5 + Math.tan(angle * Math.PI / 180);
    // Vorderkante nutzt die volle dB-Skala; entfernte Ebenen bleiben unter der Oberkante.
    // Nur entfernte Ebenen zum Fluchtpunkt verschieben; die Vorderkante bleibt fest.
    return { left: scale === 1 ? 0 : width * (1 - scale) * vanishingPoint, width: width * scale,
        bottom: height * (1 - .54 * depth), height: height * spectrum3DHeight * (1 - .54 * depth) };
}

// Begrenzter Ringpuffer: maximal 48 FFTs, Takt fuer zwanzig neue Zeilen pro Sekunde.
// Nur die Anzeige liest diese Kopien; USB und Audio bleiben davon unabhaengig.
export class SpectrumHistory3D {
    constructor(capacity = 48, graphics = {}) { this.capacity = capacity; this.graphics = graphics; this.renderer = 'canvas2d'; this.reset(); }
    reset() {
        this.gpu?.reset();
        this.rows = new Array(this.capacity); this.length = 0; this.head = -1; this.time = null; this.nextTime = null; this.key = null;
        this.colorRows = new WeakMap();
        this.centers = new WeakMap(); this.rates = new WeakMap(); this.ranges = null; this.profiles = new WeakMap(); this.paintedProfiles = [];
    }
    sync(key) { if (key !== this.key) { this.reset(); this.key = key; } }
    push(values, time, rate = 0, centerHz = 0, colorLevels = null) {
        if (time === this.time) return false;
        if (this.time !== null && time >= this.time && time + .5 < this.nextTime) return false;
        if (this.time !== null && time < this.time) { const key = this.key; this.reset(); this.key = key; }
        // 30-Hz-Zeichentakte liegen abwechselnd vor und nach dem 50-ms-Termin.
        // Kleine Verspaetungen nicht addieren; nach Pausen nichts nachholen.
        this.nextTime = this.nextTime !== null && time - this.nextTime < 50.5 ? this.nextTime + 50 : time + 50;
        this.head = (this.head + 1) % this.capacity;
        let row = this.rows[this.head];
        if (!row || row.length !== values.length) row = this.rows[this.head] = new Float32Array(values.length);
        row.set(values); this.centers.set(row, centerHz); this.rates.set(row, rate); this.profiles.delete(row);
        // Momentanpegel derselben FFT behalten, damit Kontrast und Zoom auch
        // alte Profile neu einfaerben koennen.
        if (colorLevels) {
            let colors = this.colorRows.get(row);
            if (!colors) { colors = new Float32Array(row.length); this.colorRows.set(row, colors); }
            colors.set(colorLevels); this.centers.set(colors, centerHz); this.rates.set(colors, rate); this.profiles.delete(colors);
        } else this.colorRows.delete(row);
        this.length = Math.min(this.capacity, this.length + 1); this.time = time;
        return true;
    }
    row(age) { return this.rows[(this.head - age + this.capacity) % this.capacity]; }
    pick(x, y) {
        if (!this.lastPaint) return { position: x, db: null };
        const { width, height, bounds, perspective } = this.lastPaint;
        for (let age = 0; age < this.paintedProfiles.length; age++) {
            const plane = spectrum3DPlane(width, height, age / (this.capacity - 1), perspective);
            const position = (x * width - plane.left) / plane.width;
            const values = this.paintedProfiles[age];
            if (!values || position < 0 || position > 1) continue;
            const bin = position * (values.length - 1), left = Math.floor(bin), part = bin - left;
            const db = values[left] * (1 - part) + values[Math.min(values.length - 1, left + 1)] * part;
            const top = plane.bottom - levelFraction(db, bounds) * plane.height;
            if (y * height >= top - 1 && y * height <= plane.bottom + 1) return { position, db };
        }
        return { position: x, db: null };
    }
    paint(ctx, { width, height, bounds, colorBounds = bounds, palette, zoom = 1, offset = 0, ticks = [], peaks, ratio = 1, contrast = 100, binAt = null, rate = 0, centerHz = 0, peakRate = rate, peakCenterHz = centerHz, perspective = 0 }) {
        this.lastPaint = { width, height, bounds, perspective };
        ctx.fillStyle = '#09121d'; ctx.fillRect(0, 0, width, height);
        const back = spectrum3DPlane(width, height, 1, perspective);
        ctx.lineWidth = ratio * .6;
        for (const tick of ticks) {
            if (tick.position <= 0 || tick.position >= 1) continue;
            ctx.strokeStyle = tick.major ? '#31465a' : '#1c2d3e';
            ctx.beginPath(); ctx.moveTo(tick.position * width, height);
            ctx.lineTo(back.left + tick.position * back.width, back.bottom); ctx.stroke();
        }
        for (let depth = 0; depth <= 1; depth += .2) {
            const plane = spectrum3DPlane(width, height, depth, perspective);
            ctx.strokeStyle = '#263d51'; ctx.beginPath(); ctx.moveTo(plane.left, plane.bottom);
            ctx.lineTo(plane.left + plane.width, plane.bottom); ctx.stroke();
        }
        // Von hinten nach vorne: gefuellte Profile verdecken weiter entfernte Daten.
        const columns = Math.max(2, Math.min(512, Math.round(width / ratio)));
        const size = this.length ? this.row(0).length : 0;
        let changed = !this.ranges || this.ranges.length !== (columns + 1) * 2;
        if (changed) this.ranges = new Uint32Array((columns + 1) * 2);
        const visible = size / zoom, start = (size - visible) / 2 + offset * size;
        for (let x = 0; x <= columns; x++) {
            const first = Math.max(0, Math.min(size - 1, Math.floor(binAt ? binAt(x / columns) : start + x / columns * visible)));
            // Wie im Audiowasserfall den gerundeten rechten FFT-Wert einschliessen.
            const limit = binAt ? Math.floor(binAt(Math.min(1, (x + 1) / columns))) + 1 : Math.ceil(start + (x + 1) / columns * visible);
            const end = Math.max(first + 1, Math.min(size, limit));
            if (this.ranges[x * 2] !== first || this.ranges[x * 2 + 1] !== end) changed = true;
            this.ranges[x * 2] = first; this.ranges[x * 2 + 1] = end;
        }
        // HF-Zeilen behalten Mittenfrequenz, Abtastrate und FFT-Laenge der Messung.
        const view = rate ? [rate, centerHz, zoom, offset, size, columns].join('/') : '';
        if (view !== this.view) { this.view = view; changed = true; }
        if (changed) { this.profiles = new WeakMap(); this.gpu?.reset(); }
        const profile = (values, cache = true) => {
            let points = cache && this.profiles.get(values);
            if (points) return points;
            points = new Float32Array(columns + 1);
            const sourceRate = cache ? this.rates.get(values) : peakRate;
            const deltaHz = centerHz - (cache ? this.centers.get(values) : peakCenterHz);
            const mixed = rate && sourceRate && (deltaHz !== 0 || sourceRate !== rate || values.length !== size);
            const span = mixed ? values.length * rate / sourceRate / zoom : 0;
            const base = mixed ? (values.length - span) / 2 + (offset * rate + deltaHz) * values.length / sourceRate : 0;
            for (let x = 0; x <= columns; x++) {
                let db = -Infinity;
                // Schmale Traeger auch bei breiten FFTs nicht zwischen Zeichenpunkten verlieren.
                const low = mixed ? Math.max(0, Math.floor(base + x / columns * span)) : this.ranges[x * 2];
                const high = mixed ? Math.min(values.length, Math.ceil(base + (x + 1) / columns * span)) : this.ranges[x * 2 + 1];
                for (let bin = low; bin < high; bin++) if (Number.isFinite(values[bin])) db = Math.max(db, values[bin]);
                points[x] = db;
            }
            if (cache) this.profiles.set(values, points);
            return points;
        };
        const trace = (values, plane, skipBaseline = false) => {
            ctx.beginPath();
            let previousY = plane.bottom, segments = 0;
            for (let x = 0; x <= columns; x++) {
                const px = plane.left + x / columns * plane.width;
                const py = plane.bottom - levelFraction(values[x], bounds) * plane.height;
                // Nur flache Abschnitte auf der Nulllinie auslassen; Flanken bleiben vollstaendig.
                if (!x || (skipBaseline && py === plane.bottom && previousY === plane.bottom)) ctx.moveTo(px, py);
                else { ctx.lineTo(px, py); segments++; }
                previousY = py;
            }
            return segments;
        };
        const profiles = Array.from({ length: this.length }, (_, age) => profile(this.row(age)));
        const colorProfiles = palette === 'classic' && this.length && this.colorRows.has(this.row(0))
            ? profiles.map((points, age) => {
                const colors = this.colorRows.get(this.row(age));
                return colors ? profile(colors) : points;
            }) : null;
        let accelerated = false;
        if (this.length && ctx.drawImage && ctx.getTransform) {
            this.gpu ??= new Spectrum3DRenderer(this.graphics);
            const planes = profiles.map((_, age) => { const depth = age / (this.capacity - 1); return { ...spectrum3DPlane(1, 1, depth, perspective), depth }; });
            accelerated = this.gpu.paint(ctx, { width, height, profiles, colorProfiles, planes, bounds, colorBounds, palette, contrast, ratio });
        }
        this.renderer = accelerated ? 'webgl' : 'canvas2d';
        this.paintedProfiles = accelerated ? this.gpu.image.profiles : profiles;
        if (!accelerated) for (let age = this.length - 1; age >= 0; age--) {
            const depth = age / (this.capacity - 1), plane = spectrum3DPlane(width, height, depth, perspective);
            ctx.save(); ctx.translate(0, plane.bottom - plane.height);
            const color = colorProfiles ? signalFill(ctx, plane.height, bounds, colorBounds)
                : spectrum3DStroke(ctx, plane.height, palette, bounds, colorBounds, contrast);
            const local = { ...plane, bottom: plane.height };
            const points = profiles[age];
            trace(points, local);
            ctx.lineTo(plane.left + plane.width, plane.height); ctx.lineTo(plane.left, plane.height); ctx.closePath();
            ctx.fillStyle = color; ctx.fill();
            // Saettigung vorne erhalten; entfernte Ebenen nur leicht abdunkeln.
            ctx.fillStyle = `rgba(6,15,27,${depth * .12})`; ctx.fill();
            if (trace(points, local, true)) {
                ctx.strokeStyle = colorProfiles
                    ? signalContour(ctx, plane.left, plane.width, points.length, x => colorProfiles[age][x], colorBounds)
                    : spectrum3DStroke(ctx, plane.height, palette, bounds, colorBounds, contrast, true);
                ctx.lineWidth = ratio * (colorProfiles ? 1 : .6); ctx.stroke();
            }
            ctx.restore();
        }
        if (peaks && this.length) {
            if (trace(profile(peaks, false), spectrum3DPlane(width, height, 0, perspective), true)) {
                ctx.strokeStyle = '#ecc45c'; ctx.lineWidth = ratio; ctx.stroke();
            }
        }
    }
}
