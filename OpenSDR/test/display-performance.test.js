import test from 'node:test';
import assert from 'node:assert/strict';
import { DisplayClock, ScopeLevels } from '../src/scope.js';
import { SpectrumHistory3D } from '../src/spectrum-3d.js';
import { WaterfallRow } from '../src/waterfall-row.js';
import { waterfallScheme, waterfallPaletteIds } from '../src/waterfall-colors.js';

test('Anzeige erreicht gleichmaessig 30 Bilder/s und holt nach Pausen keine Bilder nach', () => {
    for (const refresh of [60, 75, 120, 144]) {
        const clock = new DisplayClock(), frames = [];
        for (let frame = 0; frame < refresh * 3; frame++) if (clock.ready(frame / refresh * 1000)) frames.push(frame / refresh * 1000);
        assert.ok(Math.abs(frames.length - 90) <= 1, `${refresh} Hz: ${frames.length} Bilder`);
        for (let i = 1; i < frames.length; i++) assert.ok(Math.abs(frames[i] - frames[i - 1] - 1000 / 30) <= 1000 / refresh + .01);
        assert.equal(clock.ready(60000), true); assert.equal(clock.ready(60001), false); assert.equal(clock.ready(60034), true);
    }
});

test('Senderwechsel per Maus gibt der Markierung einen Frame und verdraengt keine Folgeframes', () => {
    const clock = new DisplayClock();
    assert.equal(clock.ready(0),true);
    clock.prioritizeInput();
    assert.equal(clock.ready(16),false);
    assert.equal(clock.ready(33),true);
    clock.prioritizeInput();
    assert.equal(clock.ready(67),false);
    clock.prioritizeInput();
    assert.equal(clock.ready(83),true);
    assert.equal(clock.ready(100),true);
    let count = 0;
    for (let i=1; i<=60; i++) {
        clock.prioritizeInput();
        if (clock.ready(100 + i*1000/60)) count++;
    }
    assert.ok(count >= 29 && count <= 30);
});

test('3D-Historie behaelt ihren 20-Hz-Takt trotz 30-Hz-Zeichnung und schwankender Ankunftszeit', () => {
    for (const phase of [0, 1, 16, 30]) {
        const history = new SpectrumHistory3D(256), values = new Float32Array(2);
        let lastBlock = -1, accepted = 0;
        for (let frame = 0; frame < 300; frame++) {
            const time = frame * 1000 / 30 + phase + .2 * Math.sin(frame);
            const block = Math.floor(time / 50);
            if (block === lastBlock) continue;
            lastBlock = block; values.fill(block);
            if (history.push(values, time)) accepted++;
            assert.equal(history.push(values, time), false, 'Dieselbe Abtastung nie doppelt anfuegen');
        }
        assert.ok(accepted >= 195 && accepted <= 201, `${phase} ms Phase: ${accepted} Zeilen statt etwa 200`);
        assert.equal(history.push(values, 60000), true);
        assert.equal(history.push(values, 60001), false);
        assert.equal(history.push(values, 60050), true);
        assert.equal(history.push(values, 0), true); assert.equal(history.length, 1, 'Rueckwaertiger Zeitwechsel beginnt neu');
    }
});

test('Wasserfallstreifen bewahren alle Farben und skalieren genau die neuen Zeilen', () => {
    let writes = 0, allocations = 0, last;
    const stripContext = {
        createImageData(width, height) { allocations++; return { width, height, data: new Uint8ClampedArray(width * height * 4) }; },
        putImageData(image) { writes++; strip.image = image; }
    };
    const strip = { getContext: () => stripContext }, row = new WaterfallRow(() => strip);
    const ctx = { drawImage(canvas, sx, sy, sw, sh, dx, dy, width, height) { last = { canvas, sx, sy, sw, sh, dx, dy, width, height }; } };
    for (const palette of waterfallPaletteIds) {
        const colors = waterfallScheme(palette).rgb;
        row.paint(ctx, 256, 4, colors, x => x);
        assert.deepEqual([last.sx, last.sy, last.sw, last.sh, last.dx, last.dy, last.width, last.height], [0, 0, 256, 1, 0, 0, 256, 4]);
        for (let x = 0; x < 256; x++) assert.deepEqual(Array.from(strip.image.data.slice(x * 4, (x + 1) * 4)), [...colors[x], 255]);
    }
    assert.equal(writes, waterfallPaletteIds.length); assert.equal(allocations, 1);
    row.paint(ctx, 256, 1, waterfallScheme('red').rgb, () => 255);
    assert.equal(last.height, 1, 'Kleinere Streifen ueberschreiben keine aeltere Historie'); assert.equal(allocations, 1);
    row.paint(ctx, 320, 2, waterfallScheme('green').rgb, () => 12); assert.equal(allocations, 2); assert.equal(last.width, 320);
    row.paint(ctx, 320, 0, [], () => assert.fail()); assert.equal(allocations, 2);
});

test('Wiederverwendete Pegelsortierung liefert Quantile gueltiger Messwerte und laesst die FFT intakt', () => {
    for (const size of [1024, 16384]) for (const wideband of [false, true]) {
        const values = Float32Array.from({ length: size }, (_, i) => -100 + 50 * Math.sin(i * 1.7));
        values[3] = NaN; values.fill(-Infinity, size / 2, size / 2 + size / 32);
        const original = values.slice(), sorted = Array.from(values).filter(Number.isFinite).sort((a, b) => a - b);
        const levels = new ScopeLevels(size); levels.update(values, .05, .3, wideband);
        const floor = sorted[Math.floor(sorted.length * (wideband ? .08 : .3))];
        assert.equal(levels.floor, floor); assert.equal(levels.range, Math.max(43, sorted[Math.floor(sorted.length * .999)] - floor + 10));
        assert.equal(levels.raw[0], -120);
        assert.deepEqual(values, original);
        levels.update(values, .05, .3, wideband); assert.equal(levels.floor, floor);
    }
});

function render(history, options) {
    const paths = []; let path, dy = 0; const stack = [];
    const ctx = { fillRect() {}, beginPath() { path = []; }, moveTo(x, y) { path.push(['M', x, y + dy]); }, lineTo(x, y) { path.push(['L', x, y + dy]); },
        closePath() { path.push(['Z']); }, stroke() { paths.push(['stroke', path]); }, fill() { paths.push(['fill', path]); },
        save() { stack.push(dy); }, restore() { dy = stack.pop(); }, translate(_x, y) { dy += y; }, createLinearGradient: () => ({ addColorStop() {} }) };
    history.paint(ctx, options); return paths;
}

test('3D-Profilcache bleibt korrekt nach Ringpufferumlauf, Zoom, Verschieben, Pegel- und Groessenaenderungen', () => {
    const history = new SpectrumHistory3D(3), values = Float32Array.from({ length: 64 }, (_, x) => -80 + 20 * Math.sin(x));
    const options = { width: 20, height: 100, bounds: { min: -100, max: 0 }, palette: 'classic', tuned: -1 };
    for (let frame = 0; frame < 8; frame++) {
        values[frame * 3] = -frame; history.push(values, frame * 50);
        const fresh = new SpectrumHistory3D(3);
        for (let age = history.length - 1; age >= 0; age--) fresh.push(history.row(age), (history.length - 1 - age) * 50);
        for (const change of [{}, { zoom: 2, offset: .1 }, { width: 40 }, { bounds: { min: -70, max: 10 } },
            { binAt: p => 64 ** p }, { binAt: p => 8 * 8 ** p }, { peaks: values }, { perspective: -45 }, { perspective: 45 }]) {
            const setup = { ...options, ...change };
            const expected = render(fresh, setup);
            assert.deepEqual(render(history, setup), expected);
            assert.deepEqual(render(history, setup), expected, 'Erneutes Zeichnen verwendet identische Punkte');
        }
    }
});
