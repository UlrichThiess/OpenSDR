import { initStackLayout } from './stack-layout.js';

export function audioFilterRows(height, preferred = 120) {
    // 100 Pixel Zeichenflaeche wie Spektrum/Wasserfall, dazu 20 Pixel Frequenzachse.
    const available = Math.max(0, height - 9), scale = Math.min(1, available / 354);
    const min = 120 * scale, max = Math.max(min, Math.min(2000, available - 234 * scale));
    const filter = Math.max(min, Math.min(max, Number.isFinite(preferred) ? preferred : 120));
    return { plots: available - filter, filter, min, max };
}

export function initAudioFilterSplit(onChange) {
    const get = id => document.getElementById(id);
    const area = get('audio-stack'), views = get('audio-views'), plots = get('audio-plots');
    const split = get('audio-split'), filter = get('audio-filter-height'), meter = get('audio-meter-height');
    return initStackLayout({
        area, splitters: [get('audio-meter-splitter'), get('audio-splitter'), get('audio-filter-splitter')],
        minima: [72, 100, 100, 120], maxima: [165], gaps: 52,
        read(total) {
            const level = Number(meter.value), height = Number(filter.value), rest = Math.max(0, total - height - level);
            return [level, rest * Number(split.value) / 100, rest * (1 - Number(split.value) / 100), height];
        },
        write(rows) { meter.value = rows[0]; split.value = rows[1] / (rows[1] + rows[2]) * 100; filter.value = rows[3]; },
        paint(rows) {
            area.style.gridTemplateRows = `${rows[0]}px 9px ${rows[1] + rows[2] + rows[3] + 43}px`;
            views.style.gridTemplateRows = `${rows[1] + rows[2] + 34}px 9px ${rows[3]}px`;
            plots.style.gridTemplateRows = `${rows[1]}px 34px ${rows[2]}px`;
        },
        reset: (index, rows) => index === 0 ? 110 - rows[0] : index === 1 ? (rows[1] + rows[2]) / 2 - rows[1] : rows[3] - 120,
        onChange
    });
}
