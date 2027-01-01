import { waterfallScheme } from './waterfall-colors.js';
import { levelFraction } from './level-scale.js';

export const spectrumSizes = ['1024', '2048', '4096', '8192', '16384'];
const monochrome = new Set(['gray', 'red', 'green', 'blue']);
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
const surfaceColors = surfaceRainbow.map(rgb => `rgb(${rgb.join(',')})`);
const contourRainbow = surfaceRainbow.map((rgb, index) => {
    const light = .24 * Math.max(0, 1 - index / 255 / .72);
    return rgb.map(value => Math.round(value + (255 - value) * light));
});
const contourColors = contourRainbow.map(rgb => `rgb(${rgb.join(',')})`);

export function spectrum3DPalette(palette, contour = false) {
    const scheme = waterfallScheme(palette);
    if (monochrome.has(palette)) return new Array(256).fill(scheme.rgb[255]);
    return palette === 'classic' ? contour ? contourRainbow : surfaceRainbow : scheme.rgb;
}

function spectrumGradient(ctx, height, bounds, colorBounds, contrast, steps, colors) {
    const gradient = ctx.createLinearGradient(0, height, 0, 0);
    for (let i = 0; i < steps; i++) {
        const position = i / (steps - 1), db = bounds.min + position * (bounds.max - bounds.min);
        gradient.addColorStop(position, colors[Math.round(levelFraction(db, colorBounds, contrast) * 255)]);
    }
    return gradient;
}

export function spectrum3DStroke(ctx, height, palette, bounds, colorBounds = bounds, contrast = 100, contour = false) {
    if (palette === 'classic' && Number.isFinite(colorBounds.noiseFloor)) {
        return signalRainbow(ctx, height, bounds, colorBounds.noiseFloor, colorBounds.max, !contour);
    }
    const scheme = waterfallScheme(palette);
    if (monochrome.has(palette)) return scheme.palette[255];
    const colors = palette === 'classic' ? contour ? contourColors : surfaceColors : scheme.palette;
    return spectrumGradient(ctx, height, bounds, colorBounds, contrast, 32, colors);
}

// Die Farbe folgt der Pegelhoehe: unten schwach, oben stark wie im Wasserfall.
export function spectrumStroke(ctx, height, palette, bounds, colorBounds = bounds, contrast = 100, steps = 256, brighten = true) {
    const scheme = waterfallScheme(palette);
    if (monochrome.has(palette)) return scheme.palette[255];
    const colors = palette === 'classic' && brighten ? brightRainbow : scheme.palette;
    return spectrumGradient(ctx, height, bounds, colorBounds, contrast, steps, colors);
}

// Dieselben Farbstufen fuer die 2D-Linie und die 3D-Konturen. Nur die
// deckenden 3D-Flaechen unten schattieren, damit die Profile erkennbar bleiben.
const weakSignal = ['#465cc9', '#4679ff', '#26c4ff', '#16f4fa', '#0bed89'];
const strongSignal = [214, 240, 255].map(i => waterfallScheme('classic').rgb[i]);
const signalColors = [
    ...weakSignal.map(hex => hex.slice(1).match(/../g).map(value => parseInt(value, 16))),
    ...strongSignal
];
const shading = [.4, .55, .72, .84, .92, 1, 1, 1];
const signalSurface = signalColors.map((rgb, i) => rgb.map(value => Math.round(value * shading[i])));
const cssColor = rgb => `rgb(${rgb.join(',')})`;
const signalCss = [...weakSignal, ...strongSignal.map(cssColor)];
const surfaceCss = signalSurface.map(cssColor);

// Schwache Spitzen auch bei grosser Pegelspanne aufspreizen. Bei hohem
// Kontrast bleiben die ersten Farbstufen unterhalb des gelben Bereichs.
function signalPositions(floor, top) {
    const db = 1 / Math.max(24, top - floor);
    return [0, 2 * db, 5 * db, 8 * db, 13 * db, .83, .94, 1];
}

function signalRainbow(ctx, height, bounds, floor, top, surface = false) {
    const scale = height / (bounds.max - bounds.min);
    const gradient = ctx.createLinearGradient(0, (bounds.max - floor) * scale, 0, (bounds.max - top) * scale);
    const colors = surface ? surfaceCss : signalCss;
    signalPositions(floor, top).forEach((position, i) => gradient.addColorStop(position, colors[i]));
    return gradient;
}

// Nur den Farbverlauf vom Rauschboden bis Rot abtasten. So bleibt die
// Farbaufloesung auch bei einer weit aufgezogenen Pegelachse erhalten.
export function signalRainbowTexture({ noiseFloor, max }) {
    const positions = signalPositions(noiseFloor, max);
    const width = 512, pixels = new Uint8Array(width * 2 * 3);
    for (let x = 0, stop = 1; x < width; x++) {
        const position = x / (width - 1);
        while (position > positions[stop]) stop++;
        const fraction = (position - positions[stop - 1]) / (positions[stop] - positions[stop - 1]);
        for (let row = 0; row < 2; row++) {
            const colors = row ? signalColors : signalSurface;
            const a = colors[stop - 1], b = colors[stop];
            for (let c = 0; c < 3; c++) pixels[(row * width + x) * 3 + c] = Math.round(a[c] + fraction * (b[c] - a[c]));
        }
    }
    return pixels;
}

export function paintSpectrumTrace(ctx, { width, height, levelAt, bounds, palette, colorBounds = bounds, noiseFloor, contrast, lineWidth = .75 }) {
    const radioRainbow = palette === 'classic' && Number.isFinite(noiseFloor);
    const stroke = radioRainbow ? signalRainbow(ctx, height, bounds, noiseFloor, colorBounds.max)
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
    ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke();
    // Nur die offene Signallinie zeichnen; der Flaechenrand bekommt keinen Rahmen.
    ctx.lineTo(right, height); ctx.lineTo(left, height); ctx.closePath();
    const alpha = ctx.globalAlpha ?? 1;
    ctx.globalAlpha = alpha * (radioRainbow ? .22 : .14); ctx.fillStyle = stroke; ctx.fill(); ctx.globalAlpha = alpha;
}
