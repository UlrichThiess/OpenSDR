import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLevelBounds, levelScalePart, dragLevelBounds, adjustLevelBounds, wireLevelScale } from '../src/level-scale.js';
import { normalizePreferences } from '../src/preferences.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

test('Jedes Drittel aendert nur seine Grenze; die Mitte behaelt den Abstand bei', () => {
    const initial = { min: -90, max: 0 };
    assert.equal(levelScalePart(20, 300), 'upper'); assert.equal(levelScalePart(150, 300), 'middle'); assert.equal(levelScalePart(290, 300), 'lower');
    assert.deepEqual(dragLevelBounds(initial, 'upper', -50, 300), { min: -90, max: -15 });
    assert.deepEqual(dragLevelBounds(initial, 'lower', 50, 300), { min: -75, max: 0 });
    assert.deepEqual(dragLevelBounds(initial, 'middle', 50, 300), { min: -75, max: 15 });
    assert.deepEqual(dragLevelBounds(initial, 'middle', -50, 300), { min: -105, max: -15 });
});

test('Grenzen kreuzen sich nicht; gemeinsame Verschiebung erhaelt den Bereich auch am Anschlag', () => {
    const initial = { min: -90, max: 0 };
    assert.deepEqual(dragLevelBounds(initial, 'upper', -1000, 100), { min: -90, max: -80 });
    assert.deepEqual(dragLevelBounds(initial, 'lower', 1000, 100), { min: -10, max: 0 });
    assert.deepEqual(adjustLevelBounds(initial, 'middle', 1000), { min: 30, max: 120 });
    assert.deepEqual(adjustLevelBounds(initial, 'middle', -1000), { min: -360, max: -270 });
    assert.deepEqual(resolveLevelBounds(null, null, initial), initial);
    assert.deepEqual(resolveLevelBounds(20, 10, initial), { min: 0, max: 10 });
});

test('Manuelle RF-/Audio-Grenzen und Automatik ueberstehen Teilimport und alte Sicherungen', () => {
    const current = createBackup({ preferences: { scope: { spectrumMin: -112, spectrumMax: -32, audioMin: -70, audioMax: -10 } }, layout: null, favorites: [] });
    const partial = parseBackup('{"preferences":{"scope":{"audioMax":-5}}}', current);
    assert.equal(partial.preferences.scope.audioMax, -5); assert.equal(partial.preferences.scope.audioMin, -70);
    assert.equal(partial.preferences.scope.spectrumMin, -112); assert.equal(partial.preferences.scope.spectrumMax, -32);
    const old = normalizePreferences({ scope: { levelOffset: -17 }, controls: { 'audio-level-offset': 10 } });
    assert.equal(old.scope.spectrumMin, null); assert.equal(old.scope.audioMax, null);
    assert.deepEqual(resolveLevelBounds(old.scope.audioMin, old.scope.audioMax, { min: -80, max: 10 }), { min: -80, max: 10 });
});

test('Ein Zug bleibt in seiner Startzone; Abbruch stellt vorherige Automatik wieder her', () => {
    class Element {
        constructor() { this.listeners = {}; this.dataset = {}; this.attributes = {}; this.children = []; this.classList = { add() {} }; }
        setAttribute(name, value) { this.attributes[name] = value; }
        append(child) { this.children.push(child); }
        addEventListener(name, callback) { this.listeners[name] = callback; }
        getBoundingClientRect() { return { top: 100, height: 300 }; }
        setPointerCapture(id) { this.pointer = id; }
        hasPointerCapture(id) { return this.pointer === id; }
        releasePointerCapture() { this.pointer = null; }
        focus() {}
        fire(name, event) { this.listeners[name]({ button: 0, pointerId: 1, preventDefault() {}, ...event }); }
    }
    const originalDocument = globalThis.document;
    globalThis.document = { createElement: () => new Element() };
    try {
        const axis = new Element(); let stored = null;
        wireLevelScale(axis, { get: () => stored || { min: -90, max: 0 }, set: value => { stored = value; }, reset: () => { stored = null; }, capture: () => stored, restore: value => { stored = value; } });
        axis.fire('pointerdown', { clientY: 120 });
        axis.fire('pointermove', { clientY: 370 });
        assert.deepEqual(stored, { min: -90, max: 75 });
        axis.fire('pointermove', { pointerId: 2, clientY: 150 }); assert.equal(stored.max, 75);
        axis.fire('pointercancel', { clientY: 370 }); assert.equal(stored, null);
        axis.fire('pointerdown', { clientY: 390 }); axis.fire('pointerup', { clientY: 390 }); assert.equal(stored, null);
        axis.fire('keydown', { key: 'ArrowUp', target: axis.children[2] }); assert.deepEqual(stored, { min: -91, max: 0 });
        axis.fire('keydown', { key: 'Home', target: axis.children[2] }); assert.equal(stored, null);
    } finally { if (originalDocument === undefined) delete globalThis.document; else globalThis.document = originalDocument; }
});
