import { initStackLayout } from './stack-layout.js';

// Die gespeicherte Aufteilung bleibt beim Verkleinern erhalten; Mindesthoehen begrenzen nur die Ansicht.
export function rfSplitRows(height, percentage) {
    const available = Math.max(0, height - 34);
    const preferred = Number.isFinite(percentage) ? Math.max(10, Math.min(90, percentage)) : 30;
    const minimumScale = Math.min(1, available / 220);
    const spectrum = Math.max(120 * minimumScale, Math.min(available - 100 * minimumScale, available * preferred / 100));
    return { available, spectrum, waterfall: available - spectrum };
}

export function initRfSplit(onChange) {
    const get = id => document.getElementById(id);
    const area = get('rf-views'), plots = get('rf-plots'), split = get('rf-split'), meter = get('rf-meter-height');
    return initStackLayout({
        area, splitters: [get('rf-meter-splitter'), get('rf-splitter')], minima: [72, 120, 100], maxima: [165], gaps: 43,
        read(total) {
            const height = Number(meter.value), rest = Math.max(0, total - height);
            return [height, rest * Number(split.value) / 100, rest * (1 - Number(split.value) / 100)];
        },
        write(rows) { meter.value = rows[0]; split.value = rows[1] / (rows[1] + rows[2]) * 100; },
        paint(rows) {
            area.style.gridTemplateRows = `${rows[0]}px 9px ${rows[1] + rows[2] + 34}px`;
            plots.style.gridTemplateRows = `${rows[1]}px 34px ${rows[2]}px`;
        },
        reset: (index, rows) => index === 0 ? 110 - rows[0] : (rows[1] + rows[2]) * .3 - rows[1],
        onChange
    });
}
