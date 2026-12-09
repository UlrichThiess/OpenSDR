import { tr } from './i18n.js';
import { wirePointerDrag } from './pointer-drag.js';
import { panelMinHeight } from './layout.js';

export function audioFilterRows(height, preferred = 120) {
    // 100 Pixel Zeichenflaeche wie Spektrum/Wasserfall, dazu 20 Pixel Frequenzachse.
    const available = Math.max(0, height - 9), scale = Math.min(1, available / 354);
    const min = 120 * scale, max = Math.max(min, Math.min(2000, available - 234 * scale));
    const filter = Math.max(min, Math.min(max, Number.isFinite(preferred) ? preferred : 120));
    return { plots: available - filter, filter, min, max };
}

export function initAudioFilterSplit(onChange) {
    const area = document.getElementById('audio-views'), splitter = document.getElementById('audio-filter-splitter');
    const input = document.getElementById('audio-filter-height');
    const panel = area.closest('.dock-panel');
    let drag = null, spectrum = null, previous = null;
    const render = () => {
        // Zusaetzliche Fensterhoehe gehoert dem Filter. Eingeklappte Fenster ignorieren.
        const height = area.clientHeight, preferred = Number(input.value);
        let resized = false;
        if (height > 0 && previous && height !== previous.height && preferred === previous.preferred) {
            input.value = String(audioFilterRows(height, previous.filter + height - previous.height).filter);
            resized = Number(input.value) !== preferred;
        }
        const rows = audioFilterRows(area.clientHeight, Number(input.value));
        if (height > 0) previous = { height, preferred: Number(input.value), filter: rows.filter };
        const adjustable = rows.max - rows.min > .5 && panel.getBoundingClientRect().height > panelMinHeight('audio', panel) + .5;
        area.style.gridTemplateRows = `${rows.plots}px 9px ${rows.filter}px`;
        splitter.setAttribute('aria-disabled', String(!adjustable)); splitter.tabIndex = adjustable ? 0 : -1;
        splitter.setAttribute('aria-valuemin', String(Math.round(rows.min)));
        splitter.setAttribute('aria-valuemax', String(Math.round(rows.max)));
        splitter.setAttribute('aria-valuenow', String(Math.round(rows.filter)));
        splitter.setAttribute('aria-valuetext', tr`${Math.round(rows.filter)} Pixel Filterhöhe`);
        if (resized) onChange();
        return { ...rows, adjustable, preferred: Number(input.value), height: area.clientHeight };
    };
    const set = (value, anchor = spectrum?.capture()) => {
        const rows = render();
        if (!rows.adjustable) return;
        const next = Math.round(Math.max(rows.min, Math.min(rows.max, value)));
        if (next === Number(input.value)) return;
        input.value = String(next);
        const updated = render();
        // Zuerst den Wasserfall verkleinern; ab 100 Pixeln gibt auch das Spektrum Hoehe ab.
        // Der Anker bleibt fuer Zurueckziehen und Abbruch der urspruengliche Zustand.
        if (anchor) spectrum.apply(Math.min(anchor.height, updated.plots - 34 - 100));
        onChange();
    };
    const move = (event, current = drag) => {
        if (current?.id !== event.pointerId || !Number.isFinite(event.clientY) || (event.clientY === current.y && !current.moved)) return;
        current.moved = true; set(current.filter - (event.clientY - current.y), current.spectrum);
    };
    const finish = (event, cancel = false) => {
        if (drag?.id !== event.pointerId) return;
        const current = drag; drag = null;
        if (cancel) {
            if (current.moved) {
                input.value = area.clientHeight > 0 && area.clientHeight !== current.height
                    ? String(audioFilterRows(area.clientHeight, current.filter + area.clientHeight - current.height).filter) : current.original;
                render(); if (current.spectrum) spectrum.restore(current.spectrum); onChange();
            }
        } else move(event, current);
        splitter.classList.remove('adjusting');
        if (splitter.hasPointerCapture(current.id)) splitter.releasePointerCapture(current.id);
    };
    splitter.addEventListener('pointerdown', event => {
        if (event.button !== 0 || drag) return;
        const rows = render(); if (!rows.adjustable) return;
        event.preventDefault(); splitter.focus({ preventScroll: true });
        drag = { id: event.pointerId, pointerType: event.pointerType, y: event.clientY, height: area.clientHeight,
            filter: rows.filter, original: input.value, spectrum: spectrum?.capture(), moved: false };
        splitter.setPointerCapture(event.pointerId); splitter.classList.add('adjusting');
    });
    wirePointerDrag({ getDrag: () => drag, move, finish });
    const reset = () => set(120);
    splitter.addEventListener('dblclick', reset);
    splitter.addEventListener('keydown', event => {
        if (event.key === 'Escape' && drag) { event.preventDefault(); finish({ pointerId: drag.id }, true); return; }
        const steps = { ArrowUp: 5, ArrowDown: -5, PageUp: 30, PageDown: -30 };
        if (!(event.key in steps) && event.key !== 'Home') return;
        event.preventDefault();
        if (event.key === 'Home') reset();
        else set(render().filter + steps[event.key]);
    });
    const observer = new ResizeObserver(() => {
        if (drag && (area.clientHeight !== drag.height || !render().adjustable)) finish({ pointerId: drag.id }, true);
        render();
    });
    observer.observe(area); observer.observe(panel);
    render();
    return { measure: render, bindSpectrum(controller) { spectrum = controller; }, setHeight(value) { input.value = String(value); return render(); } };
}
