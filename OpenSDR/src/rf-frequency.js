import { t, tr, locale } from './i18n.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Ausschnitt relativ zum empfangenen IQ-Band; die Abstimmung bleibt unveraendert.
export function rfFrequencyBounds(center, rate, zoom = 1, offset = 0) {
    const span = rate / clamp(zoom, 1, 32);
    const middle = center + clamp(offset, -.5 + span / rate / 2, .5 - span / rate / 2) * rate;
    return { min: middle - span / 2, max: middle + span / 2 };
}

export function rfFrequencyViewport(bounds, center, rate) {
    const span = clamp(bounds.max - bounds.min, rate / 32, rate);
    const min = clamp(bounds.min, center - rate / 2, center + rate / 2 - span);
    return { zoom: rate / span, frequencyOffset: (min + span / 2 - center) / rate };
}

export function adjustRfFrequency(initial, part, shift, limits) {
    const gap = (limits.max - limits.min) / 32;
    if (part === 'lower') return { min: clamp(initial.min + shift, limits.min, initial.max - gap), max: initial.max };
    if (part === 'upper') return { min: initial.min, max: clamp(initial.max + shift, initial.min + gap, limits.max) };
    const span = initial.max - initial.min, min = clamp(initial.min + shift, limits.min, limits.max - span);
    return { min, max: min + span };
}

export function rfHistoryCrop(previous, next, width) {
    const min = Math.max(previous.min, next.min), max = Math.min(previous.max, next.max);
    if (min >= max || width <= 0) return null;
    return { sourceX: (min - previous.min) / (previous.max - previous.min) * width,
        sourceWidth: (max - min) / (previous.max - previous.min) * width,
        targetX: (min - next.min) / (next.max - next.min) * width,
        targetWidth: (max - min) / (next.max - next.min) * width };
}

export function wireRfFrequency(axis, { get, set, limits, reset }) {
    const names = { lower: t('Untere HF-Frequenz'), middle: t('HF-Frequenzbereich verschieben'), upper: t('Obere HF-Frequenz') };
    const handles = {}, number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
    let drag = null;
    for (const part of ['lower', 'middle', 'upper']) {
        const handle = document.createElement('div'); handle.className = 'frequency-zone'; handle.dataset.frequencyPart = part; handle.tabIndex = 0;
        handle.setAttribute('role', 'slider'); handle.setAttribute('aria-orientation', 'horizontal'); handle.setAttribute('aria-label', names[part]);
        axis.append(handle); handles[part] = handle;
    }
    const refresh = () => {
        const bounds = get(), domain = limits(), span = bounds.max - bounds.min, gap = (domain.max - domain.min) / 32;
        for (const [part, handle] of Object.entries(handles)) {
            const value = part === 'lower' ? bounds.min : part === 'upper' ? bounds.max : (bounds.min + bounds.max) / 2;
            handle.setAttribute('aria-valuenow', String(Math.round(value)));
            handle.setAttribute('aria-valuemin', String(Math.ceil(part === 'upper' ? bounds.min + gap : domain.min + (part === 'middle' ? span / 2 : 0))));
            handle.setAttribute('aria-valuemax', String(Math.floor(part === 'lower' ? bounds.max - gap : domain.max - (part === 'middle' ? span / 2 : 0))));
            handle.setAttribute('aria-valuetext', part === 'middle' ? tr`${number.format(bounds.min)} bis ${number.format(bounds.max)} Hz` : `${number.format(value)} Hz`);
        }
    };
    const move = event => {
        if (drag?.id !== event.pointerId || (event.clientX === drag.x && !drag.moved)) return;
        drag.moved = true;
        set(adjustRfFrequency(drag.bounds, drag.part, -(event.clientX - drag.x) / drag.width * (drag.bounds.max - drag.bounds.min), limits()));
        refresh();
    };
    const finish = (event, cancel = false) => {
        if (drag?.id !== event.pointerId) return;
        if (cancel) { if (drag.moved) set(drag.bounds); } else move(event);
        const id = drag.id; drag = null; delete axis.dataset.activePart; refresh();
        if (axis.hasPointerCapture(id)) axis.releasePointerCapture(id);
    };
    axis.addEventListener('pointerdown', event => {
        if (event.button !== 0 || drag) return;
        const rect = axis.getBoundingClientRect();
        if (rect.width <= 0) return;
        const position = (event.clientX - rect.left) / rect.width;
        const part = position < 1 / 3 ? 'lower' : position >= 2 / 3 ? 'upper' : 'middle';
        event.preventDefault(); handles[part].focus({ preventScroll: true });
        drag = { id: event.pointerId, x: event.clientX, width: rect.width, part, bounds: get(), moved: false };
        axis.setPointerCapture(event.pointerId); axis.dataset.activePart = part;
    });
    axis.addEventListener('pointermove', move);
    axis.addEventListener('pointerup', event => finish(event));
    axis.addEventListener('pointercancel', event => finish(event, true));
    axis.addEventListener('lostpointercapture', event => finish(event, true));
    axis.addEventListener('dblclick', () => { reset(); refresh(); });
    axis.addEventListener('keydown', event => {
        if (event.key === 'Escape' && drag) { event.preventDefault(); finish({ pointerId: drag.id }, true); return; }
        const steps = { ArrowLeft: -1, ArrowRight: 1, PageDown: -5, PageUp: 5 };
        if (!(event.key in steps) && event.key !== 'Home') return;
        event.preventDefault();
        if (event.key === 'Home') reset();
        else { const bounds = get(); set(adjustRfFrequency(bounds, event.target.dataset.frequencyPart || 'middle', (bounds.max - bounds.min) * steps[event.key] / 100, limits())); }
        refresh();
    });
    refresh();
    return { refresh };
}
