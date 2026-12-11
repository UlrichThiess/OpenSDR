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
    const area = get('audio-views'), plots = get('audio-plots'), split = get('audio-split'), filter = get('audio-filter-height');
    return initStackLayout({
        area, splitters: [get('audio-splitter'), get('audio-filter-splitter')], minima: [100, 100, 120], gaps: 43,
        read(total) {
            const height = Number(filter.value), rest = Math.max(0, total - height);
            return [rest * Number(split.value) / 100, rest * (1 - Number(split.value) / 100), height];
        },
        write(rows) { split.value = rows[0] / (rows[0] + rows[1]) * 100; filter.value = rows[2]; },
        paint(rows) {
            area.style.gridTemplateRows = `${rows[0] + rows[1] + 34}px 9px ${rows[2]}px`;
            plots.style.gridTemplateRows = `${rows[0]}px 34px ${rows[1]}px`;
        },
        reset: (index, rows) => index === 0 ? (rows[0] + rows[1]) / 2 - rows[0] : rows[2] - 120,
        onChange
    });
}
