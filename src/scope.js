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

// Frequenzraster in runden Hz-Schritten mit fuenf Unterteilungen je Hauptschritt.
// Die Beschriftung beruecksichtigt die Breite und bevorzugt die Empfangsfrequenz.
export function frequencyTicks(center, span, width) {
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
    for (const tick of [...ticks].sort((a, b) => Number(b.center) - Number(a.center) || Number(!!a.edge) - Number(!!b.edge) || a.hz - b.hz)) {
        if (!tick.major) continue;
        const [integer, fraction] = (tick.hz / 1e6).toFixed(6).split('.');
        const label = `${integer},${fraction.replace(/0+$/, '').padEnd(3, '0')}${tick.center ? ' MHz' : ''}`;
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

// HF-S/N aus Kanalenergie und benachbartem Rauschboden, unabhaengig vom Zoom.
export function estimateSnr(bins, sampleRate, bandwidth, mode = 'WBFM') {
    const resolution = sampleRate / bins.length;
    const lower = mode === 'USB' ? 0 : mode === 'LSB' ? -bandwidth : -bandwidth / 2;
    const upper = mode === 'LSB' ? 0 : mode === 'USB' ? bandwidth : bandwidth / 2;
    const guard = Math.max(bandwidth * 1.5, 8000);
    const outer = Math.min(sampleRate * .45, Math.max(guard * 3, 50000));
    const noise = [];
    let power = 0, count = 0;
    for (let i = 0; i < bins.length; i++) {
        if (!Number.isFinite(bins[i])) continue;
        const frequency = (i - bins.length / 2) * resolution;
        // Den Gleichspannungsrest im mittleren FFT-Bin nicht als Sender werten.
        if (frequency >= lower && frequency <= upper && Math.abs(frequency) >= resolution) { power += 10 ** (bins[i] / 10); count++; }
        if (Math.abs(frequency) >= guard && Math.abs(frequency) <= outer) noise.push(bins[i]);
    }
    if (count < 2 || noise.length < 16) return null;
    noise.sort((a, b) => a - b);
    const noiseDb = noise[Math.floor(noise.length / 2)];
    const noisePower = 10 ** (noiseDb / 10) * count;
    return { signalPower: Math.max(0, power - noisePower), noisePower, noiseDb, bins: count };
}

// S/N je FFT-Bin gegen denselben geschaetzten Rauschboden im gesamten Band.
// Signal+Rauschen zuerst in Leistung umrechnen und Rauschen abziehen.
export function snrTrace(bins, noiseDb, output = new Float32Array(bins.length)) {
    for (let i = 0; i < bins.length; i++) {
        const ratio = 10 ** ((bins[i] - noiseDb) / 10) - 1;
        output[i] = Number.isFinite(ratio) ? 10 * Math.log10(Math.max(1, ratio)) : 0;
    }
    return output;
}

export function scopeBinIndex(x, width, size, zoom) {
    const visible = size / zoom;
    return Math.max(0, Math.min(size - 1, Math.floor((size - visible) / 2 + x / width * visible)));
}

export class ScopeLevels {
    constructor(size) { this.raw = new Float32Array(size); this.smooth = new Float32Array(size); this.reset(); }
    reset() { this.initialized = false; this.floor = -100; this.range = 60; }
    update(spectrum, seconds, averaging = 1.2) {
        const n = spectrum.length;
        const dt = Math.min(.25, Math.max(.001, seconds));
        const alpha = 1 - Math.exp(-dt / averaging);
        const scaleAlpha = 1 - Math.exp(-dt / 5);
        for (let i = 0; i < n; i++) {
            const value = spectrum[(i + n / 2) % n];
            this.raw[i] = Number.isFinite(value) ? value : -120;
            this.smooth[i] = this.initialized ? this.smooth[i] + alpha * (this.raw[i] - this.smooth[i]) : this.raw[i];
        }
        const sorted = Array.from(this.raw).sort((a, b) => a - b);
        const floor = sorted[Math.floor(n * .3)];
        const range = Math.max(43, sorted[Math.floor(n * .999)] - floor + 10);
        this.floor = this.initialized ? this.floor + scaleAlpha * (floor - this.floor) : floor;
        this.range = this.initialized ? this.range + scaleAlpha * (range - this.range) : range;
        this.initialized = true;
    }
}
