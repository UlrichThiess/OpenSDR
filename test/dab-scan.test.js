import test from 'node:test';
import assert from 'node:assert/strict';
import { DabScanner, normalizeDabChannels } from '../src/dab-scan.js';
import { dabChannels } from '../src/dab.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';
import { favoriteDetails } from '../src/favorites.js';

const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
function fixture(options = {}) {
    const timers = new Map(), tuned = [], progress = []; let id = 0;
    const scanner = new DabScanner({ channels: dabChannels.slice(0, 3), tune: async hz => tuned.push(hz), onProgress: value => progress.push(value),
        setTimer: (fn, delay) => { timers.set(++id, { fn, delay }); return id; }, clearTimer: id => timers.delete(id), ...options });
    const expire = async () => { const [key, timer] = timers.entries().next().value; timers.delete(key); timer.fn(); await settle(); };
    return { scanner, timers, tuned, progress, expire };
}

test('DAB-Suche: Signal ohne gueltige FIC wird verworfen; nur dekodierte Kanaele werden uebernommen', async () => {
    const f = fixture(), pending = f.scanner.start(); await settle();
    f.scanner.receive({ quality: { locked: true, fibsOk: 0 } });
    await f.expire(); assert.equal(f.timers.values().next().value.delay, 4000);
    await f.expire(); assert.equal(f.tuned.length, 2);
    f.scanner.receive({ ens: { id: 123 }, quality: { fibsOk: 2 } }); await settle(); assert.equal(f.tuned.length, 2);
    f.scanner.receive({ quality: { fibsOk: 3 } }); await settle(); assert.equal(f.tuned.length, 3);
    f.scanner.receive({ quality: { locked: false, fibsOk: 0 } }); await f.expire();
    assert.deepEqual(await pending, { status: 'complete', channels: [dabChannels[1].hz], error: null });
    assert.deepEqual(f.tuned, dabChannels.slice(0, 3).map(row => row.hz));
    assert.equal(f.progress.at(-1).found, 1); assert.equal(f.scanner.active, false); assert.equal(f.timers.size, 0);
});

test('DAB-Suche: Abbruch funktioniert auch waehrend eines noch offenen USB-Tunings', async () => {
    let release;
    const f = fixture({ tune: () => new Promise(resolve => { release = resolve; }) });
    const pending = f.scanner.start(); await settle(); f.scanner.cancel();
    assert.equal((await pending).status, 'cancelled'); assert.equal(f.scanner.active, false);
    release(); await settle(); f.scanner.receive({ ens: { id: 1 }, quality: { fibsOk: 20 } });
    assert.equal(f.timers.size, 0); assert.equal(f.progress.length, 1);
});

test('DAB-Suche: Reset loescht alte Ensemble-Erkennung, Fehler beenden den Lauf', async () => {
    const f = fixture(), pending = f.scanner.start(); await settle();
    f.scanner.receive({ ens: { id: 1 } }); f.scanner.receive({ reset: true });
    f.scanner.receive({ quality: { fibsOk: 12 } }); await settle(); assert.equal(f.tuned.length, 1);
    f.scanner.receive({ error: 'USB disconnected' });
    const result = await pending; assert.equal(result.status, 'error'); assert.equal(result.error.message, 'USB disconnected'); assert.deepEqual(result.channels, []);
    assert.equal(f.timers.size, 0);
    const failed = fixture({ tune: async () => { throw new Error('Tuning failed'); } });
    assert.equal((await failed.scanner.start()).status, 'error'); assert.equal(failed.scanner.active, false);
});

test('DAB-Suche: zweiter Start ist gesperrt, Abbruch beim Warten laesst keinen Timer zurueck', async () => {
    const f = fixture(), pending = f.scanner.start(); await settle();
    await assert.rejects(f.scanner.start(), /already running/);
    f.scanner.cancel(); assert.equal((await pending).status, 'cancelled'); assert.equal(f.timers.size, 0);
});

test('DAB-Kanallisten bleiben getrennt nach Quelle lokal und in teilweisen JSON-Sicherungen erhalten', () => {
    const hz = dabChannels[2].hz;
    assert.deepEqual(normalizeDabChannels([hz, hz, -1, 99500000]), [hz]);
    assert.equal(normalizeDabChannels(undefined), null); assert.deepEqual(normalizeDabChannels([]), []);
    const saved = createBackup({ preferences: { dabChannels: { usb: [hz], demo: [] } } });
    const result = parseBackup('{"preferences":{"controls":{"volume":20}}}', saved);
    assert.deepEqual(result.preferences.dabChannels, { usb: [hz], demo: [] });
    const updated = parseBackup('{"preferences":{"dabChannels":{"demo":[178352000]}}}', saved);
    assert.deepEqual(updated.preferences.dabChannels, { usb: [hz], demo: [hz] });
    assert.deepEqual(createBackup({}).preferences.dabChannels, { usb: null, demo: null });
});

test('Favoritenhinweis zeigt die gespeicherten Werte, einschliesslich genauer Frequenz und DAB-ID', () => {
    const text = favoriteDetails({ name: 'Mein Radio', hz: 178352123, mode: 'DAB', service: 61649 });
    assert.match(text, /Mein Radio/); assert.match(text, /178\.352\.123 Hz/); assert.match(text, /178,352123 MHz/);
    assert.match(text, /Betriebsart: DAB \/ DAB\+/); assert.match(text, /0xF0D1 \(61649\)/);
    const analog = favoriteDetails({ name: 'UKW', hz: 99500000, mode: 'WBFM' });
    assert.match(analog, /WFM/); assert.ok(!analog.includes('Programm-ID'));
});

test('DAB-Suche ruft Browser-Timer ohne fremden this-Kontext auf', async () => {
    let fire;
    const scanner = new DabScanner({ channels: dabChannels.slice(0, 1), tune: async () => {},
        setTimer: function (fn) { assert.equal(this, undefined); fire = fn; return 1; },
        clearTimer: function () { assert.equal(this, undefined); } });
    const pending = scanner.start(); await settle(); fire();
    assert.equal((await pending).status, 'complete'); assert.equal(scanner.active, false);
});
