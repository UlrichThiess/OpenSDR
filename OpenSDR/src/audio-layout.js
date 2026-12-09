import { tr } from './i18n.js';
import { panelMinHeight } from './layout.js';
import { wirePointerDrag } from './pointer-drag.js';

// Die gespeicherte Aufteilung bleibt beim Verkleinern erhalten; Mindesthoehen begrenzen nur die Ansicht.
export function audioSplitRows(height, percentage) {
    const available = Math.max(0, height - 34);
    const preferred = Number.isFinite(percentage) ? Math.max(0, Math.min(100, percentage)) : 50;
    const minimumScale = Math.min(1, available / 200);
    const spectrum = Math.max(100 * minimumScale, Math.min(available - 100 * minimumScale, available * preferred / 100));
    return { available, spectrum, waterfall: available - spectrum };
}

export function initAudioSplit(onChange, filterLayout) {
    const area = document.getElementById('audio-plots');
    const splitter = document.getElementById('audio-splitter');
    const input = document.getElementById('audio-split');
    const panel = area.closest('.dock-panel');
    let drag = null;
    const render = () => {
        const filter = filterLayout?.measure();
        const rows = audioSplitRows(area.clientHeight, Number(input.value));
        const minimum = audioSplitRows(area.clientHeight, 0).spectrum;
        const maximum = filter ? rows.spectrum : audioSplitRows(area.clientHeight, 100).spectrum;
        const extra = filter ? Math.max(0, filter.filter - filter.min) : 0;
        const adjustable = maximum - minimum + extra > .5 && panel.getBoundingClientRect().height > panelMinHeight('audio', panel) + .5;
        area.style.gridTemplateRows = `${rows.spectrum}px 34px ${rows.waterfall}px`;
        const percent = rows.available ? Math.round(rows.spectrum / rows.available * 100) : Number(input.value);
        splitter.setAttribute('aria-disabled', String(!adjustable));
        splitter.tabIndex = adjustable ? 0 : -1;
        splitter.setAttribute('aria-valuemin', String(rows.available ? Math.round(minimum / rows.available * 100) : percent));
        splitter.setAttribute('aria-valuemax', String(rows.available ? Math.round((maximum + extra) / (rows.available + extra) * 100) : percent));
        splitter.setAttribute('aria-valuenow', String(percent));
        splitter.setAttribute('aria-valuetext', tr`${percent} % Spektrum · ${100 - percent} % Wasserfall`);
        return { ...rows, adjustable, filter, minimum, maximum, extra };
    };
    const set = (value, restore = false) => {
        const rows = render();
        if (!restore && !rows.adjustable) return;
        if (rows.filter) { setSpectrum(rows.waterfall * value / Math.max(1, 100 - value), rows); return; }
        const next = Math.max(0, Math.min(100, Math.round(value * 1000) / 1000));
        if (next === Number(input.value)) return;
        input.value = next; render(); onChange();
    };
    splitter.addEventListener('pointerdown', event => {
        if (event.button !== 0 || drag) return;
        const rows = render();
        if (!rows.adjustable) return;
        event.preventDefault(); splitter.focus();
        drag = { ...rows, id: event.pointerId, pointerType: event.pointerType, y: event.clientY, height: area.clientHeight, original: Number(input.value), panelHeight: panel.getBoundingClientRect().height, moved: false };
        splitter.setPointerCapture(event.pointerId); splitter.classList.add('adjusting');
    });
    const move = (event, current = drag) => {
        if (current?.id !== event.pointerId || !Number.isFinite(event.clientY) || (event.clientY === current.y && !current.moved)) return;
        current.moved = true;
        setSpectrum(current.spectrum + event.clientY - current.y, current);
    };
    const setSpectrum = (height, current) => {
        const target = Math.max(current.minimum, Math.min(current.maximum + current.extra, height));
        // Spektrum und Filter tauschen Hoehe; der Wasserfall bleibt unveraendert.
        const borrowed = current.filter ? target - current.spectrum : 0;
        const previousHeight = filterLayout?.measure().preferred;
        if (current.filter) filterLayout.setHeight(borrowed ? current.filter.filter - borrowed : current.filter.preferred);
        const next = target / (current.available + borrowed) * 100;
        const changed = Number(input.value) !== next || (current.filter && previousHeight !== filterLayout.measure().preferred);
        input.value = next; render(); if (changed) onChange();
    };
    const finish = (event, cancel = false) => {
        if (drag?.id !== event.pointerId) return;
        const current = drag; drag = null;
        if (cancel) {
            if (current.moved) {
                if (current.filter) {
                    const height = filterLayout.measure().height;
                    filterLayout.setHeight(height > 0 && height !== current.filter.height
                        ? current.filter.filter + height - current.filter.height : current.filter.preferred);
                }
                input.value = current.original; render(); onChange();
            }
        } else move(event, current);
        splitter.classList.remove('adjusting');
        if (splitter.hasPointerCapture(current.id)) splitter.releasePointerCapture(current.id);
    };
    wirePointerDrag({ getDrag: () => drag, move, finish });
    splitter.addEventListener('dblclick', () => set(50));
    splitter.addEventListener('keydown', event => {
        if (event.key === 'Escape' && drag) { event.preventDefault(); finish({ pointerId: drag.id }, true); return; }
        const steps = { ArrowUp: -2, ArrowDown: 2, PageUp: -10, PageDown: 10 };
        if (!(event.key in steps) && event.key !== 'Home') return;
        event.preventDefault();
        const rows = render(); if (!rows.adjustable) return;
        if (event.key === 'Home') set(50);
        else setSpectrum(rows.spectrum + rows.available * steps[event.key] / 100, rows);
    });
    const observer = new ResizeObserver(() => {
        if (drag && (panel.getBoundingClientRect().height !== drag.panelHeight
            || (drag.filter ? filterLayout.measure().height !== drag.filter.height : area.clientHeight !== drag.height) || !render().adjustable)) finish({ pointerId: drag.id }, true);
        render();
    });
    observer.observe(area); observer.observe(panel);
    render();
    filterLayout?.bindSpectrum({
        capture: () => ({ height: render().spectrum, percentage: Number(input.value) }),
        apply(height) {
            const available = Math.max(1, area.clientHeight - 34);
            input.value = Math.max(0, Math.min(100, height / available * 100)); render();
        },
        restore(saved) { input.value = saved.percentage; render(); }
    });
}
