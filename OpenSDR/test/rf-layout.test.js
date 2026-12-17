import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLayout, migrateRfLayout } from '../src/layout.js';
import { normalizePreferences } from '../src/preferences.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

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
    assert.equal(normalizePreferences({ controls: { 'rf-split': -1 } }).controls['rf-split'], 0);
    assert.equal(normalizePreferences({ controls: { 'rf-split': 200 } }).controls['rf-split'], 100);
    assert.equal(normalizePreferences({}).controls['rf-split'], 100 / 3);
});
