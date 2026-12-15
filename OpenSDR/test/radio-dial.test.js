import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { airCarrier, dialEntries, dialPlan, stationIndex } from '../src/radio-dial-data.js';
import { dialLabels, dialSpan, initRadioDial, needsGermanData, paintDial } from '../src/radio-dial.js';
import { normalizePreferences } from '../src/preferences.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

const data = JSON.parse(readFileSync(new URL('../public/radio-dial-de.json', import.meta.url)));
const plan = dialPlan('1', 'DE');
const list = (min, max, extra) => dialEntries({ min, max, country: 'DE', data, plan, ...extra });
const at = (hz, extra) => list(hz, hz, extra);
const measure = s => s.length * 6;

test('Radioskala bildet den Ausschnitt der HF-Achse beim Abstimmen und Zoomen ab', () => {
    const band = plan.bands.find(b => b.id === 'ham-80');
    const project = (min, max) => dialSpan(band.low, band.high, { min, max }, 800);
    assert.deepEqual(project(3400000, 4200000), { left: 100, right: 400, before: false, after: false });
    assert.deepEqual(project(3450000, 4250000), { left: 50, right: 350, before: false, after: false });
    assert.deepEqual(project(3550000, 3650000), { left: 0, right: 800, before: true, after: true });
    assert.equal(plan.bands.filter(b => b.group === 'sw').length, 15);
    assert.equal(plan.bands.find(b => b.id === 'sw-11').name, '11 m · Rundfunk');
    assert.equal(plan.bands.find(b => b.id === 'fm').name, 'UKW-Radio');
    const entries = [{ hz: 3550000, width: 9000, rank: 1, name: 'Ort', details: ['Ort'] }];
    const point = (min, max) => dialLabels(entries, { min, max }, 3550000, 800, 1, measure)[0];
    assert.equal(point(3400000, 4200000).x, 150);
    assert.equal(point(3450000, 4250000).x, 100);
    assert.equal(point(3450000, 3850000).x, 200);
});

test('Region 1 trennt typische Betriebsarten und FT8-Fenster und respektiert Landesgrenzen', () => {
    const mode = hz => plan.modes.filter(m => hz >= m.low && hz < m.high).map(m => m.name);
    assert.deepEqual(mode(3530000), ['CW']);
    assert.deepEqual(mode(3573000), ['FT8']);
    assert.deepEqual(mode(3576000), ['DIG']);
    assert.deepEqual(mode(3700000), ['SSB']);
    assert.deepEqual(mode(14075000), ['FT8']);
    assert.deepEqual(mode(432175000), ['FT8']);
    assert.equal(at(3574500)[0].width, 3000);
    const us = dialPlan('2', 'US');
    assert.equal(us.bands.find(b => b.id === 'ham-80').high, 4000000);
    assert.ok(!us.bands.some(b => b.group === 'bos'));
    assert.ok(!us.modes.some(m => m.name === 'SSB'));
    assert.ok(!plan.bands.some(b => b.group === 'bos' && b.low <= 80000000 && b.high >= 80000000));
    assert.deepEqual(at(74215000).map(r => r.name), ['BOS 347']);
    assert.deepEqual(at(74215000, { country: 'AT' }), []);
});

test('Deutsche Flugfunkdaten verorten 8,33-kHz-Kanaele am Traeger und behalten die Kanalbezeichnung', () => {
    assert.equal(airCarrier(118000), 118000000);
    assert.equal(airCarrier(118005), 118000000);
    assert.equal(airCarrier(118010), 118008333);
    assert.equal(airCarrier(118015), 118016667);
    assert.equal(airCarrier(118020), null);
    assert.ok(data.air.length >= 625 && new Set(data.air.map(row => row[1])).size >= 482);
    assert.ok(data.air.every(([khz]) => airCarrier(khz) >= 118000000 && airCarrier(khz) < 137000000));
    const frankfurt = at(119900000, { query: 'Frankfurt eddf' });
    assert.match(frankfurt[0].details[0], /EDDF TWR.*119\.905/);
    assert.equal(at(118250000, { query: 'Freiburg' })[0].name, 'EDTF INFO');
    assert.deepEqual(at(119900000, { country: 'AT' }), []);
});

test('Binnenfunk trennt Duplexseiten und gruppiert Schleusen pro Kanal, AIS bleibt eigenstaendig', () => {
    assert.ok(Object.values(data.locks).flat().length >= 205);
    const query = 'Schleuse Iffezheim';
    assert.match(at(156200000, { query })[0].details[0], /K04 · Schiff · Schleuse Iffezheim/);
    assert.match(at(160800000, { query })[0].details[0], /K04 · Landfunkstelle · Schleuse Iffezheim/);
    assert.ok(at(160800000)[0].details.length >= 2);
    assert.equal(at(160800000, { country: 'CH' })[0].name, 'K04');
    assert.equal(at(161975000)[0].name, 'AIS 1');
    assert.equal(at(162025000)[0].name, 'AIS 2');
    assert.equal(at(156525000)[0].name, 'K70 · DSC');
});

test('Senderindex filtert nach UTC samt Tageswechsel und veraendert die Senderliste nicht', () => {
    const rows = [{ khz: 6100, station: 'Nacht', start: 1380, end: 60, days: 'Mo' },
        { khz: 6000, station: 'Tag', start: 480, end: 600, days: '' }];
    const index = stationIndex(rows);
    assert.equal(index[0], rows[1]);
    const now = new Date('2026-12-15T00:15:00Z');
    assert.deepEqual(list(5900000, 6200000, { now, index }).map(r => r.name), ['Nacht']);
    assert.deepEqual(list(5900000, 6200000, { now: new Date('2026-12-16T00:15:00Z'), index }), []);
    assert.deepEqual(at(6000000, { now, index }), []);
});

test('UKW-Ortsfilter, Testsignal, eigene Favoriten und dekodierter Name auf derselben Frequenz', () => {
    assert.ok(data.fm.length >= 103);
    assert.equal(at(93100000, { query: 'berlin' })[0].name, 'Inforadio');
    assert.equal(at(93100000, { country: 'CH' }).length, 0);
    const hz = 99500000;
    const favorites = [{ hz, name: 'Favorit', mode: 'WBFM' }];
    assert.equal(at(hz, { favorites })[0].name, 'Favorit');
    assert.equal(at(hz, { demo: true })[0].name, 'TESTFM');
    const live = { name: 'RDS', width: 150000 };
    const [item] = at(hz, { favorites, live, hz });
    assert.equal(item.name, 'RDS');
    assert.equal(item.details[0], 'RDS');
    assert.ok(item.details.includes('Favorit'));
});

test('Dichte Kanalbelegung laesst die abgestimmte Station und vermeidet Kollisionen', () => {
    const min = 118900000, max = 120900000, entries = list(min, max);
    const labels = dialLabels(entries, { min, max }, 119900000, 700, 3, measure);
    assert.ok(labels.length > 3 && labels.length < entries.length);
    assert.equal(labels[0].name, 'EDDF TWR');
    assert.ok(labels[0].active);
    for (const a of labels) {
        assert.ok(a.x1 >= 0 && a.x2 <= 700);
        for (const b of labels) {
            if (a === b) continue;
            if (a.lane !== b.lane) continue;
            assert.ok(a.right <= b.left || a.left >= b.right);
            assert.ok(a.stop <= b.start || b.stop <= a.start);
        }
    }
});

const context = {
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: text => ({ width: measure(text) }),
    setTransform() {}, clearRect() {}, fillRect() {}, fillText() {}, beginPath() {}, roundRect() {},
    fill() {}, stroke() {}, moveTo() {}, lineTo() {}
};

test('Senderrahmen, Betriebsart und Band stehen auf getrennten Ebenen', () => {
    const bounds = { min: 3540000, max: 3600000 };
    const hits = paintDial(context, 800, 116, bounds, plan, list(bounds.min, bounds.max), 3573000);
    const marker = hits.find(h => h.text.includes('USB 3573'));
    const mode = hits.find(h => h.text.startsWith('FT8'));
    const band = hits.find(h => h.text.startsWith('80 m'));
    const caption = hits.find(h => h !== marker && h.target === marker.target);
    assert.ok(caption.bottom < marker.top && marker.bottom < mode.top && mode.bottom < band.top);
    assert.equal(marker.bottom - marker.top, band.bottom - band.top);
    assert.equal(marker.target.hz, 3573000);
    assert.equal(marker.target.mode, 'USB');
    assert.ok(Math.abs(mode.right - mode.left - 40) < 1e-8);
    assert.equal(band.right - band.left, 800);
    assert.deepEqual(paintDial(context, 320, 100, bounds, { bands: [], modes: [] }, [], 3573000), []);
});

test('Schalter und Suchtext ueberleben Export und Import, alte Konfigurationen zeigen die Skala', () => {
    assert.equal(normalizePreferences({}).controls['radio-dial-enabled'], true);
    const controls = { 'radio-dial-enabled': false, 'radio-dial-search': 'EDDF' };
    const backup = createBackup({ preferences: { controls } });
    const saved = parseBackup(JSON.stringify(backup), createBackup({})).preferences.controls;
    assert.equal(saved['radio-dial-enabled'], false);
    assert.equal(saved['radio-dial-search'], 'EDDF');
});

test('Ortsdaten werden erst bei Bedarf geladen, beim Ausschalten wird die Zeichenflaeche freigegeben', async t => {
    assert.equal(needsGermanData('DE', { min: 3500000, max: 3800000 }), false);
    assert.equal(needsGermanData('CH', { min: 98000000, max: 100000000 }), false);
    const callbacks = [];
    const env = {
        requestAnimationFrame: fn => callbacks.push(fn), window: { devicePixelRatio: 2 },
        ResizeObserver: class { observe() {} }
    };
    for (const [key, value] of Object.entries(env)) {
        const original = Object.getOwnPropertyDescriptor(globalThis, key);
        globalThis[key] = value;
        t.after(() => { if (original) Object.defineProperty(globalThis, key, original); else delete globalThis[key]; });
    }
    const canvas = { hidden: true, clientHeight: 116, getContext: () => context };
    const toggle = { checked: false, addEventListener() {} };
    const search = { hidden: false, value: '', addEventListener() {} };
    const state = { bounds: { min: 3500000, max: 3800000 }, hz: 3573000, region: '1', country: 'DE', stations: [] };
    let loads = 0;
    const dial = initRadioDial({ canvas, waterfall: { clientWidth: 800, clientHeight: 300 }, toggle, search,
        read: () => state, load: async () => { loads++; return data; } });
    assert.equal(callbacks.length, 0);
    toggle.checked = true; dial.refresh(); callbacks.shift()();
    assert.equal(loads, 0);
    assert.equal(canvas.height, 232);
    assert.match(dial.detail(.5, .96), /80 m/);
    assert.equal(dial.detail(.5, .50), undefined);
    assert.equal(dial.target(.5, .96), undefined);
    assert.equal(dial.target(.25, 1 - 51 / 300).hz, 3573000);
    state.bounds = { min: 118900000, max: 120900000 }; state.hz = 119900000;
    dial.refresh(); dial.refresh(); assert.equal(callbacks.length, 1); callbacks.shift()();
    await Promise.resolve(); callbacks.shift()();
    assert.equal(loads, 1);
    dial.refresh(); callbacks.shift()(); assert.equal(loads, 1);
    toggle.checked = false; dial.refresh();
    assert.ok(search.hidden && canvas.hidden && canvas.width === 0);
    assert.equal(dial.detail(.5, .96), undefined);
});

test('Ueberlappende UKW-Rahmen haben getrennte Zeilen und treffen beide exakten Frequenzen', () => {
    const bounds = { min: 99000000, max: 100000000 };
    const favorites = [99500000, 99600000].map((hz, i) => ({ hz, name: 'FM ' + i, mode: 'WBFM' }));
    const rows = list(bounds.min, bounds.max, { favorites, data: null });
    const hits = paintDial(context, 800, 116, bounds, plan, rows, favorites[0].hz);
    const frames = hits.filter(h => h.target && h.bottom - h.top === 18);
    assert.equal(frames.length, 2);
    const [a, b] = frames;
    assert.ok(a.right > b.left && b.right > a.left);
    assert.ok(a.bottom <= b.top || b.bottom <= a.top);
    assert.deepEqual(frames.map(f => f.target.hz), favorites.map(f => f.hz));
    assert.ok(frames.every(f => f.target.mode === 'WBFM'));
});

test('Zwei Betriebsarten auf einer Frequenz sind einzeln waehlbar, kleine Ansichten zaehlen weitere Eintraege', () => {
    const bounds = { min: 3500000, max: 3600000 }, hz = 3550000;
    const favorites = ['CW', 'LSB'].map(mode => ({ hz, name: 'Test ' + mode, mode }));
    const rows = at(hz, { favorites });
    const labels = dialLabels(rows, bounds, hz, 800, 2, measure);
    assert.deepEqual(labels.map(r => [r.lane, r.target.mode, r.text]), [[0, 'CW', 'Test CW'], [1, 'LSB', 'Test LSB']]);
    assert.equal(dialLabels(rows, bounds, hz, 800, 1, measure)[0].text, 'Test CW +1');
    const locks = dialLabels(at(160800000), { min: 160700000, max: 160900000 }, 160800000, 700, 2, measure);
    assert.deepEqual(locks.map(r => r.name), ['K04 · Bahnitz', 'K04 · Iffezheim']);
});

test('Abstimmziel enthaelt Modus, genaue Traegerfrequenz und gespeicherten DAB-Dienst', () => {
    const air = at(119900000, { query: 'EDDF' })[0].target;
    assert.equal(air.hz, 119900000);
    assert.equal(air.mode, 'AM');
    assert.equal(at(160800000)[0].target.mode, 'NBFM');
    assert.equal(at(74215000)[0].target.mode, 'NBFM');
    const hz = 178352000;
    const dab = at(hz, { favorites: [{ hz, name: 'Test', service: 123, mode: 'DAB' }] })[0].target;
    assert.equal(dab.mode, 'DAB');
    assert.equal(dab.service, 123);
    for (const [language, mode] of [['-CW', 'CW'], ['-USB', 'USB'], ['-LSB', 'LSB'], ['D', 'AM']]) {
        const station = { khz: 6000, station: 'Radio', language, start: 0, end: 1440, days: '' };
        const target = at(6000000, { index: [station] })[0].target;
        assert.equal(target.mode, mode);
        assert.equal(target.station, station);
    }
});
