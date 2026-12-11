import { wirePointerDrag } from './pointer-drag.js';

// Rad-/Trackpad-Ereignisse sammeln statt jeden Impuls als Zoomstufe auszuwerten.
export class WheelZoom {
    constructor() { this.amount = 0; this.direction = 0; this.lastEvent = -Infinity; this.lastStep = -Infinity; }
    consume({ deltaY, deltaX = 0, deltaMode = 0 }, now) {
        if (!Number.isFinite(deltaY) || !deltaY || Math.abs(deltaX) > Math.abs(deltaY)) return 0;
        const direction = Math.sign(deltaY);
        if (now - this.lastEvent > 500 || direction !== this.direction) this.amount = 0;
        this.lastEvent = now; this.direction = direction;
        if (now - this.lastStep < 300) { this.amount = 0; return 0; }
        const pixels = Math.abs(deltaY) * (deltaMode === 1 ? 40 : deltaMode === 2 ? 120 : 1);
        this.amount += Math.min(100, pixels);
        if (this.amount < 120) return 0;
        this.amount = 0; this.lastStep = now;
        return -direction * .5;
    }
}

export function contrastFromDrag(initial, deltaY, height) {
    return Math.max(50, Math.min(200, Math.round(initial - deltaY * 150 / Math.max(60, height))));
}

// Pegelskala und Verlauf gemeinsam vertikal verschieben.
export function levelOffsetFromDrag(initial, deltaY, height, range) {
    return Math.max(-120, Math.min(120, Math.round(initial + deltaY / Math.max(60, height) * range)));
}

// Gleiche Maus-/Tastaturbedienung fuer Audio-Pegelskala und Farbband.
export function wireVerticalScale(element, { get, set, fromDrag, home, end = home, reset = home, direction = 1, step = 1 }) {
    let drag = null;
    element.addEventListener('pointerdown', event => {
        if (event.button !== 0 || drag) return;
        event.preventDefault(); element.focus();
        drag = { id: event.pointerId, pointerType: event.pointerType, y: event.clientY, value: get(), height: element.getBoundingClientRect().height };
        element.setPointerCapture(event.pointerId); element.classList.add('adjusting');
    });
    const move = event => set(fromDrag(drag.value, event.clientY - drag.y, drag.height));
    const finish = (event, cancel = false) => {
        if (drag?.id !== event.pointerId) return;
        const previous = drag; drag = null;
        set(cancel ? previous.value : fromDrag(previous.value, event.clientY - previous.y, previous.height));
        element.classList.remove('adjusting');
        if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
    };
    wirePointerDrag({ getDrag: () => drag, move, finish });
    element.addEventListener('dblclick', () => set(reset));
    element.addEventListener('keydown', event => {
        if (event.key === 'Escape' && drag) { event.preventDefault(); finish({ pointerId: drag.id }, true); return; }
        const steps = { ArrowUp: step, ArrowDown: -step, PageUp: step * 5, PageDown: -step * 5 };
        if (!(event.key in steps) && !['Home', 'End'].includes(event.key)) return;
        event.preventDefault(); set(event.key === 'Home' ? home : event.key === 'End' ? end : get() + steps[event.key] * direction);
    });
}
