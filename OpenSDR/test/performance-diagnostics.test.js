import test from 'node:test';
import assert from 'node:assert/strict';
import { PerformanceDiagnostics, timingSummary } from '../src/performance-diagnostics.js';

function fixture(Observer) {
    let now = 100, timeout, delay, hidden = false, settings = { view: '2d' };
    const output = [];
    const diagnostics = new PerformanceDiagnostics({ now: () => now, context: () => ({ ...settings }), Observer,
        hidden: () => hidden, schedule: (callback, ms) => { timeout = callback; delay = ms; return 1; }, cancel: () => { timeout = null; },
        logger: { log: value => output.push(value), table: value => output.push(value) } });
    return { diagnostics, output, at: value => { now = value; }, scheduled: () => delay, finish: () => timeout(),
        hide(value) { hidden = value; diagnostics.visibilityChanged(value); }, settings: value => { settings = value; } };
}

test('Messwerte behalten Einheiten, negative Pegel, Extremwerte und Zaehler pro Messung', () => {
    const f = fixture(), d = f.diagnostics;
    d.sample('Pegel', -20, 'dBFS'); d.count('Luecken'); d.start(1);
    for (const value of [-80, -40, -20, -10]) d.sample('Pegel', value, 'dBFS');
    d.sample('Pegel', NaN, 'dBFS'); d.sample('Pegel', 100, 'ms');
    for (let i = 0; i < 25000; i++) d.sample('Queue', i, 'Bloecke');
    d.count('Luecken', 0); d.count('Starts'); d.count('Starts', 2); d.count('Starts', -1);
    f.at(1100); const report = d.stop();
    assert.deepEqual(report.metrics.Pegel, { unit: 'dBFS', count: 4, samples: 4, min: -80, max: -10, mean: -37.5, median: -40, p95: -10, first: -80, last: -10 });
    assert.equal(report.metrics.Queue.samples, 20000); assert.equal(report.metrics.Queue.max, 24999);
    assert.deepEqual(report.counters, { Luecken: 0, Starts: 3 });
    d.sample('Pegel', 100, 'dBFS'); d.count('Luecken'); assert.equal(d.last.counters.Luecken, 0);
    assert.equal(d.metrics.size, 0); assert.equal(d.counters.size, 0);
    d.start(1); f.at(2100); assert.deepEqual(d.stop().metrics, {});
});

test('Diagnose ist standardmaessig aus und begrenzt Messzeit, Speicher und Messfenster', () => {
    const f = fixture(), d = f.diagnostics;
    assert.equal(d.active, false); d.frame(100, true); d.record('test', 10); assert.equal(d.stop(), null);
    d.start(500); assert.equal(f.scheduled(), 60000);
    for (let i = 0; i < 25000; i++) d.record('test', 1);
    f.at(200); f.finish();
    assert.equal(d.active, false); assert.equal(d.last.timings.test.count, 25000); assert.equal(d.last.timings.test.samples, 20000);
    assert.equal(d.last.timings.test.totalMs, 25000);
    d.record('test', 99); assert.equal(d.stop().timings.test.maxMs, 1);
    d.start(NaN); assert.equal(f.scheduled(), 10000); f.at(300); d.stop(); assert.deepEqual(d.last.timings, {});
    assert.deepEqual(timingSummary([1, 2, 4, 9]), { count: 4, samples: 4, meanMs: 4, medianMs: 2, p95Ms: 9, maxMs: 9, totalMs: 16 });
});

test('Zeichenzeiten, Hintergrundpausen und veraenderte Einstellungen bleiben unterscheidbar', () => {
    const f = fixture(), d = f.diagnostics;
    d.start(10); d.frame(100, true); f.at(105); d.mark('Signal'); f.at(107); d.mark('Audio'); d.endFrame();
    f.at(117); d.frame(117, false); f.at(134); d.frame(134, true); f.at(138); d.mark('Signal'); d.endFrame();
    f.at(200); f.hide(true); f.at(700); f.hide(false); f.at(734); d.frame(734, true); d.endFrame();
    f.settings({ view: '3d' }); f.at(1100); const result = d.stop();
    assert.equal(result.backgroundMs, 500); assert.equal(result.durationMs, 1000); assert.equal(result.drawFps, 6);
    assert.equal(result.timings['Zeichenabstand'].maxMs, 34, 'Hintergrundpause zaehlt nicht als Ruckler');
    assert.equal(result.timings.Signal.totalMs, 9); assert.equal(result.timings['Zeichnen gesamt'].totalMs, 11);
    assert.deepEqual(result.settingsStart, { view: '2d' }); assert.deepEqual(result.settingsEnd, { view: '3d' });
    assert.deepEqual(JSON.parse(f.output.at(-1)), result);
});

test('IQ-Wrapper reicht Daten und Fehler unveraendert durch; Messung sammelt nur synchrone Laufzeit', () => {
    const f = fixture(), d = f.diagnostics; let received, rate;
    const block = { I: new Float32Array(2), Q: new Float32Array(2) }, error = new Error('test');
    const wrapped = d.receiver({ setSampleRate: value => { rate = value; }, receiveSamples(value) { received = value; f.at(108); return 42; } });
    wrapped.setSampleRate(2048000); assert.equal(rate, 2048000);
    assert.equal(wrapped.receiveSamples(block), 42); assert.strictEqual(received, block);
    f.at(100); d.start(10); assert.equal(wrapped.receiveSamples(block), 42);
    assert.throws(() => d.receiver({ receiveSamples() { f.at(111); throw error; } }).receiveSamples(block), value => value === error);
    f.at(200); const result = d.stop();
    assert.equal(result.timings['IQ-Verarbeitung synchron'].count, 2); assert.equal(result.timings['IQ-Verarbeitung synchron'].totalMs, 11);
});

test('Browser-Beobachter filtern alte Ereignisse, leeren ausstehende Eintraege und werden beendet', () => {
    const instances = [];
    class Observer {
        static supportedEntryTypes = ['longtask', 'long-animation-frame'];
        constructor(callback) { this.callback = callback; this.pending = []; instances.push(this); }
        observe(options) { this.options = options; }
        takeRecords() { return this.pending.splice(0); }
        disconnect() { this.closed = true; }
    }
    const f = fixture(Observer), d = f.diagnostics; d.start(10); f.at(200);
    instances[0].callback({ getEntries: () => [{ entryType: 'longtask', startTime: 50, duration: 70 }, { entryType: 'longtask', startTime: 120, duration: 60 }] });
    instances[1].pending.push({ entryType: 'long-animation-frame', startTime: 130, duration: 65, blockingDuration: 15 });
    const result = d.stop();
    assert.equal(result.timings['Lange Hauptthread-Tasks'].count, 1); assert.equal(result.timings['Lange Browser-Frames'].totalMs, 65);
    assert.ok(instances.every(o => o.closed && o.options.buffered === false));
    assert.deepEqual(result.supportedObservers, Observer.supportedEntryTypes);
});

test('Grafikrate zaehlt nur unterschiedliche sichtbare Bilder und beginnt pro Messung neu', () => {
    const f = fixture(), d = f.diagnostics, a = {}, b = {}, c = {};
    d.present('Signal-3D', a); d.start(1); const session = d.session;
    d.present('Signal-3D', a); d.present('Signal-3D', a); d.present('Signal-3D', b);
    d.present('Audio-3D', a);
    f.at(200); f.hide(true); d.present('Signal-3D', c);
    f.at(700); f.hide(false); f.at(1100);
    let report = d.stop();
    assert.deepEqual(report.graphics, { 'Signal-3D': { frames: 2, fps: 4 }, 'Audio-3D': { frames: 1, fps: 2 } });
    assert.equal(d.graphics.size, 0, 'Keine Bildreferenzen nach Messende behalten');
    d.start(1); assert.notEqual(d.session, session); d.present('Signal-3D', b); f.at(2100);
    report = d.stop(); assert.deepEqual(report.graphics, { 'Signal-3D': { frames: 1, fps: 1 } });
});
