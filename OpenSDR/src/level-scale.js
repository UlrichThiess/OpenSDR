import { t, tr } from './i18n.js';

export const levelLimits = { min: -360, max: 120, gap: 10 };
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Gleicher dB-Bereich fuer Kurvenhoehe und Wasserfallfarben; Kontrast bleibt separat.
export function levelFraction(value, bounds, contrast = 100) {
    return clamp((value - bounds.min) / (bounds.max - bounds.min) * contrast / 100, 0, 1);
}

export function resolveLevelBounds(lower, upper, fallback) {
    const max = clamp(Math.round(Number.isFinite(upper) ? upper : fallback.max), levelLimits.min + levelLimits.gap, levelLimits.max);
    const min = clamp(Math.round(Number.isFinite(lower) ? lower : fallback.min), levelLimits.min, max - levelLimits.gap);
    return { min, max };
}

export function levelScalePart(y, height) {
    const position = y / Math.max(1, height);
    return position < 1 / 3 ? 'upper' : position >= 2 / 3 ? 'lower' : 'middle';
}

export function adjustLevelBounds(initial, part, delta) {
    if (part === 'upper') return { min: initial.min, max: clamp(initial.max + delta, initial.min + levelLimits.gap, levelLimits.max) };
    if (part === 'lower') return { min: clamp(initial.min + delta, levelLimits.min, initial.max - levelLimits.gap), max: initial.max };
    const shift = clamp(delta, levelLimits.min - initial.min, levelLimits.max - initial.max);
    return { min: initial.min + shift, max: initial.max + shift };
}

export function dragLevelBounds(initial, part, deltaY, height) {
    return adjustLevelBounds(initial, part, Math.round(deltaY / Math.max(1, height) * (initial.max - initial.min)));
}

// Die Startzone gilt fuer den gesamten Zug; jede Zone ist auch per Tab erreichbar.
export function wireLevelScale(axis, { get, set, reset, capture = get, restore = set }) {
    const names = { upper: t('Oberer Pegelgrenzwert'), middle: t('Pegelskala gemeinsam verschieben'), lower: t('Unterer Pegelgrenzwert') };
    const handles = {};
    for (const part of ['upper', 'middle', 'lower']) {
        const handle = document.createElement('div'); handle.className = 'scale-zone'; handle.dataset.scalePart = part;
        handle.tabIndex = 0; handle.setAttribute('role', 'slider'); handle.setAttribute('aria-orientation', 'vertical'); handle.setAttribute('aria-label', names[part]);
        axis.append(handle); handles[part] = handle;
    }
    axis.classList.add('level-scale');
    let drag = null;
    const refresh = () => {
        const bounds = get(), span = bounds.max - bounds.min;
        for (const [part, handle] of Object.entries(handles)) {
            const value = part === 'upper' ? bounds.max : part === 'lower' ? bounds.min : (bounds.min + bounds.max) / 2;
            handle.setAttribute('aria-valuenow', String(value));
            handle.setAttribute('aria-valuemin', String(part === 'upper' ? bounds.min + levelLimits.gap : part === 'middle' ? levelLimits.min + span / 2 : levelLimits.min));
            handle.setAttribute('aria-valuemax', String(part === 'lower' ? bounds.max - levelLimits.gap : part === 'middle' ? levelLimits.max - span / 2 : levelLimits.max));
            handle.setAttribute('aria-valuetext', part === 'middle' ? tr`${bounds.min} bis ${bounds.max} dB` : `${value} dB`);
        }
    };
    axis.addEventListener('pointerdown', event => {
        if (event.button !== 0 || drag) return;
        const rect = axis.getBoundingClientRect(), part = levelScalePart(event.clientY - rect.top, rect.height);
        event.preventDefault(); handles[part].focus({ preventScroll: true });
        drag = { id: event.pointerId, y: event.clientY, height: rect.height, bounds: get(), original: capture(), part, moved: false };
        axis.setPointerCapture(event.pointerId); axis.dataset.activePart = part;
    });
    const move = event => {
        if (drag?.id !== event.pointerId || (event.clientY === drag.y && !drag.moved)) return;
        drag.moved = true; set(dragLevelBounds(drag.bounds, drag.part, event.clientY - drag.y, drag.height)); refresh();
    };
    const finish = (event, cancel = false) => {
        if (drag?.id !== event.pointerId) return;
        if (cancel) { if (drag.moved) restore(drag.original); } else move(event);
        const id = drag.id; drag = null; delete axis.dataset.activePart; refresh();
        if (axis.hasPointerCapture(id)) axis.releasePointerCapture(id);
    };
    axis.addEventListener('pointermove', move);
    axis.addEventListener('pointerup', event => finish(event));
    axis.addEventListener('pointercancel', event => finish(event, true));
    axis.addEventListener('lostpointercapture', event => finish(event, true));
    axis.addEventListener('dblclick', () => { reset(); refresh(); });
    axis.addEventListener('keydown', event => {
        if (event.key === 'Escape' && drag) { event.preventDefault(); finish({ pointerId: drag.id }, true); return; }
        const steps = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 };
        if (!(event.key in steps) && event.key !== 'Home') return;
        event.preventDefault();
        if (event.key === 'Home') reset(); else set(adjustLevelBounds(get(), event.target.dataset.scalePart || 'middle', steps[event.key]));
        refresh();
    });
    refresh();
    return { refresh };
}
