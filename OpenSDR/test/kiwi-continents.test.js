import test from 'node:test';
import assert from 'node:assert/strict';
import { kiwiGps, kiwiContinent } from '../src/kiwi-continents.js';
import { normalizeKiwiReceivers } from '../src/kiwi-directory.js';

test('Kontinente folgen Standortkoordinaten, einschliesslich Inseln und europaeischem/asiatischem Russland', () => {
    for (const [gps, code] of [[[47.936, 7.63], 'EU'], [[55.75, 37.61], 'EU'], [[43.12, 131.9], 'AS'],
        [[35.68, 139.76], 'AS'], [[-33.92, 18.42], 'AF'], [[61.22, -149.9], 'NA'], [[-27.3, -58.55], 'SA'],
        [[4.93, -52.33], 'SA'], [[-36.85, 174.76], 'OC'], [[21.3, -157.8], 'OC'], [[-80, 20], 'AN']]) {
        assert.equal(kiwiContinent(gps), code, String(gps));
    }
    assert.deepEqual(kiwiGps('(48.1, 7.5)'), [48.1, 7.5]);
    for (const gps of [undefined, [0, 0], [91, 0], [45, 181], [NaN, 5], ['48', '7'], '(,)', [0, 0, 5]]) {
        assert.equal(kiwiContinent(gps), 'unknown');
    }
});

test('Proxy-Hostname beeinflusst Kontinent nicht; gespeicherte Standortdaten bleiben erhalten', () => {
    const rows = normalizeKiwiReceivers([{ url: 'http://receiver.proxy.kiwisdr.com/', gps: [-27.304438, -58.553839] },
        { url: 'http://receiver.de/', gps: [35.68, 139.76] }, { url: 'http://unknown.de/' }]);
    assert.equal(rows[0].continent, 'SA'); assert.equal(rows[1].continent, 'AS');
    assert.equal(rows[2].continent, undefined);
    assert.deepEqual(normalizeKiwiReceivers(rows), rows);
});
