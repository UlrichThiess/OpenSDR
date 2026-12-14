import test from 'node:test';
import assert from 'node:assert/strict';
import { kiwiCountry, browserKiwiSelection, normalizeKiwiSelection } from '../src/kiwi-countries.js';
import { normalizePreferences } from '../src/preferences.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

test('Laender aus Koordinaten: Grenzen, Inseln, Uebersee und Enklaven', () => {
    for (const [gps, code] of [
        [[48, 8], 'DE'], [[48.86, 2.35], 'FR'], [[47.56, 7.59], 'CH'], [[48.07, 7.36], 'FR'],
        [[51.5, -.12], 'GB'], [[40.7, -74], 'US'], [[-33.87, 151.2], 'AU'], [[35.68, 139.69], 'JP'],
        [[-29.31, 27.48], 'LS'], [[4.9, -52.32], 'FR'], [[64.15, -21.94], 'IS'], [[-41.29, 174.78], 'NZ']
    ]) assert.equal(kiwiCountry(gps), code, String(gps));
    assert.equal(kiwiCountry(null), 'unknown'); assert.equal(kiwiCountry([0, -140]), 'unknown');
});

test('Browserregion hat Vorrang vor abgeleiteter Sprachregion; gespeicherte Auswahl bleibt unabhaengig', () => {
    assert.deepEqual(browserKiwiSelection(['de-DE']), { continent: 'EU', country: 'DE', place: '' });
    assert.deepEqual(browserKiwiSelection(['de', 'en-AU']), { continent: 'OC', country: 'AU', place: '' });
    assert.deepEqual(browserKiwiSelection(['fr-CA']), { continent: 'NA', country: 'CA', place: '' });
    assert.deepEqual(browserKiwiSelection(['de']), { continent: 'EU', country: 'DE', place: '' });
    assert.deepEqual(browserKiwiSelection(['!!']), { continent: '', country: '', place: '' });
    assert.equal(normalizeKiwiSelection(undefined), null);
    assert.deepEqual(normalizeKiwiSelection({ continent: 'EU', country: '', place: '' }), { continent: 'EU', country: '', place: '' });
    assert.equal(normalizeKiwiSelection({ continent: 'invalid' }), null);
});

test('Kontinent, Land und Ort bleiben in Einstellungen und JSON-Sicherung erhalten; alte Sicherungen erhalten Alle', () => {
    const kiwiSelection = { continent: 'EU', country: 'FR', place: 'Paris, France' };
    const original = createBackup({ preferences: { kiwiSelection } });
    const restored = parseBackup(JSON.stringify(original), createBackup({}));
    assert.deepEqual(restored.preferences.kiwiSelection, kiwiSelection);
    assert.deepEqual(normalizePreferences({ kiwiSelection: { continent: 'EU', country: '', place: '' } }).kiwiSelection, { continent: 'EU', country: '', place: '' });
    assert.equal(normalizePreferences({}).kiwiSelection, null);
    assert.deepEqual(normalizeKiwiSelection({ continent: 'EU', country: 'DE' }), { continent: 'EU', country: 'DE', place: '' });
    assert.equal(normalizeKiwiSelection({ ...kiwiSelection, place: ['Paris'] }).place, '');
    assert.equal(normalizeKiwiSelection({ ...kiwiSelection, place: '  Paris,\n France  ' }).place, 'Paris, France');
    assert.deepEqual(normalizeKiwiSelection({ ...kiwiSelection, continent: 'manual' }), { continent: 'manual', country: '', place: '' });
    assert.equal(parseBackup(JSON.stringify(createBackup({})), original).preferences.kiwiSelection, null);
    assert.throws(() => parseBackup('{"preferences":{"kiwiSelection":[]}}', original));
});
