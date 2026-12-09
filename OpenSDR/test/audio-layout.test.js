import test from 'node:test';
import assert from 'node:assert/strict';
import { initAudioSplit } from '../src/audio-layout.js';

function fixture(height, percentage, run) {
    class Element {
        constructor() { this.listeners = {}; this.attributes = {}; this.style = {}; this.classList = { add() {}, remove() {} }; }
        addEventListener(name, callback) { this.listeners[name] = callback; }
        setAttribute(name, value) { this.attributes[name] = value; }
        focus() {}
        setPointerCapture(id) { this.pointer = id; }
        hasPointerCapture(id) { return this.pointer === id; }
        releasePointerCapture() { this.pointer = null; }
        fire(name, event = {}) { this.listeners[name]({ button: 0, pointerId: 1, preventDefault() {}, ...event }); }
    }
    const area = new Element(), splitter = new Element(), input = new Element();
    area.clientHeight = height; input.value = percentage;
    area.closest = () => ({ getBoundingClientRect: () => ({ height: area.clientHeight + 344 }) });
    const oldDocument = globalThis.document, oldObserver = globalThis.ResizeObserver;
    let resize, writes = 0;
    globalThis.document = { getElementById: id => ({ 'audio-plots': area, 'audio-splitter': splitter, 'audio-split': input })[id] };
    globalThis.ResizeObserver = class { constructor(callback) { resize = callback; } observe() {} };
    try {
        initAudioSplit(() => writes++);
        run({ area, splitter, input, resize: next => { area.clientHeight = next; resize(); }, writes: () => writes });
    } finally { globalThis.document = oldDocument; globalThis.ResizeObserver = oldObserver; }
}

test('Audio-Trenner sperrt bei Mindesthoehe alle Eingaben und behaelt die gespeicherte Aufteilung', () => {
    for (const height of [0, 227, 236]) fixture(height, 70, ({ area, splitter, input, resize, writes }) => {
        assert.equal(splitter.attributes['aria-disabled'], 'true'); assert.equal(splitter.tabIndex, -1);
        splitter.fire('pointerdown', { clientY: 100 }); splitter.fire('pointermove', { clientY: 300 }); splitter.fire('pointerup', { clientY: 300 });
        for (const key of ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home']) splitter.fire('keydown', { key });
        splitter.fire('dblclick');
        assert.equal(input.value, 70); assert.equal(writes(), 0); assert.equal(splitter.pointer, undefined);
        resize(834);
        assert.equal(splitter.attributes['aria-disabled'], 'false'); assert.equal(splitter.tabIndex, 0);
        assert.equal(area.style.gridTemplateRows, '560px 34px 240px');
        splitter.fire('keydown', { key: 'ArrowDown' }); assert.equal(input.value, 72);
        splitter.fire('dblclick'); assert.equal(input.value, 50);
    });
});

test('Audio-Trenner bricht beim Verkleinern einen laufenden Zug ab und verhindert Aenderungen durch blossen Klick', () => {
    fixture(834, 70, ({ splitter, input, resize, writes }) => {
        splitter.fire('pointerdown', { clientY: 100 }); splitter.fire('pointerup', { clientY: 100 });
        assert.equal(writes(), 0);
        splitter.fire('pointerdown', { clientY: 100 }); splitter.fire('pointermove', { clientY: 180 });
        assert.equal(input.value, 80);
        resize(227); assert.equal(input.value, 70); assert.equal(splitter.pointer, null);
        splitter.fire('pointerup', { clientY: 200 }); assert.equal(input.value, 70);
        resize(834); assert.equal(splitter.attributes['aria-valuenow'], '70');
    });
});
