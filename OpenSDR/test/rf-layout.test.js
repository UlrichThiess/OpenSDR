import test from 'node:test';
import assert from 'node:assert/strict';
import { initRfSplit, rfSplitRows } from '../src/rf-layout.js';
import { normalizeLayout, migrateRfLayout } from '../src/layout.js';
import { normalizePreferences } from '../src/preferences.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

function fixture(height, percentage, run) {
    class Element {
        constructor() { this.listeners = {}; this.attributes = {}; this.style = {}; this.classList = { add() {}, remove() {} }; }
        addEventListener(name, callback) { this.listeners[name] = callback; }
        setAttribute(name, value) { this.attributes[name] = value; }
        getAttribute(name) { return this.attributes[name]; }
        focus() {}
        setPointerCapture(id) { this.pointer = id; }
        hasPointerCapture(id) { return this.pointer === id; }
        releasePointerCapture() { this.pointer = null; }
        fire(name, event = {}) { this.listeners[name]({ button: 0, pointerId: 1, preventDefault() {}, ...event }); }
    }
    const area = new Element(), splitter = new Element(), input = new Element();
    area.clientHeight = height; input.value = percentage;
    area.closest = () => ({ getBoundingClientRect: () => ({ height: area.clientHeight + 184 }) });
    const oldDocument = globalThis.document, oldObserver = globalThis.ResizeObserver;
    let resize, writes = 0;
    globalThis.document = { getElementById: id => ({ 'rf-plots': area, 'rf-splitter': splitter, 'rf-split': input })[id] };
    globalThis.ResizeObserver = class { constructor(callback) { resize = callback; } observe() {} };
    try {
        initRfSplit(() => writes++);
        run({ area, splitter, input, resize: next => { area.clientHeight = next; resize(); }, writes: () => writes });
    } finally { globalThis.document = oldDocument; globalThis.ResizeObserver = oldObserver; }
}

test('HF-Trenner verschiebt die gemeinsame Grenze ohne Sprung beim Anklicken', () => {
    fixture(834, 30, ({ area, splitter, input, writes }) => {
        assert.equal(area.style.gridTemplateRows, '240px 34px 560px');
        splitter.fire('pointerdown', { clientY: 300 }); splitter.fire('pointerup', { clientY: 300 });
        assert.equal(writes(), 0);
        splitter.fire('pointerdown', { clientY: 300 }); splitter.fire('pointermove', { clientY: 460 });
        splitter.fire('pointerup', { clientY: 460 });
        assert.equal(Number(input.value), 50);
        assert.equal(area.style.gridTemplateRows, '400px 34px 400px');
        assert.equal(splitter.pointer, null);
    });
});

test('HF-Trenner bricht Ziehen bei Escape, Zeigerabbruch und Groessenaenderung ab', () => {
    for (const cancel of ['Escape', 'pointercancel', 'lostpointercapture', 'resize']) {
        fixture(834, 30, ({ splitter, input, resize }) => {
            splitter.fire('pointerdown', { clientY: 300 }); splitter.fire('pointermove', { clientY: 460 });
            if (cancel === 'resize') resize(254);
            else if (cancel === 'Escape') splitter.fire('keydown', { key: cancel });
            else splitter.fire(cancel);
            assert.equal(Number(input.value), 30);
            splitter.fire('pointerup', { clientY: 500 }); assert.equal(Number(input.value), 30);
        });
    }
});

test('HF-Aufteilung behaelt den Wunschwert bei Mindesthoehe und erholt sich beim Vergroessern', () => {
    fixture(834, 70, ({ area, splitter, input, resize, writes }) => {
        resize(254);
        assert.equal(area.style.gridTemplateRows, '120px 34px 100px');
        assert.equal(splitter.attributes['aria-disabled'], 'true');
        for (const key of ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home']) splitter.fire('keydown', { key });
        splitter.fire('dblclick');
        assert.equal(Number(input.value), 70); assert.equal(writes(), 0);
        resize(834);
        assert.equal(area.style.gridTemplateRows, '560px 34px 240px');
        splitter.fire('keydown', { key: 'ArrowUp' }); assert.equal(Number(input.value), 68);
        splitter.fire('keydown', { key: 'PageDown' }); assert.equal(Number(input.value), 78);
        splitter.fire('keydown', { key: 'Home' }); assert.equal(Number(input.value), 30);
        splitter.fire('keydown', { key: 'ArrowDown' }); splitter.fire('dblclick');
        assert.equal(Number(input.value), 30);
    });
    for (const height of [0, 100, 254, 340, 834]) for (const percent of [NaN, -200, 30, 200]) {
        const rows = rfSplitRows(height, percent);
        assert.ok(rows.spectrum >= 0 && rows.waterfall >= 0);
        assert.equal(rows.spectrum + rows.waterfall, Math.max(0, height - 34));
    }
});

test('Alte getrennte Fenster werden einmalig zusammengefuehrt und behalten Position und Sichtbarkeit', () => {
    const old = { top: ['waterfall'], bottom: ['spectrum'], heights: { spectrum: 450, waterfall: 320 }, collapsed: { spectrum: true, waterfall: false } };
    const result = normalizeLayout(old);
    assert.deepEqual(result.top, []); assert.deepEqual(result.bottom, ['spectrum']);
    assert.equal(result.heights.spectrum, 770); assert.equal(result.collapsed.spectrum, false);
    assert.equal(result.heights.waterfall, undefined); assert.equal(result.collapsed.waterfall, undefined);
    assert.deepEqual(normalizeLayout(result), result);
    assert.deepEqual(migrateRfLayout(migrateRfLayout(old)), migrateRfLayout(old));
    assert.deepEqual(old.top, ['waterfall']);
    assert.deepEqual(normalizeLayout({ bottom: ['waterfall'] }).bottom, ['spectrum']);
    assert.equal(normalizeLayout({ collapsed: { spectrum: true, waterfall: true } }).collapsed.spectrum, true);
});

test('HF-Aufteilung und migrierte Teilimporte behalten ihre Werte in JSON-Sicherungen', () => {
    const base = createBackup({ preferences: { controls: { 'rf-split': 67 } }, layout: { top: ['spectrum'], heights: { spectrum: 800 } } });
    const loaded = parseBackup(JSON.stringify(base), createBackup({}));
    assert.equal(loaded.preferences.controls['rf-split'], 67);
    assert.equal(loaded.layout.heights.spectrum, 800);
    const partial = parseBackup('{"layout":{"bottom":["waterfall"]}}', base);
    assert.deepEqual(partial.layout.top, []); assert.deepEqual(partial.layout.bottom, ['spectrum']);
    assert.equal(partial.layout.heights.spectrum, 800);
    assert.equal(partial.preferences.controls['rf-split'], 67);
    assert.equal(normalizePreferences({ controls: { 'rf-split': -1 } }).controls['rf-split'], 10);
    assert.equal(normalizePreferences({ controls: { 'rf-split': 200 } }).controls['rf-split'], 90);
    assert.equal(normalizePreferences({}).controls['rf-split'], 30);
});
