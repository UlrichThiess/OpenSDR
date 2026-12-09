export const maxAudioFilters = 32;
export const clampFilter = (value, min, max) => Math.max(min, Math.min(max, value));
const number = (value, fallback, min, max) => Number.isFinite(value) ? clampFilter(value, min, max) : fallback;
const record = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};

export function normalizeAudioFilter(value) {
    const config = record(value), hp = record(config.highpass), lp = record(config.lowpass);
    const edge = (source, frequency) => ({ frequency: number(source.frequency, frequency, 20, 20000),
        slope: number(source.slope, 0, 0, 96),
        attenuation: number(source.attenuation, 96, 0, 96), enabled: source.enabled !== false });
    const highpass = edge(hp, 20), lowpass = edge(lp, 20000);
    highpass.frequency = Math.min(highpass.frequency, 19999);
    lowpass.frequency = Math.max(highpass.frequency + 1, lowpass.frequency);
    const used = new Set();
    const bands = (Array.isArray(config.bands) ? config.bands : []).filter(row => row && ['notch', 'peak'].includes(row.type)).slice(0, maxAudioFilters).map(row => {
        let id = Number.isSafeInteger(row.id) && row.id > 0 && row.id < 1000000 ? row.id : 1;
        while (used.has(id)) id++; used.add(id);
        return { id, type: row.type, frequency: number(row.frequency, 1000, 20, 20000),
            bandwidth: number(row.bandwidth, row.type === 'notch' ? 100 : 500, 1, 10000),
            gain: number(row.gain, 6, 0, Infinity), enabled: row.enabled !== false };
    });
    return { bypass: config.bypass !== false, gain: number(config.gain, 0, -60, 18), highpass, lowpass, bands };
}

// Die Breite ist in Hz definiert: -3 dB beim Notch, halbe Anhebung beim Peak.
export function filterBandEdges(frequency, bandwidth, rate = 48000) {
    const delta = Math.PI * bandwidth / rate;
    const center = Math.acos(clampFilter(Math.cos(2 * Math.PI * frequency / rate) * Math.cos(delta), -1, 1));
    return { min: (center - delta) * rate / (2 * Math.PI), max: (center + delta) * rate / (2 * Math.PI) };
}
export function filterBandwidthAt(frequency, edge, rate = 48000) {
    const angle = 2 * Math.PI * clampFilter(edge, 1, rate / 2 - 1) / rate;
    return clampFilter(rate / Math.PI * Math.atan(Math.abs(Math.cos(angle) - Math.cos(2 * Math.PI * frequency / rate)) / Math.sin(angle)), 1, 10000);
}

// Eigene Biquad-Implementierung nach den mathematischen RBJ-Filtergleichungen:
// https://www.w3.org/TR/audio-eq-cookbook/ ; Butterworth fuer beide Bandgrenzen.
function coefficients(type, frequency, rate, q, bandwidth, gain = 0) {
    const omega = 2 * Math.PI * Math.min(frequency, rate * .49) / rate, c = Math.cos(omega);
    const alpha = bandwidth === undefined ? Math.sin(omega) / (2 * q) : Math.tan(Math.PI * Math.min(bandwidth, rate * .45) / rate);
    let b0, b1, b2, a0 = 1 + alpha, a1 = -2 * c, a2 = 1 - alpha;
    if (type === 'highpass') { b0 = b2 = (1 + c) / 2; b1 = -(1 + c); }
    else if (type === 'lowpass') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; }
    else if (type === 'notch') { b0 = b2 = 1; b1 = -2 * c; }
    else {
        const a = 10 ** (gain / 40);
        b0 = 1 + alpha * a; b1 = -2 * c; b2 = 1 - alpha * a;
        a0 = 1 + alpha / a; a2 = 1 - alpha / a;
    }
    return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

// Butterworth-Shelf: getrennte Pol- und Nullstellenfrequenzen begrenzen die
// Sperrdaempfung, ohne phasenbedingte Ausloeschungen durch ein Dry/Wet-Gemisch.
function edgeCoefficients(type, pole, zero, q) {
    const gain = type === 'highpass' ? 1 : (pole / zero) ** 2;
    const denominator = 1 + pole / q + pole * pole;
    return [gain * (1 + zero / q + zero * zero) / denominator,
        gain * 2 * (zero * zero - 1) / denominator,
        gain * (1 - zero / q + zero * zero) / denominator,
        2 * (pole * pole - 1) / denominator, (1 - pole / q + pole * pole) / denominator];
}

// Zwischen zwei Butterworth-Ordnungen im logarithmischen Frequenzgang blenden.
// Gebrochene Potenzen der Shelves werden durch acht logarithmisch verteilte
// Pol-/Nullstellenpaare angenaehert. Alle Pole bleiben in der linken Halbebene;
// keine phasenbedingten Ausloeschungen wie beim Mischen zweier Audioausgaenge.
function edgeSections(type, edge, rate) {
    const count = edge.slope / 12, lower = Math.floor(count), fraction = count - lower;
    const levels = fraction ? [[lower, 1 - fraction], [lower + 1, fraction]] : [[lower, 1]];
    const result = [], corner = Math.tan(Math.PI * Math.min(edge.frequency, rate * .49) / rate);
    for (const [size, weight] of levels) {
        if (!size || !weight) continue;
        const pole = corner, zero = pole * 10 ** ((type === 'highpass' ? -1 : 1) * edge.attenuation / (40 * size));
        const steps = weight === 1 ? 1 : 8, span = Math.log(pole / zero) / steps;
        for (let i = 0; i < size; i++) {
            const q = 1 / (2 * Math.cos((2 * i + 1) * Math.PI / (4 * size)));
            for (let k = 0; k < steps; k++) {
                const z = zero * Math.exp((k + .5 * (1 - weight)) * span);
                const p = zero * Math.exp((k + .5 * (1 + weight)) * span);
                result.push({ key: `${type}:${size}:${i}:${steps}:${k}`, coefficients: edgeCoefficients(type, p, z, q) });
            }
        }
    }
    return result;
}

export function audioFilterSections(value, rate = 48000) {
    const config = normalizeAudioFilter(value), sections = [];
    if (config.bypass) return sections;
    for (const type of ['highpass', 'lowpass']) {
        const edge = config[type];
        if (!edge.enabled || !edge.attenuation || !edge.slope) continue;
        sections.push(...edgeSections(type, edge, rate));
    }
    for (const band of config.bands) if (band.enabled) sections.push({ key: `${band.type}:${band.id}`,
        coefficients: coefficients(band.type, band.frequency, rate, null, band.bandwidth, band.gain) });
    if (config.gain) sections.push({ key: 'output-gain', coefficients: [10 ** (config.gain / 20), 0, 0, 0, 0] });
    return sections;
}

export function filterResponseDb(sections, frequency, rate = 48000) {
    const w = 2 * Math.PI * frequency / rate, c = Math.cos(w), s = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
    let db = 0;
    for (const { coefficients: [b0, b1, b2, a1, a2] } of sections) {
        const top = (b0 + b1 * c + b2 * c2) ** 2 + (b1 * s + b2 * s2) ** 2;
        const bottom = (1 + a1 * c + a2 * c2) ** 2 + (a1 * s + a2 * s2) ** 2;
        db += 10 * Math.log10(Math.max(1e-24, top) / Math.max(1e-24, bottom));
    }
    return db;
}

function chainFrom(sections, previous = []) {
    const states = new Map(previous.map(stage => [stage.key, stage.state]));
    return sections.map(stage => ({ ...stage, state: states.get(stage.key)?.slice() ?? new Float64Array(4) }));
}
function processChain(chain, left, right, length) {
    const l = new Float64Array(length), r = new Float64Array(length);
    for (let i = 0; i < length; i++) {
        l[i] = Number.isFinite(left[i]) ? left[i] : 0;
        r[i] = Number.isFinite(right[i]) ? right[i] : 0;
    }
    for (const { coefficients: [b0, b1, b2, a1, a2], state } of chain) {
        let l1 = state[0], l2 = state[1], r1 = state[2], r2 = state[3];
        // Koeffizienten pro Block laden statt bei jedem einzelnen Sample.
        for (let i = 0; i < length; i++) {
            const il = l[i], ir = r[i], ol = b0 * il + l1, or = b0 * ir + r1;
            l1 = b1 * il - a1 * ol + l2; l2 = b2 * il - a2 * ol;
            r1 = b1 * ir - a1 * or + r2; r2 = b2 * ir - a2 * or;
            l[i] = ol; r[i] = or;
        }
        state[0] = l1; state[1] = l2; state[2] = r1; state[3] = r2;
    }
    return [l, r];
}

export class AudioFilterProcessor {
    constructor(rate = 48000, config) {
        this.rate = rate; this.config = normalizeAudioFilter(config); this.signature = JSON.stringify(this.config);
        this.fadeSamples = Math.round(rate * .015); this.reset();
    }
    set(value) {
        const config = normalizeAudioFilter(value), signature = JSON.stringify(config);
        if (signature === this.signature) return;
        this.config = config; this.signature = signature;
        this.previous = this.chain;
        this.chain = chainFrom(audioFilterSections(config, this.rate), this.chain);
        this.fade = this.fadeSamples;
    }
    reset() { this.chain = chainFrom(audioFilterSections(this.config, this.rate)); this.previous = null; this.fade = 0; }
    process(left, right = left) {
        if (!this.chain.length && !this.fade) return [left, right];
        const length = Math.min(left.length, right.length), l = new Float32Array(length), r = new Float32Array(length);
        const [wetL, wetR] = processChain(this.chain, left, right, length);
        const previous = this.fade ? processChain(this.previous, left, right, Math.min(length, this.fade)) : null;
        for (let i = 0; i < length; i++) {
            if (this.fade) {
                const blend = 1 - this.fade / this.fadeSamples;
                l[i] = previous[0][i] * (1 - blend) + wetL[i] * blend;
                r[i] = previous[1][i] * (1 - blend) + wetR[i] * blend;
                if (!--this.fade) this.previous = null;
            } else { l[i] = wetL[i]; r[i] = wetR[i]; }
        }
        return [l, r];
    }
}
