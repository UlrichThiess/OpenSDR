import { PeakHold } from './peak-hold.js';

export { waterfallColor, waterfallPalette, waterfallGradient } from './waterfall-colors.js';

// Gleichmaessig zur Browseranimation zeichnen, ohne nach Pausen Bilder nachzuholen.
export class DisplayClock {
    constructor(rate = 30) {
        this.interval = 1000 / rate;
        this.next = 0;
        this.input = false;
        this.deferred = false;
    }
    prioritizeInput() { this.input = true; }
    ready(now) {
        const input = this.input;
        this.input = false;
        if (now + .5 < this.next) return false;
        // Nach einem Zeilenwechsel kann der Browser zuerst :hover zeichnen.
        // Auch beim schnellen Durchfahren der Liste hoechstens ein Bild schieben.
        if (input && !this.deferred) {
            this.deferred = true;
            return false;
        }
        this.deferred = false;
        this.next = now - this.next < this.interval ? this.next + this.interval : now + this.interval;
        return true;
    }
}

// Subpixel-Schritte sammeln, damit auch viele kleine Abstimmungen exakt mitwandern.
export function waterfallShift(deltaHz, span, width, remainder = 0) {
    if (!(span > 0) || !(width > 0) || Math.abs(deltaHz) >= span) return { clear: true, pixels: 0, remainder: 0 };
    const offset = remainder - deltaHz / span * width;
    const pixels = Math.trunc(offset);
    return { clear: false, pixels, remainder: offset - pixels };
}

export class WaterfallClock {
    constructor() { this.reset(); }
    reset() { this.time = null; this.remainder = 0; }
    rows(now, speed = 'normal', ratio = 1) {
        const seconds = this.time === null ? 0 : Math.max(0, Math.min(.25, (now - this.time) / 1000));
        this.time = now;
        this.speed = { fast: 40, normal: 20, slow: 8 }[speed] ?? 20;
        const pixels = this.remainder + seconds * this.speed * ratio;
        const rows = Math.floor(pixels);
        this.remainder = pixels - rows;
        return rows;
    }
}

// Frequenzraster in runden Hz-Schritten mit fuenf Unterteilungen je Hauptschritt.
// Die Beschriftung beruecksichtigt die Breite und bevorzugt die Empfangsfrequenz.
export function frequencyTicks(center, span, width, locale = 'de-DE', tuned = center) {
    if (![center, span, width].every(Number.isFinite) || span <= 0 || width <= 0) return [];
    const desired = span / Math.max(2, Math.floor(width / 64));
    const decade = 10 ** Math.floor(Math.log10(desired));
    const step = [1, 2, 2.5, 5, 10].find((value) => value * decade >= desired) * decade;
    const minor = step / 5;
    const start = center - span / 2, end = center + span / 2;
    const ticks = [];
    for (let index = Math.ceil(start / minor); index * minor <= end + minor * 1e-8; index++) {
        const hz = index * minor;
        ticks.push({ hz, position: (hz - start) / span, major: index % 5 === 0, center: false, label: '' });
    }
    for (const [hz, position] of [[start, 0], [end, 1]]) {
        const existing = ticks.find((tick) => Math.abs(tick.hz - hz) < minor * 1e-6);
        if (existing) { existing.edge = true; existing.major = true; }
        else ticks.push({ hz, position, major: true, center: false, edge: true, label: '' });
    }
    if (tuned >= start && tuned <= end) {
        const selected = ticks.find((tick) => Math.abs(tick.hz - tuned) < minor * 1e-6);
        if (selected) { selected.center = true; selected.major = true; }
        else ticks.push({ hz: tuned, position: (tuned - start) / span, major: true, center: true, label: '' });
    }
    const occupied = [];
    const decimal = new Intl.NumberFormat(locale).formatToParts(1.1).find(part => part.type === 'decimal').value;
    for (const tick of [...ticks].sort((a, b) => Number(b.center) - Number(a.center) || Number(!!a.edge) - Number(!!b.edge) || a.hz - b.hz)) {
        if (!tick.major) continue;
        const [integer, fraction] = (tick.hz / 1e6).toFixed(6).split('.');
        const label = `${integer}${decimal}${fraction.replace(/0+$/, '').padEnd(3, '0')}${tick.center ? ' MHz' : ''}`;
        const labelWidth = label.length * 6 + 4;
        const x = tick.position * width;
        const left = Math.max(0, Math.min(width - labelWidth, x - labelWidth / 2));
        const right = left + labelWidth;
        if (!tick.center && occupied.some(([a, b]) => left < b + 8 && right > a - 8)) continue;
        tick.label = label; tick.labelOffset = left + labelWidth / 2 - x;
        occupied.push([left, right]);
    }
    return ticks.sort((a, b) => a.hz - b.hz);
}

export function scopeBinIndex(x, width, size, zoom, offset = 0) {
    const visible = size / zoom;
    return Math.max(0, Math.min(size - 1, Math.floor((size - visible) / 2 + offset * size + x / width * visible)));
}

export class ScopeLevels extends PeakHold {
    constructor(size) { super(size); this.raw = new Float32Array(size); this.smooth = new Float32Array(size); this.sorted = new Float32Array(size); this.reset(); }
    reset() {
        this.initialized = false; this.floor = -100; this.range = 60; this.resetPeaks();
        this.centerHz = null; this.binRemainder = 0;
    }
    // Erst bei einer neuen Messung die alten Werte auf deren FFT-Raster verschieben.
    // Bruchteile sammeln, damit feine Schritte weder verloren gehen noch Traeger verbreitern.
    align(centerHz, rate) {
        if (rate !== this.rate || (this.initialized && Math.abs(centerHz - this.centerHz) >= rate)) this.reset();
        this.rate = rate;
        const previous = this.centerHz;
        this.centerHz = centerHz;
        if (!this.initialized || previous === centerHz) return;
        const size = this.smooth.length;
        const bins = (centerHz - previous) * size / rate + this.binRemainder;
        const shift = Math.round(bins);
        this.binRemainder = bins - shift;
        if (!shift) return;
        const source = Math.max(0, shift), target = Math.max(0, -shift);
        const first = shift > 0 ? size - shift : 0, end = shift > 0 ? size : -shift;
        this.smooth.copyWithin(target, source).fill(NaN, first, end);
        this.peaks.copyWithin(target, source).fill(-Infinity, first, end);
        this.peakRemaining.copyWithin(target, source).fill(0, first, end);
    }
    update(spectrum, seconds, averaging = .3, wideband = false, peakSeconds = 0) {
        const n = spectrum.length;
        const elapsed = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
        const dt = Math.min(.25, Math.max(.001, elapsed));
        this.setPeakDuration(peakSeconds);
        const alpha = 1 - Math.exp(-dt / averaging);
        const scaleAlpha = 1 - Math.exp(-dt / 5);
        for (let i = 0; i < n; i++) {
            const value = spectrum[(i + n / 2) % n];
            this.raw[i] = Number.isFinite(value) ? value : -120;
            this.smooth[i] = this.initialized && Number.isFinite(this.smooth[i])
                ? this.smooth[i] + alpha * (this.raw[i] - this.smooth[i]) : this.raw[i];
            this.updatePeak(i, Math.max(this.raw[i], this.smooth[i]), elapsed);
        }
        const sorted = this.sorted; sorted.set(this.raw); sorted.sort();
        // DAB belegt rund 75 % des FFT-Bandes. Das 30-%-Quantil waere schon Signal.
        const floor = sorted[Math.floor(n * (wideband ? .08 : .3))];
        const range = Math.max(43, sorted[Math.floor(n * .999)] - floor + 10);
        this.floor = this.initialized ? this.floor + scaleAlpha * (floor - this.floor) : floor;
        this.range = this.initialized ? this.range + scaleAlpha * (range - this.range) : range;
        this.initialized = true;
    }
}
