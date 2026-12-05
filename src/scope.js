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
