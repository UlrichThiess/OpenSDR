import test from 'node:test';
import assert from 'node:assert/strict';
import { extendedReference, compareMessages, externalReference, isReferenceAudio } from '../scripts/ft8-reference.mjs';

test('FT8-Referenz enthaelt 936 Originale und 116 getrennt bestaetigte Meldungen', () => {
    const files = extendedReference();
    assert.equal(files.size, 38);
    const all = [...files.values()].flat();
    assert.equal(all.length, 1052);
    assert.equal(all.filter(r => r.source === 'ft8_lib' && Number.isFinite(r.snr)).length, 936);
    assert.equal(all.filter(r => r.source === 'WSJT-X' && r.snr === null).length, 116);
    for (const rows of files.values()) {
        for (const r of rows) assert.ok(Number.isFinite(r.start) && r.hz > 0 && r.text.trim());
        assert.equal(new Set(rows.map(r => [r.text, r.hz, r.start].join('|'))).size, rows.length);
    }
    assert.equal(isReferenceAudio('test_01.wav', Buffer.from('andere Aufnahme')), false);
});

test('FT8-Vergleich zaehlt jede Meldung nur einmal und erhaelt die Frequenztoleranz', () => {
    const [row] = externalReference('000000  -8  0.7  1615 ~  <9A9A> F6DEO/QRP');
    const decoded = [
        { text: '<...>  F6DEO/QRP', hz: 1620 },
        { text: row.text, hz: 1609 }
    ];
    const { hits, missing, extra } = compareMessages(decoded, [row, row]);
    assert.deepEqual(hits, [row]);
    assert.deepEqual(missing, [row]);
    assert.deepEqual(extra, [decoded[1]]);
});
