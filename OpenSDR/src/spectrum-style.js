import { rfColorIndex } from './rf-waterfall.js';
import { waterfallScheme, rainbowStops } from './waterfall-colors.js';
import { levelFraction } from './level-scale.js';

export const spectrumSizes = ['1024', '2048', '4096', '8192', '16384'];
// Dunkle Blautoene aufhellen, kraeftige Farben des Wasserfalls unveraendert lassen.
const brightRainbow = waterfallScheme('classic').rgb.map((rgb, index) => {
    const lift = Math.max(0, Math.min(1, (.58 - index / 255) / .18));
    const gain = 1 + (255 / Math.max(1, ...rgb) - 1) * lift, white = .35 * lift;
    return `rgb(${rgb.map(value => Math.round(value * gain * (1 - white) + 255 * white)).join(',')})`;
});

// In 3D bleiben tiefe Pegel blau und starke Signalspitzen kraeftig gefaerbt.
// Keine weisse Aufhellung ganzer Flaechen und keine Abdunklung der Signalspitzen.
const surfaceRainbow = waterfallScheme('classic').rgb.map((rgb, index) => {
    const level = index / 255, blueLift = 72 * Math.max(0, 1 - level / .58);
    return [rgb[0], rgb[1], Math.min(255, Math.round(rgb[2] + blueLift))];
});
const contourRainbow = surfaceRainbow.map((rgb, index) => {
    const light = .24 * Math.max(0, 1 - index / 255 / .72);
    return rgb.map(value => Math.round(value + (255 - value) * light));
});
// Gleiche Abstufungen fuer Canvas und WebGL. Die Kontur bleibt auch an
// der hellsten Stelle deutlich von der naechsten Flaeche getrennt.
const colorTable = rgb => ({ rgb, palette: rgb.map(color => `rgb(${color.join(',')})`) });
const rainbow3D = { surface: colorTable(surfaceRainbow), contour: colorTable(contourRainbow) };
const mono3D = new Map();
for (const id of ['gray', 'red', 'green', 'blue']) {
    const peak = waterfallScheme(id).rgb[255];
    const shades = (low, high) => colorTable(Array.from({ length: 32 }, (_, i) => {
        const light = low + (high - low) * i / 31;
        return [9, 18, 29].map((base, channel) => Math.round(base + (peak[channel] - base) * light));
    }));
    // Rot wirkt bei gleichem Kanalwert dunkler als Weiss oder Gruen.
    mono3D.set(id, { surface: shades(.035, .73), contour: shades(id === 'red' ? .56 : .34, 1) });
}

// Einfarbige Profile nutzen die sichtbare Pegelachse. So bleibt ihre
// Schattierung auch bei sehr engem Wasserfall-Kontrast erhalten.
export function spectrum3DScale(palette, bounds, colorBounds, contrast, contour) {
    const layer = contour ? 'contour' : 'surface';
    const mono = mono3D.get(palette);
    if (mono) return { colors: mono[layer], range: bounds, contrast: 100 };
    const colors = palette === 'classic' ? rainbow3D[layer] : waterfallScheme(palette);
    return { colors, range: colorBounds, contrast };
}

function spectrumGradient(ctx, height, bounds, colorBounds, contrast, steps, colors) {
    const gradient = ctx.createLinearGradient(0, height, 0, 0);
    for (let i = 0; i < steps; i++) {
        const position = i / (steps - 1), db = bounds.min + position * (bounds.max - bounds.min);
        gradient.addColorStop(position, colors[Math.round(levelFraction(db, colorBounds, contrast) * (colors.length - 1))]);
    }
    return gradient;
}

export function spectrum3DStroke(ctx, height, palette, bounds, colorBounds = bounds, contrast = 100, contour = false) {
    const scale = spectrum3DScale(palette, bounds, colorBounds, contrast, contour);
    return spectrumGradient(ctx, height, bounds, scale.range, scale.contrast, 32, scale.colors.palette);
}

// Die Farbe folgt der Pegelhoehe: unten schwach, oben stark wie im Wasserfall.
export function spectrumStroke(ctx, height, palette, bounds, colorBounds = bounds, contrast = 100, steps = 256, brighten = true) {
    const scheme = waterfallScheme(palette);
    if (mono3D.has(palette)) return scheme.palette[255];
    const colors = palette === 'classic' && brighten ? brightRainbow : scheme.palette;
    return spectrumGradient(ctx, height, bounds, colorBounds, contrast, steps, colors);
}

// Die 3D-Kontur nur in den dunkelsten Blautoenen etwas anheben.
// Ab Hellblau die Wasserfallfarben einschliesslich der Rotgrenze exakt beibehalten.
const ink = waterfallScheme('classic').rgb.map(([r, g, b], i) => {
    const lift = Math.max(0, Math.min(1, (.58 - i / 255) / .2));
    return [r + Math.round(32 * lift), g + Math.round(44 * lift), Math.min(255, b + Math.round(68 * lift))];
});
const inkCss = colorTable(ink).palette;
// Die einzelne 2D-Linie braucht mehr Kontrast als die gestaffelten 3D-Konturen.
// Vom Rauschboden bis zum Hellblau weich in die Wasserfallskala uebergehen.
const trace2D = waterfallScheme('classic').palette.map((color, i) => {
    const t = i / (255 * .58);
    if (t >= 1) return color;
    return `rgb(${Math.round(72 * (1 - t))},${Math.round(108 + 87 * t)},${Math.round(218 + 37 * t)})`;
});

// Dieselben vier Bytes fuer die WebGL-Kontur wie fuer die Canvas-Linie.
export const signalInk = new Uint32Array(Uint8Array.from(ink.flatMap(rgb => [...rgb, 255])).buffer);

export function signalContour(ctx, left, width, count, levelAt, { min, max }, colors = inkCss) {
    const gradient = ctx.createLinearGradient(left, 0, left + width, 0);
    const span = Math.max(1, count - 1);
    for (let x = 0; x < count; x++) {
        const index = rfColorIndex(levelAt(x), min, max - min);
        gradient.addColorStop(x / span, colors[index ?? 0]);
    }
    return gradient;
}

// Die Flaeche bleibt ein ruhiger vertikaler Verlauf unter der geglaetteten Linie.
const fillStops = rainbowStops.map(([at, r, g, b]) => [at, `rgb(${r},${g},${b})`]);
const fill2D = [[0, 'rgb(24,60,150)'], [.18, 'rgb(20,73,175)'], [.4, 'rgb(8,104,225)'],
    ...fillStops.filter(([at]) => at >= .58)];
export function signalFill(ctx, height, bounds, { min, max }, stops = fillStops) {
    const scale = height / (bounds.max - bounds.min);
    const gradient = ctx.createLinearGradient(0, (bounds.max - min) * scale, 0, (bounds.max - max) * scale);
    for (const [at, color] of stops) gradient.addColorStop(at, color);
    return gradient;
}

export function paintSpectrumGrid(ctx, width, height, ticks) {
    ctx.fillStyle = '#0c1724';
    ctx.fillRect(0, 0, width, height);
    ctx.lineWidth = 1;
    for (const tick of ticks) {
        if (tick.position <= 0 || tick.position >= 1) continue;
        ctx.strokeStyle = tick.major ? '#2b4254' : '#182b3c';
        const x = tick.position * width;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    ctx.strokeStyle = '#24384a';
    for (let n = 1; n < 4; n++) { const y = n * height / 4; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
}

export function paintSpectrumTrace(ctx, { width, height, levelAt, bounds, palette, colorBounds = bounds, colorAt, contrast, ratio = 1 }) {
    const rainbow = palette === 'classic' && !!colorAt;
    // Farbwerte in die Pixelmitte legen, damit auch ein einzelner Traeger Rot erreicht.
    const stroke = rainbow ? signalContour(ctx, .5, Math.max(1, width - 1), Math.ceil(width), colorAt, colorBounds, trace2D)
        : spectrumStroke(ctx, height, palette, bounds, colorBounds, contrast);
    ctx.beginPath();
    let left = -1, right = 0;
    for (let x = 0; x < Math.ceil(width); x++) {
        const level = levelAt(x);
        if (level === null) continue;
        const y = (1 - levelFraction(level, bounds)) * height;
        if (left < 0) { left = x; ctx.moveTo(x, y); } else ctx.lineTo(x, y);
        right = x + 1;
    }
    if (left < 0) return;
    ctx.strokeStyle = stroke; ctx.lineWidth = (rainbow ? 1 : .75) * ratio; ctx.stroke();
    // Nur die offene Signallinie zeichnen; der Flaechenrand bekommt keinen Rahmen.
    ctx.lineTo(right, height); ctx.lineTo(left, height); ctx.closePath();
    const alpha = ctx.globalAlpha ?? 1;
    ctx.globalAlpha = alpha * (rainbow ? .34 : .14);
    ctx.fillStyle = rainbow ? signalFill(ctx, height, bounds, colorBounds, fill2D) : stroke;
    ctx.fill(); ctx.globalAlpha = alpha;
}
