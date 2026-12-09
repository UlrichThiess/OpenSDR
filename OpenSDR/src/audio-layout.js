import { tr } from './i18n.js';
import { panelMinHeight } from './layout.js';
import { wirePointerDrag } from './pointer-drag.js';

// Die gespeicherte Aufteilung bleibt beim Verkleinern erhalten; Mindesthoehen begrenzen nur die Ansicht.
export function audioSplitRows(height, percentage) {
    const available = Math.max(0, height - 34);
    const preferred = Number.isFinite(percentage) ? Math.max(10, Math.min(90, percentage)) : 50;
    const minimumScale = Math.min(1, available / 178);
    const spectrum = Math.max(84 * minimumScale, Math.min(available - 94 * minimumScale, available * preferred / 100));
    return { available, spectrum, waterfall: available - spectrum };
}

export function initAudioSplit(onChange) {
    const area = document.getElementById('audio-plots');
    const splitter = document.getElementById('audio-splitter');
    const input = document.getElementById('audio-split');
    const panel = area.closest('.dock-panel');
    let drag = null;
    const render = () => {
        const rows = audioSplitRows(area.clientHeight, Number(input.value));
        const minimum = audioSplitRows(area.clientHeight, 10).spectrum;
        const maximum = audioSplitRows(area.clientHeight, 90).spectrum;
        const adjustable = maximum - minimum > .5 && panel.getBoundingClientRect().height > panelMinHeight('audio') + .5;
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
        drag = { id: event.pointerId, pointerType: event.pointerType, y: event.clientY, height: area.clientHeight, spectrum: rows.spectrum, available: rows.available, original: Number(input.value), moved: false };
        splitter.setPointerCapture(event.pointerId); splitter.classList.add('adjusting');
    });
    const move = (event, current = drag) => {
        if (current?.id !== event.pointerId || !Number.isFinite(event.clientY) || (event.clientY === current.y && !current.moved)) return;
        current.moved = true;
        set((current.spectrum + event.clientY - current.y) / current.available * 100);
    };
    const finish = (event, cancel = false) => {
        if (drag?.id !== event.pointerId) return;
        const current = drag; drag = null;
        if (cancel) set(current.original, true); else move(event, current);
        splitter.classList.remove('adjusting');
        if (splitter.hasPointerCapture(current.id)) splitter.releasePointerCapture(current.id);
    };
    wirePointerDrag({ getDrag: () => drag, move, finish });
    splitter.addEventListener('dblclick', () => set(50));
    splitter.addEventListener('keydown', event => {
        if (event.key === 'Escape' && drag) { event.preventDefault(); finish({ pointerId: drag.id }, true); return; }
        const steps = { ArrowUp: -2, ArrowDown: 2, PageUp: -10, PageDown: 10 };
        if (!(event.key in steps) && event.key !== 'Home') return;
        event.preventDefault(); set(event.key === 'Home' ? 50 : Number(input.value) + steps[event.key]);
    });
    const observer = new ResizeObserver(() => {
        if (drag && (area.clientHeight !== drag.height || !render().adjustable)) finish({ pointerId: drag.id }, true);
        render();
    });
    observer.observe(area); observer.observe(panel);
    render();
}
