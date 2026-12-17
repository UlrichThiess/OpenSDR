import { initStackLayout } from './stack-layout.js';

const minSpectrum = 120, minWaterfall = minSpectrum * 1.5;
const defaultSplit = 100 / 3;

// Die gespeicherte Aufteilung bleibt beim Verkleinern erhalten; Mindesthoehen begrenzen nur die Ansicht.
export function rfSplitRows(height, percentage) {
    const available = Math.max(0, height - 34);
    const preferred = Number.isFinite(percentage) ? Math.max(10, Math.min(90, percentage)) : defaultSplit;
    const minimumScale = Math.min(1, available / (minSpectrum + minWaterfall));
    const spectrum = Math.max(minSpectrum * minimumScale, Math.min(available - minWaterfall * minimumScale, available * preferred / 100));
    return { available, spectrum, waterfall: available - spectrum };
}

export function initRfSplit(onChange) {
    const get = id => document.getElementById(id);
    const area = get('rf-views'), plots = get('rf-plots'), split = get('rf-split'), meter = get('rf-meter-height');
    const stack = initStackLayout({
        area, splitters: [get('rf-meter-splitter'), get('rf-splitter')], minima: [72, minSpectrum, minWaterfall], maxima: [165], gaps: 43,
        read(total) {
            const height = Number(meter.value), rest = Math.max(0, total - height);
            const { spectrum, waterfall } = rfSplitRows(rest + 34, Number(split.value));
            return [height, spectrum, waterfall];
        },
        write(rows) { meter.value = rows[0]; split.value = rows[1] / (rows[1] + rows[2]) * 100; },
        paint(rows) {
            area.style.gridTemplateRows = `${rows[0]}px 9px ${rows[1] + rows[2] + 34}px`;
            plots.style.gridTemplateRows = `${rows[1]}px 34px ${rows[2]}px`;
        },
        reset: (index, rows) => index === 0 ? 110 - rows[0] : Math.max(minSpectrum, (rows[1] + rows[2]) / 3) - rows[1],
        onChange
    });
    return { ...stack, reset() {
        split.value = defaultSplit;
        stack.reload();
    } };
}
