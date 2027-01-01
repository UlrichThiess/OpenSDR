import test from 'node:test';
import assert from 'node:assert/strict';
import { Spectrum3DRenderer } from '../src/spectrum-3d-renderer.js';
import { spectrum3DColorAxis, spectrum3DTexture } from '../src/spectrum-3d-gpu.js';
import { signalContour, signalFill, signalInk, spectrum3DStroke } from '../src/spectrum-style.js';
import { waterfallScheme, waterfallPaletteIds } from '../src/waterfall-colors.js';

function fixture() {
    const sent = [], timers = new Map(), drawn = []; let serial = 0;
    const worker = { postMessage(data, transfers) { sent.push({ data, transfers }); }, terminate() { this.terminated = true; } };
    const renderer = new Spectrum3DRenderer({ makeWorker: () => worker, supported: () => true,
        schedule(callback) { timers.set(++serial, callback); return serial; }, cancel: id => timers.delete(id) });
    const ctx = { getTransform: () => ({ a: 1, b: 0, c: 0, d: 1 }), drawImage: (...args) => drawn.push(args) };
    const options = { width: 100, height: 50, profiles: [new Float32Array([-90, -10, -70])],
        planes: [{ left: 0, width: 1, bottom: 1, height: .54, depth: 0 }], bounds: { min: -100, max: 0 }, palette: 'classic' };
    const reply = (id = sent.at(-1).data.id) => {
        const bitmap = { closed: false, close() { this.closed = true; } };
        worker.onmessage({ data: { id, bitmap } }); return bitmap;
    };
    return { renderer, worker, ctx, options, sent, timers, drawn, reply };
}

test('GPU-Farbstuetzstellen entsprechen allen Canvas-Paletten und Kontrastwerten', () => {
    const ctx = { createLinearGradient: () => ({ stops: [], addColorStop(at, color) { this.stops.push(color); } }) };
    for (const palette of waterfallPaletteIds) for (const contrast of [50, 100, 180]) {
        const bounds = { min: -100, max: 0 }, colorBounds = { min: -90, max: -15 };
        const pixels = spectrum3DTexture(palette, bounds, colorBounds, contrast);
        assert.deepEqual(spectrum3DColorAxis(bounds, bounds, 32), [.5 / 32, 31 / 32]);
        for (let row = 0; row < 2; row++) {
            const old = spectrum3DStroke(ctx, 100, palette, bounds, colorBounds, contrast, !!row);
            const colors = typeof old === 'string' ? new Array(32).fill(old) : old.stops;
            for (let i = 0; i < 32; i++) assert.deepEqual(Array.from(pixels.slice((row * 32 + i) * 3, (row * 32 + i + 1) * 3)), colors[i].match(/\d+/g).map(Number));
        }
    }
});

test('Einfarbige 3D-Profile trennen Kontur und Flaeche auf der gesamten Pegelachse', () => {
    const bounds = { min: -120, max: -20 };
    for (const id of ['gray', 'red', 'green', 'blue']) {
        const texture = spectrum3DTexture(id, bounds);
        // Auch bei begrenztem Wasserfallbereich duerfen die Spitzen nicht zusammenlaufen.
        assert.deepEqual(spectrum3DTexture(id, bounds, { min: -85, max: -70 }, 200), texture);
        const peak = waterfallScheme(id).rgb[255], channel = peak.indexOf(255);
        assert.deepEqual(Array.from(texture.slice(-3)), peak);
        for (let i = 0; i < 32; i++) {
            const x = 3 * i + channel, line = x + 32 * 3;
            assert.ok(texture[line] - texture[x] >= 55, id + ' hat abgegrenzte Konturen');
            if (i) {
                assert.ok(texture[x] > texture[x - 3]);
                assert.ok(texture[line] > texture[line - 3]);
            }
        }
    }
});

test('HF-Regenbogen hat dieselben Konturfarben und Flaechen in Canvas und WebGL', () => {
    const ctx = { createLinearGradient(...axis) {
        return { axis, stops: [], addColorStop(at, css) { this.stops.push({ at, rgb: css.match(/\d+/g).map(Number) }); } };
    } };
    const rgba = new Uint8Array(signalInk.buffer), palette = waterfallScheme('classic').rgb;
    const contour = signalContour(ctx, 10, 510, 256, x => x, { min: 0, max: 255 });
    for (const { at, rgb } of contour.stops) {
        const i = Math.round(at * 255);
        assert.deepEqual([...rgba.subarray(i * 4, i * 4 + 4)], [...rgb, 255]);
        if (i >= 148) assert.deepEqual(rgb, palette[i]);
        if (i === 0) assert.deepEqual(rgb, [32, 44, 86], 'Die 3D-Kontur behaelt ihr dunkles Blau');
    }
    for (const bounds of [{ min: -95, max: -52 }, { min: -140, max: 0 }, { min: -84, max: -60 }]) {
        for (const contrast of [50, 100, 200]) {
            const colorBounds = { min: -93, max: -93 + 43 * 100 / contrast };
            const height = 300;
            const { axis, stops } = signalFill(ctx, height, bounds, colorBounds);
            const [offset, scale] = spectrum3DColorAxis(bounds, colorBounds, 256);
            for (const { at, rgb } of stops) {
                const y = axis[1] + at * (axis[3] - axis[1]);
                const x = (offset + (1 - y / height) * scale) * 256 - .5;
                assert.ok(Math.abs(x - at * 255) < 1e-6);
                assert.ok(palette[Math.round(x)].every((v, i) => Math.abs(v - rgb[i]) <= 4));
            }
        }
    }
});

test('Grafik-Worker bekommt Momentanwerte getrennt und verwendet sie bei Kontrastwechsel wieder', () => {
    const f = fixture();
    const colors = new Float32Array([-90, -65, -72]);
    const options = { ...f.options, colorProfiles: [colors], colorBounds: { min: -93, max: -50 } };
    f.renderer.paint(f.ctx, options);
    const { updates } = f.sent[0].data.options.profileData;
    assert.deepEqual(updates.map(update => update.values), [...options.profiles, colors]);
    assert.equal(f.sent[0].transfers.length, 2);
    f.reply();
    f.renderer.paint(f.ctx, { ...options, colorBounds: { min: -93, max: -71.5 } });
    assert.equal(f.sent.length, 2);
    assert.equal(f.sent[1].data.options.profileData.updates.length, 0);
    assert.deepEqual(f.renderer.image.profiles, options.profiles);
    f.reply();
    f.renderer.paint(f.ctx, { ...options, colorProfiles: [colors.slice()], colorBounds: { min: -93, max: -71.5 } });
    assert.equal(f.sent.length, 3);
    assert.equal(f.sent[2].data.options.profileData.updates.length, 1, 'Nur die geaenderte Farbzeile senden');
});

test('Grafikpipeline begrenzt sich auf einen Auftrag und behaelt Originalprofile fuer die Messanzeige', () => {
    const f = fixture(), { renderer: r, ctx, options } = f;
    assert.equal(r.paint(ctx, options), false); assert.equal(f.sent.length, 1);
    const copied = f.sent[0].data.options.profileData.updates[0].values;
    assert.notStrictEqual(copied, options.profiles[0]);
    assert.deepEqual(copied, options.profiles[0]);
    assert.strictEqual(f.sent[0].transfers[0], copied.buffer);
    const newest = { ...options, profiles: [new Float32Array([-40, -20, -50])] };
    for (let i = 0; i < 10; i++) r.paint(ctx, newest);
    assert.equal(f.sent.length, 1, 'Langsame Grafik legt keine Bildwarteschlange an');
    const first = f.reply(); assert.equal(f.timers.size, 0);
    assert.equal(r.paint(ctx, newest), true); assert.equal(f.sent.length, 2);
    assert.strictEqual(f.drawn.at(-1)[0], first);
    const next = f.reply(); assert.equal(first.closed, true); r.paint(ctx, newest);
    assert.strictEqual(f.drawn.at(-1)[0], next); assert.equal(f.sent.length, 2, 'Unveraenderte Anzeige verwendet fertiges Bild wieder');
});

test('Zoom-Reset verwirft fertige und spaete Bilder; Skalenaenderungen blenden alte Bilder nicht ein', () => {
    const f = fixture(), { renderer: r, ctx, options } = f;
    r.paint(ctx, options); const oldId = f.sent[0].data.id;
    r.reset(); assert.equal(f.reply(oldId).closed, true); assert.equal(r.image, null);
    r.paint(ctx, options); const first = f.reply(); assert.equal(r.paint(ctx, options), true);
    const changed = { ...options, width: 300, bounds: { min: -80, max: 10 } };
    assert.equal(r.paint(ctx, changed), false); assert.equal(f.sent.length, 3);
    f.reply(); assert.equal(first.closed, true); assert.equal(r.paint(ctx, changed), true);
    r.reset(); assert.equal(r.image, null);
});

test('Grafikfehler, verlorene Nachrichten und ausbleibende Antworten fallen auf Canvas zurueck', () => {
    for (const failure of ['unavailable', 'error', 'messageerror', 'timeout']) {
        const f = fixture(); f.renderer.paint(f.ctx, f.options);
        if (failure === 'unavailable') f.worker.onmessage({ data: { id: f.sent[0].data.id, unavailable: true } });
        else if (failure === 'timeout') [...f.timers.values()][0]();
        else f.worker['on' + failure]({ message: 'Testfehler' });
        assert.equal(f.renderer.paint(f.ctx, f.options), false); assert.equal(f.worker.terminated, true);
        assert.equal(f.renderer.pending, null); assert.equal(f.timers.size, 0);
        assert.equal(f.reply().closed, true, 'Spaetes Bitmap wird freigegeben');
    }
    const renderer = new Spectrum3DRenderer({ supported: () => false, makeWorker: () => assert.fail() });
    assert.equal(renderer.paint({}, {}), false);
});

test('HiDPI-Groesse folgt der Canvas-Transformation, ohne Frequenzkoordinaten zu veraendern', () => {
    const f = fixture(); f.ctx.getTransform = () => ({ a: 2, b: 0, c: 0, d: 2 });
    f.renderer.paint(f.ctx, f.options); const { width, height, lineWidth, planes } = f.sent[0].data.options;
    assert.equal(width, 200); assert.equal(height, 100); assert.equal(lineWidth, 1.2); assert.deepEqual(planes, f.options.planes);
    f.reply(); f.renderer.paint(f.ctx, f.options); assert.deepEqual(f.drawn[0].slice(1), [0, 0, 100, 50]);
});

test('Asynchrone Bilder behalten ihre eigenen Profilpegel bis zur naechsten fertigen Zeichnung', () => {
    const f = fixture(); f.renderer.paint(f.ctx, f.options); f.reply();
    const displayed = f.renderer.image.profiles[0];
    const next = new Float32Array([-20, -5, -30]);
    f.renderer.paint(f.ctx, { ...f.options, profiles: [next] });
    assert.strictEqual(f.renderer.image.profiles[0], displayed);
    assert.deepEqual(Array.from(displayed), [-90, -10, -70]);
    f.reply(); assert.strictEqual(f.renderer.image.profiles[0], next);
});

test('Laufende Rauschbodenanpassung laesst fertige GPU-Bilder sichtbar und aktualisiert ihre Farben', () => {
    const f = fixture();
    const frame = level => ({ ...f.options, colorBounds: { min: level, max: level + 80 } });
    f.renderer.paint(f.ctx, frame(-90)); const first = f.reply();
    assert.equal(f.renderer.paint(f.ctx, frame(-90.01)), true);
    assert.strictEqual(f.drawn.at(-1)[0], first);
    assert.equal(f.sent.length, 2);
    for (let i = 2; i < 10; i++) assert.equal(f.renderer.paint(f.ctx, frame(-90 - i / 100)), true);
    assert.equal(f.sent.length, 2, 'Neue Farbwerte sammeln keine Auftraege an');
    const next = f.reply();
    assert.equal(f.renderer.paint(f.ctx, frame(-90.1)), true);
    assert.strictEqual(f.drawn.at(-1)[0], next);
    assert.equal(f.sent.at(-1).data.options.colorBounds.min, -90.1);
    assert.equal(f.renderer.paint(f.ctx, { ...frame(-90.1), palette: 'gray' }), false);
});

test('Grafikzeiten gehoeren nur zur ausloesenden Messung; ausgegebene Bilder werden gemeldet', () => {
    const f = fixture(), records = [], presented = [];
    const d = { active: true, session: 1, record: (...args) => records.push(args), present: (...args) => presented.push(args) };
    let time = 10;
    f.renderer.diagnostics = () => d; f.renderer.now = () => time; f.renderer.label = 'Signal-3D';
    f.renderer.paint(f.ctx, f.options); assert.equal(f.sent[0].data.measure, true);
    time = 25; f.worker.onmessage({ data: { id: f.sent[0].data.id, bitmap: { close() {} }, renderMs: 4 } });
    assert.deepEqual(records, [['Signal-3D Antwortzeit', 15], ['Signal-3D Grafikauftrag', 4]]);
    f.renderer.paint(f.ctx, f.options); assert.strictEqual(presented[0][1], f.renderer.image);
    const next = { ...f.options, profiles: [new Float32Array([-50, -20, -40])] };
    f.renderer.paint(f.ctx, next); d.session = 2; f.reply(); assert.equal(records.length, 2);
    d.active = false; f.renderer.reset(); f.renderer.paint(f.ctx, next);
    assert.equal(f.sent.at(-1).data.measure, false);
});

test('Grafikstatus erreicht die Anzeige einmal pro Aenderung, auch nach einem Zoom waehrend des Auftrags', () => {
    const f = fixture(), reports = [], capability = { status: 'software', renderer: 'SwiftShader' };
    f.renderer.onCapability = (...args) => reports.push(args); f.renderer.label = 'Signal-3D';
    const reply = (id = f.sent.at(-1).data.id) => f.worker.onmessage({ data: { id, capability, bitmap: { close() {} } } });
    f.renderer.paint(f.ctx, f.options); reply(999); assert.equal(reports.length, 0);
    f.renderer.reset(); reply(); assert.deepEqual(reports, [[capability, 'Signal-3D']]);
    f.renderer.paint(f.ctx, f.options); reply(); assert.equal(reports.length, 1);
    f.worker.onerror({ message: 'Testfehler' });
    assert.deepEqual(reports.at(-1), [{ ...capability, status: 'failed' }, 'Signal-3D']);
    reply(); assert.equal(reports.length, 2, 'Veraltete Worker-Antworten aendern keine Diagnose');
});

test('Fehlendes WebGL und fehlende Worker-Funktionen bleiben unterscheidbar', () => {
    const f = fixture(), reports = []; f.renderer.onCapability = state => reports.push(state);
    f.renderer.paint(f.ctx, f.options);
    f.worker.onmessage({ data: { id: f.sent[0].data.id, unavailable: true, capability: { status: 'unavailable' } } });
    assert.deepEqual(reports, [{ status: 'unavailable' }]); assert.equal(f.renderer.paint(f.ctx, f.options), false);
    const renderer = new Spectrum3DRenderer({ supported: () => false, makeWorker: () => assert.fail(), onCapability: state => reports.push(state) });
    for (let i = 0; i < 10; i++) assert.equal(renderer.paint({}, {}), false);
    assert.deepEqual(reports, [{ status: 'unavailable' }, { status: 'unsupported' }]);
});
