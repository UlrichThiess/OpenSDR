import { tr } from './i18n.js';

// Die gespeicherte Aufteilung bleibt beim Verkleinern erhalten; Mindesthoehen begrenzen nur die Ansicht.
export function rfSplitRows(height, percentage) {
    const available = Math.max(0, height - 34);
    const preferred = Number.isFinite(percentage) ? Math.max(10, Math.min(90, percentage)) : 30;
    const minimumScale = Math.min(1, available / 220);
    const spectrum = Math.max(120 * minimumScale, Math.min(available - 100 * minimumScale, available * preferred / 100));
    return { available, spectrum, waterfall: available - spectrum };
}

export function initRfSplit(onChange) {
    const area = document.getElementById('rf-plots');
    const splitter = document.getElementById('rf-splitter');
    const input = document.getElementById('rf-split');
    let drag = null;
    const render = () => {
        const rows = rfSplitRows(area.clientHeight, Number(input.value));
        const minimum = rfSplitRows(area.clientHeight, 10).spectrum;
        const maximum = rfSplitRows(area.clientHeight, 90).spectrum;
        const adjustable = maximum - minimum > .5;
        area.style.gridTemplateRows = `${rows.spectrum}px 34px ${rows.waterfall}px`;
        const percent = rows.available ? Math.round(rows.spectrum / rows.available * 100) : Number(input.value);
        splitter.setAttribute('aria-disabled', String(!adjustable));
        splitter.tabIndex = adjustable ? 0 : -1;
        splitter.setAttribute('aria-valuemin', String(rows.available ? Math.round(minimum / rows.available * 100) : percent));
        splitter.setAttribute('aria-valuemax', String(rows.available ? Math.round(maximum / rows.available * 100) : percent));
        splitter.setAttribute('aria-valuenow', String(percent));
        splitter.setAttribute('aria-valuetext', tr`${percent} % Spektrum · ${100 - percent} % Wasserfall`);
        return { ...rows, adjustable };
    };
    const set = (value, restore = false) => {
        if (!restore && !render().adjustable) return;
        const next = Math.max(10, Math.min(90, Math.round(value)));
        if (next === Number(input.value)) return;
        input.value = next; render(); onChange();
    };
    splitter.addEventListener('pointerdown', event => {
        if (event.button !== 0 || drag) return;
        const rows = render();
        if (!rows.adjustable) return;
        event.preventDefault(); splitter.focus();
        drag = { id: event.pointerId, y: event.clientY, height: area.clientHeight, spectrum: rows.spectrum, available: rows.available, original: Number(input.value), moved: false };
        splitter.setPointerCapture(event.pointerId); splitter.classList.add('adjusting');
    });
    const move = event => {
        if (drag?.id !== event.pointerId || (event.clientY === drag.y && !drag.moved)) return;
        drag.moved = true;
        set((drag.spectrum + event.clientY - drag.y) / drag.available * 100);
    };
    const finish = (event, cancel = false) => {
        if (drag?.id !== event.pointerId) return;
        if (cancel) set(drag.original, true); else move(event);
        const id = drag.id; drag = null; splitter.classList.remove('adjusting');
        if (splitter.hasPointerCapture(id)) splitter.releasePointerCapture(id);
    };
    splitter.addEventListener('pointermove', move);
    splitter.addEventListener('pointerup', event => finish(event));
    splitter.addEventListener('pointercancel', event => finish(event, true));
    splitter.addEventListener('lostpointercapture', event => finish(event, true));
    splitter.addEventListener('dblclick', () => set(30));
    splitter.addEventListener('keydown', event => {
        if (event.key === 'Escape' && drag) { event.preventDefault(); finish({ pointerId: drag.id }, true); return; }
        const steps = { ArrowUp: -2, ArrowDown: 2, PageUp: -10, PageDown: 10 };
        if (!(event.key in steps) && event.key !== 'Home') return;
        event.preventDefault(); set(event.key === 'Home' ? 30 : Number(splitter.getAttribute('aria-valuenow')) + steps[event.key]);
    });
    new ResizeObserver(() => {
        if (drag && area.clientHeight !== drag.height) finish({ pointerId: drag.id }, true);
        render();
    }).observe(area);
    render();
}
