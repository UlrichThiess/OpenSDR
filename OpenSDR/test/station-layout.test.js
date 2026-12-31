import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeLayout } from '../src/layout.js';

test('Rechte Spalte im Standardlayout und nach dem Laden', () => {
    const defaults = normalizeLayout(null);
    assert.deepEqual(defaults.side, ['audio', 'stations', 'ft8', 'rtty', 'cw', 'sstv', 'wfax', 'stanag', 'dmr', 'navtex', 'dcf77', 'dgnss', 'adsb', 'ais', 'aprs', 'video']);
    assert.deepEqual(defaults.left, ['settings', 'presets', 'mode', 'dab', 'drm', 'dvb', 'rds', 'tmc', 'receiver']);
    for (const id of ['stations', 'ft8', 'rtty', 'cw', 'sstv', 'wfax', 'stanag', 'dmr', 'navtex', 'dcf77', 'dgnss', 'adsb', 'ais', 'aprs', 'video']) assert.equal(defaults.collapsed[id], true);
    assert.deepEqual(normalizeLayout(defaults), defaults);
    const custom = { ...defaults, left: [...defaults.left, 'bands'], side: ['ft8', 'stations', 'rtty', 'cw', 'sstv', 'wfax', 'stanag', 'dmr', 'navtex', 'dcf77', 'dgnss', 'adsb', 'ais', 'aprs', 'audio'], top: ['video'] };
    assert.deepEqual(normalizeLayout(custom), { ...custom, left: defaults.left });
});

test('Senderliste startet direkt mit Suche und Filter, Programmdaten bleiben fuer Live-Empfang', () => {
    const read = file => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
    const html = read('index.html');
    assert.doesNotMatch(html + read('main.js'), /station-live|station-heading|station-kind|station-description/);
    assert.ok(html.includes('id="station-search"'));
    assert.ok(html.includes('id="station-band"'));
    assert.doesNotMatch(html + read('main.js'), /Sender finden|Sender, Kanäle und Sendepläne|OpenSDR · EiBi · OnAir|OnAir UKW · lokale Kopien/);
});

test('DVB, TMC und Senderliste nutzen dieselbe Schriftgroesse in den Auswahllisten', () => {
    const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
    const group = css.split('}').find(rule => rule.includes('.dab-controls option'));
    for (const selector of ['.dab-controls', '.traffic-filter', '.stations-filter']) {
        assert.ok(group.includes(selector + ' select'));
        assert.ok(group.includes(selector + ' option'));
    }
    assert.match(group, /font-size:\s*14px\b/);
});

test('Abstimmung zeigt nur die Frequenz, der Sendername bleibt in der Kopfzeile', () => {
    const read = file => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
    assert.doesNotMatch(read('index.html') + read('main.js') + read('style.css'), /frequency-match|matchFrequency|selectedStation/);
    assert.match(read('index.html'), /id="station-name" class="header-station"/);
});
