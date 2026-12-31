import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseEibi, parseFm, isOnAir, stationMatches } from '../src/stations.js';
import { RdsDecoder, makeRdsBlock, syndrome } from '../src/rds.js';
import { ScopeLevels, waterfallColor, frequencyTicks, scopeBinIndex } from '../src/scope.js';
import { MIN_HZ, MAX_HZ, changeDigit, snapFrequency, panFrequency, pointFrequency, LatestTuner } from '../src/frequency.js';
import { normalizeLayout, insertionIndex, columnWidths, dockTarget } from '../src/layout.js';
import { normalizePreferences, preferencesKey, readLocal, writeLocal } from '../src/preferences.js';
import { wheelZoomDelta, contrastFromDrag, levelOffsetFromDrag } from '../src/gestures.js';
import { bands, bandAvailable, matchingBands, bandSettings } from '../src/bands.js';
import { radioFixture } from './rds-signal.js';
import { normalizeFavorites, dropFavorite, favoriteInsertion } from '../src/favorites.js';

const openPanels = { settings: false, mode: false, receiver: false, presets: false, spectrum: false, rds: false, rtty: true, cw: true, sstv: true, wfax: true, stanag: true, drm: true, dmr: true, navtex: true, dcf77: true, dgnss: true, adsb: true, ais: true, aprs: true, ft8: true, tmc: true, dab: false, dvb: true, video: true, audio: false, stations: false };
const autoHeights = { spectrum: null, rtty: null, cw: null, stanag: null, dmr: null, navtex: null, adsb: null, ais: null, aprs: null, ft8: null, tmc: null, audio: null, stations: null };

test('Favoriten starten leer; eigene Eintraege bleiben beim erneuten Laden erhalten', () => {
    assert.deepEqual(normalizeFavorites(null), []);
    assert.deepEqual(normalizeFavorites([]), []);
    const saved = [{ name: ' Mein Sender ', hz: 99500000, mode: 'WBFM' }, null, { name: 'ungueltig', hz: NaN }];
    const favorites = normalizeFavorites(saved);
    assert.deepEqual(favorites, [{ name: 'Mein Sender', hz: 99500000, mode: 'WBFM' }]);
    assert.deepEqual(normalizeFavorites(JSON.parse(JSON.stringify(favorites))), favorites);
});

test('Abstimmung, gespeicherte Frequenz und Favoriten reichen bis 1 kHz', () => {
    assert.equal(MIN_HZ, 1000);
    assert.equal(changeDigit(100000, 3, -1), 99000);
    assert.equal(panFrequency(100000, 99, 100, 100000, 1000), 1000);
    assert.equal(pointFrequency(51000, 0, 100000), 1000);
    assert.equal(snapFrequency(-1, 1), 1000);
    for (const hz of [1000, 17200, 77500, 99999]) {
        const preset = { name:'Test', hz, mode:'CW' };
        assert.equal(normalizePreferences({hz}).hz, hz);
        assert.deepEqual(normalizeFavorites([preset]), [preset]);
    }
    assert.equal(normalizePreferences({hz:999}).hz, 1000);
    assert.deepEqual(normalizeFavorites([{name:'Test',hz:999,mode:'CW'}]), []);
});

test('Favoriten lassen sich vor/zurueck sortieren, herausziehen oder unveraendert abbrechen', () => {
    const items = ['A', 'B', 'C'];
    assert.deepEqual(dropFavorite(items, 0, 2), ['B', 'C', 'A']);
    assert.deepEqual(dropFavorite(items, 2, 0), ['C', 'A', 'B']);
    assert.deepEqual(dropFavorite(items, 1, 0, { outside: true }), ['A', 'C']);
    assert.deepEqual(dropFavorite(items, 1, 0, { outside: true, cancel: true }), items);
    assert.deepEqual(dropFavorite(items, 0, 2, { cancel: true }), items);
    assert.deepEqual(dropFavorite(items, -1, 0, { outside: true }), items);
    assert.deepEqual(dropFavorite(['A'], 0, 0, { outside: true }), []);
    assert.deepEqual(items, ['A', 'B', 'C']);
});

test('Favoriten-Vorschau findet Einfuegepositionen auch nach Zeilenumbruch', () => {
    const rects = [
        { left: 10, right: 110, top: 10, bottom: 40 },
        { left: 116, right: 216, top: 10, bottom: 40 },
        { left: 10, right: 110, top: 46, bottom: 76 }
    ];
    assert.equal(favoriteInsertion(rects, 12, 20), 0);
    assert.equal(favoriteInsertion(rects, 112, 20), 1);
    assert.equal(favoriteInsertion(rects, 220, 20), 2);
    assert.equal(favoriteInsertion(rects, 12, 55), 2);
    assert.equal(favoriteInsertion(rects, 115, 55), 3);
    assert.equal(favoriteInsertion([], 10, 10), 0);
});

test('Empfangsparameter ueberstehen Speichern und Lesen samt manueller UTC-Zeit', () => {
    const data = new Map();
    const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
    const snapshot = normalizePreferences({ hz: 7100123, mode: 'LSB', step: 100, followNow: false,
        controls: { source: 'demo', agc: false, gain: 33, bandwidth: 1800, 'sample-rate': '2400000', 'direct-sampling': 'q', ppm: -12, stereo: true, volume: 0, averaging: '2.5', zoom: 3, contrast: 160, 'station-search': 'BBC', 'station-band': 'sw', 'station-spectrum': true, 'station-now': false, 'station-date': '2026-12-02', 'station-time': '23:17' },
        details: { direct: true, presets: true, filters: true }
    });
    assert.equal(writeLocal(preferencesKey, snapshot, storage), true);
    assert.deepEqual(normalizePreferences(readLocal(preferencesKey, null, storage), new Date('2027-01-01T10:00:00Z')), snapshot);
    const automatic = normalizePreferences({ ...snapshot, followNow: true }, new Date('2027-01-01T10:00:00Z'));
    assert.equal(automatic.controls['station-date'], '2027-01-01');
    assert.equal(automatic.controls['station-time'], '10:00');
    const manual = normalizePreferences({ followNow:false, controls:{ 'station-time':'05:02:13' } });
    assert.equal(manual.controls['station-time'], '05:02:13');
});

test('Defekte und gesperrte lokale Speicherung fuehrt zu brauchbaren Vorgaben', () => {
    const corrupt = { getItem: () => '{bad json', setItem: () => { throw new Error('QuotaExceeded'); } };
    assert.equal(readLocal(preferencesKey, null, corrupt), null);
    assert.equal(writeLocal(preferencesKey, {}, corrupt), false);
    const value = normalizePreferences({ hz: Infinity, mode: '__proto__', step: 123, controls: { volume: 999, gain: -4, source: 'bad', bandwidth: -5, 'station-date': '2026-02-31', 'station-time': '25:01' }, followNow: false }, new Date('2026-12-05T08:12:00Z'));
    assert.equal(value.hz, 99500000);
    assert.equal(value.mode, 'WBFM');
    assert.equal(value.step, 10000);
    assert.equal(value.controls.volume, 100);
    assert.equal(value.controls.gain, 0);
    assert.equal(value.controls.bandwidth, null);
    assert.equal(value.controls['station-date'], '2026-12-05');
    assert.equal(value.controls['station-time'], '08:12');
});

test('Spaltenbreiten sind unabhaengig und lassen Platz fuer die Mitte', () => {
    const normal = columnWidths(1280, null, null);
    const wider = columnWidths(1280, 360, null);
    assert.equal(wider.left, 360);
    assert.equal(wider.right, normal.right);
    const narrow = columnWidths(1001, 620, 620);
    assert.ok(1001 - 32 - narrow.left - narrow.right >= 300);
    const saved = normalizeLayout({ leftWidth: 350, width: 280, heights: { spectrum: 450, waterfall: 320 } });
    assert.equal(saved.leftWidth, 350);
    assert.equal(saved.width, 280);
    assert.deepEqual(saved.heights, { ...autoHeights, spectrum: 770 });
});

test('Layout migriert alte Bereiche auf 25 Fenster ohne Verlust oder Duplikate', () => {
    const standard = normalizeLayout(null);
    assert.deepEqual(standard, { version: 4, width: null, leftWidth: null, heights: autoHeights, collapsed: { ...openPanels, receiver: true, stations: true, rds: true, dab: true }, top: [], left: ['settings', 'presets', 'mode', 'dab', 'drm', 'dvb', 'rds', 'tmc', 'receiver'], main: ['spectrum'], side: ['audio', 'stations', 'ft8', 'rtty', 'cw', 'sstv', 'wfax', 'stanag', 'dmr', 'navtex', 'dcf77', 'dgnss', 'adsb', 'ais', 'aprs', 'video'], bottom: [] });
    const repaired = normalizeLayout({ left: ['rds', 'rds', '__proto__'], main: ['stations'], side: 'invalid', bottom: ['waterfall'], width: 900 });
    assert.deepEqual(repaired, { version: 4, width: 620, leftWidth: null, heights: autoHeights, collapsed: openPanels, top: [], left: ['rds', 'tmc', 'settings', 'presets', 'mode', 'dab', 'drm', 'dvb', 'video', 'receiver'], main: ['audio', 'stations', 'rtty', 'cw', 'sstv', 'wfax', 'stanag', 'dmr', 'navtex', 'dcf77', 'dgnss', 'adsb', 'ais', 'aprs', 'ft8'], side: [], bottom: ['spectrum'] });
    assert.equal(new Set([...repaired.left, ...repaired.main, ...repaired.side, ...repaired.bottom]).size, 26);
    const withTop = normalizeLayout({ ...standard, top: ['spectrum'], main: ['waterfall', 'rds'] });
    assert.deepEqual(normalizeLayout(JSON.parse(JSON.stringify(withTop))), withTop);
    assert.deepEqual(withTop.top, ['spectrum']);
});

test('Eingeklappte Bedienfenster und variable Fensterhoehen bleiben gespeichert', () => {
    const config = normalizeLayout({ left: ['stations'], heights: { settings: 220, mode: 140, receiver: 330, presets: 180, spectrum: 350, waterfall: 280, rds: 160, stations: 500 }, collapsed: { settings: true, mode: true, receiver: 'false', stations: true } });
    const restored = normalizeLayout(JSON.parse(JSON.stringify(config)));
    assert.deepEqual(restored.heights, config.heights);
    assert.equal(Object.keys(restored.heights).length, Object.keys(autoHeights).length);
    assert.equal(restored.heights.presets, undefined);
    assert.equal(restored.heights.rds, undefined); assert.equal(restored.heights.dab, undefined);
    assert.deepEqual(restored.collapsed, { ...openPanels, settings: true, mode: true, stations: true });
    assert.equal(restored.heights.settings, undefined);
    assert.equal(restored.heights.mode, undefined);
    assert.equal(restored.heights.receiver, undefined);
    assert.ok(restored.left.includes('stations'));
    assert.ok(!restored.side.includes('stations'));
});

test('Mausrad und Trackpad liefern kontinuierliche Zoomimpulse ohne Sperrzeit', () => {
    const delta = deltaY => wheelZoomDelta({ deltaY });
    assert.ok(delta(-1) > 0 && delta(-1) < .01);
    assert.equal(delta(50) + delta(50), delta(100));
    assert.equal(delta(5), -delta(-5));
    assert.equal(delta(-5000), .25);
    assert.equal(wheelZoomDelta({ deltaY: 3, deltaMode: 1 }), -.25);
    assert.equal(wheelZoomDelta({ deltaY: 1, deltaMode: 2 }), -.25);
    assert.equal(wheelZoomDelta({ deltaY: 80, deltaX: 100 }), 0);
    assert.equal(delta(0), 0);
    assert.equal(delta(NaN), 0);
});

test('Farbband-Ziehen aendert den Kontrast relativ und begrenzt beide Enden', () => {
    assert.equal(contrastFromDrag(100, 0, 100), 100);
    assert.equal(contrastFromDrag(100, -20, 150), 120);
    assert.equal(contrastFromDrag(100, 20, 150), 80);
    assert.equal(contrastFromDrag(100, -1000, 150), 200);
    assert.equal(contrastFromDrag(100, 1000, 150), 50);
});

test('Kleinere Zoomstufen und Farbband-Kontrast bleiben mit alten Einstellungen kompatibel', () => {
    const old = normalizePreferences({ controls: { zoom: 3, contrast: 160 } });
    assert.equal(old.controls.zoom, 3);
    const fine = normalizePreferences({ ...old, controls: { ...old.controls, zoom: 2.5, contrast: 137 } });
    const restored = normalizePreferences(JSON.parse(JSON.stringify(fine)));
    assert.equal(restored.controls.zoom, 2.5);
    assert.equal(restored.controls.contrast, 137);
});

test('Frequenzraster bleibt bei Zoom, hohen Frequenzen und schmalen Fenstern genau', () => {
    for (const [center, span, width] of [[99500000, 2048000, 640], [99500123, 32000, 640], [1760000123, 75000, 184], [7100000, 2400000, 900]]) {
        const ticks = frequencyTicks(center, span, width);
        const selected = ticks.find((tick) => tick.center);
        assert.equal(selected.hz, center);
        assert.equal(selected.position, .5);
        assert.ok(ticks.every((tick) => tick.position >= 0 && tick.position <= 1));
        assert.ok(ticks.some((tick) => !tick.major));
        assert.ok(ticks.length > ticks.filter((tick) => tick.label).length);
        for (const tick of ticks.filter((tick) => tick.label)) {
            assert.ok(Math.abs(Number(tick.label.replace(' MHz', '').replace(',', '.')) * 1e6 - tick.hz) < 1);
        }
        const labels = ticks.filter((tick) => tick.label).map((tick) => {
            const middle = tick.position * width + tick.labelOffset;
            const half = (tick.label.length * 6 + 4) / 2;
            return [middle - half, middle + half];
        }).sort((a, b) => a[0] - b[0]);
        for (let i = 1; i < labels.length; i++) assert.ok(labels[i][0] >= labels[i - 1][1] + 7.99);
    }
    assert.ok(frequencyTicks(99500000, 2048000, 640).filter((tick) => tick.label).length > 3);
    assert.equal(frequencyTicks(99500000, 128000, 182).filter((tick) => tick.label).length, 3);
    assert.deepEqual(frequencyTicks(99500000, 0, 640), []);
});

test('Drag-Vorschau findet freie Position vor, zwischen und hinter Fenstern', () => {
    const rectangles = [{ top: 100, height: 200 }, { top: 308, height: 100 }];
    assert.equal(insertionIndex(rectangles, 99), 0);
    assert.equal(insertionIndex(rectangles, 199), 0);
    assert.equal(insertionIndex(rectangles, 201), 1);
    assert.equal(insertionIndex(rectangles, 350), 1);
    assert.equal(insertionIndex(rectangles, 410), 2);
    assert.equal(insertionIndex([], 500), 0);
});

test('Andockziel bleibt bei Layoutverschiebung und kleinem Zittern stabil bis der Zeiger weiterzieht', () => {
    const bounds = { left: 12, right: 1268, top: 100, bottom: 800 };
    const rectangles = {
        main: { ...bounds, bottom: 492, width: 1256, height: 392 },
        bottom: { ...bounds, top: 500, width: 1256, height: 300 }
    };
    const preview = { x: 640, y: 550, target: 'main' };
    assert.equal(dockTarget(640, 550, bounds, rectangles, 840), 'bottom');
    for (const stacked of [false, true]) {
        assert.equal(dockTarget(640, 550, bounds, rectangles, 840, stacked, preview), 'main');
        assert.equal(dockTarget(642, 552, bounds, rectangles, 840, stacked, preview), 'main');
        assert.equal(dockTarget(645, 550, bounds, rectangles, 840, stacked, preview), 'bottom');
        assert.equal(dockTarget(640, 80, bounds, rectangles, 840, stacked, preview), null);
    }
    // Ausserhalb des Arbeitsbereichs darf selbst bei minimaler Bewegung kein Rahmen bleiben.
    assert.equal(dockTarget(11, 550, bounds, rectangles, 840, false, { x: 13, y: 550, target: 'main' }), null);
});

test('Unsichtbare Randziele unterscheiden Seitenspalten, Mittelbreite und volle Breite', () => {
    const bounds = { left: 12, right: 1268, top: 100, bottom: 800 };
    const main = { left: 12, right: 1268, top: 100, bottom: 800, width: 1256, height: 700 };
    const empty = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
    const collapsed = { top: empty, left: empty, side: empty, bottom: empty, main };
    assert.equal(dockTarget(640, 110, bounds, collapsed, 840), 'top');
    assert.equal(dockTarget(18, 110, bounds, collapsed, 840), 'top');
    assert.equal(dockTarget(640, 140, bounds, collapsed, 840), 'main');
    assert.equal(dockTarget(18, 400, bounds, collapsed, 840), 'left');
    assert.equal(dockTarget(1260, 400, bounds, collapsed, 840), 'side');
    assert.equal(dockTarget(640, 755, bounds, collapsed, 840), 'main');
    assert.equal(dockTarget(640, 790, bounds, collapsed, 840), 'bottom');
    assert.equal(dockTarget(18, 790, bounds, collapsed, 840), 'bottom');
    assert.equal(dockTarget(640, 830, bounds, collapsed, 840), 'bottom');
    assert.equal(dockTarget(5, 400, bounds, collapsed, 840), null);
    assert.equal(dockTarget(640, 80, bounds, collapsed, 840), null);
    assert.equal(dockTarget(640, 850, bounds, collapsed, 840), null);
    const reopened = { ...collapsed, side: { left: 1018, right: 1268, top: 100, bottom: 800, width: 250, height: 700 }, main: { ...main, right: 1010, width: 998 } };
    assert.equal(dockTarget(1100, 400, bounds, reopened, 840), 'side');
    assert.equal(dockTarget(990, 755, bounds, reopened, 840), 'main');
    assert.equal(dockTarget(18, 400, bounds, collapsed, 840, true), 'main');
    assert.equal(dockTarget(640, 650, { ...bounds, bottom: 1400 }, collapsed, 660, true), 'bottom');
});

test('Ziffernabstimmung uebertraegt Stellen und begrenzt den Empfangsbereich', () => {
    assert.equal(changeDigit(99990000, 4, 1), 100000000);
    assert.equal(changeDigit(100000000, 4, -1), 99990000);
    assert.equal(changeDigit(99500123, 4, 1), 99510123);
    assert.equal(changeDigit(MIN_HZ, 5, -1), MIN_HZ);
    assert.equal(changeDigit(MAX_HZ, 9, 1), MAX_HZ);
});

test('Diagrammklick trifft das Signal auch bei Zoom, Ziehen nutzt die gewaehlte Ziffer', () => {
    assert.equal(pointFrequency(99500000, .75, 2048000), 100012000);
    assert.equal(panFrequency(100010000, 100, 878, 2048000, 10000), 99780000);
    assert.equal(panFrequency(99500000, 100, 1000, 1024000, 1000), 99398000);
    assert.equal(panFrequency(99500000, -100, 1000, 1024000, 1000), 99602000);
    assert.equal(pointFrequency(99500000, .75, 2048000 / 32), 99516000);
    for (let exponent = 0; exponent < 10; exponent++) {
        const step = 10 ** exponent;
        for (const hz of [-1e9, MIN_HZ, 99500123, MAX_HZ, 4e9]) {
            const result = snapFrequency(hz, step);
            assert.ok(result >= MIN_HZ && result <= MAX_HZ);
            assert.equal(result % step, 0);
        }
    }
});

test('Schnelles Ziehen fuehrt USB-Abstimmungen seriell aus und behaelt das letzte Ziel', async () => {
    let release;
    const calls = [];
    const errors = [];
    const tuner = new LatestTuner(async (hz) => {
        calls.push(hz);
        if (calls.length === 1) await new Promise((resolve) => { release = resolve; });
        if (hz === 99530000) throw new Error('USB test');
    }, (error) => errors.push(error.message));
    const done = tuner.set(99500000);
    tuner.set(99510000); tuner.set(99520000); tuner.set(99530000);
    assert.deepEqual(calls, [99500000]);
    release(); await done;
    assert.deepEqual(calls, [99500000, 99530000]);
    assert.deepEqual(errors, ['USB test']);
    await tuner.set(99540000);
    assert.equal(calls.at(-1), 99540000);
});

test('Spektrum und Pegelskala folgen einem Pegelsprung langsam und zeitunabhängig', () => {
    const make = () => { const s = new ScopeLevels(32); s.update(new Float32Array(32).fill(-100), .07); return s; };
    const slow = make(), fast = make();
    const signal = new Float32Array(32).fill(-60);
    slow.update(signal, .1, 1.2);
    assert.ok(slow.smooth[0] < -95);
    assert.ok(slow.floor < -99);
    const defaultSpeed = make(); defaultSpeed.update(signal, .1);
    assert.ok(defaultSpeed.smooth[0] > slow.smooth[0]);
    assert.equal(defaultSpeed.floor, slow.floor);
    for (let i = 1; i < 10; i++) slow.update(signal, .1, 1.2);
    for (let i = 0; i < 20; i++) fast.update(signal, .05, 1.2);
    assert.ok(Math.abs(slow.smooth[0] - fast.smooth[0]) < .001);
    assert.ok(Math.abs(slow.floor - fast.floor) < .001);
    slow.reset(); slow.update(signal, .1);
    assert.equal(slow.smooth[0], -60);
    assert.deepEqual(waterfallColor(0), [0, 0, 18]);
    assert.deepEqual(waterfallColor(1), [255, 20, 15]);
});

test('EiBi parst Zeiten und Wochentage einschließlich Mitternacht', () => {
    const [daily, weekday, overnight] = parseEibi('head\n6150;1000-1100;;D;Sender A;D;Eu;;1;;\n7200;0900-1000;Mo-Fr;G;Sender B;E;Eu;;1;;\n9450;2300-0100;Fr;F;Sender C;F;Eu;;1;;');
    assert.equal(isOnAir(daily, new Date('2026-12-03T10:30:00Z')), true);
    assert.equal(isOnAir(daily, new Date('2026-12-03T11:00:00Z')), false);
    assert.equal(isOnAir(weekday, new Date('2026-12-06T09:30:00Z')), false);
    assert.equal(isOnAir(overnight, new Date('2026-12-05T00:30:00Z')), true);
    assert.equal(isOnAir(overnight, new Date('2026-12-06T00:30:00Z')), false);
});

test('Öffentliche UKW-Beobachtungen werden mit Standort und Frequenz gelesen', () => {
    const rows = parseFm(readFileSync(new URL('../public/fm-de.csv', import.meta.url), 'utf8'));
    assert.ok(rows.length > 100);
    assert.ok(rows.some((row) => row.khz === 97000 && row.city === 'Wiesloch' && row.station === 'SWR4 KA'));
    assert.ok(rows.every((row) => row.fm && row.khz >= 87500 && row.khz <= 108000));
});

test('UKW-CSV erhält Kommas und Anführungszeichen in Programmnamen', () => {
    const [row] = parseFm('city,freq_mhz,bw_mhz,standard,network,services,snr_db,reports,first_seen,last_seen\r\nTrier,100.7,0.2,FM,"100,7 ""Radio""",,42,3,2026-01-01,2026-12-03\r\n');
    assert.equal(row.station, '100,7 "Radio"');
    assert.equal(row.reports, 3);
    assert.equal(row.lastSeen, '2026-12-03');
    assert.equal(stationMatches(row, '100,7 MHz'), true);
    assert.equal(stationMatches(row, '100.7'), true);
    assert.equal(stationMatches(row, '100700 kHz'), true);
    assert.equal(stationMatches(row, 'Trier'), true);
    assert.equal(stationMatches(row, '100.8'), false);
});

test('RDS-CRC erkennt die vier Blocktypen', () => {
    for (const kind of ['A', 'B', 'C', 'Cp', 'D']) {
        assert.equal(syndrome(makeRdsBlock(0x1234, kind)), { A: 0xfc, B: 0x198, C: 0x168, Cp: 0x350, D: 0x1b4 }[kind]);
    }
});

test('RDS-Gruppen setzen PS und PI erst nach vier gültigen Blöcken', () => {
    let result;
    const decoder = new RdsDecoder((data) => { result = data; });
    const track = decoder.tracks[0];
    const words = [makeRdsBlock(0xd3a5, 'A'), makeRdsBlock(0, 'B'), makeRdsBlock(0, 'C'), makeRdsBlock(0x5445, 'D')];
    for (const word of words) for (let bit = 25; bit >= 0; bit--) decoder.pushBit(track, (word >>> bit) & 1);
    assert.equal(result.pi, 'D3A5');
    assert.equal(result.ps, 'TE');
});

test('RDS dekodiert ein synthetisches 57-kHz-FM-Signal', () => {
    let result;
    const decoder = new RdsDecoder((data) => { result = data; });
    const rate = 228000;
    decoder.setSampleRate(rate);
    const letters = ['TE', 'ST', 'FM', '  '];
    const bits = [];
    for (let repeat = 0; repeat < 4; repeat++) {
        for (let segment = 0; segment < 4; segment++) {
            const pair = letters[segment];
            const words = [
                makeRdsBlock(0xd3a5, 'A'), makeRdsBlock(segment, 'B'),
                makeRdsBlock(0, 'C'), makeRdsBlock((pair.charCodeAt(0) << 8) | pair.charCodeAt(1), 'D')
            ];
            for (const word of words) for (let bit = 25; bit >= 0; bit--) bits.push((word >>> bit) & 1);
        }
    }
    const length = bits.length * 192;
    const I = new Float32Array(length);
    const Q = new Float32Array(length);
    let phase = 0;
    let encoded = 0;
    for (let b = 0; b < bits.length; b++) {
        encoded ^= bits[b];
        for (let t = 0; t < 192; t++) {
            const sign = (encoded ? -1 : 1) * (t < 96 ? 1 : -1);
            phase += .16 * sign * Math.cos(Math.PI * (b * 192 + t) / 2);
            const n = b * 192 + t;
            I[n] = Math.cos(phase);
            Q[n] = Math.sin(phase);
        }
    }
    decoder.receiveSamples({ I, Q, frequency: 99500000 });
    assert.equal(result?.pi, 'D3A5');
    assert.equal(result?.ps, 'TESTFM');
});

test('RDS trennt den Sender vom staerkeren Nachbarkanal bei allen USB-Abtastraten', () => {
    for (const rate of [1024000, 2048000, 2400000]) {
        let result;
        const decoder = new RdsDecoder((value) => { result = value; }); decoder.setSampleRate(rate);
        for (const block of radioFixture(rate)) decoder.receiveSamples(block);
        assert.equal(result?.pi, 'D3A5', `${rate}: PI`);
        assert.equal(result?.ps, 'REALTEST', `${rate}: PS`);
        assert.ok(decoder.diagnostics().groups > 5);
        decoder.reset();
        assert.equal(decoder.diagnostics().groups, 0);
    }
});


test('Spektrum und Wasserfall verwenden bei jedem Zoom dieselben Frequenzpunkte', () => {
    const size = 4096, width = 640;
    for (const zoom of [1, Math.SQRT2, 4, 8]) {
        for (const target of [1810, 2190]) {
            const x = (target - (size - size / zoom) / 2) / (size / zoom) * width;
            assert.equal(scopeBinIndex(x, width, size, zoom), target);
        }
        assert.equal(scopeBinIndex(width / 2, width, size, zoom), size / 2);
    }
});

test('Pegelversatz und Bandfilter werden gespeichert; alte S/N-Einstellungen ignoriert', () => {
    assert.equal(levelOffsetFromDrag(0, -50, 200, 60), -15);
    assert.equal(levelOffsetFromDrag(0, 50, 200, 60), 15);
    assert.equal(levelOffsetFromDrag(0, -1000, 100, 60), -120);
    const prefs = normalizePreferences({ scope: { levelOffset: -17, snrMax: 82 }, controls: { 'band-group': 'ham', 'band-search': '40 m' } });
    const restored = normalizePreferences(JSON.parse(JSON.stringify(prefs)));
    assert.deepEqual(restored.scope, { levelOffset: -17, spectrumMin: null, spectrumMax: null, audioMin: null, audioMax: null, frequencyOffset: 0 });
    assert.equal(restored.controls['station-area'], 'ham');
    assert.equal(restored.controls['band-search'], '40 m');
    assert.deepEqual(normalizePreferences({ scope: { levelOffset: NaN, snrMax: 999 } }).scope, { levelOffset: 0, spectrumMin: null, spectrumMax: null, audioMin: null, audioMax: null, frequencyOffset: 0 });
});

test('Alle 25 Fenster behalten Einklappzustand und variable Hoehen nach Migration', () => {
    const ids = ['settings', 'mode', 'receiver', 'presets', 'spectrum', 'waterfall', 'rds', 'rtty', 'cw', 'sstv', 'wfax', 'stanag', 'dmr', 'navtex', 'dcf77', 'dgnss', 'adsb', 'ais', 'aprs', 'ft8', 'tmc', 'dab', 'drm', 'dvb', 'video', 'audio', 'stations'];
    const config = normalizeLayout({ top: ['spectrum'], collapsed: Object.fromEntries(ids.map((id) => [id, true])), heights: { spectrum: 480, bands: 290 } });
    assert.equal(Object.keys(config.collapsed).length, 26);
    assert.equal(config.heights.spectrum, 760);
    assert.deepEqual(normalizeLayout(JSON.parse(JSON.stringify(config))), config);
});

test('Bandkatalog filtert unerreichbare Bereiche und setzt Frequenz, Modus und passenden Zoom', () => {
    assert.equal(new Set(bands.map((band) => band.id)).size, bands.length);
    assert.ok(bands.every((band) => Number.isSafeInteger(band.low) && band.low < band.high));
    assert.equal(bands.filter((band) => band.group === 'ham').length, 27);
    assert.ok(matchingBands('all').every(bandAvailable));
    assert.ok(!matchingBands('ham').some((band) => band.id === 'ham-13cm'));
    assert.equal(bandSettings(bands.find((band) => band.id === 'ham-13cm'), 2048000), null);
    const band = matchingBands('ham', '40 m')[0];
    assert.equal(band.id, 'ham-40');
    const settings = bandSettings(band, 2048000);
    assert.equal(settings.hz, 7100000);
    assert.equal(settings.mode, 'LSB');
    assert.equal(settings.partial, false);
    assert.ok(2048000 / 2 ** settings.zoom >= band.high - band.low);
    assert.equal(bandSettings(bands.find((band) => band.id === 'fm'), 2048000).partial, true);
    assert.equal(bandSettings(bands.find((band) => band.id === 'dab'), 2048000).mode, 'DAB');
    assert.equal(matchingBands('bos', 'DMO')[0].low, 406100000);
});
