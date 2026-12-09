import { t, tr, locale } from './i18n.js';
import { wirePointerDrag } from './pointer-drag.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const audioFrequencyLimits = { min: 20, max: 20000, gap: 50 };
export const audioFrequencyFont = '9px ui-monospace, monospace';

export function audioFrequencyBounds(lower, upper, ceiling = 20000) {
    const max = clamp(Number.isFinite(upper) ? upper : ceiling, 70, ceiling);
    const min = clamp(Number.isFinite(lower) ? lower : audioFrequencyLimits.min, 20, max - 50);
    return { min: Math.round(min), max: Math.round(max) };
}

export function audioZoomLevel(bounds, ceiling = 20000) {
    return Math.log2(Math.log(ceiling / audioFrequencyLimits.min) / Math.log(bounds.max / bounds.min));
}

export function zoomAudioFrequency(bounds, level, ceiling = 20000) {
    if (level <= 0) return { min: audioFrequencyLimits.min, max: ceiling };
    const ratio = Math.exp(Math.log(ceiling / audioFrequencyLimits.min) / 2 ** Math.min(5, level));
    const center = Math.sqrt(bounds.min * bounds.max);
    const min = clamp(center / Math.sqrt(ratio), Math.max(20, 50 / (ratio - 1)), ceiling / ratio);
    return audioFrequencyBounds(min, min * ratio, ceiling);
}

export function initAudioFrequencyPlots(onChange, ceiling = 20000) {
    const lower = document.getElementById('audio-frequency-min'), upper = document.getElementById('audio-frequency-max');
    const bounds = () => audioFrequencyBounds(Number(lower.value), Number(upper.value), ceiling);
    let axes;
    const set = range => { lower.value = range.min; upper.value = range.max; axes?.refresh(); onChange(); };
    axes = wireAudioFrequency(['audio-frequency', 'audio-filter-frequency-axis'].map(id => document.getElementById(id)).filter(Boolean), {
        get: bounds, set, reset: () => set({ min: audioFrequencyLimits.min, max: ceiling }), ceiling
    });
    const shared = { bounds, getZoom: () => audioZoomLevel(bounds(), ceiling), setZoom: level => set(zoomAudioFrequency(bounds(), level, ceiling)) };
    return { spectrum: shared, waterfall: shared };
}

export function audioFrequencyPart(x, width) {
    const position = x / Math.max(1, width);
    return position < 1 / 3 ? 'lower' : position >= 2 / 3 ? 'upper' : 'middle';
}

// Verschieben in logarithmischen Koordinaten erhaelt den sichtbaren Oktavumfang.
export function adjustAudioFrequency(initial, part, logShift, ceiling = 20000) {
    const factor = Math.exp(clamp(logShift, -20, 20));
    if (part === 'lower') return audioFrequencyBounds(clamp(initial.min * factor, 20, initial.max - 50), initial.max, ceiling);
    if (part === 'upper') return audioFrequencyBounds(initial.min, clamp(initial.max * factor, initial.min + 50, ceiling), ceiling);
    const ratio = initial.max / initial.min;
    const min = clamp(initial.min * factor, Math.max(20, 50 / (ratio - 1)), ceiling / ratio);
    return audioFrequencyBounds(min, min * ratio, ceiling);
}

export function dragAudioFrequency(initial, part, deltaX, width, ceiling = 20000) {
    return adjustAudioFrequency(initial, part, -deltaX / Math.max(1, width) * Math.log(initial.max / initial.min), ceiling);
}

export function audioFrequencyPosition(hz, bounds) {
    return Math.log(hz / bounds.min) / Math.log(bounds.max / bounds.min);
}

// Signalpixel im gemeinsamen Bereich affine in der logarithmischen Skala umsetzen.
export function audioHistoryCrop(previous, next, width) {
    const min = Math.max(previous.min, next.min), max = Math.min(previous.max, next.max);
    if (min >= max || width <= 0) return null;
    const sourceX = audioFrequencyPosition(min, previous) * width, targetX = audioFrequencyPosition(min, next) * width;
    return { sourceX, sourceWidth: audioFrequencyPosition(max, previous) * width - sourceX,
        targetX, targetWidth: audioFrequencyPosition(max, next) * width - targetX };
}

export function audioFrequencyTicks(bounds, width) {
    if (!(width > 0) || bounds.max <= bounds.min) return [];
    const candidates = new Set([bounds.min, bounds.max]);
    if (bounds.max / bounds.min < 2) {
        const desired = (bounds.max - bounds.min) / Math.max(2, Math.floor(width / 45));
        const decade = 10 ** Math.floor(Math.log10(desired));
        const step = [1, 2, 2.5, 5, 10].find(value => value * decade >= desired) * decade;
        for (let hz = Math.ceil(bounds.min / step) * step; hz < bounds.max; hz += step) candidates.add(hz);
    } else {
        for (let decade = 10; decade <= 10000; decade *= 10) for (let multiplier = 1; multiplier < 10; multiplier++) {
            const hz = multiplier * decade;
            if (hz > bounds.min && hz < bounds.max) candidates.add(hz);
        }
    }
    // Beim Aufziehen auch zwischen den bisherigen Dekadenlinien unterteilen.
    for (let decade = 10 ** Math.floor(Math.log10(bounds.min)); decade <= bounds.max; decade *= 10) {
        const low = Math.max(bounds.min, decade), high = Math.min(bounds.max, decade * 10);
        const desired = 40 * Math.log(bounds.max / bounds.min) * high / width;
        const unit = 10 ** Math.floor(Math.log10(desired));
        const step = [1, 2, 2.5, 5, 10].find(value => value * unit >= desired) * unit;
        for (let index = Math.ceil(low / step); index * step < high; index++) candidates.add(Number((index * step).toPrecision(12)));
    }
    const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 5 });
    const ticks = [...candidates].map(hz => ({ hz, position: audioFrequencyPosition(hz, bounds), label: '', edge: hz === bounds.min || hz === bounds.max }));
    const occupied = [];
    const priority = tick => tick.edge ? 0 : Number.isInteger(Math.log10(tick.hz)) ? 1 : 2;
    for (const tick of [...ticks].sort((a, b) => priority(a) - priority(b) || a.hz - b.hz)) {
        const label = `${format.format(tick.hz >= 1000 ? tick.hz / 1000 : tick.hz)}${tick.hz >= 1000 ? 'k' : ''}`;
        const size = label.length * 5.5, left = clamp(tick.position * width - size / 2, 0, Math.max(0, width - size));
        if (occupied.some(([a, b]) => left < b + 6 && left + size > a - 6)) continue;
        tick.label = label; tick.labelX = left; occupied.push([left, left + size]);
    }
    return ticks.sort((a, b) => a.hz - b.hz);
}

export function wireAudioFrequency(axes, { get, set, reset, ceiling = 20000 }) {
    const names = { lower: t('Untere Audiofrequenz'), middle: t('Audio-Frequenzbereich verschieben'), upper: t('Obere Audiofrequenz') };
    const handles = new Map(), number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
    let drag = null;
    for (const axis of axes) {
        const parts = {};
        for (const part of ['lower', 'middle', 'upper']) {
            const handle = document.createElement('div'); handle.className = 'frequency-zone'; handle.dataset.frequencyPart = part; handle.tabIndex = 0;
            handle.setAttribute('role', 'slider'); handle.setAttribute('aria-orientation', 'horizontal'); handle.setAttribute('aria-label', names[part]);
            axis.append(handle); parts[part] = handle;
        }
        handles.set(axis, parts);
    }
    const refresh = () => {
        const bounds = get(), ratio = bounds.max / bounds.min;
        for (const parts of handles.values()) for (const [part, handle] of Object.entries(parts)) {
            const value = part === 'lower' ? bounds.min : part === 'upper' ? bounds.max : Math.sqrt(bounds.min * bounds.max);
            handle.setAttribute('aria-valuenow', String(Math.round(value)));
            handle.setAttribute('aria-valuemin', String(part === 'upper' ? bounds.min + 50 : part === 'middle' ? Math.ceil(Math.max(20, 50 / (ratio - 1)) * Math.sqrt(ratio)) : 20));
            handle.setAttribute('aria-valuemax', String(part === 'lower' ? bounds.max - 50 : part === 'middle' ? Math.floor(ceiling / Math.sqrt(ratio)) : ceiling));
            handle.setAttribute('aria-valuetext', part === 'middle' ? tr`${number.format(bounds.min)} bis ${number.format(bounds.max)} Hz` : `${number.format(value)} Hz`);
        }
    };
    const move = (event, current = drag) => {
        if (current?.id !== event.pointerId || (event.clientX === current.x && !current.moved)) return;
        current.moved = true; set(dragAudioFrequency(current.bounds, current.part, event.clientX - current.x, current.width, ceiling)); refresh();
    };
    const finish = (event, cancel = false) => {
        if (drag?.id !== event.pointerId) return;
        const current = drag; drag = null;
        if (cancel) { if (current.moved) set(current.bounds); } else move(event, current);
        const { axis, id } = current; delete axis.dataset.activePart; refresh();
        if (axis.hasPointerCapture(id)) axis.releasePointerCapture(id);
    };
    wirePointerDrag({ getDrag: () => drag, move, finish });
    for (const axis of axes) {
        axis.addEventListener('pointerdown', event => {
            if (event.button !== 0 || drag) return;
            const rect = axis.getBoundingClientRect(), part = audioFrequencyPart(event.clientX - rect.left, rect.width);
            event.preventDefault(); handles.get(axis)[part].focus({ preventScroll: true });
            drag = { axis, id: event.pointerId, pointerType: event.pointerType, x: event.clientX, width: rect.width, part, bounds: get(), moved: false };
            axis.setPointerCapture(event.pointerId); axis.dataset.activePart = part;
        });
        axis.addEventListener('dblclick', () => { reset(); refresh(); });
        axis.addEventListener('keydown', event => {
            if (event.key === 'Escape' && drag) { event.preventDefault(); finish({ pointerId: drag.id }, true); return; }
            const steps = { ArrowLeft: -1, ArrowRight: 1, PageDown: -5, PageUp: 5 };
            if (!(event.key in steps) && event.key !== 'Home') return;
            event.preventDefault();
            if (event.key === 'Home') reset();
            else { const bounds = get(); set(adjustAudioFrequency(bounds, event.target.dataset.frequencyPart || 'middle', Math.log(bounds.max / bounds.min) * steps[event.key] / 100, ceiling)); }
            refresh();
        });
    }
    refresh();
    return { refresh };
}
