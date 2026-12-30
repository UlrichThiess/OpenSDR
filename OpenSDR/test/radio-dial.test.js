import { hfdlFrequencies } from '../src/hfdl/stations.js';
import { regionalStations } from '../src/repeaters.js';
import { kiwiCountry } from '../src/kiwi-countries.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { airCarrier, dialEntries, dialPlan, localStationRows, stationIndex } from '../src/radio-dial-data.js';
import { dialLabels, dialSpan, initRadioDial, needsCountryData, paintDial } from '../src/radio-dial.js';
import { stationBandName, stationBandHelp, stationHelp, stationModeLabel, stationMapUrl } from '../src/station-view.js';
import { ftCatalogBands } from '../src/amateur.js';
import { matchingBands, bandSettings, bandForStation } from '../src/bands.js';
import { countries, europe, browserBandCountry } from '../src/band-plans.js';
import { matchingStations, mergeStations, stationMode } from '../src/stations.js';
import { dabChannels } from '../src/dab.js';
import { normalizePreferences } from '../src/preferences.js';
import { distanceKm, locatorBounds, locatorCountries, locatorRange, normalizeLocator } from '../src/locator.js';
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
    assert.equal(plan.bands.find(b => b.id === 'sw-11').name, '11 m Rundfunk');
    assert.equal(plan.bands.find(b => b.id === 'fm').name, 'UKW (VHF) Rundfunk');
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
    assert.deepEqual(mode(3576000), ['FT4']);
    assert.deepEqual(mode(3578000), ['DIG']);
    assert.deepEqual(mode(3700000), ['SSB']);
    assert.deepEqual(mode(14075000), ['FT8']);
    assert.deepEqual(mode(432175000), ['FT8']);
    assert.equal(at(3574500)[0].width, 3000);
    const us = dialPlan('2', 'US');
    assert.equal(us.bands.find(b => b.id === 'ham-80').high, 4000000);
    assert.ok(!us.bands.some(b => b.group === 'bos'));
    assert.ok(!us.modes.some(m => m.name === 'SSB'));
    assert.ok(plan.bands.some(b => b.id === 'bos-4' && b.low <= 80000000 && b.high >= 80000000));
    assert.deepEqual(at(80000000), []);
    assert.deepEqual(at(74215000).map(r => r.name), ['BOS 347']);
    assert.deepEqual(at(74215000, { country: 'AT' }), []);
});

test('AIS 1 und 2 waehlen auf Skala und Liste den Zweikanaldecoder',()=>{
    const input={region:'1',country:'DE',data};
    const band=matchingBands('marine').find(b=>b.id==='marine-ais');
    assert.equal(bandSettings(band,2400000).hz,162e6);
    assert.equal(band.mode,'AIS');
    const rows=localStationRows(input);
    for (const [khz,station] of [[161975,'AIS 1'],[162025,'AIS 2']]) {
        const matches=rows.filter(row=>row.station===station && row.khz===khz);
        assert.equal(matches.length,1);
        assert.equal(stationMode(matches[0]),'AIS');
        assert.equal(at(khz*1000,input)[0].target.mode,'AIS');
    }
});

test('ADS-B bietet je Datenkanal einen Treffer auf Skala und Liste mit passendem Decoder', () => {
    const input = {region:'1',country:'DE',data,worldAir:true,range:locatorRange('JN37TV',10)};
    const bands=matchingBands('air','ads-b');
    assert.deepEqual(bands.map(b=>b.id),['adsb']);
    const [combined]=bands;
    const settings=bandSettings(combined,2400000);
    assert.equal(settings.hz,1090e6);
    assert.equal(settings.partial,false);
    assert.equal(bandForStation(bands,1030e6,'ADS-B'),undefined);
    assert.ok(!plan.bands.some(b=>b.id==='adsb' && b.low<=1030e6 && b.high>=1030e6));
    assert.equal(normalizePreferences({controls:{'station-area':'air','station-band':'adsb-uat'}}).controls['station-band'],'adsb');
    const rows = matchingStations(localStationRows(input), {query:'adsb'});
    assert.deepEqual(rows.map(row=>row.khz),[978000,1090000]);
    for (const [khz,emission,query] of [[978000,'CPFSK','ADS-B UAT'],[1090000,'PPM','ADS-B 1090ES']]) {
        const row = rows.find(item=>item.khz===khz);
        assert.equal(stationMode(row),'ADS-B');
        assert.equal(stationModeLabel(row),'ADS-B');
        assert.equal(stationHelp(row).includes('MHz · '+emission),true);
        assert.doesNotMatch(stationHelp(row),/kein ADS-B-Decoder/);
        assert.equal(row.band,'adsb');
        assert.equal(bandForStation(bands,khz*1000,'ADS-B'),combined);
        assert.ok(stationBandHelp(combined).includes(emission));
        const band = plan.bands.find(b=>b.id===row.band && b.tuneHz===khz*1000);
        assert.equal(band.group,'air');
        assert.equal((band.low+band.high)/2,khz*1000);
        const entries=at(khz*1000,{...input,query});
        assert.equal(entries.length,1);
        assert.equal(entries[0].target.mode,'ADS-B');
        assert.equal(entries[0].target.hz,khz*1000);
        assert.equal(entries[0].help,stationHelp(row));
    }
    assert.equal(at(1030e6,{...input,query:'ADS-B'}).length,0);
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
    assert.match(at(156200000, { query })[0].details[0], /Kanal 04 · Schiff · Schleuse Iffezheim/);
    assert.match(at(160800000, { query })[0].details[0], /Kanal 04 · Landfunkstelle · Schleuse Iffezheim/);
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
    assert.deepEqual(list(5900000, 6200000, { now, index, currentOnly: false }).map(r => r.name), ['Tag','Nacht']);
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
    assert.ok(!item.details.includes('Favorit'));
    assert.ok(item.choices.some(c=>c.name==='Favorit'));
});

test('Dichte Kanalbelegung laesst die abgestimmte Station und vermeidet Kollisionen', () => {
    const min = 118900000, max = 120900000, entries = list(min, max);
    const labels = dialLabels(entries, { min, max }, 119900000, 700, 3, measure);
    assert.equal(labels.length, entries.length);
    assert.ok(labels.filter(l => l.text).length > 3);
    assert.equal(labels[0].name, 'EDDF TWR');
    assert.ok(labels[0].active);
    for (const a of labels) {
        if (a.text) assert.ok(a.x1 >= 0 && a.x2 <= 700);
        for (const b of labels) {
            if (a === b) continue;
            if (a.lane !== b.lane) continue;
            assert.ok(a.right <= b.left || a.left >= b.right);
            if (a.text && b.text && a.level === b.level) assert.ok(a.stop <= b.start || b.stop <= a.start);
        }
    }
});

const context = {
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: text => ({ width: measure(text) }),
    setTransform() {}, clearRect() {}, fillRect() {}, fillText() {}, beginPath() {}, roundRect() {},
    fill() {}, stroke() {}, moveTo() {}, lineTo() {}
};

test('Duenn markierte Empfangsfrequenz folgt dem Ausschnitt auch ohne Bandbelegung', () => {
    const lines = [], bounds = { min: 100000, max: 500000 };
    const ctx = { ...context, fillRect: (...args) => lines.push(args) };
    for (const hz of [200000, 500000, 99000, 501000]) {
        assert.deepEqual(paintDial(ctx, 800, 116, bounds, { bands: [], modes: [] }, [], hz), []);
    }
    assert.deepEqual(lines, [[200,0,1,116],[799,0,1,116]]);
    paintDial(ctx, 800, 116, { min: 3540000, max: 3600000 }, plan, list(3540000, 3600000), 3573000);
    const marker = lines.findIndex(([x,y,w,h]) => x === 440 && y === 0 && w === 1 && h === 116);
    assert.ok(marker >= 0);
    assert.ok(lines.slice(marker + 1).some(([, , , h]) => h === 14), 'Beschriftungen liegen vor der Frequenzlinie');
});

test('Nur verschiedene Bandbelegungen werden auf der Skala durch einen Punkt getrennt', () => {
    const texts = [];
    const ctx = { ...context, fillText(text) { texts.push(text); } };
    paintDial(ctx, 800, 116, { min:433.1e6, max:434.7e6 }, plan, [], 433.5e6);
    assert.ok(texts.includes('LPD433 . SRD 433 MHz . 70 cm Amateurfunk'));
    texts.length=0;
    paintDial(ctx, 800, 116, { min:500e6, max:510e6 }, plan, [], 505e6);
    assert.ok(texts.includes('DVB-T / T2 UHF'));
    texts.length=0;
    paintDial(ctx, 800, 116, { min:800e6, max:805e6 }, plan, [], 801e6);
    assert.ok(texts.includes('UHF'));
});

test('Die Radioskala zeigt Frequenzen und Wellenlaengen der ueberlappenden Baender', () => {
    const bounds = { min:432e6, max:433e6 };
    const hits = paintDial(context, 800, 116, bounds, plan, [], 432.5e6);
    const band = hits.find(h=>h.text.startsWith('70 cm'));
    assert.match(band.text,/430,000 MHz – 440,000 MHz\n68,182 cm – 69,767 cm/);
    assert.match(band.text,/UHF\n300,000 MHz – 3000,000 MHz\n10 cm – 100 cm/);
});

test('Senderrahmen, Betriebsart und Band stehen auf getrennten Ebenen', () => {
    const bounds = { min: 3540000, max: 3600000 };
    const hits = paintDial(context, 800, 116, bounds, plan, list(bounds.min, bounds.max), 3573000);
    const marker = hits.find(h => h.target && h.text === 'FT8\n\n3,573 MHz · FT8');
    const mode = hits.find(h => !h.target && h.text.startsWith('FT8'));
    const band = hits.find(h => h.text.startsWith('80 m'));
    const caption = hits.find(h => h !== marker && h.target === marker.target);
    assert.ok(caption.bottom < marker.top && marker.bottom < mode.top && mode.bottom < band.top);
    assert.equal(marker.bottom - marker.top, band.bottom - band.top);
    assert.equal(marker.target.hz, 3573000);
    assert.equal(marker.target.mode, 'FT8');
    // Auf 80 m beginnt FT4 bereits 2 kHz oberhalb der FT8-Dialfrequenz.
    assert.ok(Math.abs(mode.right - mode.left - 800*2000/60000) < 1e-8);
    assert.ok(hits.some(h => h.target?.mode === 'FT4' && h.target.hz === 3575000));
    assert.equal(band.right - band.left, 800);
    assert.deepEqual(paintDial(context, 320, 100, bounds, { bands: [], modes: [] }, [], 3573000), []);
});

test('Schalter und Suchtext ueberleben Export und Import, alte Konfigurationen zeigen die Skala', () => {
    assert.equal(normalizePreferences({}).controls['radio-dial-enabled'], true);
    const controls = { 'radio-dial-enabled': false, 'radio-dial-search': 'EDDF' };
    const backup = createBackup({ preferences: { controls } });
    const saved = parseBackup(JSON.stringify(backup), createBackup({})).preferences.controls;
    assert.equal(saved['radio-dial-enabled'], false);
    assert.equal(saved['station-search'], 'EDDF');
});

function dialAnimation(t) {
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
    return callbacks;
}

test('Radioskala behaelt bei Schwenks in beide Richtungen die beiden Senderzeilen bei', t => {
    const callbacks = dialAnimation(t);
    const favorites = Array.from({ length: 10 }, (_, i) => ({ hz: 99100000 + i * 100000, mode: 'WBFM', name: 'FM ' + i }));
    const state = { region: '1', country: 'DE', favorites, stations: [] };
    const toggle = { checked: true, addEventListener() {} };
    const names = new Map(), ctx = { ...context, fillText(text, x, y) { if (text.startsWith('FM ')) names.set(text, y); } };
    const canvas = { clientHeight: 150, getContext: () => ctx };
    const waterfall = { clientWidth: 800, clientHeight: 300 };
    const dial = initRadioDial({ canvas, waterfall, toggle, search: { value: '' }, read: () => state, load: () => new Promise(() => {}) });
    let last = new Map();
    for (const i of [1, 2, 3, 4, 3, 2, 1, 0]) {
        const min = favorites[i].hz - 50000;
        state.bounds = { min, max: min + 400000 };
        state.hz = min + 150000;
        names.clear();
        dial.refresh(); callbacks.shift()();
        assert.equal(names.size, 4);
        assert.equal(new Set(names.values()).size, 2);
        for (const [name, y] of names) if (last.has(name)) assert.equal(y, last.get(name), name);
        last = new Map(names);
    }
});

test('Auch zweizeilige Namen ueber einer Rahmenzeile bleiben beim Abstimmen auf ihrer Hoehe', () => {
    const entries = [24, 52, 140, 186].map(hz => ({ hz, width: 10, name: 'Station ' + hz, rank: 5 }));
    let previous = [];
    for (const min of [0, 20, 45, 20, 0]) {
        const visible = entries.filter(row => row.hz >= min);
        const current = dialLabels(visible, { min, max: min + 600 }, min + 52, 600, 1, measure, 57, previous);
        assert.equal(new Set(current.map(row => row.level)).size, 2);
        for (const item of current) {
            assert.ok(item.text);
            const old = previous.find(row => row.hz === item.hz);
            if (old) assert.equal(item.level, old.level);
        }
        previous = current;
    }
});

test('Ortsdaten werden erst bei Bedarf geladen, beim Ausschalten wird die Zeichenflaeche freigegeben', async t => {
    assert.equal(needsCountryData('DE', { min: 3500000, max: 3800000 }), false);
    assert.equal(needsCountryData('CH', { min: 98000000, max: 100000000 }), true);
    const callbacks = dialAnimation(t);
    const canvas = { hidden: true, clientHeight: 116, getContext: () => context };
    const toggle = { checked: false, addEventListener() {} };
    const search = { hidden: false, value: '', addEventListener() {} };
    const state = { bounds: { min: 3500000, max: 3800000 }, hz: 3573000, region: '1', country: 'DE', stations: [] };
    let loads = 0;
    const events = {};
    const waterfall = { clientWidth: 800, clientHeight: 300, addEventListener(type, cb) { events[type] = cb; },
        getBoundingClientRect: () => ({ left: 10, top: 20, width: 800, height: 300 }) };
    const dial = initRadioDial({ canvas, waterfall, toggle, search,
        read: () => state, load: async () => { loads++; return data; } });
    assert.equal(callbacks.length, 0);
    toggle.checked = true; dial.refresh(); callbacks.shift()();
    assert.equal(loads, 0);
    assert.equal(canvas.height, 232);
    assert.match(dial.detail(.5, .96), /80 m/);
    assert.equal(dial.detail(.5, .50), undefined);
    assert.equal(dial.target(.5, .96), undefined);
    assert.equal(dial.target(.25, 1 - 69 / 300).hz, 3573000);
    let blocked = 0;
    const right = { clientX: 210, clientY: 251, preventDefault() { blocked++; }, stopImmediatePropagation() { blocked++; } };
    events.contextmenu(right);
    assert.equal(blocked, 2);
    events.contextmenu({ ...right, clientY: 40 });
    assert.equal(blocked, 2);
    state.bounds = { min: 118900000, max: 120900000 }; state.hz = 119900000;
    dial.refresh(); dial.refresh(); assert.equal(callbacks.length, 1); callbacks.shift()();
    await Promise.resolve(); callbacks.shift()();
    assert.equal(loads, 1);
    dial.refresh(); callbacks.shift()(); assert.equal(loads, 1);
    toggle.checked = false; dial.refresh();
    assert.ok(!search.hidden && canvas.hidden && canvas.width === 0);
    assert.equal(dial.detail(.5, .96), undefined);
});

test('Ueberlappende UKW-Rahmen haben getrennte Zeilen und treffen beide exakten Frequenzen', () => {
    const bounds = { min: 99000000, max: 100000000 };
    const favorites = [99500000, 99600000].map((hz, i) => ({ hz, name: 'FM ' + i, mode: 'WBFM' }));
    const rows = list(bounds.min, bounds.max, { favorites, data: null });
    const hits = paintDial(context, 800, 184, bounds, plan, rows, favorites[0].hz);
    const frames = hits.filter(h => h.target && h.bottom - h.top === 18);
    assert.equal(frames.length, 2);
    const [a, b] = frames;
    assert.ok(a.right > b.left && b.right > a.left);
    assert.ok(a.bottom <= b.top || b.bottom <= a.top);
    assert.deepEqual(frames.map(f => f.target.hz), favorites.map(f => f.hz));
    assert.ok(frames.every(f => f.target.mode === 'WBFM'));
});

test('Ein gemeinsamer Rahmen auf einer Frequenz, beide Betriebsarten per Namen waehlbar', () => {
    const bounds = { min: 3500000, max: 3600000 }, hz = 3550000;
    const favorites = ['CW', 'LSB'].map(mode => ({ hz, name: 'Test ' + mode, mode }));
    const rows = at(hz, { favorites });
    const labels = dialLabels(rows, bounds, hz, 800, 2, measure);
    assert.equal(labels.length, 1);
    assert.equal(labels[0].text, 'Test CW, Test LSB');
    assert.equal(dialLabels(rows, bounds, hz, 800, 1, measure)[0].text, labels[0].text);
    const hits = paintDial(context, 800, 184, bounds, plan, rows, hz).filter(h => h.target);
    assert.equal(hits.filter(h => h.bottom - h.top === 18).length, 1);
    assert.deepEqual(hits.slice(1).map(h => h.target.mode), ['CW', 'LSB']);
    assert.equal(hits[0].text, 'Test CW\nTest LSB\n\n3,550 MHz · CW');
    assert.match(hits[2].text, /3,550 MHz · LSB$/);
    const locks = dialLabels(at(160800000), { min: 160700000, max: 160900000 }, 160800000, 700, 2, measure);
    assert.deepEqual(locks.map(r => r.text), ['K04 · Bahnitz, Iffezheim']);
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

test('CB hat 80 deutsche und 40 internationale Kanalmitten mit Luecken und korrekter Nummerierung', () => {
    const rows = list(26560000, 27410000);
    assert.equal(rows.length, 80);
    assert.equal(new Set(rows.map(r => r.hz)).size, 80);
    assert.equal(list(26560000, 27410000, { country: 'CH' }).length, 40);
    for (const [channel, khz] of [[41,26565], [80,26955], [1,26965], [4,27005], [23,27255], [24,27235], [25,27245], [40,27405]]) {
        const [row] = at(khz * 1000);
        assert.equal(row.name, 'CB ' + channel);
        const expected = channel <= 40 ? 'AM' : 'NBFM';
        assert.equal(row.target.mode, expected);
        const description = channel <= 40 ? 'AM · FM · SSB (USB/LSB)' : 'FM';
        assert.equal(row.details[0], 'CB Kanal ' + channel + ' · ' + description);
        const listRow = local.find(r => r.station === 'CB Kanal ' + channel);
        assert.equal(stationMode(listRow), expected);
        assert.equal(listRow.target, description);
    }
    assert.equal(at(26965000, { country: 'CH' })[0].target.mode, 'NBFM');
    assert.deepEqual(at(26995000), []);
    const bounds = { min: 26560000, max: 27410000 };
    const markers = dialLabels(rows, bounds, 27185000, 400, 3, measure);
    assert.equal(markers.length, 80);
    assert.ok(markers.every(m => m.lane === 0));
});

test('DVB zeigt auch Teilbereiche und aktiviert den Decoder auf der Kanalmitte', () => {
    const rows = list(470000000, 694000000);
    assert.equal(rows.length, 28);
    assert.equal(rows[0].target.hz, 474000000);
    assert.equal(rows.at(-1).target.hz, 690000000);
    assert.ok(rows.every(r => r.width === 8000000 && r.target.mode === 'DVB'));
    const bounds = { min: 477000000, max: 479000000 };
    const parts = list(bounds.min, bounds.max);
    assert.deepEqual(parts.map(p => p.details[0]), ['DVB-T / T2 Kanal 21', 'DVB-T / T2 Kanal 22']);
    const labels = dialLabels(parts, bounds, 477500000, 600, 3, measure);
    assert.deepEqual(labels.map(l => [l.left, l.right, l.lane]), [[0, 300, 0], [300, 600, 0]]);
    assert.equal(list(471000000, 472000000)[0].target.hz, 474000000);
    assert.equal(list(470000000, 694000000, { country: 'US' }).length, 0);
});

test('BOS 2 m behaelt alle 92 Rahmen in einer Zeile, auch wenn lange Texte nicht passen', () => {
    const bounds = { min: 167550000, max: 169390000 };
    const rows = list(bounds.min, bounds.max);
    const labels = dialLabels(rows, bounds, 167560000, 480, 3, measure);
    assert.equal(labels.length, 92);
    assert.ok(labels.every(r => r.lane === 0));
    const hits = paintDial(context, 480, 184, bounds, plan, rows, 167560000);
    const frames = hits.filter(h => h.target && h.bottom - h.top === 18);
    assert.equal(frames.length, 92);
    assert.equal(new Set(frames.map(f => f.top)).size, 1);
    assert.equal(frames[0].text, 'BOS Kanal 01\n167,560 MHz · NFM\nDeutschland');
    assert.ok(frames.every((f, i) => f.target.hz === 167560000 + i * 20000));
});

test('Band, Betriebsart und Leerzeile sind auch bei leerem Bandplan fest reserviert', () => {
    const bounds = { min: 3500000, max: 3600000 }, hz = 3574500;
    const entries = at(hz);
    const hits = paintDial(context, 800, 184, bounds, plan, entries, hz);
    const frame = hits.find(h => h.target);
    const mode = hits.find(h => !h.target && h.text.startsWith('FT8'));
    assert.ok(mode.top - frame.bottom >= 18);
    for (const bands of [[], plan.bands]) {
        const other = paintDial(context, 800, 184, bounds, { bands, modes: [] }, entries, hz);
        assert.equal(other.find(h => h.target).top, frame.top);
    }
});

test('Schleusen erscheinen einzeln im Hinweis, ohne allgemeinen Messblock oder Namenslimit', () => {
    const hz = 161500000, bounds = { min: hz - 10000, max: hz + 10000 };
    const [entry] = at(hz);
    assert.ok(entry.details.length > 5);
    const hits = paintDial(context, 780, 184, bounds, plan, [entry], hz);
    const tip = hits.find(h => h.target).text;
    assert.deepEqual(tip.split('\n\n'), entry.choices.map(c => stationHelp(c.target.station)));
    assert.ok(tip.includes('161,500 MHz · NFM\nDeutschland\n'));
    const label = hits.find(h => h.target && h.bottom - h.top !== 18);
    assert.equal(label.text, stationHelp(label.target.station));
    assert.doesNotMatch(tip, /Radioskala|dBFS|UTC/);
    assert.ok(entry.details.every(d => d.startsWith('Kanal 18')));
});

test('Jedes Band aller Laender und Regionen belegt auf der Skala exakt dieselben Grenzen', () => {
    const limits = rows => rows.map(({ id, low, high }) => [id, low, high]);
    for (const [country, region] of [...Object.entries(countries), ...['1','2','3'].map(r => ['region', r])]) {
        const profile = dialPlan(region, country);
        const bands = matchingBands('all', '', region, country).concat(ftCatalogBands);
        assert.equal(bands.filter(b => b.id === 'sw-60').length,1);
        assert.deepEqual(limits(profile.bands), limits(bands.flatMap(b => b.id === 'sw-60'
            ? [{ ...b, high:4995000 }, { id:'time-5', low:4995000, high:5005000 }, { ...b, low:5005000 }]
            : b.id === 'utility-stanag' ? b.ranges.map(r=>({...b,...r}))
            : b.id === 'air-hfdl' ? hfdlFrequencies.map(hz=>({...b,low:hz,high:hz+2999}))
            : b.id === 'marine-navtex' ? [424000,486000,490000,518000,4209500].map(hz=>({...b,low:hz-170,high:hz+170}))
            : b.id === 'adsb' ? [{ ...b, low:977e6, high:979e6 }, { ...b, low:1089e6, high:1091e6 }] : [b])));
        for (const band of profile.bands) {
            if (band.id !== 'time-5') assert.equal(band.name,stationBandName(bands.find(item=>item.id===band.id)));
            assert.doesNotMatch(band.name, /[·.]/);
            const center = (band.low + band.high) / 2;
            const hits = paintDial(context, 800, 184, { min: center - 1000, max: center + 1000 }, profile, [], center);
            assert.ok(hits.some(h => h.text.includes(band.name) && h.left <= 400 && h.right >= 400), band.id);
        }
    }
    const dab = plan.bands.find(b => b.id === 'dab');
    assert.ok(dabChannels.every(c => c.hz >= dab.low && c.hz <= dab.high));
});

test('Nebeneinanderliegende CB-Rahmen haben gestaffelte, anklickbare Beschriftungen', () => {
    const bounds = { min: 26950000, max: 27050000 }, tuned = 27005000;
    const entries = list(bounds.min, bounds.max);
    const hits = paintDial(context, 260, 184, bounds, plan, entries, tuned);
    const frames = hits.filter(h => h.target && h.bottom - h.top === 18);
    const names = hits.filter(h => h.target && h.bottom - h.top === 14);
    assert.equal(new Set(frames.map(h => h.top)).size, 1);
    assert.ok(new Set(names.map(h => h.top)).size > 1);
    assert.equal(names.length, frames.length);
    for (const name of names) {
        assert.ok(name.top >= 0 && name.bottom < frames[0].top);
        assert.equal(name.text, frames.find(h => h.target === name.target).text);
        for (const other of names) {
            if (name !== other && name.top === other.top) assert.ok(name.right <= other.left || name.left >= other.right);
        }
    }
});

const local = localStationRows({ region: '1', country: 'DE', data, dab: dabChannels });
const search = (query, band = 'all') => matchingStations(local, { query, band, hz: 0 });
test('Binnenfunk und Seehaefen haben verortete Anlagen und gemeinsame Hinweise in Liste und Skala', () => {
    const locks = Object.values(data.locks).flat();
    assert.equal(locks.length,205);
    assert.deepEqual(Object.keys(data.lockSites).sort(),locks.sort());
    const sites = local.filter(r=>r.band==='marine' && r.sites);
    assert.equal(new Set(sites.map(r=>r.sites[0].place)).size,211);
    for (const row of sites) {
        const {lat,lon} = row.sites[0];
        assert.ok(lat>47 && lat<56 && lon>5 && lon<16, row.station);
        assert.ok(stationMapUrl(row)?.endsWith('basemap=satellite'),row.station);
    }
    assert.deepEqual(data.lockSites.Rhinau.slice(1,3),[48.28067,7.67886]);
    assert.deepEqual(data.lockSites['Minden Weserschleuse'].slice(1,3),[52.30638,8.92028]);
    const center = locatorRange('JN37TV',12);
    const input = {region:'1',country:'DE',data,range:center,center};
    const near = localStationRows(input).filter(r=>r.band==='marine');
    assert.deepEqual(near.filter(r=>r.sites).map(r=>r.khz),[157000,161600]);
    assert.ok(near.every(r=>!r.station.includes('Iffezheim')));
    const shore = near.find(r=>r.khz===161600);
    const expected = ['Kanal 20 · Landfunkstelle · Schleuse Fessenheim','161,600 MHz · NFM',
        'Frankreich','Fessenheim · Rhein','≈ 47.91135°, 7.57212°','294° · 4,3 km'].join('\n');
    assert.equal(stationHelp(shore,center),expected);
    assert.equal(at(161600000,input)[0].help,expected);
    assert.equal(at(157000000,{...input,query:'Schleuse Rhein'})[0].choices.length,1);
    assert.equal(at(160800000,{...input,query:'Iffezheim'}).length,0);
    assert.equal(at(160800000,input)[0].name,'K04');
    assert.equal(at(161975000,input)[0].help,'AIS 1\n161,975 MHz · GMSK');
    assert.equal(at(156525000,input)[0].help,'Kanal 70 · DSC\n156,525 MHz · G2B');
    const foreign = {...input,country:'FR',areas:['FR'],coverage:['DE','FR'],data:[data,{country:'FR'}]};
    assert.equal(at(161600000,foreign)[0].help,expected);
    assert.ok(!localStationRows({...input,range:{...center,km:4}}).some(r=>r.band==='marine' && r.sites));
    const port = {lat:53.5699,lon:8.54972,km:1};
    const [ship] = at(156500000,{range:port,center:port});
    assert.equal(ship.choices.length,1);
    assert.equal(ship.help,'Kanal 10 · North Lock Radio\n156,500 MHz · NFM\nDeutschland\nBremerhaven · Nordschleuse\n≈ 53.5699°, 8.54972°\n0 km');
    assert.equal(search('Bremerhaven','marine').length,3);
    assert.equal(search('Kiel Canal Holtenau','marine')[0].khz,156600);
    assert.equal(search('Nesserlander','marine')[0].khz,156650);
});

test('Regionale analoge BOS-Hinweise sind suchbar und auf belegte Kanalhaelften beschraenkt', () => {
    const fire = search('Feuerwehr Freiburg BOS');
    assert.deepEqual(fire.map(r=>r.khz).sort((a,b)=>a-b), [168380,168460,172980,173060]);
    for (const row of fire) {
        const text = stationHelp(row);
        assert.match(text,/Gebäudefunk.*\(2017\)\n.* MHz · NFM\nFeuerwehr Freiburg$/);
        assert.equal(text.includes('Zusatzkanal'),row.station.includes('42'));
        assert.equal(at(row.khz*1000,{query:'Freiburg Feuerwehr'})[0].help,text);
        assert.equal(stationMapUrl(row),null);
    }
    for (const [khz,usage] of [[168540,'Feuerwehr'],[168520,'Rettungsdienst'],[169260,'THW'],
        [172880,'Führungskanal'],[168160,'Führungskanal'],[168040,'Großschadenslage']]) {
        assert.ok(at(khz*1000)[0].help.includes(usage));
    }
    for (const khz of [173140,173120,74215,167560]) assert.ok(at(khz*1000)[0].help.endsWith('\nDeutschland'));
});

test('Senderliste findet alle Flugplaetze und Schleusen lokal mit dem Abstimmziel der Skala', () => {
    for (const [channel, code, place, type] of data.air) {
        assert.ok(local.some(r => r.station === code + ' ' + type && r.target.includes(place) &&
            Math.round(r.khz * 1000) === airCarrier(channel) && stationMode(r) === 'AM'), code);
    }
    for (const name of Object.values(data.locks).flat()) assert.ok(local.some(r => r.band === 'marine' && r.station.includes(name)), name);
    assert.ok(search('Frankfurt EDDF', 'air').some(r => r.station === 'EDDF TWR' && r.khz === 119900));
    for (const query of ['119,905', '119.900 MHz', '119900 kHz']) assert.ok(search(query).some(r => r.station === 'EDDF TWR'));
    assert.deepEqual(search('Schleuse Iffezheim', 'marine').map(r => r.khz), [156200, 160800]);
    assert.ok(search('Iffezheim').every(r => stationMode(r) === 'NBFM'));
    assert.equal(search('Iffezheim', 'sw').length, 0);
});

test('Senderliste ohne Internetquellen zeigt lokale UKW-Namen, alle Kanalraster und FT8', () => {
    assert.equal(search('CB Kanal').length, 80);
    assert.equal(search('DVB-T / T2').length, 28);
    assert.equal(stationMode(search('474')[0]), 'DVB');
    assert.equal(search('DAB Kanal').filter(row => row.station.startsWith('DAB Kanal ')).length, dabChannels.length);
    assert.equal(search('FT8').find(r => r.khz === 3573).mode, 'FT8');
    const [row] = search('Inforadio Berlin', 'fm');
    assert.equal(row.khz, 93100);
    assert.equal(mergeStations([{ ...row, local: false }], local).length, local.length);
    const other = localStationRows({ region: '1', country: 'AT', data, dab: dabChannels });
    assert.ok(!other.some(r => r.band === 'air' || r.station.includes('Iffezheim')));
    assert.equal(other.filter(r => r.station.startsWith('CB ')).length, 40);
});

test('Lange Gleichwellenlisten nutzen freie Zeilen, die Klickziele folgen den Namen', () => {
    const hz = 3550000, bounds = { min: hz - 10000, max: hz + 10000 };
    const favorites = ['AM', 'CW', 'LSB', 'USB'].map(mode => ({ hz, name: 'Ort ' + mode, mode }));
    const rows = at(hz, { favorites });
    const hits = paintDial(context, 230, 184, bounds, plan, rows, hz).filter(h => h.target);
    assert.equal(hits.length, 5);
    assert.equal(hits[0].bottom - hits[0].top, 18);
    assert.ok(new Set(hits.slice(1).map(h => h.top)).size >= 2);
    assert.deepEqual(hits.slice(1).map(h => h.target.mode), favorites.map(f => f.mode));
    for (const hit of hits) assert.ok(hit.text.endsWith('3,550 MHz · ' + hit.target.mode));
});

test('Radio Exterior und WJHR lassen die Verbinder an beiden Raendern sichtbar', () => {
    for (const dir of [1, -1]) {
        const entries = [36, 72, 134, 231].map((x, i) => ({
            hz: dir === 1 ? x : 600 - x, width: 16, rank: 3,
            name: ['Radio Exterior España', 'Radio Exterior España', 'WJHR Milton, FL (USB)', 'CNR1'][i]
        }));
        const labels = dialLabels(entries, { min: 0, max: 600 }, entries[0].hz, 600, 3, measure, 162);
        assert.equal(labels.length, 4);
        for (const label of labels) {
            assert.ok(label.text);
            assert.equal(label.lane, 0);
            for (const other of labels) {
                if (other.level < label.level) assert.ok(label.x < other.start || label.x > other.stop,
                    label.name + ' durch ' + other.name);
            }
        }
    }
});

test('Hover faerbt Namen, Linie und Rahmen, laesst das aktive Signal und alle Treffer unveraendert', () => {
    const bounds = { min: 27000000, max: 27050000 }, tuned = 27005000;
    const entries = list(bounds.min, bounds.max), cache = {};
    const names = new Map(), colors = [], ctx = { ...context,
        fillText(text) { names.set(text, this.fillStyle); }, stroke() { colors.push(this.strokeStyle); } };
    function paint(hover) {
        colors.length = 0;
        return paintDial(ctx, 800, 184, bounds, plan, entries, tuned, undefined, hover, cache);
    }
    const before = paint(null);
    const targets = before.filter(h => h.hover === 27015000);
    assert.equal(targets.length, 2);
    assert.equal(before.find(h => h.target?.hz === tuned).hover, null);
    assert.deepEqual(paint(targets[0].hover), before);
    assert.equal(names.get('CB 5'), '#50e0cb');
    assert.equal(names.get('CB 4'), '#78ffe1');
    assert.equal(colors.filter(c => c === '#4ed9c9').length, 2);
    paint(null);
    assert.equal(names.get('CB 5'), '#fff1cb');
});

test('Europaeische Browserregion und Sprachvarianten waehlen das passende Profil', () => {
    for (const [tag, cc] of Object.entries({ 'de-CH':'CH', 'de_AT':'AT', 'fr-BE':'BE', 'sv-FI':'FI', 'nl':'NL',
        'pl-PL':'PL', 'pt':'PT', 'en':'GB', 'en-IE':'IE', 'da-DK':'DK', 'uk':'UA', 'sr-Latn-RS':'RS', 'en-US':'US' })) {
        assert.equal(browserBandCountry([tag, 'de-DE']), cc);
    }
    assert.equal(browserBandCountry(['invalid#','fr-CH']), 'CH');
    assert.equal(browserBandCountry(['ja-JP']), 'region');
    assert.equal(normalizePreferences({ controls: { 'band-country': 'auto' } }).controls['band-country'], undefined);
});

test('Europaeische Ortsdaten und Kanalraster sind in Skala und Senderliste nach Land getrennt', () => {
    const profiles = JSON.parse(readFileSync(new URL('../public/radio-dial-eu.json', import.meta.url)));
    assert.deepEqual(Object.keys(profiles).sort(), europe.filter(c => c !== 'DE').sort());
    for (const [country, rows] of Object.entries(profiles)) {
        const profile = { country, ...rows };
        const items = localStationRows({ country, region: '1', data: profile, dab: dabChannels });
        assert.ok(items.some(r => r.alias === 'DAB 5C'));
        assert.ok(items.some(r => r.alias === 'DVB-T / T2 21'));
        assert.ok(!items.some(r => r.alias.startsWith('BOS ')));
        assert.ok(rows.air.every(([khz]) => airCarrier(khz) >= 118000000 && airCarrier(khz) < 137000000), country);
        assert.ok(rows.fm.every(([f]) => f >= 875 && f <= 1080), country);
        if (country === 'AT') {
            assert.ok(items.some(r => r.khz === 89900 && r.station === 'Radio Wien' && r.mode === 'WBFM'));
            assert.ok(items.some(r => r.alias === 'LOWW TWR' && r.mode === 'AM'));
            assert.ok(items.every(r => !r.country || r.country === 'AT'));
        }
    }
});

test('Locatorgrenzen erfassen alle Laender des Feldes und enthaltene Enklaven', () => {
    assert.equal(normalizeLocator(' jn37Sv '), 'JN37SV');
    assert.deepEqual(locatorBounds('JN37'), [6, 47, 8, 48]);
    for (const invalid of ['JN3', 'SS50', 'JN37YA', 'JN37SV0', 'JN37SV5X', null]) assert.equal(locatorBounds(invalid), null);
    assert.deepEqual(locatorCountries('JN37SV'), ['DE', 'FR']);
    assert.deepEqual(locatorCountries('JN37TV'), ['DE']);
    assert.deepEqual(locatorCountries('JN37SV09'), ['FR']);
    assert.deepEqual(locatorCountries('JN37'), ['CH', 'DE', 'FR']);
    assert.deepEqual(locatorCountries('JN47'), ['AT', 'CH', 'DE', 'LI']);
    assert.deepEqual(locatorCountries('JN61FV'), ['IT', 'VA']);
    assert.deepEqual(locatorCountries('JO62QM'), ['DE']);
    const inner = [[6.2,47.1],[6.3,47.1],[6.3,47.2],[6.2,47.2]];
    const outer = [[0,0],[10,0],[10,50],[0,50]];
    const strip = [[0,47.8],[10,47.8],[10,47.9],[0,47.9]];
    const hole = [[5,46],[9,46],[9,49],[5,49]];
    const box = [0,0,10,50];
    assert.deepEqual(locatorCountries('JN37', [['FR',box,[inner]],['DE',box,[strip]],['IT',box,[outer,hole]]]), ['DE','FR']);
});

test('Locator bleibt in der Sicherung erhalten, fehlerhafte Eingaben nicht', () => {
    const preferences = normalizePreferences({ controls: { 'band-country': 'auto', 'band-locator': 'jn37sv' } });
    assert.equal(parseBackup(JSON.stringify(createBackup({ preferences })), createBackup({})).preferences.controls['band-locator'], 'JN37SV');
    assert.equal(normalizePreferences({ controls: { 'band-locator': 'DE99Z99' } }).controls['band-locator'], '');
});

test('Grenzfeld kombiniert Senderlisten und laesst fremde sowie doppelte Favoritennamen weg', () => {
    const hz = 99500000;
    const input = { region: '1', country: 'DE', areas: ['DE','FR'], data: [
        { fm: [[995, 'Radio Eins · Freiburg']] }, { country: 'FR', fm: [[995, 'France Bleu · Colmar']] },
        { country: 'CH', fm: [[995, 'Drei · Bern']] }
    ], favorites: [' radio  EINS ', 'France BLEU', 'Eins', 'Mein Sender'].map(name => ({ name, hz, mode: 'AM' })) };
    const [entry] = at(hz, input);
    assert.deepEqual(entry.details, ['Radio Eins · Freiburg', 'France Bleu · Colmar']);
    assert.equal(entry.choices.length, 4);
    const rows = localStationRows(input).filter(row => row.fm);
    assert.deepEqual(rows.map(row => row.country), ['DE', 'FR']);
    assert.deepEqual(at(hz, { ...input, areas: ['DE'], favorites: [] })[0].details, ['Radio Eins · Freiburg']);
    const live = { name: 'RDS', width: 150000, mode: 'WBFM' };
    assert.equal(at(hz, { hz, live, data: null, favorites: [{ name: 'Rds', hz, mode: 'WBFM' }] })[0].choices.length, 1);
});

test('UKW-Orte beiderseits des Rheins und beobachtete Digitalprogramme sind suchbar', () => {
    const fr = JSON.parse(readFileSync(new URL('../public/radio-dial-eu.json', import.meta.url))).FR;
    const input = { areas: locatorCountries('JN37SV'), data: [data, { country: 'FR', ...fr }] };
    assert.ok(at(102600000, { ...input, query: 'Alsace Mulhouse' }).length);
    assert.ok(at(94700000, { ...input, query: 'baden.fm Freiburg' }).length);
    assert.ok(search('Das Erste HD').some(row => row.mode === 'DVB' && row.khz === 506000));
    assert.ok(search('Schwarzwaldradio').some(row => row.mode === 'DAB' && row.khz === 178352));
});

test('Band und Betriebsarten bleiben deckend, nur Senderrahmen sind transparent, auch beim Ueberfahren', () => {
    const bounds = { min: 3540000, max: 3600000 };
    const gradient = { addColorStop() {} }, operations = [];
    const ctx = { ...context, globalCompositeOperation: 'source-over', createLinearGradient: () => gradient,
        fillRect(x, y, w, h) { if (this.fillStyle === gradient) operations.push(['glass', w, y + h]); },
        fill() { operations.push([this.globalCompositeOperation, this.fillStyle]); },
        stroke() { assert.equal(this.globalCompositeOperation, 'source-over'); } };
    const hits = paintDial(ctx, 800, 116, bounds, plan, list(bounds.min, bounds.max), 3550000, undefined, 3574500);
    assert.deepEqual(operations.shift(), ['glass', 800, 116]);
    const frames = hits.filter(h => h.bottom - h.top >= 15 && h.right - h.left >= 2);
    assert.equal(operations.length, frames.length);
    assert.ok(frames.some(h => h.target));
    assert.ok(frames.some(h => !h.target && h.text.includes('FT8')));
    for (const [i, frame] of frames.entries()) {
        const [operation, fill] = operations[i];
        if (frame.target) {
            assert.equal(operation, 'destination-out');
        } else {
            assert.equal(operation, 'source-over');
            assert.match(fill, /^#[0-9a-f]{6}$/i);
        }
    }
});

test('Blauen 97 MHz hat einen kurzen Namen samt Ort, auch mit RDS, Beobachtung und Favorit', () => {
    const hz = 97000000;
    const live = { name: ' sWr 3 ', width: 150000, mode: 'WBFM' };
    const observation = { fm: true, khz: 97000, station: 'SWR3 Baden. die Pfalz und Rhein-Neckar', city: 'Blauen', country: 'DE' };
    const input = { hz, live, index: [observation], favorites: [{ name: 'SWR3', mode: 'WBFM', hz }] };
    const [item] = at(hz, input);
    assert.equal(item.name, 'SWR3');
    assert.deepEqual(item.details.filter(s => /swr ?3/i.test(s)), ['SWR3 · Blauen']);
    const rows = localStationRows({ ...input, region: '1', country: 'DE', data });
    const merged = mergeStations([observation], rows);
    assert.deepEqual(merged.filter(r => r.khz === 97000 && /swr ?3/i.test(r.station)).map(r => [r.station, r.city]), [['SWR3', 'Blauen']]);
    const both = at(88400000, { query: 'Freiburg' })[0];
    assert.ok(both.details.some(text => text.includes('uniFM')) && both.details.some(text => text.includes('PH 88.4')));
});

test('Live-Namen erzeugen keinen Zusatztreffer, gleichnamige Standorte und andere Programme bleiben erhalten', () => {
    const hz = 97000000;
    const data = { fm: [[970,'SWR3 Regional · A'], [970,'SWR3 · A'], [970,'SWR3 · B'], [970,'SWR1 · A']] };
    const [item] = at(hz, { hz, data, live: { name: 'SWR3', mode: 'WBFM', width: 150000 } });
    assert.deepEqual(item.details, ['SWR3 · A', 'SWR3 · B', 'SWR1 · A']);
    const dab = { dab: [[178352, 'DR Deutschland', ['Dlf', 'Deutschlandfunk Kultur']]] };
    assert.deepEqual(at(178352000, { hz: 178352000, data: dab, live: { name: 'DR DEUTSCHLAND', mode: 'DAB' } })[0].details,
        ['DR Deutschland', 'Dlf · DR Deutschland', 'Deutschlandfunk Kultur · DR Deutschland']);
});

function locatorControls() {
    const field = { value: '', setAttribute(key, value) { this[key] = value; } };
    const radius = { value: '150' }, kiwi = {}, output = {};
    const toggle = {checked:true, disabled:true}, state = {hz:99500000, stations:[]};
    const controls = { 'station-radius':toggle, 'band-locator': field, 'band-radius': radius, 'locator-countries': output,
        source: { value: 'usb' } };
    const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    const setup = source.slice(source.indexOf('let automaticCountries'), source.indexOf('const receiverProfiles ='));
    const radio = source.slice(source.indexOf('function radioData()'), source.indexOf('function stationDirectory()'));
    const api = runInNewContext(setup + radio + '({ updateLocator, radioData })', {
        $: id => controls[id], normalizeLocator, locatorCountries, locatorRange, countries, browserCountry: 'DE',
        kiwiCountry, isKiwi: () => !!kiwi.gps, selectedKiwi: () => kiwi, state, regionalStations, dabChannels
    });
    return { field, radius, kiwi, output, toggle, state, ...api };
}

test('JN22AA erlaubt einen Umkreis ohne Land im Feld und beachtet bekannte Kiwi-Standorte', () => {
    const { field, radius, kiwi, output, updateLocator, radioData } = locatorControls();
    assert.deepEqual(locatorCountries('JN22AA'), []);
    field.value = 'jn22aa';
    updateLocator();
    assert.equal(field['aria-invalid'], 'false');
    assert.equal(radius.disabled, false);
    assert.equal(output.textContent, '');
    const input = radioData();
    assert.equal(input.country, 'DE');
    assert.equal(input.range.km, 150);
    assert.deepEqual(input.range.nearby, ['ES', 'FR']);
    const eu = JSON.parse(readFileSync(new URL('../public/radio-dial-eu.json', import.meta.url)));
    const data = input.range.nearby.map(country => ({ country, ...eu[country] }));
    const sites = () => localStationRows({ ...radioData(), data }).filter(row => row.band === 'air');
    const rows = sites();
    assert.ok(rows.some(row => row.country === 'ES' && row.city.includes('Girona')));
    assert.ok(rows.some(row => row.country === 'FR' && row.city.includes('Perpignan')));
    kiwi.gps = [40.7,-74];
    assert.equal(radioData().country, 'US');
    assert.equal(radioData().region, '2');
    kiwi.gps = [0,0];
    assert.equal(radioData().country, 'DE');
    assert.deepEqual([...radioData().coverage], ['DE', 'ES', 'FR']);
});

test('Nur ein gültiger Locator aktiviert den Radius, auch nach Korrektur oder Löschung', () => {
    const { field, radius, output, updateLocator, radioData } = locatorControls();
    for (const [value, invalid] of [['JN22AA', false], ['JN22AZ', true], ['', false]]) {
        field.value = value;
        updateLocator();
        assert.equal(field['aria-invalid'], String(invalid));
        assert.equal(output.textContent, invalid ? '?' : '');
        assert.equal(radius.disabled, value !== 'JN22AA');
        assert.equal(radioData().range === null, radius.disabled);
    }
    field.value = 'JN37SV';
    radius.value = '0';
    updateLocator();
    assert.equal(output.textContent, 'DE · FR');
    assert.equal(radius.disabled, false);
    assert.equal(radioData().range, null);
});

test('Umkreisschalter wirkt nur mit Locator und Radius bei VHF und UHF', () => {
    const { field, radius, state, toggle, updateLocator, radioData } = locatorControls();
    field.value = 'JN37TV';
    radius.value = '20';
    updateLocator();
    for (const [hz,on] of [[7.04e6,false],[29.699e6,false],[30e6,true],[145.75e6,true],[438.7e6,true],[1296e6,true],[27e6,false]]) {
        state.hz = hz;
        assert.equal(!!radioData().range,on);
        assert.equal(toggle.disabled,!on);
        assert.equal(toggle.checked,true);
    }
    state.hz = 145750000;
    toggle.checked = false;
    assert.equal(radioData().range,null);
    assert.equal(toggle.disabled,false);
    radius.value = '0';
    updateLocator();
    assert.equal(radioData().range,null);
    assert.equal(toggle.disabled,true);
    assert.equal(normalizePreferences({controls:{'station-radius':false}}).controls['station-radius'],false);
});

test('Umkreis ab Feldmitte trifft Blauen, Flugplatz Freiburg und grenzueberschreitend Mulhouse', () => {
    const fr = JSON.parse(readFileSync(new URL('../public/radio-dial-eu.json', import.meta.url))).FR;
    const input = km => {
        const range = locatorRange('JN37TV', km);
        return { country: 'DE', areas: ['DE'], coverage: range?.nearby, range, region: '1', data: [data, { country: 'FR', ...fr }] };
    };
    assert.deepEqual(locatorCountries('JN37TV'), ['DE']);
    assert.ok(input(30).range.nearby.includes('FR'));
    assert.equal(locatorRange('bad', 30), null);
    assert.equal(locatorRange('JN37TV', 0), null);
    const [, , lat, lon] = data.fm.find(([,label]) => label === 'SWR3 · Blauen');
    assert.deepEqual([lat,lon], [47.777806,7.701556]);
    assert.deepEqual(data.fm.find(([,label]) => label === 'SWR3 · Freiburg-Lehen').slice(2), [48.013389,7.793667]);
    const d = distanceKm(input(30).range, lat, lon);
    assert.ok(d > 14 && d < 14.5);
    assert.equal(at(97000000, { ...input(14), query: 'Blauen' }).length, 0);
    assert.deepEqual(at(97000000, { ...input(15), query: 'Blauen' })[0].details, ['SWR3 · Blauen · 14 km']);
    assert.equal(at(102600000, { ...input(27), query: 'Mulhouse' }).length, 0);
    assert.match(at(102600000, { ...input(28), query: 'Mulhouse' })[0].details[0], /Mulhouse · 28 km/);
    assert.equal(at(118250000, { ...input(20), query: 'EDTF' }).length, 0);
    const rows = localStationRows(input(30));
    assert.ok(rows.some(r => r.station === 'EDTF INFO' && r.city.includes('21 km') && r.channel === '118.255'));
    assert.ok(rows.some(r => r.station === 'Ici Alsace' && r.country === 'FR' && r.city.includes('28 km')));
    for (const row of rows.filter(r=>r.fm || r.band==='air')) {
        const site = row.sites[0], km = distanceKm(input(30).range,site.lat,site.lon);
        if (Number.isFinite(km)) assert.ok(km <= 30 && row.city.includes(' km'));
        else assert.doesNotMatch(row.city,/Infinity/);
    }
    assert.equal(at(102600000, { ...input(30), coverage: ['DE'], query: 'Mulhouse' }).length, 0);
    assert.ok(rows.some(r => r.station === 'CB Kanal 80'));
});

test('Aktiver Radius behaelt UKW- und Flugfunkeintraege ohne Standort', () => {
    const hz = 99500000;
    const input = { hz, country: 'DE', region: '1', range: locatorRange('JN37TV', 100),
        index: [{ fm: true, khz: 99500, station: 'OnAir', city: 'Beobachtung' }],
        live: { name: 'RDS', mode: 'WBFM', width: 150000 }, favorites: [{ name: 'Test', hz, mode: 'WBFM' }],
        data: { fm: [[995, 'Radio Beispiel · Ort']], air: [[118005,'TEST','Ort','TWR']] } };
    const group = at(hz,input)[0];
    assert.deepEqual(group.choices.map(row=>row.name).sort(), ['OnAir','RDS','Radio Beispiel','Test']);
    assert.equal(at(118000000, input)[0].name, 'TEST TWR');
    assert.doesNotMatch(group.details.join(' '), /Infinity/);
    assert.ok(at(hz, { ...input, range: null })[0].details.includes('Radio Beispiel · Ort'));
    const local = localStationRows(input);
    assert.ok(local.some(r=>r.fm && r.station==='Radio Beispiel'));
    assert.ok(local.some(r=>r.band==='air' && r.station==='TEST TWR'));
    const controls = { 'band-radius': '30', 'band-locator': 'JN37TV', 'band-country': 'auto' };
    const saved = parseBackup(JSON.stringify(createBackup({ preferences: { controls } })), createBackup({}));
    assert.equal(saved.preferences.controls['band-radius'], '30');
    assert.equal(normalizePreferences({ controls: { 'band-radius': '-5' } }).controls['band-radius'], '');
});

test('Amateurfunk beginnt an den Abschnittsgrenzen und behaelt FT8 als eigenes Abstimmziel', () => {
    const starts = local.filter(row => row.band === 'ham');
    const on80 = starts.filter(r => r.khz >= 3500 && r.khz < 3800);
    assert.deepEqual(on80.map(r => [r.khz, r.station, stationMode(r)]),
        [[3500,'CW','CW'], [3570,'Digital','USB'], [3600,'SSB','LSB']]);
    assert.ok(starts.some(r => r.khz === 14112 && r.station === 'SSB' && r.mode === 'USB'));
    assert.ok(starts.some(r => r.khz === 29100 && r.station === 'FM' && r.mode === 'NBFM'));
    assert.ok(starts.some(r => r.khz === 29000 && r.mode === 'AM'));
    assert.equal(local.filter(r => r.khz === 3573 && r.station === 'FT8').length, 1);
    assert.ok(!starts.some(r => r.khz === 3576));
    assert.deepEqual(dialPlan('2', 'US').starts, []);
});

test('UKW-Beobachtungen ohne Namen bleiben auf der Skala auffindbar, auch im Grenzgebiet', () => {
    const row = { fm:true, unknown:true, country:'DE', khz:97000, station:'Programm unbekannt', city:'Musterort' };
    const options = { country:'FR', index:stationIndex([row]), areas:['FR','DE'], query:'Musterort' };
    const [entry] = at(97000000, options);
    assert.equal(entry.name, 'UKW');
    assert.equal(entry.target.mode, 'WBFM');
    assert.deepEqual(entry.details, ['Programm unbekannt · Musterort']);
    assert.deepEqual(at(97000000, { ...options, areas:['FR'] }), []);
    assert.deepEqual(at(97000000, { ...options, range:{lat:48,lon:7,km:50} }), [entry]);
});

test('DX-Aktualisierung ausserhalb des Ausschnitts laesst die Radioskala unveraendert', t => {
    const callbacks = dialAnimation(t);
    const spot = {local:true,band:'dx',station:'DL1ABC',khz:28200,mode:'CW',width:50,at:1780600000000,comment:'CQ'};
    const state = {region:'1',country:'DE',stations:[],spots:[spot],favorites:[],hz:28200000,
        now:new Date(spot.at),bounds:{min:28100000,max:28300000}};
    const toggle = {checked:true,addEventListener(){}};
    let drawings=0;
    const ctx = {...context,clearRect(){drawings++;}};
    const canvas = {clientHeight:165,getContext:()=>ctx};
    const waterfall = {clientWidth:820,clientHeight:300};
    const dial = initRadioDial({canvas,waterfall,toggle,search:{value:''},read:()=>state});
    callbacks.shift()();
    assert.equal(drawings,1);
    state.spots = [{...spot,khz:7074},{...spot}];
    dial.refresh(true);
    assert.equal(drawings,1);
    state.spots = [{...spot}];
    dial.refresh(true);
    assert.equal(drawings,1);
    state.spots = [{...spot,comment:'QSY'}];
    dial.refresh(true);
    assert.equal(drawings,2);
    state.spots = [];
    dial.refresh(true);
    assert.equal(drawings,3);
});

test('Textbreiten der Skala bleiben pro Schrift und Zeichenflaeche erhalten', () => {
    const bounds = { min:14000000,max:14350000 };
    const entries = list(bounds.min,bounds.max);
    let count = 0;
    const ctx = {...context,measureText(text){count++;return {width:measure(text)};}};
    const run = (font,c=ctx) => paintDial(c,800,195,bounds,plan,entries,14100000,font);
    const first = run('12px system-ui');
    const measurements = count;
    assert.ok(measurements > 0);
    assert.deepEqual(run('12px system-ui'),first);
    assert.equal(count,measurements);
    run('13px system-ui');
    assert.equal(count,2*measurements);
    run('13px system-ui',{...ctx});
    assert.equal(count,3*measurements);
});
