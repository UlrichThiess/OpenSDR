import test from 'node:test';
import assert from 'node:assert/strict';
import { DabScanner, normalizeDabChannels } from '../src/dab-scan.js';
import { dabChannels } from '../src/dab.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';
import { favoriteDetails } from '../src/favorites.js';

const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
function fixture(options = {}) {
    const timers = new Map(), tuned = [], progress = []; let id = 0;
    const scanner = new DabScanner({ channels: dabChannels.slice(0, 3), tune: async hz => tuned.push(hz), onProgress: value => progress.push(value), now: () => 0,
        setTimer: (fn, delay) => { timers.set(++id, { fn, delay }); return id; }, clearTimer: id => timers.delete(id), ...options });
    const expire = async () => { const [key, timer] = timers.entries().next().value; timers.delete(key); timer.fn(); await settle(); };
    return { scanner, timers, tuned, progress, expire };
}

test('DAB-Schnellsuche: Lock oder erster gueltiger FIC genuegt ohne Ensemble und Senderliste', async () => {
    const f = fixture(), pending = f.scanner.start(); await settle();
    assert.equal(f.timers.values().next().value.delay, 500);
    f.scanner.receive({ quality: { locked: true, fibsOk: 0 } });
    await settle(); assert.equal(f.tuned.length, 2);
    f.scanner.receive({ quality: { fibsOk: 1 } }); await settle(); assert.equal(f.tuned.length, 3);
    f.scanner.receive({ quality: { locked: false, fibsOk: 0 } }); await f.expire();
    assert.deepEqual(await pending, { status: 'complete', channels: dabChannels.slice(0, 2).map(row => row.hz), error: null });
    assert.deepEqual(f.tuned, dabChannels.slice(0, 3).map(row => row.hz));
    assert.equal(f.progress.at(-1).found, 2); assert.equal(f.scanner.active, false); assert.equal(f.timers.size, 0);
});

test('DAB-Schnellsuche: alle 41 Kanaele zusammen hoechstens 20,5 Sekunden inklusive Tuning', async () => {
    let clock = 0;
    const f = fixture({ channels: dabChannels, now: () => clock, tune: async () => { clock += 80; } });
    const pending = f.scanner.start(); await settle();
    for (let i = 0; i < dabChannels.length; i++) {
        const delay = f.timers.values().next().value.delay;
        assert.equal(delay, 420);
        // Teildaten ohne Lock duerfen die Wartezeit nicht verlaengern.
        f.scanner.receive({ ens: { id: 123 }, quality: { locked: false, fibsOk: 0 } });
        clock += delay; await f.expire();
    }
    const result = await pending;
    assert.equal(clock, 20500); assert.equal(result.status, 'complete'); assert.deepEqual(result.channels, []);
    assert.equal(f.timers.size, 0);
});

test('DAB-Schnellsuche: langsames Tuning und verspaeteter Lock bekommen keine Verlaengerung', async () => {
    let clock = 0;
    const f = fixture({ channels: dabChannels.slice(0, 1), now: () => clock, tune: async () => { clock += 700; } });
    assert.deepEqual((await f.scanner.start()).channels, []); assert.equal(f.timers.size, 0);
    clock = 0;
    const late = fixture({ channels: dabChannels.slice(0, 1), now: () => clock });
    const pending = late.scanner.start(); await settle(); clock = 501;
    late.scanner.receive({ quality: { locked: true, fibsOk: 12 } });
    assert.deepEqual((await pending).channels, []); assert.equal(late.timers.size, 0);
});

test('DAB-Suche: Abbruch funktioniert auch waehrend eines noch offenen USB-Tunings', async () => {
    let release;
    const f = fixture({ tune: () => new Promise(resolve => { release = resolve; }) });
    const pending = f.scanner.start(); await settle(); f.scanner.cancel();
    assert.equal((await pending).status, 'cancelled'); assert.equal(f.scanner.active, false);
    release(); await settle(); f.scanner.receive({ ens: { id: 1 }, quality: { fibsOk: 20 } });
    assert.equal(f.timers.size, 0); assert.equal(f.progress.length, 1);
});

test('DAB-Suche: Ensemble-Metadaten allein sind kein Treffer, Fehler beenden den Lauf', async () => {
    const f = fixture(), pending = f.scanner.start(); await settle();
    f.scanner.receive({ ens: { id: 1 } }); f.scanner.receive({ reset: true });
    f.scanner.receive({ quality: { locked: false, fibsOk: 0 } }); await settle(); assert.equal(f.tuned.length, 1);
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
    const saved = createBackup({ preferences: { dabChannels: { usb: [hz], demo: [], sdrplay: null } } });
    const result = parseBackup('{"preferences":{"controls":{"volume":20}}}', saved);
    assert.deepEqual(result.preferences.dabChannels, { usb: [hz], demo: [], sdrplay: null });
    const updated = parseBackup('{"preferences":{"dabChannels":{"demo":[178352000]}}}', saved);
    assert.deepEqual(updated.preferences.dabChannels, { usb: [hz], demo: [hz], sdrplay: null });
    assert.deepEqual(createBackup({}).preferences.dabChannels, { usb: null, demo: null, sdrplay: null });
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
