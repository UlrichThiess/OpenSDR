import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { ConsoleDiagnostics } from '../src/console-diagnostics.js';
import { ReceptionDiagnostics } from '../src/reception-diagnostics.js';
import { initErrorDialog } from '../src/error-dialog.js';

test('Browser-Zeitgeber erhalten beim Buendeln und Leeren keinen fremden Aufrufkontext', () => {
    const source = readFileSync(new URL('../src/console-diagnostics.js', import.meta.url), 'utf8').replace(/^export /gm, '');
    const result = vm.runInNewContext(`
        const timers = new Map(), messages = []; let id = 0;
        function setTimeout(fn) { if (this !== globalThis) throw new TypeError('Illegal invocation'); timers.set(++id, fn); return id; }
        function clearTimeout(id) { if (this !== globalThis) throw new TypeError('Illegal invocation'); timers.delete(id); }
        ${source}
        const log = new ConsoleDiagnostics({ logger: { warn: (...args) => messages.push(args) } });
        log.warn('test', 'Test'); log.warn('test', 'Test');
        const timer = timers.get(1); timers.delete(1); timer();
        log.warn('test', 'Test'); log.flush();
        ({ messages: messages.length, pending: timers.size });
    `);
    assert.equal(result.messages, 3); assert.equal(result.pending, 0);
});

function fixture(capacity = 64) {
    let now = 100000, id = 0, frequency = 99500000;
    const timers = new Map(), entries = [];
    const logger = Object.fromEntries(['info', 'warn', 'error'].map(level => [level, (...args) => entries.push({ level, args })]));
    const log = new ConsoleDiagnostics({ logger, now: () => now, capacity, context: () => ({ frequencyHz: frequency }),
        schedule(fn, delay) { timers.set(++id, { fn, at: now + delay }); return id; }, cancel: id => timers.delete(id) });
    const tick = ms => { now += ms; for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.fn(); } };
    return { log, timers, entries, tick, frequency: value => { frequency = value; } };
}

test('Erste Stoerung sofort, Wiederholungen nach fuenf Sekunden auch ohne weitere Daten', () => {
    const f = fixture(); f.log.warn('audio', 'Puffer leer', { aheadMs: -10 });
    assert.equal(f.entries.length, 1); assert.equal(f.entries[0].level, 'warn');
    assert.match(f.entries[0].args[0], /1970-01-01T00:01:40.000Z/);
    f.tick(100); f.log.warn('audio', 'Puffer leer', { aheadMs: -20 });
    f.log.warn('audio', 'Puffer leer', { aheadMs: -30 });
    f.frequency(97000000); f.tick(4899); assert.equal(f.entries.length, 1);
    f.tick(1); assert.equal(f.entries.length, 2);
    assert.deepEqual(f.entries[1].args[1], { frequencyHz: 99500000, aheadMs: -30, occurrences: 2 });
    f.tick(5000); assert.equal(f.timers.size, 0); assert.equal(f.log.entries.size, 0);
});

test('Verschiedene Fehler werden nicht zusammengefasst; Flush liefert die letzte Wiederholung', () => {
    const f = fixture(); f.log.error('dialog', 'Fehler A'); f.log.error('dialog', 'Fehler B'); f.log.error('dialog', 'Fehler A');
    assert.equal(f.entries.length, 2); f.log.flush();
    assert.equal(f.entries.length, 3); assert.ok(f.entries.every(row => row.level === 'error'));
    assert.equal(f.timers.size, 0); assert.equal(f.log.entries.size, 0);
});

test('Begrenzte Ereigniszahl und defekte Konsole koennen den Empfang nicht blockieren', () => {
    const f = fixture(2); f.log.warn('a', 'A'); f.log.warn('a', 'A'); f.log.warn('b', 'B'); f.log.warn('c', 'C');
    assert.equal(f.log.entries.size, 2); assert.equal(f.timers.size, 2);
    assert.equal(f.entries.filter(row => row.args[0].endsWith(' A')).length, 2);
    const broken = new ConsoleDiagnostics({ logger: { error() { throw new Error('console blocked'); } }, context() { throw new Error('not ready'); }, schedule: () => 1, cancel() {} });
    assert.doesNotThrow(() => broken.error('error', 'Test')); assert.doesNotThrow(() => broken.flush());
});

test('Fehlerdialog protokolliert jeden Fehler, auch bei unterdrueckter doppelter Anzeige', async () => {
    const f = fixture(), dialog = new EventTarget(), close = new EventTarget(), text = { textContent: '' };
    dialog.showModal = () => { dialog.open = true; }; dialog.close = () => { dialog.open = false; };
    const report = initErrorDialog({ dialog, close, text, log: f.log, writeClipboard: async () => {} });
    report('USB-Fehler'); report('USB-Fehler'); report('Dateifehler');
    assert.equal(text.textContent, 'USB-Fehler\n\nDateifehler'); assert.equal(f.entries.length, 2);
    f.tick(5000); assert.equal(f.entries.length, 3); assert.ok(f.entries.every(row => row.level === 'error'));
});

function monitor() {
    const entries = [];
    const log = Object.fromEntries(['info', 'warn', 'error'].map(level => [level, (key, message, details) => entries.push({ level, key, message, details })]));
    return { health: new ReceptionDiagnostics(log), entries };
}

test('Einzelne langsame Bloecke bleiben ruhig; wiederholte Ueberlast und Erholung werden gemeldet', () => {
    const { health, entries } = monitor();
    health.processing(60, 50); health.processing(10, 50); assert.equal(entries.length, 0);
    for (let n = 0; n < 3; n++) health.processing(60, 50);
    assert.equal(entries.length, 1); assert.equal(entries[0].key, 'dsp-budget');
    health.processing(20, 50); health.processing(20, 50); assert.equal(entries.length, 2);
    assert.equal(entries[1].key, 'dsp-recovered');
    health.reset(); health.processing(20, 50); assert.equal(entries.length, 2);
});

test('RDS-Warnung erst nach frueherem Empfang; Stopp, Senderwechsel und RDS-freie Sender sind ruhig', () => {
    const { health, entries } = monitor();
    health.rds({ groups: 0, age: null }, true); assert.equal(entries.length, 0);
    health.rds({ groups: 2, age: 0 }, true); health.rds({ groups: 2, age: 6 }, true); health.rds({ groups: 2, age: 10 }, true);
    assert.deepEqual(entries.map(row => row.key), ['rds-lost']);
    health.rds({ groups: 3, age: 0 }, true); assert.equal(entries[1].key, 'rds-recovered');
    health.reset(); health.rds({ groups: 0, age: null }, true); health.rds({ groups: 3, age: 10 }, false);
    assert.equal(entries.length, 2);
});

test('DAB-Anlauf bleibt ruhig; Verlust zwischen Antworten, Wiederfang und Decoderfehler erscheinen', () => {
    const { health, entries } = monitor();
    health.dab({ quality: { locked: false, lost: 0 } }); health.dab({ quality: { locked: true, lost: 0 } });
    assert.equal(entries.length, 0);
    health.dab({ quality: { locked: true, lost: 1 } });
    assert.equal(entries[0].key, 'dab-sync-losses');
    health.dab({ quality: { locked: false, lost: 1 } }); health.dab({ quality: { locked: true, lost: 1 },
        sel: { sid: 1, unitsBad: 2 }, decoderDiagnostics: { dlsCrcErrors: 3 }, tpeg: { errors: 4, encrypted: true, unsupported: true } });
    assert.ok(entries.some(row => row.key === 'dab-recovered'));
    for (const key of ['dab-audio', 'dls-crc', 'tpeg-errors', 'tpeg-encrypted', 'tpeg-unsupported']) assert.ok(entries.some(row => row.key === key), key);
    const length = entries.length;
    health.dab({ quality: { locked: true, lost: 1 }, decoderDiagnostics: { dlsCrcErrors: 3 }, tpeg: { errors: 4, encrypted: true, unsupported: true } });
    assert.equal(entries.length, length);
    health.reset(); health.dab({ quality: { locked: false, lost: 0 } }); assert.equal(entries.length, length);
});

test('TMC meldet Verschluesselung und fehlende eindeutige Tabelle erst mit Dienstkennung', () => {
    const { health, entries } = monitor(), tables = { tables: [{ ecc: 224, countryCodes: [13], table: 1 }] };
    health.tmc({ country: 13, table: 1 }, tables); health.tmc({ ecc: 224, country: 13, table: 1 }, tables);
    assert.equal(entries.length, 0);
    health.tmc({ ecc: 224, country: 13, table: 2 }, tables); health.tmc({ ecc: 224, country: 13, table: 2 }, tables);
    assert.equal(entries.length, 1); assert.equal(entries[0].key, 'tmc-table');
    health.tmc({ encrypted: true }, tables); assert.equal(entries[1].key, 'tmc-encrypted');
});


test('Neue Fehler nach internem Decoderneustart bleiben auch bei kleinerem Zaehler sichtbar', () => {
    const { health, entries } = monitor();
    health.counter('dls-crc', 10, 'CRC'); health.counter('dls-crc', 2, 'CRC'); health.counter('dls-crc', 2, 'CRC');
    assert.deepEqual(entries.map(row => row.details.added), [10, 2]);
    health.counter('dls-crc', 0, 'CRC'); health.counter('dls-crc', 1, 'CRC');
    assert.equal(entries.at(-1).details.added, 1);
});
