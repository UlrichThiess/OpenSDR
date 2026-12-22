import test from 'node:test';
import assert from 'node:assert/strict';
import { ScopeLevels } from '../src/scope.js';
import { dabStationRows, stationMatches } from '../src/stations.js';
import { normalizeLayout } from '../src/layout.js';
import { licensePage } from '../scripts/license-page.mjs';
import { readFileSync } from 'node:fs';

test('DAB-Skala nimmt Rauschen ausserhalb des breiten Signals als Bezug', () => {
    const spectrum = new Float32Array(4096).fill(-50);
    spectrum.fill(-95, 1536, 2560); // nach FFT-Umsortierung beide aeusseren Bereiche
    const digital = new ScopeLevels(4096), analog = new ScopeLevels(4096);
    digital.update(spectrum, .1, 1.2, true); analog.update(spectrum, .1);
    assert.equal(digital.floor, -95); assert.equal(analog.floor, -50);
    const relative = (-50 - (digital.floor - 5)) / digital.range;
    assert.ok(relative > .7 && relative < .95);
    assert.deepEqual([...digital.raw], [...analog.raw]);
});

test('Neue Layouts platzieren DAB nach Betriebsart; gespeicherte eigene Positionen bleiben', () => {
    const standard = normalizeLayout(null); assert.equal(standard.left[standard.left.indexOf('mode') + 1], 'dab');
    const old = normalizeLayout({ top: ['mode'], main: ['spectrum'], left: [] }); assert.deepEqual(old.top, ['mode', 'dab', 'dvb', 'video', 'rtty', 'rds', 'tmc']);
    const own = normalizeLayout({ bottom: ['dab'], left: ['mode'], main: ['rds'] }); assert.deepEqual(own.bottom, ['dab', 'dvb', 'video', 'rtty']);
    assert.deepEqual(normalizeLayout(own), own);
});

test('DAB-Senderliste zeigt nur dekodierte Programme und sucht nach Name, Kanal, Ensemble, Frequenz', () => {
    const rows = dabStationRows([{ sid: 1, start: 0, label: 'Station A', format: 'DAB+' }, { sid: 2, start: 36, label: 'Station B', format: 'DAB' }, { sid: 1, start: 0, label: 'doppelt', format: 'DAB+' }, { sid: 3, label: 'noch unvollstaendig', format: '?' }], 220352000, 'Ensemble Test', '11C');
    assert.equal(rows.length, 2); assert.equal(rows[1].service, 2);
    for (const term of ['Station A', '11C', 'Ensemble Test', '220.352', '220,352 MHz']) assert.ok(stationMatches(rows[0], term), term);
    assert.ok(!stationMatches(rows[0], 'BBC')); assert.deepEqual(dabStationRows([], 178352000), []);
});

test('Lizenzseite formatiert Hinweise als HTML und bettet unverfaelschte Texte sicher ein', () => {
    const notices = readFileSync(new URL('../THIRD_PARTY_NOTICES.md', import.meta.url), 'utf8');
    const html = licensePage(notices, [['Test <Name>', '<script>bad()</script>']]);
    assert.match(html, /<h1>Lizenzhinweise und Datenquellen<\/h1>/);
    assert.match(html, /<table>/); assert.match(html, /<ul>/); assert.match(html, /target="_blank" rel="noopener"/);
    assert.match(html, /<summary>Test &lt;Name&gt;<\/summary>/);
    assert.ok(!html.includes('<script>bad()'));
    assert.match(html, /&lt;script&gt;bad\(\)&lt;\/script&gt;/);
});
