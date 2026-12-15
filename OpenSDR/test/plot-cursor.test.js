import test from 'node:test';
import assert from 'node:assert/strict';
import { WaterfallSamples, cursorText, initPlotCursor } from '../src/plot-cursor.js';
import { SpectrumHistory3D } from '../src/spectrum-3d.js';

test('Wasserfall liest gespeicherte Pegel und UTC statt aktuelle Werte oder umgerechnete Farben', () => {
    const history = new WaterfallSamples();
    assert.deepEqual(history.read(0, 0), { db: null, utc: null });
    history.push(2, 4, 6, 1000, x => -80 + x * 10);
    history.push(1, 4, 6, 2000, x => -20 + x);
    assert.deepEqual(history.read(2, 0), { db: -18, utc: 2000 });
    assert.deepEqual(history.read(2, 2), { db: -60, utc: 1000 });
    assert.deepEqual(history.read(2, 5), { db: null, utc: null });
    history.resize(4, 6, 8, 12);
    assert.deepEqual(history.read(4, 4), { db: -60, utc: 1000 });
    history.remap({ sourceX: 2, sourceWidth: 4, targetX: 0, targetWidth: 8 });
    assert.deepEqual(history.read(1, 4), { db: -70, utc: 1000 });
    assert.deepEqual(history.read(7, 4), { db: -60, utc: 1000 });
    history.shift(2, 8);
    assert.deepEqual(history.read(0, 4), { db: null, utc: 1000 });
    assert.deepEqual(history.read(3, 4), { db: -70, utc: 1000 });
    history.shift(-2, 8);
    assert.equal(history.read(7, 4).db, null, 'Abgeschnittene Daten duerfen beim Zurueckschieben nicht wieder auftauchen');
    history.remap(null); assert.equal(history.read(3, 4).db, null);
    history.reset(); assert.deepEqual(history.read(3, 4), { db: null, utc: null });
});

test('Wasserfalldaten bleiben auf die sichtbaren Zeilen begrenzt und verwenden Puffer wieder', () => {
    const history = new WaterfallSamples(), arrays = new Set();
    for (let i = 0; i < 100; i++) arrays.add(history.push(1, 16, 5, i, () => -i));
    assert.equal(history.bands.length, 5); assert.ok(arrays.size <= 5);
    assert.deepEqual(history.read(8, 4), { db: -95, utc: 95 });
});

test('Messfenster zeigt Zeit nur im Wasserfall und kennzeichnet fehlende Messwerte', () => {
    const point = { frequency: 99500000, db: -53.25, utc: Date.UTC(2026, 11, 11, 17, 0, 1, 250) };
    assert.equal(cursorText(point, { rf: true, language: 'de-DE' }), '99,500000 MHz\n-53,3 dBFS');
    assert.equal(cursorText(point, { rf: true, waterfall: true, language: 'de-DE' }), '99,500000 MHz\n-53,3 dBFS\n17:00:01.250 UTC');
    assert.equal(cursorText({ frequency: 440, db: null, utc: null }, { waterfall: true, language: 'en-US' }), '440.0 Hz\n— dBFS\n— UTC');
});

test('3D-Abfrage beruecksichtigt Vordergrund, Perspektive und unverfaelschte Profilpegel', () => {
    const history = new SpectrumHistory3D(2), ctx = { fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
        save() {}, restore() {}, translate() {}, fill() {}, stroke() {}, createLinearGradient: () => ({ addColorStop() {} }) };
    history.push(new Float32Array(16).fill(-20), 0); history.push(new Float32Array(16).fill(-90), 100);
    history.paint(ctx, { width: 100, height: 100, bounds: { min: -100, max: 0 }, palette: 'gray', perspective: 30 });
    assert.deepEqual(history.pick(.5, .98), { position: .5, db: -90 });
    const back = history.pick(.6, .3);
    assert.equal(back.db, -20); assert.ok(Math.abs(back.position - .49521397) < .001);
    assert.equal(history.pick(.1, .1).db, null);
});

test('Messwertefenster folgt dem Zeiger; nur Signalziehen versteckt es und Loslassen stellt es wieder her', () => {
    const saved = { window: globalThis.window, document: globalThis.document };
    class Element {
        constructor() { this.listeners = {}; this.style = {}; this.children = []; this.offsetWidth = 110; this.offsetHeight = 48; }
        addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
        append(...children) { this.children.push(...children); }
        setAttribute() {}
        getBoundingClientRect() { return { left: 10, top: 20, width: 300, height: 100 }; }
        fire(name, value = {}) { for (const listener of this.listeners[name] || []) listener({ clientX: 160, clientY: 70, pointerType: 'mouse', buttons: 0, ...value }); }
    }
    const window = new Element(), body = new Element();
    globalThis.window = window; globalThis.document = { body, createElement: () => new Element() };
    try {
        for (const rf of [true, false]) {
            const canvas = new Element(); let db = -50;
            const cursor = initPlotCursor(canvas, { rf, read: (x, y) => ({ frequency: x * 1000, db: db + y }) });
            assert.equal(body.children.length, rf ? 0 : 1, 'Kein Overlay oder Layoutzugriff ohne Zeiger');
            canvas.fire('pointermove'); const overlay = body.children.at(-1), tip = overlay.children[0];
            assert.equal(overlay.hidden, false); assert.equal(overlay.children.length, 1);
            assert.match(tip.textContent, /-49,5 dBFS/); db = -40; cursor.refresh(); assert.match(tip.textContent, /-39,5 dBFS/);
            canvas.fire('pointerdown', { buttons: 1 }); assert.equal(overlay.hidden, rf);
            window.fire('pointerup'); assert.equal(overlay.hidden, false);
            canvas.fire('contextmenu'); assert.equal(overlay.hidden, true);
            canvas.fire('pointermove'); window.fire('scroll'); assert.equal(overlay.hidden, true);
            canvas.fire('pointermove', { pointerType: 'touch' }); assert.equal(overlay.hidden, true);
        }
    } finally { Object.assign(globalThis, saved); }
});

test('Ein Hinweis zur Belegung ersetzt die Messwerte vollstaendig', () => {
    const detail = 'Kanal 04 · Bahnitz\nKanal 04 · Iffezheim';
    assert.equal(cursorText({ detail, frequency: 160800000, db: -80, utc: 123000 }, { rf: true, waterfall: true }), detail);
});
