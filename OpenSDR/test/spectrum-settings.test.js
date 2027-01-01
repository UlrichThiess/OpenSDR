import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { spectrumSizes, spectrumStroke, paintSpectrumTrace } from '../src/spectrum-style.js';
import { RfWaterfall } from '../src/rf-waterfall.js';
import { waterfallScheme } from '../src/waterfall-colors.js';
import { levelFraction } from '../src/level-scale.js';
import { ScopeLevels } from '../src/scope.js';
import { CorrectedSpectrum } from '../src/iq-correction.js';
import { AudioAnalysis, MonitoredPlayer } from '../src/audio-analysis.js';
import { createRfZoom, resolutionForZoom } from '../src/plot-zoom.js';
import { normalizePreferences } from '../src/preferences.js';

const context = () => ({ gradients: [], lines: [], globalAlpha: 1,
    createLinearGradient(...axis) {
        const gradient = { axis, stops: [], addColorStop(at, color) { this.stops.push({ at, color }); } };
        this.gradients.push(gradient); return gradient;
    },
    beginPath() { this.path = []; }, moveTo(x, y) { this.path.push([x, y]); }, lineTo(x, y) { this.path.push([x, y]); },
    stroke() { this.lines.push({ path: this.path.slice(), color: this.strokeStyle, width: this.lineWidth }); },
    closePath() {}, fill() { this.fillAlpha = this.globalAlpha; this.fillColor = this.fillStyle; }
});

test('Einfarbige 2D-Spektren behalten ihre Farbe unabhaengig von Pegel, Achse und Kontrast', () => {
    const ctx = context();
    for (const id of ['gray', 'red', 'green', 'blue']) for (const min of [-120, -40]) for (const contrast of [50, 100, 200]) {
        assert.equal(spectrumStroke(ctx, 200, id, { min, max: 0 }, { min: -90, max: -10 }, contrast), waterfallScheme(id).palette[255]);
    }
    assert.equal(ctx.gradients.length, 0);
});

test('Mehrfarbige Spektren ordnen jeden Pegel wie der Wasserfall zu, auch bei anderer Y-Achse', () => {
    for (const id of ['fire', 'viridis']) for (const contrast of [50, 100, 200]) {
        const ctx = context(), bounds = { min: -120, max: -20 }, colors = { min: -100, max: -30 };
        const gradient = spectrumStroke(ctx, 200, id, bounds, colors, contrast);
        assert.deepEqual(gradient.axis, [0, 200, 0, 0]);
        for (const { at, color } of gradient.stops) {
            const level = levelFraction(bounds.min + at * (bounds.max - bounds.min), colors, contrast);
            assert.equal(color, waterfallScheme(id).palette[Math.round(level * 255)]);
        }
        assert.equal(gradient.stops.length, 256);
    }
});

test('Duennere Spektrumlinie bleibt offen; Flaeche wird nur transparent gefuellt', () => {
    const ctx = context();
    paintSpectrumTrace(ctx, { width: 3, height: 100, bounds: { min: -100, max: 0 },
        palette: 'red', levelAt: x => [-90, -20, -50][x] });
    assert.equal(ctx.lines.length, 1); assert.equal(ctx.lines[0].width, .75);
    assert.deepEqual(ctx.lines[0].path.map(([x, y]) => [x, Math.round(y)]), [[0, 90], [1, 20], [2, 50]]);
    assert.equal(ctx.fillAlpha, .14); assert.equal(ctx.globalAlpha, 1);
});

test('Aufloesungswechsel verwendet echte neue FFT-Bins ohne die laufende IQ-Quelle auszutauschen', () => {
    const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    const change = main.slice(main.indexOf('function changeSpectrumResolution('), main.indexOf('\nfunction shiftHistory('));
    const spectrum = new CorrectedSpectrum(4096), rate = 2048000, frequency = 99500000;
    spectrum.setSampleRate(rate);
    const I = Float32Array.from({ length: 32768 }, (_, i) => .4 * Math.cos(2 * Math.PI * i / 32));
    const Q = Float32Array.from(I, (_, i) => .4 * Math.sin(2 * Math.PI * i / 32));
    spectrum.receiveSamples({ I, Q, frequency, data: { iqOffset: 1 / 32 } });
    let size = '4096';
    const ctx = vm.createContext({ spectrum, ScopeLevels, $: () => ({ value: size }), spec: new Float32Array(4096),
        scanSpectrum: new Float32Array(4096), levels: new ScopeLevels(4096), smooth: null, lastSpectrumTime: 9, lastSpectrumVersion: 1 });
    vm.runInContext(change, ctx);
    let reference;
    for (size of ['1024', '16384', '2048', '8192', '4096']) {
        ctx.changeSpectrumResolution();
        assert.equal(spectrum.size, Number(size)); assert.equal(ctx.spec.length, Number(size)); assert.equal(ctx.scanSpectrum.length, Number(size));
        assert.equal(ctx.levels.smooth.length, Number(size)); assert.equal(ctx.levels.initialized, false);
        assert.equal(spectrum.sampleVersion, 1); assert.equal(spectrum.sampleTime, 16); assert.equal(spectrum.frequency(), frequency);
        spectrum.getSpectrum(ctx.spec);
        const peak = ctx.spec.indexOf(Math.max(...ctx.spec));
        assert.equal(peak * rate / spectrum.size, rate / 32);
        reference ??= ctx.spec[peak]; assert.ok(Math.abs(ctx.spec[peak] - reference) < .01);
        assert.ok(ctx.spec.slice(Number(size) / 2, Number(size) / 2 + Number(size) / 32).every(v => v === -Infinity));
    }
});

test('Audioaufloesung erhaelt PCM-Reihenfolge und Pegel; Ausgabe wird nicht gestoppt oder veraendert', () => {
    const analysis = new AudioAnalysis(48000, 2048);
    const ramp = Float32Array.from({ length: 3000 }, (_, i) => i / 10000);
    analysis.push(ramp, ramp, 1000);
    const before = analysis.read(1000), generation = analysis.generation;
    analysis.setSize(1024);
    assert.deepEqual(analysis.left, ramp.slice(-1024));
    analysis.setSize(4096);
    assert.deepEqual(analysis.left.slice(-1024), ramp.slice(-1024));
    assert.equal(analysis.count, 1024); assert.equal(analysis.generation, generation);
    assert.equal(analysis.read(1000).rmsDb, before.rmsDb); assert.equal(analysis.read(1000).peakDb, before.peakDb);
    let played = 0;
    const player = new MonitoredPlayer({ sampleRate: 48000, play(l, r) { assert.strictEqual(l, r); played++; },
        reset() { assert.fail('Kein Player-Reset beim Aufloesungswechsel'); }, stop() { assert.fail('Kein Audiostopp beim Aufloesungswechsel'); } });
    for (const size of spectrumSizes.map(Number)) {
        player.analysis.setSize(size);
        const tone = Float32Array.from({ length: size * 4 }, (_, i) => .5 * Math.sin(2 * Math.PI * 1500 * i / 48000));
        player.play(tone, tone);
        const reading = player.analysis.read(), peak = reading.spectrum.indexOf(Math.max(...reading.spectrum));
        assert.equal(reading.spectrum.length, size / 2); assert.equal(peak * 48000 / size, 1500);
        assert.ok(Math.abs(reading.spectrum[peak] + 6.0206) < .02);
    }
    assert.equal(played, spectrumSizes.length);
});

test('Sehr schnelle Glaettung reagiert flotter, bleibt geglaettet und ungueltige Aufloesungen fallen sicher zurueck', () => {
    const fast = new ScopeLevels(16), veryFast = new ScopeLevels(16);
    for (const levels of [fast, veryFast]) levels.update(new Float32Array(16).fill(-100), .1);
    fast.update(new Float32Array(16).fill(-40), .05, .3);
    veryFast.update(new Float32Array(16).fill(-40), .05, .05);
    assert.ok(veryFast.smooth[0] > fast.smooth[0]); assert.ok(veryFast.smooth[0] < -40);
    const preferences = normalizePreferences({ controls: { 'spectrum-resolution': '1025', 'audio-spectrum-resolution': 'Infinity', 'spectrum-palette': 'invalid' } });
    assert.equal(preferences.controls['spectrum-resolution'], '1024'); assert.equal(preferences.controls['audio-spectrum-resolution'], '1024');
    assert.equal(preferences.controls['spectrum-palette'], 'gray');
});


test('Regenbogenlinie ohne HF-Rauschbezug hellt nur dunkle Farben auf', () => {
    const before = structuredClone(waterfallScheme('classic'));
    const palette = spectrumStroke(context(), 200, 'classic', { min: 0, max: 255 }).stops.map(stop => stop.color);
    for (let i = 0; i < 256; i++) {
        const rgb = palette[i].match(/\d+/g).map(Number), original = before.rgb[i];
        assert.ok(rgb.every((value, channel) => value >= original[channel]));
        if (i / 255 < .4) { assert.ok(rgb.every(value => value >= 89)); assert.equal(Math.max(...rgb), 255); }
        if (i / 255 >= .58) assert.deepEqual(rgb, original);
    }
    assert.deepEqual(waterfallScheme('classic'), before);
});

test('2D-HF-Regenbogen folgt dem Wasserfall von Blau bis Rot, unabhaengig von Glaettung und Y-Achse', () => {
    const before = structuredClone(waterfallScheme('classic'));
    const display = Float32Array.of(-92, -90, -84, -71, -50, -20);
    const smooth = Float32Array.of(-91, -90, -87, -85, -80, -75);
    const width = display.length;
    const history = new RfWaterfall();
    history.viewport({}, width, 10, { min: 0, max: width }, before.rgb);
    for (const bounds of [{ min: -95, max: -52 }, { min: -130, max: 0 }, { min: -85, max: -60 }]) {
        for (const contrast of [50, 100, 200]) {
            const ctx = context(), range = 43 * 100 / contrast, colorBounds = { min: -93, max: -93 + range };
            const indexAt = history.push(1, smooth, 1000, width / 2, width, colorBounds.min, range, display);
            const options = { width, height: 325, levelAt: x => smooth[x], bounds, palette: 'classic', colorBounds };
            paintSpectrumTrace(ctx, options);
            paintSpectrumTrace(ctx, { ...options, colorAt: x => display[x] });
            assert.deepEqual(ctx.lines[1].path, ctx.lines[0].path);
            const { axis, stops } = ctx.lines[1].color;
            assert.deepEqual(axis, [.5, 0, width - .5, 0]);
            for (let x = 0; x < width; x++) {
                const expected = before.rgb[indexAt(x)], actual = stops[x].color.match(/\d+/g).map(Number);
                assert.equal(stops[x].at, x / (width - 1));
                if (indexAt(x) >= 148) assert.deepEqual(actual, expected);
                else {
                    assert.ok(actual.every((value, i) => value >= expected[i]));
                    assert.ok(actual[1] >= 100 && actual[2] >= 210 && actual[2] > actual[1]);
                }
            }
            if (contrast === 200) assert.equal(stops[3].color, before.palette[255], 'Kurze Spitze trotz Glaettung rot');
            if (contrast === 50) assert.ok(stops[3].color.match(/\d+/g).map(Number)[1] < 155, 'Blau statt Tuerkis');
            assert.ok(ctx.fillAlpha > .22 && ctx.fillAlpha < .5, 'Raster unter der staerkeren Fuellung sichtbar');
            assert.ok(ctx.fillColor.stops[0].color.match(/\d+/g).map(Number)[2] >= 120);
            assert.equal(ctx.fillColor.stops.at(-1).color, before.palette[255]);
            assert.equal(ctx.globalAlpha, 1);
        }
    }
    assert.deepEqual(waterfallScheme('classic'), before);
});

test('HF-Momentanwerte lassen die uebrigen Spektrumfarben unveraendert', () => {
    for (const palette of ['gray', 'green', 'blue', 'red', 'fire', 'viridis']) {
        const ctx = context(), options = { width: 2, height: 100, bounds: { min: -95, max: -52 },
            levelAt: x => x ? -70 : -90, palette };
        paintSpectrumTrace(ctx, options);
        const alpha = ctx.fillAlpha;
        paintSpectrumTrace(ctx, { ...options, colorAt: () => -90 });
        assert.deepEqual(ctx.gradients[0]?.stops, ctx.gradients[1]?.stops);
        assert.equal(ctx.fillAlpha, alpha);
        if (!ctx.gradients.length) assert.equal(ctx.lines[1].color, ctx.lines[0].color);
    }
});

test('Linie und Fuellflaeche verwenden denselben vertikalen Farbverlauf unabhaengig von Frequenz und Glaettung', () => {
    const ctx = context(), smooth = [-90, -70, -50];
    paintSpectrumTrace(ctx, { width: 3, height: 100, bounds: { min: -100, max: 0 }, palette: 'fire', levelAt: x => smooth[x] });
    assert.deepEqual(ctx.lines[0].path.map(([x, y]) => [x, Math.round(y)]), [[0, 90], [1, 70], [2, 50]]);
    assert.deepEqual(ctx.gradients[0].axis, [0, 100, 0, 0]);
    assert.strictEqual(ctx.lines[0].color, ctx.fillColor);
    assert.equal(ctx.gradients[0].stops[0].color, waterfallScheme('fire').palette[0]);
    assert.equal(ctx.gradients[0].stops[255].color, waterfallScheme('fire').palette[255]);
    paintSpectrumTrace(ctx, { width: 40, height: 100, bounds: { min: -100, max: 0 }, palette: 'fire', levelAt: x => x % 2 ? -20 : -95 });
    assert.deepEqual(ctx.gradients[1].axis, ctx.gradients[0].axis);
    assert.deepEqual(ctx.gradients[1].stops, ctx.gradients[0].stops);
});

test('Nur ein echter HF-Zoomwechsel ersetzt die manuelle Aufloesung, auch ueber die Wasserfallachse', () => {
    const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    const code = main.slice(main.indexOf('const rfZoom ='), main.indexOf('function plotSpan'));
    const field = { value: '8192' }, state = { zoom: 1, rf: { followRate() {}, maxFactor: () => 32 } };
    const kiwi = { changes: 0, updateWaterfall() { this.changes++; } };
    const plotPreferences = {};
    const { spectrum, waterfall } = vm.runInNewContext(code + 'rfZoom', { state, createRfZoom, resolutionForZoom, plotPreferences,
        $: () => field, kiwi, setAxes() {}, persistPreferences() {}, changeSpectrumResolution() {} });
    spectrum.setZoom(0);
    assert.equal(field.value, '8192');
    for (const [level, size] of [[1,2048],[2,4096],[3,4096],[4,8192],[5,16384],[0,1024]]) {
        waterfall.setZoom(level);
        assert.equal(Number(field.value), size);
        assert.equal(plotPreferences['spectrum-resolution'], field.value);
        field.value = '16384';
    }
    spectrum.setZoom(3);
    field.value = '1024';
    waterfall.setBounds({ min: 0, max: 125 }, 500, 1000);
    assert.equal(field.value, '1024');
    const before = kiwi.changes;
    spectrum.zoomBy(2);
    let time = 0;
    while (spectrum.moving) spectrum.advance(time += 16);
    assert.equal(field.value, '16384');
    assert.equal(kiwi.changes, before + 1);
    spectrum.animateTo(1);
    spectrum.advance(time += 16);
    field.value = '8192';
    waterfall.keepResolution();
    while (spectrum.moving) spectrum.advance(time += 16);
    assert.equal(field.value, '8192');
    spectrum.zoomBy(-1);
    while (spectrum.moving) spectrum.advance(time += 16);
    assert.equal(field.value, '1024');
    assert.doesNotMatch(main, /\$\('spectrum-resolution'\)\.disabled/);
});
