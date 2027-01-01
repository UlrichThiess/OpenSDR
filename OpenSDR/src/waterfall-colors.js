// Eigene Farbverlaeufe; die bisherige SDR-Skala bleibt der Standard.
const stops = {
    classic: [[0, 0, 0, 18], [.18, 0, 0, 68], [.4, 0, 40, 190], [.58, 0, 195, 255], [.72, 0, 240, 100], [.84, 255, 235, 0], [.94, 255, 100, 0], [1, 255, 20, 15]],
    gray: [[0, 0, 0, 0], [1, 255, 255, 255]],
    red: [[0, 0, 0, 0], [1, 255, 0, 0]],
    green: [[0, 0, 0, 0], [1, 0, 255, 0]],
    blue: [[0, 0, 0, 0], [.65, 0, 70, 220], [1, 160, 240, 255]],
    fire: [[0, 0, 0, 0], [.35, 155, 0, 0], [.65, 255, 80, 0], [.85, 255, 220, 0], [1, 255, 255, 255]],
    viridis: [[0, 68, 1, 84], [.25, 59, 82, 139], [.5, 33, 145, 140], [.75, 94, 201, 98], [1, 253, 231, 37]]
};
export const rainbowStops = stops.classic;
export const waterfallPaletteIds = Object.keys(stops);
export function waterfallColor(level, id = 'classic') {
    const scale = stops[Object.hasOwn(stops, id) ? id : 'classic'];
    const value = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
    const end = Math.max(1, scale.findIndex(stop => stop[0] >= value));
    const a = scale[end - 1], b = scale[end], fraction = (value - a[0]) / (b[0] - a[0]);
    return a.slice(1).map((channel, index) => Math.round(channel + fraction * (b[index + 1] - channel)));
}
const schemes = Object.fromEntries(waterfallPaletteIds.map(id => {
    const rgb = Array.from({ length: 256 }, (_, i) => waterfallColor(i / 255, id));
    return [id, { rgb, palette: rgb.map(color => `rgb(${color.join(',')})`),
        gradient: `linear-gradient(to top, ${stops[id].map(([level, r, g, b]) => `rgb(${r}, ${g}, ${b}) ${level * 100}%`).join(', ')})` }];
}));
export const waterfallScheme = id => schemes[Object.hasOwn(schemes, id) ? id : 'classic'];
export const waterfallPalette = schemes.classic.palette;
export const waterfallGradient = schemes.classic.gradient;

export function recolorWaterfall(canvas, before, after) {
    if (before === after || !canvas.width || !canvas.height) return;
    const ctx = canvas.getContext('2d'), frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const key = (r, g, b) => r * 65536 + g * 256 + b;
    const indices = new Map(before.rgb.map((color, i) => [key(...color), i]));
    for (let offset = 0; offset < frame.data.length; offset += 4) {
        const r = frame.data[offset], g = frame.data[offset + 1], b = frame.data[offset + 2], alpha = frame.data[offset + 3];
        // Transparente oder noch unbeschriebene Bereiche bleiben erhalten.
        if (!alpha || (r === 12 && g === 23 && b === 36)) continue;
        const color = key(r, g, b);
        let index = indices.get(color);
        if (index === undefined) {
            // Skalierte Historien enthalten auch interpolierte Zwischenfarben.
            let distance = Infinity;
            before.rgb.forEach(([pr, pg, pb], i) => {
                const next = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
                if (next < distance) { distance = next; index = i; }
            });
            indices.set(color, index);
        }
        frame.data.set(after.rgb[index], offset);
    }
    ctx.putImageData(frame, 0, 0);
}

export function wireWaterfallPalette(canvas, bar, control, onChange) {
    let current = waterfallScheme(control.value);
    bar.style.background = current.gradient;
    control.addEventListener('change', () => {
        const next = waterfallScheme(control.value);
        recolorWaterfall(canvas, current, next);
        current = next; bar.style.background = current.gradient;
        onChange();
    });
}
