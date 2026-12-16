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
        this.min = bounds.min; this.max = bounds.max; this.palette = palette;
        if (!width || !height || !this.lines.length) return;
        if (!this.image || this.image.width !== width || this.image.height !== height) {
            this.image = ctx.createImageData(width, height);
            this.pixels = new Uint32Array(this.image.data.buffer);
        }
        const data = this.image.data;
        this.pixels.fill(background);
        for (const line of this.lines) {
            const y = Math.round(line.y), end = Math.min(height, Math.round(line.y + line.height));
            if (y >= end) continue;
            const start = (this.min - line.min) * line.scale;
            const step = (this.max - this.min) * line.scale / width;
            const offset = y * width * 4;
            for (let x = 0; x < width; x++) {
                const db = peakAtPixel(line.values, x, start, step);
                if (db === null) continue;
                const rgb = palette[colorIndex(line, db)], i = offset + x * 4;
                data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = 255;
            }
            for (let j = y + 1; j < end; j++) data.copyWithin(j * width * 4, offset, offset + width * 4);
        }
        ctx.putImageData(this.image, 0, 0);
    }

    push(rows, values, utc, hz, rate, floor, range) {
        for (const line of this.lines) line.y += rows;
        let reuse;
        while (this.lines.length && (this.lines.at(-1).y >= this.height || this.lines.length >= 4096)) {
            reuse = this.lines.pop().values;
        }
        const copy = reuse?.length === values.length ? reuse : new Float32Array(values.length);
        copy.set(values);
        const line = { values: copy, utc, y: 0, height: rows, min: hz - rate / 2, scale: values.length / rate, floor, range };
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
