// Eigene Farbskala im Stil der ICOM-Bandanzeige, keine ICOM-Grafiken.
const stops = [[0, 0, 0, 18], [.18, 0, 0, 68], [.4, 0, 40, 190], [.58, 0, 195, 255], [.72, 0, 240, 100], [.84, 255, 235, 0], [.94, 255, 100, 0], [1, 255, 20, 15]];
export function waterfallColor(level) {
    const value = Math.max(0, Math.min(1, level));
    const end = stops.findIndex((s) => s[0] >= value);
    const b = stops[Math.max(1, end)], a = stops[Math.max(1, end) - 1];
    const t = (value - a[0]) / (b[0] - a[0]);
    return a.slice(1).map((v, i) => Math.round(v + t * (b[i + 1] - v)));
}
export const waterfallPalette = Array.from({ length: 256 }, (_, i) => `rgb(${waterfallColor(i / 255).join(',')})`);

export const waterfallGradient = `linear-gradient(to top, ${stops.map(([level, r, g, b]) => `rgb(${r}, ${g}, ${b}) ${level * 100}%`).join(', ')})`;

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
        const pixels = this.remainder + seconds * ({ fast: 40, normal: 20, slow: 8 }[speed] ?? 20) * ratio;
        const rows = Math.floor(pixels);
        this.remainder = pixels - rows;
        return rows;
    }
}

// Frequenzraster in runden Hz-Schritten mit fuenf Unterteilungen je Hauptschritt.
// Die Beschriftung beruecksichtigt die Breite und bevorzugt die Empfangsfrequenz.
export function frequencyTicks(center, span, width, locale = 'de-DE') {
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
    const selected = ticks.find((tick) => Math.abs(tick.hz - center) < minor * 1e-6);
    if (selected) { selected.center = true; selected.major = true; }
    else ticks.push({ hz: center, position: .5, major: true, center: true, label: '' });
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

export function scopeBinIndex(x, width, size, zoom) {
    const visible = size / zoom;
    return Math.max(0, Math.min(size - 1, Math.floor((size - visible) / 2 + x / width * visible)));
}

export class ScopeLevels {
    constructor(size) { this.raw = new Float32Array(size); this.smooth = new Float32Array(size); this.peaks = new Float32Array(size); this.peakRemaining = new Float64Array(size); this.reset(); }
    resetPeaks() { this.peaks.fill(-Infinity); this.peakRemaining.fill(0); }
    setPeakDuration(seconds) {
        const duration = [10, 20, 30, Infinity].includes(seconds) ? seconds : 0;
        if (duration === this.peakSeconds) return;
        if (!duration || !this.peakSeconds) this.resetPeaks();
        else this.peakRemaining.fill(duration);
        this.peakSeconds = duration;
    }
    reset() { this.initialized = false; this.floor = -100; this.range = 60; this.resetPeaks(); }
    update(spectrum, seconds, averaging = .3, wideband = false, peakSeconds = 0) {
        const n = spectrum.length;
        const elapsed = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
        const dt = Math.min(.25, Math.max(.001, elapsed));
        this.setPeakDuration(peakSeconds);
        const duration = this.peakSeconds;
        const alpha = 1 - Math.exp(-dt / averaging);
        const scaleAlpha = 1 - Math.exp(-dt / 5);
        for (let i = 0; i < n; i++) {
            const value = spectrum[(i + n / 2) % n];
            this.raw[i] = Number.isFinite(value) ? value : -120;
            this.smooth[i] = this.initialized ? this.smooth[i] + alpha * (this.raw[i] - this.smooth[i]) : this.raw[i];
            if (duration) {
                const target = Math.max(this.raw[i], this.smooth[i]);
                if (duration === Infinity) {
                    this.peaks[i] = Math.max(this.peaks[i], target);
                } else if (target >= this.peaks[i] || this.peakRemaining[i] <= elapsed) {
                    this.peaks[i] = target;
                    this.peakRemaining[i] = duration;
                } else {
                    // Linear zur aktuellen Kurve zurueckfallen; neue Spitzen starten neu.
                    // Echte verstrichene Zeit nutzen, auch nach Hintergrund-Tab-Pausen.
                    this.peaks[i] += (target - this.peaks[i]) * elapsed / this.peakRemaining[i];
                    this.peakRemaining[i] -= elapsed;
                }
            }
        }
        const sorted = Array.from(this.raw).sort((a, b) => a - b);
        // DAB belegt rund 75 % des FFT-Bandes. Das 30-%-Quantil waere schon Signal.
        const floor = sorted[Math.floor(n * (wideband ? .08 : .3))];
        const range = Math.max(43, sorted[Math.floor(n * .999)] - floor + 10);
        this.floor = this.initialized ? this.floor + scaleAlpha * (floor - this.floor) : floor;
        this.range = this.initialized ? this.range + scaleAlpha * (range - this.range) : range;
        this.initialized = true;
    }
}
