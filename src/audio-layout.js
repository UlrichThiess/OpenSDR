import { tr } from './i18n.js';

// Die gespeicherte Aufteilung bleibt beim Verkleinern erhalten; Mindesthoehen begrenzen nur die Ansicht.
export function audioSplitRows(height, percentage) {
    const available = Math.max(0, height - 9);
    const preferred = Number.isFinite(percentage) ? Math.max(10, Math.min(90, percentage)) : 50;
    const minimumScale = Math.min(1, available / 218);
    const spectrum = Math.max(104 * minimumScale, Math.min(available - 114 * minimumScale, available * preferred / 100));
    return { available, spectrum, waterfall: available - spectrum };
}

export function initAudioSplit(onChange) {
    const area = document.getElementById('audio-plots');
    const splitter = document.getElementById('audio-splitter');
    const input = document.getElementById('audio-split');
    let drag = null;
    const render = () => {
        const rows = audioSplitRows(area.clientHeight, Number(input.value));
        area.style.gridTemplateRows = `${rows.spectrum}px 9px ${rows.waterfall}px`;
        const percent = rows.available ? Math.round(rows.spectrum / rows.available * 100) : Number(input.value);
        splitter.setAttribute('aria-valuenow', String(percent));
        splitter.setAttribute('aria-valuetext', tr`${percent} % Spektrum · ${100 - percent} % Wasserfall`);
        return rows;
    };
    const set = value => { input.value = Math.max(10, Math.min(90, Math.round(value))); render(); onChange(); };
    splitter.addEventListener('pointerdown', event => {
        if (event.button !== 0 || drag) return;
        event.preventDefault(); splitter.focus();
        const rows = render();
        drag = { id: event.pointerId, y: event.clientY, spectrum: rows.spectrum, available: rows.available, original: Number(input.value) };
        splitter.setPointerCapture(event.pointerId); splitter.classList.add('adjusting');
    });
    const move = event => {
        if (drag?.id === event.pointerId && drag.available > 0) set((drag.spectrum + event.clientY - drag.y) / drag.available * 100);
    };
    const finish = (event, cancel = false) => {
        if (drag?.id !== event.pointerId) return;
        if (cancel) set(drag.original); else move(event);
        const id = drag.id; drag = null; splitter.classList.remove('adjusting');
        if (splitter.hasPointerCapture(id)) splitter.releasePointerCapture(id);
    };
    splitter.addEventListener('pointermove', move);
    splitter.addEventListener('pointerup', event => finish(event));
    splitter.addEventListener('pointercancel', event => finish(event, true));
    splitter.addEventListener('lostpointercapture', event => finish(event, true));
    splitter.addEventListener('dblclick', () => set(50));
    splitter.addEventListener('keydown', event => {
        if (event.key === 'Escape' && drag) { event.preventDefault(); finish({ pointerId: drag.id }, true); return; }
        const steps = { ArrowUp: -2, ArrowDown: 2, PageUp: -10, PageDown: 10 };
        if (!(event.key in steps) && event.key !== 'Home') return;
        event.preventDefault(); set(event.key === 'Home' ? 50 : Number(input.value) + steps[event.key]);
    });
    new ResizeObserver(render).observe(area);
    render();
}
