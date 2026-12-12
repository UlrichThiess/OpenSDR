import test from 'node:test';
import assert from 'node:assert/strict';
import { initSpectrumPerspective } from '../src/spectrum-perspective.js';

function fixture(run) {
    const saved = globalThis.window;
    class Element {
        constructor() { this.dataset = {}; this.listeners = {}; this.attributes = {}; this.style = { setProperty: (key, value) => { this.style[key] = value; } }; }
        addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
        setAttribute(name, value) { this.attributes[name] = value; }
        getBoundingClientRect() { return { width: 900 }; }
        setPointerCapture(id) { this.capture = id; }
        hasPointerCapture(id) { return this.capture === id; }
        releasePointerCapture() { this.capture = null; }
        focus() {}
        fire(name, values = {}) {
            const event = { pointerId: 7, pointerType: 'mouse', button: 0, buttons: 1, clientX: 100,
                preventDefault() {}, stopPropagation() {}, ...values };
            for (const listener of this.listeners[name] || []) listener(event);
        }
    }
    const window = new Element(), area = new Element(), track = new Element(), handle = new Element(), field = new Element(), view = new Element();
    handle.parentElement = track; track.parentElement = area; field.value = '0'; view.value = '3d';
    let saves = 0;
    globalThis.window = window;
    try { initSpectrumPerspective({ field, handle, view, onChange: () => saves++ }); run({ window, area, track, handle, field, view, saves: () => saves }); }
    finally { globalThis.window = saved; }
}

test('Griff und Menuewinkel synchronisieren; 2D deaktiviert nur die Eingabe und versteckt den Griff', () => fixture(({ area, track, handle, field, view }) => {
    assert.equal(area.hidden, false); assert.equal(field.disabled, false);
    field.value = '-25'; field.fire('input');
    assert.equal(handle.attributes['aria-valuenow'], '-25'); assert.equal(handle.attributes['aria-valuetext'], '-25°');
    assert.equal(track.style['--perspective-position'], `${20 / 90 * 100}%`);
    handle.fire('keydown', { key: 'ArrowRight' }); assert.equal(field.value, '-24');
    handle.fire('keydown', { key: 'ArrowLeft', shiftKey: true }); assert.equal(field.value, '-29');
    handle.fire('keydown', { key: 'Home' }); assert.equal(field.value, '-45');
    handle.fire('keydown', { key: 'End' }); assert.equal(field.value, '45');
    handle.fire('dblclick'); assert.equal(field.value, '0');
    field.value = '900'; field.fire('input'); assert.equal(field.value, '45');
    field.value = ''; field.fire('change'); assert.equal(field.value, '0');
    view.value = '2d'; view.fire('change'); assert.equal(area.hidden, true); assert.equal(field.disabled, true);
    handle.fire('keydown', { key: 'End' }); assert.equal(field.value, '0');
    view.value = '3d'; view.fire('change'); assert.equal(area.hidden, false); assert.equal(field.disabled, false);
}));

test('Ziehen speichert beim Loslassen und springt bei verlorener Erfassung nicht zurueck', () => fixture(({ window, handle, field, saves }) => {
    handle.fire('pointerdown'); window.fire('pointermove', { clientX: 370 });
    assert.equal(field.value, '27'); assert.equal(saves(), 0);
    window.fire('pointerup', { clientX: 400 }); assert.equal(field.value, '30'); assert.equal(saves(), 1);
    window.fire('pointermove', { clientX: 800, buttons: 0 }); assert.equal(field.value, '30');
    handle.fire('pointerdown'); window.fire('pointermove', { clientX: -700 });
    assert.equal(field.value, '-45');
    window.fire('mouseup', { clientX: -200 }); assert.equal(field.value, '0'); assert.equal(saves(), 2);
    handle.fire('pointerdown'); window.fire('pointermove', { clientX: 400 }); window.fire('pointercancel'); assert.equal(field.value, '0');
    handle.fire('pointerdown'); window.fire('pointermove', { clientX: 400 }); handle.fire('keydown', { key: 'Escape' }); assert.equal(field.value, '0');
}));
