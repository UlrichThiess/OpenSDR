import { t } from './i18n.js';
import { wirePointerDrag } from './pointer-drag.js';

export const spectrumAngle = value => Number.isFinite(value) ? Math.max(-45, Math.min(45, Math.round(value))) : 0;

export function initSpectrumPerspective({ field, handle, view, onChange }) {
    const track = handle.parentElement, area = track.parentElement;
    let drag = null;
    const refresh = () => {
        const angle = spectrumAngle(Number(field.value));
        track.style.setProperty('--perspective-position', `${(angle + 45) / 90 * 100}%`);
        handle.setAttribute('aria-valuenow', String(angle));
        handle.setAttribute('aria-valuetext', `${angle}°`);
        handle.dataset.help = `${angle}° · ${t('Fluchtpunkt verschieben · Doppelklick: Mitte')}`;
    };
    const set = value => { field.value = String(spectrumAngle(value)); refresh(); };
    const move = event => {
        if (drag?.id !== event.pointerId || !Number.isFinite(event.clientX)) return;
        set(drag.angle + (event.clientX - drag.x) / drag.width * 90);
    };
    const finish = (event, cancel = false) => {
        if (drag?.id !== event.pointerId) return;
        const previous = drag;
        if (cancel) set(previous.angle); else move(event);
        drag = null;
        if (handle.hasPointerCapture(previous.id)) handle.releasePointerCapture(previous.id);
        onChange();
    };
    handle.addEventListener('pointerdown', event => {
        if (event.button !== 0 || field.disabled || drag) return;
        event.preventDefault(); event.stopPropagation();
        const width = track.getBoundingClientRect().width;
        if (width <= 0) return;
        drag = { id: event.pointerId, pointerType: event.pointerType, x: event.clientX, width, angle: Number(field.value) };
        handle.setPointerCapture(event.pointerId); handle.focus({ preventScroll: true });
    });
    wirePointerDrag({ getDrag: () => drag, move, finish });
    handle.addEventListener('keydown', event => {
        if (event.key === 'Escape' && drag) { event.preventDefault(); finish({ pointerId: drag.id }, true); return; }
        if (field.disabled) return;
        const current = Number(field.value), step = event.shiftKey ? 5 : 1;
        const value = { ArrowLeft: current - step, ArrowRight: current + step, Home: -45, End: 45 }[event.key];
        if (value === undefined) return;
        event.preventDefault(); event.stopPropagation(); set(value); onChange();
    });
    handle.addEventListener('dblclick', event => {
        if (field.disabled) return;
        event.preventDefault(); event.stopPropagation(); set(0); onChange();
    });
    field.addEventListener('input', () => {
        if (field.value !== '' && Number.isFinite(Number(field.value))) { set(Number(field.value)); onChange(); }
    });
    field.addEventListener('change', () => { set(Number(field.value)); onChange(); });
    const updateView = () => {
        if (drag) finish({ pointerId: drag.id }, true);
        const enabled = view.value === '3d';
        area.hidden = !enabled; field.disabled = !enabled; handle.disabled = !enabled;
        refresh();
    };
    view.addEventListener('change', updateView);
    updateView();
}
