import { tones, rate, symbol, mask, size } from './symbols.js';

// FT4-GFSK mit BT=1. Korrektur des Phasenverlaufs an den Symbolgrenzen.
const tau = 2 * Math.PI;
const ramp = Float64Array.from({ length: symbol + 1 }, (_, i) => {
    let sum = 0;
    const a = Math.PI * Math.sqrt(2 / Math.log(2));
    for (let j = 0; j < 320; j++) {
        const d = (j + 0.5) / 320;
        sum += (d * Math.exp(-((a * (d + i / symbol)) ** 2)) * a) / (320 * Math.sqrt(Math.PI));
    }
    return sum;
});
const re = new Float64Array(size),
    im = new Float64Array(size);
const cr = new Float64Array(size + 1),
    ci = new Float64Array(size + 1);
function mix(row, offset) {
    for (let k = 0; k < row.length; k++) {
        const tone = row[k],
            up = tone - (row[k - 1] ?? tone),
            down = (row[k + 1] ?? tone) - tone;
        for (let i = 0; i < symbol; i++) {
            const n = k * symbol + i;
            const phase = tau * ((offset * n) / rate + (tone * i) / symbol + up * ramp[i] + down * ramp[symbol - i]);
            re[n] = Math.cos(phase);
            im[n] = Math.sin(phase);
        }
    }
}

// Den Zeitversatz und den Phasenfehler zwischen Symbolen messen.
function fit(ch, start) {
    let best = -1,
        time = start,
        offset = 0;
    for (let dt = -3; dt <= 3; dt++) {
        let x = 0,
            y = 0,
            a = 0,
            b = 0,
            u = 0,
            v = 0;
        for (let i = 0; i < size; i++) {
            const k = (start + dt + i) & mask;
            x += ch.r[k] * re[i] + ch.j[k] * im[i];
            y += ch.j[k] * re[i] - ch.r[k] * im[i];
            if ((i + 1) % symbol) continue;
            u += x * a + y * b;
            v += y * a - x * b;
            a = x;
            b = y;
            x = y = 0;
        }
        const score = Math.hypot(u, v);
        if (score > best) {
            time = start + dt;
            best = score;
            offset = (Math.atan2(v, u) * rate) / (tau * symbol);
        }
    }
    return { time, offset };
}
export function subtract(ch, start, hz, word) {
    const row = tones(word);
    mix(row, hz - ch.center);
    const { time, offset } = fit(ch, start);
    if (Math.abs(offset) < 7) hz += offset;
    mix(row, hz - ch.center);
    for (let i = 0; i < size; i++) {
        const k = (time + i) & mask;
        cr[i + 1] = cr[i] + ch.r[k] * re[i] + ch.j[k] * im[i];
        ci[i + 1] = ci[i] + ch.j[k] * re[i] - ch.r[k] * im[i];
    }
    // Komplexe Amplitude ueber drei Symbole mitteln. Nur den internen
    // Ringspeicher veraendern, um ueberlagerte Stationen freizulegen.
    for (let i = 0; i < size; i++) {
        const l = Math.max(0, i - 36),
            h = Math.min(size, i + 37);
        const a = (cr[h] - cr[l]) / (h - l),
            b = (ci[h] - ci[l]) / (h - l);
        const k = (time + i) & mask;
        ch.r[k] -= a * re[i] - b * im[i];
        ch.j[k] -= a * im[i] + b * re[i];
    }
    ch.dirty = true;
    return { start: time, hz };
}
