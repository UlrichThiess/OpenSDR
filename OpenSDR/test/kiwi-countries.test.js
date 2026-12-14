import test from 'node:test';
import assert from 'node:assert/strict';
import { kiwiCountry, kiwiPlaceLabel, browserKiwiSelection, normalizeKiwiSelection } from '../src/kiwi-countries.js';
import { countryContinents } from '../src/kiwi-country-regions.js';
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

test('Ortsanzeige entfernt passende Laenderzusaetze auch nach Leerzeichen', () => {
    for (const [country, original, label] of [
        ['DE', 'Berlin, Germany', 'Berlin'], ['DE', 'Berlin Germany', 'Berlin'], ['DE', 'Berlin Deutschland', 'Berlin'], ['DE', 'BerlinGermany', 'BerlinGermany'], ['US', 'Boston United States of America', 'Boston'], ['NZ', 'Masterton New Zealand', 'Masterton'], ['DE', 'FREITAL, GERMANY', 'FREITAL'],
        ['DE', 'Hamburg, Drage, 🇩🇪 Germany 🇩🇪', 'Hamburg, Drage'], ['DE', 'Berlin (Deutschland)', 'Berlin'],
        ['DE', 'Berlin, Allemagne', 'Berlin'], ['DE', 'Berlin, Germania', 'Berlin'], ['DE', 'Berlin, Germany (DE)', 'Berlin'],
        ['FR', 'Lille, France', 'Lille'], ['GB', 'London, United Kingdom.', 'London'], ['GB', 'London, UK', 'London'],
        ['US', 'Brownsville, Texas, USA', 'Brownsville, Texas'], ['US', 'Boston, U.S.A.', 'Boston'],
        ['US', 'Boston, United States of America', 'Boston'], ['NZ', 'Masterton, New Zealand', 'Masterton'],
        ['NL', 'Rotterdam, The Netherlands.', 'Rotterdam'], ['NL', 'Rotterdam, 🇳🇱 The Netherlands 🇳🇱', 'Rotterdam'], ['NL', 'Delfzijl, Nederland', 'Delfzijl'],
        ['ES', 'Alcudia Mallorca, España', 'Alcudia Mallorca'], ['BR', 'Palhoça, Santa Catarina, Brasil', 'Palhoça, Santa Catarina'],
        ['CZ', 'Sedlcany, Czech Republic', 'Sedlcany'], ['KR', 'Daejeon, Republic of KOREA', 'Daejeon'],
        ['CH', 'Kefikon / Switzerland', 'Kefikon'], ['BE', 'Evergem - Belgium', 'Evergem'],
        ['IS', 'Orlygshofn; Iceland', 'Orlygshofn'], ['AT', 'Lower Austria / Austria', 'Lower'],
        ['ZA', 'Gqeberha, South Africa', 'Gqeberha'], ['AU', 'Tasmania, Australia', 'Tasmania'],
        ['AU', 'Near Tarlee, South Australia', 'Near Tarlee, South'], ['AU', 'Western Australia', 'Western'],
        ['DE', 'New Germany', 'New'], ['DE', 'Germany', ''], ['DE', 'Berlin, Germany Antenna', 'Berlin, Germany Antenna'],
        ['DE', 'Paris, France', 'Paris, France'], ['', 'Berlin, Germany', 'Berlin, Germany'], ['unknown', 'Berlin, Germany', 'Berlin, Germany'],
        ['DE', '', ''], ['DE', null, '']
    ]) assert.equal(kiwiPlaceLabel(original, country), label, country + ': ' + original);
});

test('Ortsanzeige unterstuetzt die Standard-Laendernamen aller angebotenen Laender in allen Oberflaechensprachen', () => {
    for (const locale of ['de', 'en', 'fr', 'it']) {
        const names = new Intl.DisplayNames([locale], { type: 'region' });
        for (const country of Object.keys(countryContinents)) {
            for (const separator of [', ', ' ']) assert.equal(kiwiPlaceLabel('Testort' + separator + names.of(country), country), 'Testort', locale + ': ' + country);
        }
    }
});
test('Landessprachliche Zusaetze und reine Laenderangaben werden bereinigt, auch ohne Laenderfilter', () => {
    for (const [country, name] of [['DE', 'Deutschland'], ['CZ', 'Česká republika'], ['SK', 'Slovenská republika'],
        ['NO', 'Noreg'], ['FI', 'Suomi'], ['CH', 'Svizra'], ['BE', 'België'], ['HU', 'Magyarország'], ['JP', '日本']]) {
        assert.equal(kiwiPlaceLabel('Testort ' + name, country), 'Testort');
        for (const filter of [country, '', 'unknown']) assert.equal(kiwiPlaceLabel(name, filter), '', name + ': ' + filter);
    }
    assert.equal(kiwiPlaceLabel('Germany', ''), '');
    assert.equal(kiwiPlaceLabel('Germany, Deutschland', 'DE'), '');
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
