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

// Die Farbe folgt der Pegelhoehe: unten schwach, oben stark wie im Wasserfall.
export function spectrumStroke(ctx, height, palette, bounds, colorBounds = bounds, contrast = 100, steps = 256, brighten = true) {
    const scheme = waterfallScheme(palette);
    if (monochrome.has(palette)) return scheme.palette[255];
    const colors = palette === 'classic' && brighten ? brightRainbow : scheme.palette;
    const gradient = ctx.createLinearGradient(0, height, 0, 0);
    for (let i = 0; i < steps; i++) {
        const position = i / (steps - 1), db = bounds.min + position * (bounds.max - bounds.min);
        gradient.addColorStop(position, colors[Math.round(levelFraction(db, colorBounds, contrast) * 255)]);
    }
    return gradient;
}

export function paintSpectrumTrace(ctx, { width, height, levelAt, bounds, palette, colorBounds = bounds, contrast, lineWidth = .75 }) {
    const stroke = spectrumStroke(ctx, height, palette, bounds, colorBounds, contrast);
    ctx.beginPath();
    for (let x = 0; x < Math.ceil(width); x++) {
        const y = (1 - levelFraction(levelAt(x), bounds)) * height;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke();
    // Nur die offene Signallinie zeichnen; der Flaechenrand bekommt keinen Rahmen.
    ctx.lineTo(width, height); ctx.lineTo(0, height); ctx.closePath();
    const alpha = ctx.globalAlpha ?? 1;
    ctx.globalAlpha = alpha * .14; ctx.fillStyle = stroke; ctx.fill(); ctx.globalAlpha = alpha;
}
