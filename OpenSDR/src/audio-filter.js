export const maxAudioFilters = 32;
export const minAudioFilterGain = -96;
export const maxAudioFilterGain = 18;
export const maxEdgeSlope = 768;
export const verticalSlope = 'vertical';
export const clampFilter = (value, min, max) => Math.max(min, Math.min(max, value));
const number = (value, fallback, min, max) => Number.isFinite(value) ? clampFilter(value, min, max) : fallback;
const record = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};

export function normalizeAudioFilter(value) {
    const config = record(value), hp = record(config.highpass), lp = record(config.lowpass);
    const storedGain = number(config.gain, 0, -Infinity, Infinity), gain = clampFilter(storedGain, minAudioFilterGain, maxAudioFilterGain);
    const edge = (source, frequency) => ({ frequency: number(source.frequency, frequency, 20, 20000),
        slope: source.slope === verticalSlope ? verticalSlope : number(source.slope, 0, 0, maxEdgeSlope),
        // Vorzeichenbehaftet: positive Werte senken ab, negative heben an.
        // Die bisherigen Schluessel erhalten alte Favoriten und Sicherungen.
        attenuation: number(source.attenuation, 96, -114, 114), enabled: source.enabled !== false });
    const highpass = edge(hp, 20), lowpass = edge(lp, 20000);
    for (const shelf of [highpass, lowpass]) if (shelf.slope) {
        shelf.attenuation = clampFilter(shelf.attenuation + gain - storedGain, gain - maxAudioFilterGain, 114);
    }
    highpass.frequency = Math.min(highpass.frequency, 19999);
    lowpass.frequency = Math.max(highpass.frequency + 1, lowpass.frequency);
    const used = new Set();
    const bands = (Array.isArray(config.bands) ? config.bands : []).filter(row => row && ['filter', 'notch', 'peak'].includes(row.type)).slice(0, maxAudioFilters).map(row => {
        let id = Number.isSafeInteger(row.id) && row.id > 0 && row.id < 1000000 ? row.id : 1;
        while (used.has(id)) id++; used.add(id);
        const slope = number(row.slope, 6, 0, 96), legacyNotch = row.type === 'notch';
        let bandwidth = number(row.bandwidth, legacyNotch ? 100 : 500, .001, 10000);
        if (legacyNotch) {
            // Alte Notches verwendeten die -3-dB-Breite. Neue Filter verwenden
            // die halbe Anhebung/Daempfung; die Sperrbreite beim Import erhalten.
            const order = Math.max(1, slope / 6), gain = 10 ** (-96 / 20);
            const scale = (1 / gain - 2 * gain) ** (-1 / (2 * order));
            bandwidth = 48000 / Math.PI * Math.atan(Math.tan(Math.PI * bandwidth / 48000) * scale);
        }
        return { id, type: 'filter', frequency: number(row.frequency, 1000, 20, 20000),
            bandwidth: Math.max(.001, bandwidth), slope,
            gain: legacyNotch ? -96 : number(row.gain, 6, -Infinity, Infinity), enabled: row.enabled !== false };
    });
    // Beim Laden alter Werte absolute Filterpegel erhalten, maximal +18 dB.
    for (const band of bands) band.gain = Math.min(maxAudioFilterGain - gain, band.gain + (storedGain - gain));
    return { bypass: config.bypass !== false, gain, highpass, lowpass, bands };
}

// Die Breite ist in Hz bei halber Anhebung bzw. Daempfung definiert.
export function filterBandEdges(frequency, bandwidth, rate = 48000) {
    const delta = Math.PI * bandwidth / rate;
    const center = Math.acos(clampFilter(Math.cos(2 * Math.PI * frequency / rate) * Math.cos(delta), -1, 1));
    return { min: (center - delta) * rate / (2 * Math.PI), max: (center + delta) * rate / (2 * Math.PI) };
}
export function filterBandwidthAt(frequency, edge, rate = 48000) {
    const angle = 2 * Math.PI * clampFilter(edge, 1, rate / 2 - 1) / rate;
    return clampFilter(rate / Math.PI * Math.atan(Math.abs(Math.cos(angle) - Math.cos(2 * Math.PI * frequency / rate)) / Math.sin(angle)), .001, 10000);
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
// Gebrochene Potenzen der Shelves werden durch bis zu acht logarithmisch
// verteilte Pol-/Nullstellenpaare angenaehert. Alle Pole bleiben in der linken Halbebene;
// keine phasenbedingten Ausloeschungen wie beim Mischen zweier Audioausgaenge.
function edgeSections(type, edge, rate) {
    const count = (edge.slope === verticalSlope ? maxEdgeSlope : edge.slope) / 12, lower = Math.floor(count), fraction = count - lower;
    const levels = fraction ? [[lower, 1 - fraction], [lower + 1, fraction]] : [[lower, 1]];
    const result = [], corner = Math.tan(Math.PI * Math.min(edge.frequency, rate * .49) / rate);
    for (const [size, weight] of levels) {
        if (!size || !weight) continue;
        const pole = corner, zero = pole * 10 ** ((type === 'highpass' ? -1 : 1) * Math.abs(edge.attenuation) / (40 * size));
        const logSpan = Math.log(pole / zero);
        for (let i = 0; i < size; i++) {
            const q = 1 / (2 * Math.cos((2 * i + 1) * Math.PI / (4 * size)));
            let steps = weight === 1 ? 1 : 8;
            // Kleine Ordnungen behalten die Referenzteilung. Bei grossen
            // Ordnungen brauchen Pole mit kleinem Q weniger Teilstufen.
            if (weight !== 1 && count > 8) {
                const resolution = 40 * q * Math.abs(logSpan) * Math.sqrt(weight * (1 - weight));
                steps = clampFilter(Math.ceil(resolution), 1, 8);
            }
            const span = logSpan / steps;
            for (let k = 0; k < steps; k++) {
                const z = zero * Math.exp((k + .5 * (1 - weight)) * span);
                const p = zero * Math.exp((k + .5 * (1 + weight)) * span);
                const cut = edgeCoefficients(type, p, z, q);
                // Invertieren spiegelt die Absenkung ohne die Grenzfrequenz zu verschieben.
                const [b0, b1, b2, a1, a2] = cut;
                const coefficients = edge.attenuation < 0 ? [1 / b0, a1 / b0, a2 / b0, b1 / b0, b2 / b0] : cut;
                result.push({ key: `${type}:${size}:${i}:${steps}:${k}`, coefficients });
            }
        }
    }
    return result;
}

// Analoge Bandtransformation s -> (s*s + Mitte* Mitte) / (Breite*s).
// Ein reeller Prototyppol ergibt einen Biquad, ein konjugiertes Paar zwei.
function bandRoots(real, imaginary, width, centerSquared) {
    const r = width * real, i = width * imaginary;
    const dr = r * r - i * i - 4 * centerSquared, di = 2 * r * i, magnitude = Math.hypot(dr, di);
    const sr = Math.sqrt(Math.max(0, (magnitude + dr) / 2));
    const si = (di < 0 ? -1 : 1) * Math.sqrt(Math.max(0, (magnitude - dr) / 2));
    const plus = [(r + sr) / 2, (i + si) / 2], minus = [(r - sr) / 2, (i - si) / 2];
    const first = Math.hypot(...plus) >= Math.hypot(...minus) ? plus : minus;
    // Zweite Wurzel ueber das Produkt berechnen, um Ausloeschung zu vermeiden.
    const factor = centerSquared / (first[0] ** 2 + first[1] ** 2);
    return [first, [first[0] * factor, -first[1] * factor]];
}
function bandCoefficients(zDamping, zSquared, pDamping, pSquared) {
    const denominator = 1 + pDamping + pSquared;
    return [(1 + zDamping + zSquared) / denominator, 2 * (zSquared - 1) / denominator,
        (1 - zDamping + zSquared) / denominator, 2 * (pSquared - 1) / denominator,
        (1 - pDamping + pSquared) / denominator];
}
function bandSections(band, rate) {
    if (!band.slope || !band.gain) return [];
    // Bisheriger Klang und Koeffizienten bleiben fuer die Standardflanke erhalten.
    if (band.slope === 6) return [{ key: `${band.type}:${band.id}`,
        coefficients: coefficients(band.type, band.frequency, rate, null, band.bandwidth, band.gain) }];
    const order = band.slope / 6, lower = Math.floor(order), fraction = order - lower;
    const levels = fraction ? [[lower, 1 - fraction], [lower + 1, fraction]] : [[lower, 1]];
    const center = Math.tan(Math.PI * Math.min(band.frequency, rate * .49) / rate), centerSquared = center * center;
    const width = (1 + centerSquared) * Math.tan(Math.PI * Math.min(band.bandwidth, rate * .45) / rate);
    const result = [];
    for (const [size, weight] of levels) {
        if (!size || !weight) continue;
        const pole = 10 ** (-band.gain / (40 * size)), zero = 1 / pole;
        const steps = weight === 1 ? 1 : 16, span = steps === 1 ? 0 : Math.log(pole / zero) / steps;
        for (let i = 0; i < Math.ceil(size / 2); i++) {
            const angle = (2 * i + 1) * Math.PI / (2 * size), real = -Math.sin(angle), imaginary = Math.cos(angle);
            for (let k = 0; k < steps; k++) {
                const z = steps === 1 ? zero : zero * Math.exp((k + .5 * (1 - weight)) * span);
                const p = steps === 1 ? pole : zero * Math.exp((k + .5 * (1 + weight)) * span);
                const key = `${band.type}:${band.id}:${size}:${i}:${steps}:${k}`;
                if (Math.abs(imaginary) < 1e-12) {
                    result.push({ key, coefficients: bandCoefficients(width * z, centerSquared, width * p, centerSquared) });
                } else {
                    const zeros = bandRoots(real * z, imaginary * z, width, centerSquared);
                    const poles = bandRoots(real * p, imaginary * p, width, centerSquared);
                    for (let j = 0; j < 2; j++) result.push({ key: `${key}:${j}`, coefficients: bandCoefficients(
                        -2 * zeros[j][0], zeros[j][0] ** 2 + zeros[j][1] ** 2,
                        -2 * poles[j][0], poles[j][0] ** 2 + poles[j][1] ** 2) });
                }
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
    for (const band of config.bands) if (band.enabled) sections.push(...bandSections(band, rate));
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

const sameStage = (stage, other) => stage.key === other?.key && stage.coefficients.every((value, i) => value === other.coefficients[i]);
function chainFrom(sections, previous = []) {
    let unchanged = true;
    return sections.map((stage, index) => {
        // Nach einer Aenderung stimmen auch die Eingangssignale nachfolgender Stufen nicht mehr.
        unchanged &&= sameStage(stage, previous[index]);
        return { ...stage, state: unchanged ? previous[index].state.slice() : new Float64Array(4) };
    });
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
        this.historyLeft = new Float32Array(Math.max(1, Math.round(rate * .25)));
        this.historyRight = new Float32Array(this.historyLeft.length);
        this.fadeSamples = Math.round(rate * .015); this.reset();
    }
    set(value) {
        const config = normalizeAudioFilter(value), signature = JSON.stringify(config);
        if (signature === this.signature) return;
        this.config = config; this.signature = signature;
        // Mausbewegungen zusammenfassen und eine laufende Ueberblendung erst beenden.
        this.pending = true;
    }
    applyPending() {
        this.pending = false;
        const sections = audioFilterSections(this.config, this.rate);
        const changed = sections.findIndex((stage, index) => !sameStage(stage, this.chain[index]));
        if (changed < 0 && sections.length === this.chain.length) return;
        this.previous = this.chain;
        const warm = changed >= 0 && sections.slice(changed).some(stage => stage.coefficients.slice(1).some(value => value !== 0));
        this.chain = chainFrom(sections, warm ? [] : this.chain);
        if (warm && this.historyCount) {
            // Neue Koeffizienten mit den letzten Eingangssamples einschwingen lassen.
            // Alte DF2-Zustaende gehoeren zu den alten Koeffizienten und koennen stark aufschwingen.
            const start = (this.historyWrite - this.historyCount + this.historyLeft.length) % this.historyLeft.length;
            const first = Math.min(this.historyCount, this.historyLeft.length - start);
            processChain(this.chain, this.historyLeft.subarray(start, start + first), this.historyRight.subarray(start, start + first), first);
            const rest = this.historyCount - first;
            if (rest) processChain(this.chain, this.historyLeft, this.historyRight, rest);
        }
        this.fade = this.fadeSamples;
    }
    reset() {
        this.chain = chainFrom(audioFilterSections(this.config, this.rate)); this.previous = null; this.fade = 0; this.pending = false;
        this.historyWrite = 0; this.historyCount = 0;
    }
    remember(left, right, length) {
        const size = this.historyLeft.length;
        // Bei grossen Bloecken werden nur die letzten 250 ms benoetigt.
        for (let i = Math.max(0, length - size); i < length; i++) {
            this.historyLeft[this.historyWrite] = Number.isFinite(left[i]) ? left[i] : 0;
            this.historyRight[this.historyWrite] = Number.isFinite(right[i]) ? right[i] : 0;
            this.historyWrite = (this.historyWrite + 1) % size;
        }
        this.historyCount = Math.min(size, this.historyCount + length);
    }
    process(left, right = left) {
        const length = Math.min(left.length, right.length);
        if (!length) return [left, right];
        if (this.pending && !this.fade) this.applyPending();
        this.remember(left, right, length);
        if (!this.chain.length && !this.fade) return [left, right];
        const l = new Float32Array(length), r = new Float32Array(length);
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
