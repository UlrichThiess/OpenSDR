import { wirePointerDrag } from './pointer-drag.js';

const sum = rows => rows.reduce((a, b) => a + b, 0);

// Beim Aendern der Fensterhoehe unten beginnen. Wachstum gehoert nur der letzten Zeile.
export function fitStack(rows, available, minima, maxima = []) {
    const total = Math.max(0, available), minimum = sum(minima);
    if (total < minimum) return minima.map(value => value * total / minimum);
    const result = rows.map((value, i) => Math.min(maxima[i] ?? Infinity, Math.max(minima[i], Number.isFinite(value) ? value : minima[i])));
    let excess = sum(result) - total;
    if (excess < 0) result[result.length - 1] -= excess;
    else for (let i = result.length - 1; i >= 0; i--) {
        const take = Math.min(excess, result[i] - minima[i]); result[i] -= take; excess -= take;
    }
    return result;
}

export function stackSplitterEnabled(rows, minima, index, maxima = []) {
    const canGrowAbove = rows[index] < (maxima[index] ?? Infinity) - .5
        && rows.some((value, i) => i > index && value > minima[i] + .5);
    const canGrowBelow = rows[index + 1] < (maxima[index + 1] ?? Infinity) - .5
        && rows.some((value, i) => i <= index && value > minima[i] + .5);
    return canGrowAbove || canGrowBelow;
}

// Ein Zug vergroessert nur eine Zeile. Nachbarn geben von nah nach fern Platz ab.
export function moveStackSplit(rows, minima, index, delta, maxima = []) {
    const result = [...rows], growing = delta >= 0 ? index : index + 1;
    let remaining = Math.min(Math.abs(delta), Math.max(0, (maxima[growing] ?? Infinity) - result[growing]));
    for (let i = delta >= 0 ? index + 1 : index; i >= 0 && i < rows.length; i += delta >= 0 ? 1 : -1) {
        const take = Math.min(remaining, Math.max(0, result[i] - minima[i]));
        result[i] -= take; result[growing] += take; remaining -= take;
    }
    return result;
}

export function initStackLayout({ area, splitters, minima, maxima = [], gaps, read, write, paint, reset, onChange }) {
    let rows = null, height = 0, drag = null, docking = false;
    const available = () => Math.max(0, area.clientHeight - gaps);
    const draw = () => {
        if (!rows) return;
        paint(rows);
        splitters.forEach((element, index) => {
            const enabled = stackSplitterEnabled(rows, minima, index, maxima);
            element.setAttribute('aria-disabled', String(!enabled)); element.tabIndex = enabled ? 0 : -1;
            element.setAttribute('aria-valuemin', String(sum(minima.slice(0, index + 1))));
            element.setAttribute('aria-valuemax', String(Math.min(sum(rows.slice(0, index).map((_, i) => maxima[i] ?? Infinity)) + (maxima[index] ?? Infinity), Math.max(0, sum(rows) - sum(minima.slice(index + 1))))));
            element.setAttribute('aria-valuenow', String(Math.round(sum(rows.slice(0, index + 1)))));
        });
    };
    const save = next => {
        const changed = !rows || next.some((value, i) => Math.abs(value - rows[i]) > .001);
        rows = next; draw();
        if (changed) { write(rows); onChange(); }
    };
    const render = () => {
        // Dock-Vorschauen duerfen die echte Aufteilung weder verkleinern noch speichern.
        if (docking || area.clientHeight <= 0) return;
        const nextHeight = available();
        if (!rows) { rows = fitStack(read(nextHeight), nextHeight, minima, maxima); height = nextHeight; }
        else if (height !== nextHeight) {
            if (drag) finish({ pointerId: drag.id }, true);
            height = nextHeight; save(fitStack(rows, height, minima, maxima));
        }
        draw();
    };
    const move = (event, current = drag) => {
        if (current?.id !== event.pointerId || !Number.isFinite(event.clientY)) return;
        save(moveStackSplit(current.rows, minima, current.index, event.clientY - current.y, maxima));
    };
    const finish = (event, cancel = false) => {
        if (drag?.id !== event.pointerId) return;
        const current = drag; drag = null;
        if (cancel) save(current.rows); else move(event, current);
        const element = splitters[current.index]; element.classList.remove('adjusting');
        if (element.hasPointerCapture(current.id)) element.releasePointerCapture(current.id);
    };
    wirePointerDrag({ getDrag: () => drag, move, finish });
    splitters.forEach((element, index) => {
        element.addEventListener('pointerdown', event => {
            if (event.button !== 0 || drag) return;
            render(); if (!rows || !stackSplitterEnabled(rows, minima, index, maxima)) return;
            event.preventDefault(); element.focus({ preventScroll: true });
            drag = { id: event.pointerId, pointerType: event.pointerType, index, y: event.clientY, rows: [...rows] };
            element.setPointerCapture(event.pointerId); element.classList.add('adjusting');
        });
        const restoreDefault = () => {
            render(); if (rows && stackSplitterEnabled(rows, minima, index, maxima)) save(moveStackSplit(rows, minima, index, reset(index, rows, height), maxima));
        };
        element.addEventListener('dblclick', restoreDefault);
        element.addEventListener('keydown', event => {
            if (event.key === 'Escape' && drag) { event.preventDefault(); finish({ pointerId: drag.id }, true); return; }
            const steps = { ArrowUp: -5, ArrowDown: 5, PageUp: -30, PageDown: 30 };
            if (!(event.key in steps) && event.key !== 'Home') return;
            event.preventDefault(); render();
            if (event.key === 'Home') restoreDefault();
            else if (rows && stackSplitterEnabled(rows, minima, index, maxima)) save(moveStackSplit(rows, minima, index, steps[event.key], maxima));
        });
    });
    // Ein abgebrochener aeusserer Zug stellt auch die innere Aufteilung wieder her.
    const panel = area.closest?.('.dock-panel');
    panel?.addEventListener('paneldockstart', () => {
        if (drag) finish({ pointerId: drag.id }, true);
        render(); docking = true;
    });
    panel?.addEventListener('paneldockend', () => { docking = false; render(); });
    let outerRows = null;
    panel?.addEventListener('panelresizestart', () => { render(); outerRows = rows && [...rows]; });
    panel?.addEventListener('panelresizeend', () => { outerRows = null; });
    panel?.addEventListener('panelresizecancel', () => {
        if (outerRows && area.clientHeight > 0) { height = available(); save(fitStack(outerRows, height, minima, maxima)); }
        outerRows = null;
    });
    new ResizeObserver(render).observe(area);
    render();
    return { render, rows: () => rows && [...rows], reload() {
        if (drag) finish({ pointerId: drag.id }, true);
        rows = outerRows = null;
        render();
    } };
}
