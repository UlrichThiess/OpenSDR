import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackup, parseBackup, storeBackup, maxBackupBytes } from '../src/settings-backup.js';
import { normalizePreferences, preferencesKey, readLocal } from '../src/preferences.js';
import { normalizeLayout, layoutKey } from '../src/layout.js';
import { rdsHistoryKey } from '../src/rds-history.js';

const now = new Date('2026-12-05T13:00:00Z');

test('Laufband ist standardmaessig an, Aus wird gesichert und zurueckgeladen', () => {
    assert.equal(normalizePreferences(null).controls['news-ticker-enabled'], true);
    assert.equal(normalizePreferences({ controls: { 'news-ticker-enabled': 'false' } }).controls['news-ticker-enabled'], true);
    const backup = createBackup({ preferences: { controls: { 'news-ticker-enabled': false } } }, now);
    assert.equal(parseBackup(JSON.stringify(backup), createBackup({}), now).preferences.controls['news-ticker-enabled'], false);
    assert.equal(createBackup({}).preferences.controls['news-ticker-enabled'], true);
});
test('Erklaerungsfenster sind standardmaessig an und werden samt Aus-Zustand gesichert', () => {
    assert.equal(normalizePreferences(null).controls['help-enabled'], true);
    assert.equal(normalizePreferences({ controls: { 'help-enabled': 'false' } }).controls['help-enabled'], true);
    const backup = createBackup({ preferences: { controls: { 'help-enabled': false } } }, now);
    assert.equal(parseBackup(JSON.stringify(backup), createBackup({}), now).preferences.controls['help-enabled'], false);
    assert.equal(createBackup({}).preferences.controls['help-enabled'], true);
});
const example = () => createBackup({
    preferences: normalizePreferences({ hz: 7105000, mode: 'LSB', step: 100, followNow: false, muted: true, adMuteEnabled: true,
        controls: { 'station-date': '2026-12-04', 'station-time': '20:15', 'band-country': 'CH', 'waterfall-speed': 'slow', 'cw-tone': 800, volume: 21, 'bias-tee': true },
        details: { rdsMusic: true, rdsWeather: false, rdsTraffic: true } }, now),
    layout: normalizeLayout({ top: ['rds'], left: ['stations'], main: ['spectrum', 'waterfall'], side: ['settings', 'presets', 'mode', 'bands', 'receiver'], bottom: [], leftWidth: 225, width: 290, heights: { waterfall: 420 }, collapsed: { receiver: true } }),
    favorites: [{ name: 'Freiburg', hz: 99500000, mode: 'WBFM' }, { name: '40 m', hz: 7105000, mode: 'LSB' }],
    rdsHistory: { version: 1, stations: [{ name: 'RADIO A', pi: '1234', frequencies: ['usb:97000000'], frequencyPis: { 'usb:97000000': '1234' },
        records: { current: [{ text: 'Radiotext', time: 1000 }], music: [{ title: 'Song', artist: 'Band', time: 900 }], weather: [], traffic: [{ text: 'Stau', time: 800 }] } }] }
}, now);

test('Sicherung enthaelt Empfang, Filter, Layout, Breiten, Hoehen und geordnete Favoriten', () => {
    const saved = example();
    const loaded = parseBackup('\uFEFF' + JSON.stringify(saved), example(), now);
    assert.deepEqual(loaded, saved);
    assert.equal(loaded.preferences.hz, 7105000);
    assert.equal(loaded.preferences.controls['station-time'], '20:15');
    assert.equal(loaded.preferences.controls['bias-tee'], true);
    assert.equal(loaded.preferences.muted, true);
    assert.equal(loaded.preferences.adMuteEnabled, true);
    assert.equal(loaded.layout.leftWidth, 225);
    assert.equal(loaded.layout.heights.spectrum, 770);
    assert.deepEqual(loaded.layout.left, ['audio', 'stations', 'rtty', 'cw', 'sstv', 'wfax', 'stanag', 'dmr', 'navtex', 'dcf77', 'dgnss', 'adsb', 'ais', 'aprs', 'ft8']);
    assert.equal(loaded.favorites[1].name, '40 m');
    assert.equal(loaded.preferences.playing, undefined);
    assert.deepEqual(loaded.preferences.details, { filters: false, audioFilterFavorites: false, rdsMusic: true, rdsWeather: false, rdsTraffic: true });
    assert.equal(loaded.rdsHistory.stations[0].records.music[0].time, 900);
});

test('Stumm ist standardmaessig aus und unabhaengig von der gespeicherten Lautstaerke', () => {
    assert.equal(normalizePreferences(null).muted, false);
    assert.equal(normalizePreferences({ muted: 'true' }).muted, false);
    const loaded = parseBackup('{"preferences":{"muted":false}}', example(), now);
    assert.equal(loaded.preferences.muted, false);
    assert.equal(loaded.preferences.controls.volume, 21);
});

test('Werbung Stumm ist anfangs aus und wird unabhaengig von Stumm gesichert', () => {
    assert.equal(normalizePreferences(null).adMuteEnabled, false);
    assert.equal(normalizePreferences({ adMuteEnabled: 'true' }).adMuteEnabled, false);
    const loaded = parseBackup('{"preferences":{"muted":false}}', example(), now);
    assert.equal(loaded.preferences.adMuteEnabled, true);
    assert.equal(loaded.preferences.muted, false);
    const disabled = parseBackup('{"preferences":{"adMuteEnabled":false}}', example(), now);
    assert.equal(disabled.preferences.adMuteEnabled, false);
    assert.equal(disabled.preferences.muted, true);
    const legacy = example(); delete legacy.preferences.adMuteEnabled;
    assert.equal(parseBackup(JSON.stringify(legacy), createBackup({}), now).preferences.adMuteEnabled, false);
});

test('Fremde, defekte und neuere Dateien werden vor dem Import abgewiesen', () => {
    for (const text of ['<html>bad</html>', 'null', '[]', JSON.stringify({ ...example(), version: 2 }),
        JSON.stringify({ ...example(), preferences: { controls: [] } }), JSON.stringify({ ...example(), favorites: null }),
        JSON.stringify({ ...example(), layout: { ...example().layout, main: 'spectrum' } })]) {
        assert.throws(() => parseBackup(text, example(), now));
    }
    assert.throws(() => parseBackup(' '.repeat(maxBackupBytes + 1), example(), now), /zu groß/);
});

test('OpenSDR-Sicherungen und alte WebSDR-Sicherungen erhalten alle Nutzerdaten', () => {
    const saved = example();
    assert.equal(saved.format, 'opensdr-settings');
    const legacy = { ...saved, format: 'websdr-settings' };
    assert.deepEqual(parseBackup(JSON.stringify(legacy), example(), now), saved);
    assert.throws(() => parseBackup(JSON.stringify({ ...saved, format: 'foreign-settings' }), example(), now));
});

test('Alte Sicherungen ohne RDS-Verlauf erhalten vorhandene Meldungen; explizit leere Verlaeufe ersetzen sie', () => {
    const saved = example(), legacy = structuredClone(saved);
    delete legacy.rdsHistory;
    assert.deepEqual(parseBackup(JSON.stringify(legacy), saved, now).rdsHistory, saved.rdsHistory);
    assert.deepEqual(parseBackup('{"rdsHistory":{"version":1,"stations":[]}}', saved, now).rdsHistory.stations, []);
});

test('Defekte und unbekannte RDS-Verlaufsformate werden vor dem Speichern abgewiesen', () => {
    for (const rdsHistory of [null, [], {}, { version: 2, stations: [] }, { version: 1, stations: null },
        { version: 1, stations: [null] }, { version: 1, stations: [{ name: 'RADIO A', records: { music: 'invalid' } }] }]) {
        assert.throws(() => parseBackup(JSON.stringify({ rdsHistory }), example(), now));
    }
});

test('Gesicherte DAB-Sendernamen mit bis zu 16 Zeichen lassen sich samt Musikverlauf wieder laden', () => {
    for (const source of ['usb', 'sdrplay', 'demo']) for (const length of [9, 16]) {
        const id = `${source}:dab:178352000:54136`;
        const saved = createBackup({ ...example(), rdsHistory: { version: 1, stations: [
            ...example().rdsHistory.stations,
            { id, name: 'DAB'.padEnd(length, 'X'), pi: 'D378', frequencies: [id], frequencyPis: { [id]: 'D378' },
                records: { music: [{ title: 'T'.repeat(128), artist: 'Interpret', time: 1000 }] } }
        ] } }, now);
        const loaded = parseBackup(JSON.stringify(saved), createBackup({}, now), now);
        assert.deepEqual(loaded, saved);
        assert.equal(loaded.rdsHistory.stations[1].name.length, length);
        assert.equal(loaded.rdsHistory.stations[1].records.music[0].title.length, 128);
    }
});

test('Lange Sendernamen bleiben ohne gueltige DAB-Kennung oder oberhalb von 16 Zeichen ungueltig', () => {
    for (const station of [
        { name: '123456789' }, { name: '123456789', id: 'usb:dab:invalid' },
        { name: '12345678901234567', id: 'usb:dab:178352000:54136' },
        { name: '', id: 'usb:dab:178352000:54136' }
    ]) assert.throws(() => parseBackup(JSON.stringify({ rdsHistory: { version: 1, stations: [station] } }), example(), now), /ungültige Parameter/);
});

test('Importierte Werte bleiben innerhalb der vorhandenen Einstellgrenzen', () => {
    const value = example(); value.preferences.controls.volume = 9999; value.layout.leftWidth = -30;
    value.layout.main.push('unknown', 'stations'); value.favorites.push({ name: 'invalid', hz: -1 });
    const safe = parseBackup(JSON.stringify(value), example(), now);
    assert.equal(safe.preferences.controls.volume, 100); assert.equal(safe.layout.leftWidth, 160);
    assert.ok(!safe.layout.main.includes('unknown')); assert.ok(!safe.layout.main.includes('stations'));
    assert.equal(safe.favorites.length, 2);
});

test('Teildatei aendert nur angegebene Parameter; fehlende Untergruppen bleiben erhalten', () => {
    const base = example();
    const result = parseBackup('{"preferences":{"controls":{"volume":35}},"layout":{"heights":{"spectrum":510},"collapsed":{"bands":true}}}', base, now);
    const expected = structuredClone(base);
    expected.preferences.controls.volume = 35; expected.layout.heights.spectrum = 510; assert.ok(!Object.hasOwn(result.layout.collapsed, 'bands'));
    assert.deepEqual(result, expected);
    assert.deepEqual(parseBackup('{}', base, now), base);
    assert.deepEqual(parseBackup('{"unknown":1,"preferences":{"controls":{"unknown":123}}}', base, now), base);
    assert.deepEqual(parseBackup('{"favorites":[]}', base, now).favorites, []);
});

test('Teilweise Fensterpositionen verschieben nur benannte Fenster, auch aus frueheren Spalten', () => {
    const base = example();
    const result = parseBackup('{"layout":{"bottom":["stations"]}}', base, now);
    assert.deepEqual(result.layout.bottom, ['stations']); assert.deepEqual(result.layout.left, ['audio', 'rtty', 'cw', 'sstv', 'wfax', 'stanag', 'dmr', 'navtex', 'dcf77', 'dgnss', 'adsb', 'ais', 'aprs', 'ft8']);
    assert.deepEqual(result.layout.main, base.layout.main); assert.deepEqual(result.layout.side, base.layout.side);
    assert.deepEqual(result.layout.top, base.layout.top); assert.equal(result.layout.width, 290);
    assert.deepEqual(result.layout.heights, base.layout.heights);
});

test('Alte Sicherungen reaktivieren keine manuelle Regions- oder Landeswahl', () => {
    const result = parseBackup('{"preferences":{"controls":{"itu-region":"2","band-country":"US"}}}', example(), now);
    assert.equal(result.preferences.controls['itu-region'], undefined);
    assert.equal(result.preferences.controls['band-country'], undefined);
});

test('Import ersetzt nur OpenSDR-Einstellungen und laesst fremde Speicherwerte bestehen', () => {
    const data = new Map([['unrelated', 'keep'], [preferencesKey, 'old']]);
    const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
    const backup = example(); storeBackup(backup, storage);
    assert.deepEqual(readLocal(preferencesKey, null, storage), backup.preferences);
    assert.deepEqual(readLocal(layoutKey, null, storage), backup.layout);
    assert.deepEqual(readLocal('websdr-presets', null, storage), backup.favorites);
    assert.deepEqual(readLocal(rdsHistoryKey, null, storage), backup.rdsHistory);
    assert.equal(data.get('unrelated'), 'keep');
});

test('Speicherfehler hinterlaesst keine teilweise geladene Sicherung', () => {
    const data = new Map([[preferencesKey, 'old preferences'], [layoutKey, 'old layout'], [rdsHistoryKey, 'old history']]);
    const before = new Map(data);
    const storage = { getItem: key => data.get(key) ?? null, removeItem: key => data.delete(key), setItem() { throw new Error('QuotaExceeded'); } };
    assert.throws(() => storeBackup(example(), storage), /Laden wurde abgebrochen/);
    assert.deepEqual(data, before);
});

test('RC-28-Belegung bleibt bei Sicherung und Teilimport erhalten', () => {
    const input = example();
    const settings = { enabled: true, f1: 'quieter', f2: 'louder', ptt: 'off', sensitivity: 'low' };
    input.preferences.rc28 = settings;
    const saved = createBackup(input, now);
    assert.deepEqual(parseBackup(JSON.stringify(saved), example(), now).preferences.rc28, settings);
    const changed = parseBackup(JSON.stringify({ preferences: { rc28: { f1: 'up' } } }), input, now);
    assert.deepEqual(changed.preferences.rc28, { ...settings, f1: 'up' });
});

test('Alle Fenster ist voreingestellt aus, auch alte und teilweise Sicherungen behalten die Fensterwahl',()=>{
    const all = controls => normalizePreferences({controls}).controls['all-panels'];
    assert.equal(all(),false);
    assert.equal(all({'matching-panels':'false'}),false);
    assert.equal(all({'matching-panels':false, 'all-panels':false}),false);
    for (const value of [false,true]) {
        assert.equal(all({'matching-panels':!value}),value);
        const backup = createBackup({preferences:{controls:{'all-panels':value}}});
        const restored = parseBackup(JSON.stringify(backup),createBackup({}));
        assert.equal(restored.preferences.controls['all-panels'],value);
        const old = parseBackup(JSON.stringify({preferences:{controls:{'matching-panels':value}}}),backup);
        assert.equal(old.preferences.controls['all-panels'],!value);
        assert.ok(!Object.hasOwn(old.preferences.controls,'matching-panels'));
    }
});
