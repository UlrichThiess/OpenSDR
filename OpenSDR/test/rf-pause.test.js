import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { paintSpectrumTrace } from '../src/spectrum-style.js';
import { ScopeLevels, WaterfallClock, scopeBinIndex } from '../src/scope.js';
import { WaterfallTimeline } from '../src/waterfall-time.js';

const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const paint = main.slice(main.indexOf('function paintCharts('), main.indexOf('\nfunction shiftHistory('));

function display() {
    let now = 1000, fftReads = 0, scrolls = 0, rows = 0, lines = [], values = [-70, -45, -90, -55];
    const ctx = { beginPath: () => { lines = []; }, moveTo: (x, y) => lines.push([x, y]), lineTo: (x, y) => lines.push([x, y]),
        closePath() {}, fill() {}, stroke() {}, createLinearGradient: () => ({ addColorStop() {} }) };
    const wctx = { drawImage: (...args) => { scrolls++; rows += args[6]; }, fillRect() {} };
    const elements = {
        spectrum: { width: 4, height: 100, getContext: () => ctx },
        waterfall: { width: 4, height: 100, getContext: () => wctx },
        'waterfall-time': { width: 4, height: 100 },
        averaging: { value: '0.3' }, 'peak-hold': { value: '10' }, 'waterfall-speed': { value: 'normal' },
        'waterfall-palette': { value: 'classic' }, 'spectrum-palette': { value: 'gray' }
    };
    const levels = new ScopeLevels(4), clock = new WaterfallClock(), timeline = new WaterfallTimeline();
    const spectrum = { sampleVersion: 0, sampleTime: 0, getSpectrum: out => { fftReads++; out.set(values); } };
    const state = { playing: true, zoom: 1, frequencyOffset: 0, contrast: 100, mode: 'WBFM' };
    const context = vm.createContext({ $, state, spectrum, spec: new Float32Array(4), levels, smooth: levels.smooth,
        lastSpectrumVersion: 0, lastSpectrumTime: 0, performance: { now: () => now }, window: { devicePixelRatio: 1 },
        waterfallClock: clock, waterfallTimeline: timeline, resizeCanvas() {}, paintWaterfallTimeline() {},
        setAxes() {}, paintGrid() {}, updateScopeAxes() {}, spectrumBounds: () => ({ min: -120, max: 0 }),
        rfZoom: { waterfall: { getFactor: () => 1 } }, scopeBinIndex, paintSpectrumTrace,
        waterfallScheme: () => ({ palette: new Array(256).fill('#fff') }) });
    function $(id) { return elements[id]; }
    vm.runInContext(paint, context);
    return { levels, clock, timeline, state, elements,
        frame(time, next, elapsed = 100) {
            now = time;
            if (next) { values = next; spectrum.sampleVersion++; spectrum.sampleTime += elapsed; }
            context.paintCharts(1700000000000 + time);
        }, stats: () => ({ fftReads, scrolls, rows, lines: structuredClone(lines) }) };
}

test('Spektrum und Wasserfall bleiben waehrend einer Tunerpause stehen und laufen mit neuen IQ-Daten weiter', () => {
    const ui = display();
    ui.frame(1000); assert.equal(ui.stats().fftReads, 0);
    ui.frame(1100, [-70, -45, -90, -55]);
    ui.frame(1200, [-65, -40, -85, -50]);
    const before = ui.stats(), smooth = ui.levels.smooth.slice(), raw = ui.levels.raw.slice(), peaks = ui.levels.peaks.slice();
    const timeline = JSON.stringify(ui.timeline);
    for (let time = 1300; time <= 10000; time += 100) ui.frame(time);
    assert.deepEqual(ui.stats(), before, 'Keine neuen FFT-Lesevorgaenge, Linien oder Wasserfallzeilen in der Pause');
    assert.deepEqual(ui.levels.smooth, smooth); assert.deepEqual(ui.levels.raw, raw); assert.deepEqual(ui.levels.peaks, peaks);
    assert.equal(JSON.stringify(ui.timeline), timeline);
    ui.frame(10100, [-50, -30, -80, -40]);
    assert.equal(ui.stats().fftReads, before.fftReads + 1);
    assert.equal(ui.stats().scrolls, before.scrolls + 1);
    assert.notDeepEqual(ui.levels.smooth, smooth);
    assert.equal(ui.clock.time, 300);
    assert.equal(ui.stats().rows - before.rows, 2, 'Kein Nachholen der Empfangspause');
    const alpha = 1 - Math.exp(-.1 / .3);
    assert.ok(ui.levels.smooth.every((value, i) => Math.abs(value - (smooth[i] + alpha * (ui.levels.raw[i] - smooth[i]))) < 1e-5),
        'Glaettung zaehlt die Pause nicht als Empfangszeit');
});

test('Letztes Spektrum bleibt bei Groessenaenderung in der Pause zeichnungsfaehig', () => {
    const ui = display();
    ui.frame(1100, [-70, -45, -90, -55]);
    const before = ui.stats();
    ui.elements.spectrum.width = 8; ui.elements.spectrum.height = 200;
    ui.frame(9000);
    assert.equal(ui.stats().fftReads, before.fftReads);
    assert.equal(ui.stats().scrolls, before.scrolls);
    assert.notDeepEqual(ui.stats().lines, before.lines);
});

test('Wasserfall behaelt seine Geschwindigkeit auch bei weniger USB-Bloecken als Zeichenframes', () => {
    for (const buffers of [10, 20, 40]) {
        const ui = display(), values = [-70, -45, -90, -55];
        ui.frame(0, values, 1000 / buffers);
        let received = 0;
        for (let time = 70; time <= 7000; time += 70) {
            const count = Math.floor(time * buffers / 1000);
            ui.frame(time, count > received ? values : null, (count - received) * 1000 / buffers);
            received = count;
        }
        assert.ok(Math.abs(ui.stats().rows + ui.clock.remainder - 140) < 1e-8, `${buffers} USB-Bloecke/s: weiterhin 20 Pixel/s`);
    }
});
