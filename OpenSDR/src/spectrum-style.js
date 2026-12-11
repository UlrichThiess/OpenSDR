import { waterfallScheme } from './waterfall-colors.js';
import { levelFraction } from './level-scale.js';

export const spectrumSizes = ['1024', '2048', '4096', '8192', '16384'];
const monochrome = new Set(['gray', 'red', 'green', 'blue']);
// Dunkles Blau ist fuer Wasserfallflaechen geeignet, fuer eine duenne Linie zu dunkel.
// Nur im Spektrum die Regenbogenfarben aufhellen; Farbton und Pegelzuordnung bleiben.
const brightRainbow = waterfallScheme('classic').rgb.map(rgb => {
    const gain = 255 / Math.max(1, ...rgb);
    return `rgb(${rgb.map(value => Math.round(value * gain * .65 + 255 * .35)).join(',')})`;
});

// Mehrfarbige Linien verwenden dieselbe Pegelzuordnung wie der Wasserfall.
export function spectrumStroke(ctx, height, palette, bounds, colorBounds = bounds, contrast = 100) {
    const scheme = waterfallScheme(palette);
    if (monochrome.has(palette)) return scheme.palette[255];
    const colors = palette === 'classic' ? brightRainbow : scheme.palette;
    const gradient = ctx.createLinearGradient(0, height, 0, 0);
    for (let i = 0; i < 256; i++) {
        const db = bounds.min + i / 255 * (bounds.max - bounds.min);
        gradient.addColorStop(i / 255, colors[Math.round(levelFraction(db, colorBounds, contrast) * 255)]);
    }
    return gradient;
}

export function paintSpectrumTrace(ctx, { width, height, levelAt, bounds, palette, colorBounds, contrast, lineWidth = .75 }) {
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
