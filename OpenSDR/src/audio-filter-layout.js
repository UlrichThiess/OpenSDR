import { tr } from './i18n.js';
import { wirePointerDrag } from './pointer-drag.js';
import { panelMinHeight } from './layout.js';

export function audioFilterRows(height, preferred = 153) {
    const available = Math.max(0, height - 9), scale = Math.min(1, available / 325);
    const min = 113 * scale, max = Math.max(min, Math.min(2000, available - 212 * scale));
    const filter = Math.max(min, Math.min(max, Number.isFinite(preferred) ? preferred : 153));
    return { plots: available - filter, filter, min, max };
}

export function initAudioFilterSplit(onChange) {
    const area = document.getElementById('audio-views'), splitter = document.getElementById('audio-filter-splitter');
    const input = document.getElementById('audio-filter-height');
    const panel = area.closest('.dock-panel');
    let drag = null;
    const render = () => {
        const rows = audioFilterRows(area.clientHeight, Number(input.value));
        const adjustable = rows.max - rows.min > .5 && panel.getBoundingClientRect().height > panelMinHeight('audio') + .5;
        area.style.gridTemplateRows = `${rows.plots}px 9px ${rows.filter}px`;
        splitter.setAttribute('aria-disabled', String(!adjustable)); splitter.tabIndex = adjustable ? 0 : -1;
        splitter.setAttribute('aria-valuemin', String(Math.round(rows.min)));
        splitter.setAttribute('aria-valuemax', String(Math.round(rows.max)));
        splitter.setAttribute('aria-valuenow', String(Math.round(rows.filter)));
        splitter.setAttribute('aria-valuetext', tr`${Math.round(rows.filter)} Pixel Filterhöhe`);
        return { ...rows, adjustable, preferred: Number(input.value), height: area.clientHeight };
    };
    const set = value => {
        const rows = render();
        if (!rows.adjustable) return;
        const next = Math.round(Math.max(rows.min, Math.min(rows.max, value)));
        if (next === Number(input.value)) return;
        input.value = String(next); render(); onChange();
    };
    const move = (event, current = drag) => {
        if (current?.id !== event.pointerId || !Number.isFinite(event.clientY) || (event.clientY === current.y && !current.moved)) return;
        current.moved = true; set(current.filter - (event.clientY - current.y));
    };
    const finish = (event, cancel = false) => {
        if (drag?.id !== event.pointerId) return;
        const current = drag; drag = null;
        if (cancel) { if (current.moved) { input.value = current.original; render(); onChange(); } } else move(event, current);
        splitter.classList.remove('adjusting');
        if (splitter.hasPointerCapture(current.id)) splitter.releasePointerCapture(current.id);
    };
    splitter.addEventListener('pointerdown', event => {
        if (event.button !== 0 || drag) return;
        const rows = render(); if (!rows.adjustable) return;
        event.preventDefault(); splitter.focus({ preventScroll: true });
        drag = { id: event.pointerId, pointerType: event.pointerType, y: event.clientY, height: area.clientHeight,
            filter: rows.filter, original: input.value, moved: false };
        splitter.setPointerCapture(event.pointerId); splitter.classList.add('adjusting');
    });
    wirePointerDrag({ getDrag: () => drag, move, finish });
    const reset = () => { if (render().adjustable && input.value !== '153') { input.value = '153'; render(); onChange(); } };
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
    return { measure: render, setHeight(value) { input.value = String(value); return render(); } };
}
