// Die Sicht ist ein Ausschnitt der FFT. Auch schmale Traeger zwischen zwei
// Bildpunkten bleiben sichtbar, wenn mehrere Bins auf ein Pixel fallen.
export function peakAtPixel(values, x, start, step) {
    const low = start + x * step;
    const first = Math.max(0, Math.floor(low));
    const end = Math.min(values.length, Math.ceil(start + (x + 1) * step));
    if (first >= end) return null;
    let peak = values[first];
    for (let i = first + 1; i < end; i++) if (values[i] > peak) peak = values[i];
    return peak;
}

const background = new Uint32Array(Uint8Array.of(12, 23, 36, 255).buffer)[0];

// Eine Messung pro Zeitabschnitt, unabhaengig von Zoom, Canvas und Pixeldichte.
// Nur bei einem geaenderten Ausschnitt die ganze Historie neu projizieren.
export class RfWaterfall {
    constructor() { this.reset(); }
    reset() {
        this.lines = [];
        this.width = this.height = 0;
        this.image = this.pixels = null;
    }

    viewport(ctx, width, height, bounds, palette) {
        if (width === this.width && height === this.height && bounds.min === this.min &&
            bounds.max === this.max && this.palette === palette) return;
        if (this.height && height !== this.height) {
            for (const line of this.lines) {
                line.y *= height / this.height;
                line.height *= height / this.height;
            }
        }
        this.width = width; this.height = height;
        this.min = bounds.min; this.max = bounds.max;
        if (this.palette !== palette) {
            this.palette = palette;
            const bytes = new Uint8Array(256 * 4);
            palette.forEach((color, i) => { bytes.set(color, i * 4); bytes[i * 4 + 3] = 255; });
            this.colors = new Uint32Array(bytes.buffer);
        }
        if (!width || !height || !this.lines.length) return;
        if (!this.image || this.image.width !== width || this.image.height !== height) {
            this.image = ctx.createImageData(width, height);
            this.pixels = new Uint32Array(this.image.data.buffer);
            this.first = new Int32Array(width);
            this.limit = new Int32Array(width);
        }
        const { first, limit, colors, pixels } = this;
        pixels.fill(background);
        let previous;
        for (const line of this.lines) {
            const y = Math.round(line.y), end = Math.min(height, Math.round(line.y + line.height));
            if (y >= end) continue;
            const indices = line.indices;
            // Die Pixelgrenzen nur einmal je zusammenhaengendem FFT-Raster berechnen.
            if (!previous || previous.min !== line.min || previous.scale !== line.scale || previous.indices.length !== indices.length) {
                const start = (this.min - line.min) * line.scale;
                const step = (this.max - this.min) * line.scale / width;
                for (let x = 0; x < width; x++) {
                    first[x] = Math.min(indices.length, Math.max(0, Math.floor(start + x * step)));
                    limit[x] = Math.max(0, Math.min(indices.length, Math.ceil(start + (x + 1) * step)));
                }
                previous = line;
            }
            const offset = y * width;
            for (let x = 0; x < width; x++) {
                const from = first[x], to = limit[x];
                if (from >= to) continue;
                let peak = indices[from];
                for (let i = from + 1; i < to; i++) if (indices[i] > peak) peak = indices[i];
                pixels[offset + x] = colors[peak];
            }
            for (let j = y + 1; j < end; j++) pixels.copyWithin(j * width, offset, offset + width);
        }
        ctx.putImageData(this.image, 0, 0);
    }

    push(rows, values, utc, hz, rate, floor, range) {
        for (const line of this.lines) line.y += rows;
        let reuse;
        while (this.lines.length && (this.lines.at(-1).y >= this.height || this.lines.length >= 4096)) {
            reuse = this.lines.pop();
        }
        const copy = reuse?.values.length === values.length ? reuse.values : new Float32Array(values.length);
        const indices = reuse?.indices.length === values.length ? reuse.indices : new Uint8Array(values.length);
        copy.set(values);
        const line = { values: copy, indices, utc, y: 0, height: rows, min: hz - rate / 2, scale: values.length / rate, floor, range };
        // Die Pegelabbildung ist monoton. Der hoechste Farbindex entspricht
        // dem staerksten Traeger. Rohwerte fuer die Messanzeige erhalten.
        for (let i = 0; i < copy.length; i++) indices[i] = colorIndex(line, copy[i]);
        this.lines.unshift(line);
        const start = (this.min - line.min) * line.scale;
        const step = (this.max - this.min) * line.scale / this.width;
        return x => colorIndex(line, peakAtPixel(copy, x, start, step));
    }

    read(x, y) {
        const line = this.lines.find(row => y >= Math.round(row.y) && y < Math.round(row.y + row.height));
        if (!line || x < 0 || x >= this.width) return { db: null, utc: null };
        const db = peakAtPixel(line.values, Math.floor(x), (this.min - line.min) * line.scale,
            (this.max - this.min) * line.scale / this.width);
        return { db, utc: line.utc };
    }
}

function colorIndex(line, db) {
    if (db === null) return null;
    return Math.max(0, Math.min(255, Math.round((db - line.floor) * 255 / line.range)));
}

// Nur die gemeinsame Bildebene von Messwerten und Zeitmarken verschieben.
// Ein Messblock umfasst bis zu 250 ms bei maximal 40 CSS-Pixeln/s.
// Die Reserve am unteren Rand deckt auch die Rundung auf ganze Zeilen ab.
export class WaterfallMotion {
    constructor(layer) {
        this.layer = layer;
        this.reserve = 12;
        layer.style.height = 'calc(100% + ' + this.reserve + 'px)';
        this.reset();
    }
    reset() {
        this.offset = 0;
        this.last = null;
        this.layer.style.transform = '';
    }
    push(rows, ratio) {
        this.offset = Math.min(this.reserve, this.offset + rows / ratio);
    }
    frame(time, speed, playing) {
        const elapsed = this.last === null ? 0 : Math.max(0, time - this.last);
        this.last = time;
        if (!this.offset) return;
        this.offset = playing ? Math.max(0, this.offset - elapsed * speed / 1000) : 0;
        this.layer.style.transform = this.offset ? 'translate3d(0, -' + this.offset + 'px, 0)' : '';
    }
    sampleY(y, visibleHeight, imageHeight) {
        return (y * visibleHeight + this.offset) * imageHeight / (visibleHeight + this.reserve);
    }
}
