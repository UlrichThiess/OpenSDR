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

const frequencyDecimals = new Map();

// Bei weitem Ausschnitt nur ganze Vielfache der gewaehlten Schrittweite
// zeigen. Die Zahl der Linien haengt so von der Breite ab, auch bei 1 Hz.
function frequencyGrid(span, width, step, labelPixels) {
    const needed = Math.max(1, span / step * labelPixels / width);
    const decade = 10 ** Math.floor(Math.log10(needed));
    const multiple = [1, 2, 5, 10].find(n => n * decade >= needed) * decade;
    const divisions = [10, 5, 4, 2, 1].find(n => multiple % n === 0 && multiple * step * width / span >= n * 7) ?? 1;
    return { minor: multiple * step / divisions, divisions };
}

// Die Skala gleitet mit dem Spektrum. An der Abstimmmarke steht dabei
// stets die echte Empfangsfrequenz statt eines interpolierten Zwischenwerts.
export function frequencyTicks(center, span, width, locale = 'de-DE', tuned = center, step, target = tuned) {
    if (![center, span, width].every(Number.isFinite) || span <= 0 || width <= 0) return [];
    const start = center - span / 2, end = center + span / 2;
    const digits = step ? Math.max(0, 6 - Math.round(Math.log10(step))) : 3;
    const whole = String(Math.floor(Math.max(Math.abs(start), Math.abs(end)) / 1e6)).length;
    const labelPixels = (whole + (digits ? digits + 1 : 0)) * 6 + 12;
    const { minor, divisions } = frequencyGrid(span, width, step || 1, labelPixels);
    const ticks = [];
    for (let index = Math.ceil(start / minor); index * minor <= end + minor * 1e-8; index++) {
        const hz = index * minor;
        ticks.push({ hz, position: (hz - start) / span, major: index % divisions === 0, center: false, label: '' });
    }
    for (const [hz, position] of [[start, 0], [end, 1]]) {
        if (step && hz % minor !== 0) continue;
        const existing = ticks.find((tick) => Math.abs(tick.hz - hz) < 1e-6);
        if (existing) { existing.edge = true; existing.major = true; }
        else ticks.push({ hz, position, major: true, center: false, edge: true, label: '' });
    }
    if (tuned >= start && tuned <= end) {
        const selected = ticks.find((tick) => Math.abs(tick.hz - tuned) < 1e-6);
        if (selected) { selected.center = true; selected.major = true; }
        else ticks.push({ hz: tuned, position: (tuned - start) / span, major: true, center: true, label: '' });
    }
    // Ein verschobener Ausschnitt kann ganz zwischen zwei Schritten liegen.
    if (!ticks.length) ticks.push({ hz: center, position: .5, major: true, center: false, label: '' });
    const occupied = [];
    if (!frequencyDecimals.has(locale)) {
        frequencyDecimals.set(locale, new Intl.NumberFormat(locale).formatToParts(1.1).find(part => part.type === 'decimal').value);
    }
    const decimal = frequencyDecimals.get(locale);
    for (const tick of [...ticks].sort((a, b) => Number(b.center) - Number(a.center) || Number(!!a.edge) - Number(!!b.edge) || a.hz - b.hz)) {
        if (!tick.major) continue;
        if (!tick.center && target !== tuned && (tick.hz - target) * (tick.hz - tuned) <= 0) continue;
        const hz = tick.center ? target : tick.hz;
        const [integer, fraction] = (hz / 1e6).toFixed(6).split('.');
        // Exakte Sender zwischen zwei Rasterpunkten niemals falsch beschriften.
        const decimals = fraction.replace(/0+$/, '').padEnd(digits, '0');
        const label = integer + (decimals ? decimal + decimals : '') + (tick.center ? ' MHz' : '');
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
    constructor(size) {
        super(size);
        this.raw = new Float32Array(size);
        this.display = new Float32Array(size);
        this.smooth = new Float32Array(size);
        this.sorted = new Float32Array(size);
        this.reset();
    }
    reset() {
        this.initialized = false; this.scaleReady = false; this.floor = -100; this.range = 60; this.resetPeaks();
        this.centerHz = null; this.binRemainder = 0;
        this.inputRate = 0; this.noiseDb = 0;
    }
    // inputRate ist die unveraenderte IQ-Rate, rate die Breite des gelieferten
    // FFT-Rasters (bei Zoom nach Dezimation und Zuschnitt). Kiwi liefert eigene Pegel.
    forFrame(size, centerHz, rate, inputRate = 0) {
        const sameGrid = size === this.raw.length && (!this.initialized || rate === this.rate);
        const next = sameGrid ? this : new ScopeLevels(size);
        if (next.inputRate !== inputRate && next.initialized) next.reset();
        next.align(centerHz, rate);
        next.inputRate = inputRate;
        next.noiseDb = inputRate && rate > 0 ? 10 * Math.log10(100 / (rate / size)) : 0;
        if (next !== this && this.initialized && inputRate && this.inputRate === inputRate &&
            Math.abs(centerHz - this.centerHz) < (this.rate + rate) / 2) {
            next.inherit(this);
        }
        return next;
    }
    // Die alte Kurve nur an gemeinsam empfangenen Frequenzen weiterfuehren.
    // Neue Randbereiche erhalten sofort die erste echte Messung.
    inherit(old) {
        this.floor = old.floor; this.range = old.range; this.scaleReady = old.scaleReady;
        this.initialized = true;
        this.smooth.fill(NaN);
        const n = this.smooth.length, m = old.smooth.length;
        const step = (this.rate / n) / (old.rate / m);
        const start = (this.centerHz - old.centerHz) * m / old.rate + old.binRemainder + m / 2 - n / 2 * step;
        for (let i = 0; i < n; i++) {
            const x = start + i * step;
            if (x < 0 || x >= m) continue;
            const j = Math.floor(x), a = old.smooth[j], b = old.smooth[Math.min(m - 1, j + 1)];
            this.smooth[i] = x === j ? a : a + (b - a) * (x - j);
        }
        // Jede gehaltene Spitze genau einem neuen Bin zuordnen. Beim
        // Herauszoomen gewinnt die hoechste Spitze samt ihrer Restzeit.
        this.peakSeconds = old.peakSeconds;
        for (let j = 0; j < m; j++) {
            const i = Math.round((j - start) / step);
            if (i < 0 || i >= n) continue;
            // Ein schmaler Traeger darf beim Vergroebern nicht zwischen
            // zwei neue Punkte fallen. Kein Maximum ueber das Rauschen bilden.
            if (step > 1 && old.smooth[j] > old.floor + 10 && old.smooth[j] > this.smooth[i]) {
                this.smooth[i] = old.smooth[j];
            }
            if (!this.peakSeconds || old.peaks[j] <= this.peaks[i]) continue;
            this.peaks[i] = old.peaks[j];
            this.peakRemaining[i] = old.peakRemaining[j];
        }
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
    update(spectrum, seconds, averaging = .3, wideband = false, peakSeconds = 0, view = null) {
        const n = spectrum.length;
        const elapsed = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
        const dt = Math.min(.25, Math.max(.001, elapsed));
        this.setPeakDuration(peakSeconds);
        const alpha = 1 - Math.exp(-dt / averaging);
        // Die normale FFT enthaelt auch die gedaempften Filterflanken, die
        // Zoom-FFT nur einen Ausschnitt. Beide im selben Sichtbereich bewerten.
        const start = view ? (view.min - this.centerHz) * n / this.rate + n / 2 : 0;
        const end = view ? (view.max - this.centerHz) * n / this.rate + n / 2 : n;
        const first = Math.floor(start), limit = Math.ceil(end);
        let count = 0;
        for (let i = 0; i < n; i++) {
            const value = spectrum[(i + n / 2) % n];
            if (i >= first && i < limit && Number.isFinite(value)) this.sorted[count++] = value;
            this.raw[i] = value;
        }
        if (count) {
            const sorted = count === n ? this.sorted : this.sorted.subarray(0, count);
            sorted.sort();
            // DAB belegt rund 75 % des FFT-Bandes. Das 30-%-Quantil waere schon Signal.
            const floor = sorted[Math.floor(count * (wideband ? .08 : .3))] + this.noiseDb;
            const top = sorted[Math.floor(count * .999)];
            const scaleAlpha = this.scaleReady ? 1 - Math.exp(-dt / 5) : 1;
            this.floor += scaleAlpha * (floor - this.floor);
            this.scaleReady = true;
            const range = Math.max(43, this.displayLevel(top) - floor + 10);
            this.range += scaleAlpha * (range - this.range);
        }
        for (let i = 0; i < n; i++) {
            const valid = Number.isFinite(this.raw[i]);
            const value = valid ? this.displayLevel(this.raw[i]) : -120;
            if (!valid) this.raw[i] = -120;
            this.display[i] = value;
            this.smooth[i] = this.initialized && Number.isFinite(this.smooth[i])
                ? this.smooth[i] + alpha * (value - this.smooth[i]) : value;
            this.updatePeak(i, Math.max(value, this.smooth[i]), elapsed);
        }
        this.initialized = true;
    }
    // Rauschen auf 100 Hz Binbreite beziehen. Ab 10 dB ueber dem
    // Rauschboden die Korrektur weich ausblenden, damit klare Traeger
    // ihren Pegel behalten. Die Kennlinie muss streng monoton bleiben.
    displayLevel(db) {
        if (!this.noiseDb) return db;
        const above = db + this.noiseDb - this.floor - 10;
        const width = Math.max(6, 1.5 * this.noiseDb);
        return db + this.noiseDb * (1 - Math.max(0, Math.min(1, above / width)));
    }
}
