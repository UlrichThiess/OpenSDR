import test from 'node:test';
import assert from 'node:assert/strict';
import { createFilterPreset, parseFilterPreset, normalizeAudioFilterFavorites, saveAudioFilterFavorite, maxFilterPresetBytes } from '../src/audio-filter-presets.js';
import { normalizeAudioFilter } from '../src/audio-filter.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

const filter = normalizeAudioFilter({ bypass: false, gain: -18,
    highpass: { frequency: 300, slope: 'vertical', attenuation: 60 }, lowpass: { frequency: 4000, slope: 157.25, attenuation: 24, enabled: false },
    bands: [{ id: 2, type: 'filter', frequency: 1000, bandwidth: 23.45, slope: 17.5, gain: 18 },
        { id: 5, type: 'filter', frequency: 2000, bandwidth: 30, slope: 96, gain: -24, enabled: false }] });

test('Filterdateien und Gesamtsicherung erhalten alle Filterwerte, Vorzeichen und Aktivierung', () => {
    for (const value of [filter, { ...filter, bypass: true }]) {
        const saved = createFilterPreset(value);
        assert.deepEqual(parseFilterPreset('\uFEFF' + JSON.stringify(saved)), value);
        const all = createBackup({ preferences: { audioFilter: value, hz: 97000000, controls: { 'audio-filter-height': 203, 'audio-split': 63.147 } }, favorites: [{ name: 'Test', hz: 97000000, mode: 'WBFM' }] });
        assert.deepEqual(parseFilterPreset(JSON.stringify(all)), value);
        const restored = parseBackup(JSON.stringify(all), createBackup({}));
        assert.deepEqual(restored.preferences.audioFilter, value);
        assert.equal(restored.preferences.controls['audio-split'], 63.147); assert.equal(restored.preferences.controls['audio-filter-height'], 203);
    }
});

test('Filterdateien erkennen Format, Version, Groesse und beschaedigte Parameter', () => {
    const saved = createFilterPreset(filter);
    for (const bad of [null, [], {}, { ...saved, format: 'wrong' }, { ...saved, version: 2 }, { ...saved, filter: null },
        ...[{ gain: '12' }, { bypass: 1 }, { bands: [{ type: 'invalid' }] }, { bands: {} }, { bands: Array(33).fill(filter.bands[0]) },
            { highpass: { slope: null } }, { lowpass: { enabled: 'yes' } }].map(patch => ({ ...saved, filter: { ...filter, ...patch } }))]) {
        assert.throws(() => parseFilterPreset(JSON.stringify(bad)));
    }
    assert.throws(() => parseFilterPreset('{'));
    assert.throws(() => parseFilterPreset(' '.repeat(maxFilterPresetBytes + 1)), /1 MB/);
});

test('Filterfavoriten behalten alle Werte, Reihenfolge und Teilimporte; alte Gesamtsicherungen setzen sie zurueck', () => {
    let rows = saveAudioFilterFavorite([], 'RTTY', filter);
    rows = saveAudioFilterFavorite(rows, 'Sprache', { ...filter, gain: -24, bypass: true });
    const backup = createBackup({ preferences: { audioFilterFavorites: rows } });
    assert.deepEqual(parseBackup(JSON.stringify(backup), createBackup({})).preferences.audioFilterFavorites, rows);
    assert.deepEqual(parseBackup('{"preferences":{"controls":{"volume":20}}}', backup).preferences.audioFilterFavorites, rows);
    assert.deepEqual(parseBackup('{"preferences":{"audioFilterFavorites":[]}}', backup).preferences.audioFilterFavorites, []);
    const old = structuredClone(backup); delete old.preferences.audioFilterFavorites;
    assert.deepEqual(parseBackup(JSON.stringify(old), backup).preferences.audioFilterFavorites, []);
    for (const bad of [{}, [null], [{ name: 'Test' }], [{ name: '', filter }]]) assert.throws(() => parseBackup(JSON.stringify({ preferences: { audioFilterFavorites: bad } }), backup));
    const normalized = normalizeAudioFilterFavorites(rows); rows[0].filter.gain = 99;
    assert.equal(normalized[0].filter.gain, -18);
});

test('Benannte Filterfavoriten lassen sich aktualisieren und umbenennen; Begrenzung schuetzt die Liste', () => {
    let rows = saveAudioFilterFavorite([], '  RTTY  ', filter);
    rows = saveAudioFilterFavorite(rows, 'RTTY', { ...filter, gain: -24 });
    assert.equal(rows.length, 1); assert.equal(rows[0].filter.gain, -24);
    rows = saveAudioFilterFavorite(rows, 'Daten', rows[0].filter, 0); assert.equal(rows[0].name, 'Daten');
    assert.throws(() => saveAudioFilterFavorite(rows, ' ', filter));
    rows = saveAudioFilterFavorite(rows, 'Sprache', filter);
    assert.throws(() => saveAudioFilterFavorite(rows, 'Sprache', filter, 0));
    rows = Array.from({ length: 30 }, (_, i) => ({ name: `Filter ${i}`, filter }));
    assert.throws(() => saveAudioFilterFavorite(rows, 'Neu', filter), /30/);
    assert.equal(saveAudioFilterFavorite(rows, 'Filter 0', { ...filter, gain: -30 })[0].filter.gain, -30);
    assert.deepEqual(normalizeAudioFilterFavorites(null), []);
});
