import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { initAudioView } from '../src/audio-view.js';
import { waterfallPalette } from '../src/scope.js';
import { waterfallScheme } from '../src/waterfall-colors.js';
import { audioFrequencyTicks } from '../src/audio-frequency.js';

function audioElements(t) {
    class Context {
        constructor() { this.colors = []; this.fills = []; this.strokes = []; this.rectangles = []; this.textPaints = 0; }
        clearRect() { this.fills = []; this.colors = []; this.rectangles = []; }
        fillRect(x) { this.colors.push(this.fillStyle); this.rectangles.push({ color: this.fillStyle, x }); }
        createImageData(width, height) { return { width, height, data: new Uint8ClampedArray(width * height * 4) }; }
        putImageData(image, _dx, _dy, _sx, _sy, width) {
            for (let x = 0; x < (width ?? image.width); x++) this.colors.push(`rgb(${Array.from(image.data.slice(x * 4, x * 4 + 3)).join(',')})`);
        }
        beginPath() { this.path = []; }
        moveTo(x, y) { this.path.push([x, y]); }
        lineTo(x, y) { this.path.push([x, y]); }
        stroke() { this.strokes.push({ color: this.strokeStyle, path: this.path, width: this.lineWidth }); }
        createLinearGradient() { return { stops: [], addColorStop(at, color) { this.stops.push({ at, color }); } }; }
        translate() {} save() {} restore() {} resetTransform() {} setTransform() {} drawImage(source, _sx, _sy, _sw, sh, _dx, dy) { if (sh === 1 && dy === 0) this.colors.push(...source.context.colors.slice(-source.width)); }
        measureText(text) { return { width: text.length * 6 }; }
        fillText() { this.textPaints++; } closePath() {} fill() { this.fills.push({ color: this.fillStyle, path: this.path, alpha: this.globalAlpha }); } arc() {}
    }
    class Element {
        constructor() {
            this.children = []; this.listeners = {}; this.attributes = {}; this.dataset = {};
            this.style = { setProperty() {} }; this.classList = { add() {}, remove() {}, toggle() {} };
            this.width = this.clientWidth = 300; this.height = this.clientHeight = 100; this.context = new Context();
        }
        append(child) { this.children.push(child); }
        addEventListener(name, fn) { this.listeners[name] = fn; }
        setAttribute(name, value) { this.attributes[name] = value; }
        querySelectorAll() { return []; }
        querySelector() { return this.ticks; }
        closest() { return { getBoundingClientRect: () => ({ height: 580 }) }; }
        getBoundingClientRect() { return { top: 0, left: 0, width: this.plotWidth ?? 300, height: 100 }; }
        getContext() { return this.context; }
        focus() {}
        setPointerCapture(id) { this.pointer = id; }
        hasPointerCapture(id) { return this.pointer === id; }
        releasePointerCapture() { this.pointer = null; }
        fire(name, event) {
            const value = { button: 0, buttons: name === 'pointerup' ? 0 : 1, pointerId: 1, pointerType: 'mouse', target: this, preventDefault() {}, ...event };
            for (const listener of globalListeners[name] ?? []) listener(value);
            this.listeners[name]?.(value);
        }
    }
    const saved = { document: globalThis.document, window: globalThis.window, ResizeObserver: globalThis.ResizeObserver };
    const ids = ['audio-plots', 'audio-splitter', 'audio-split', 'audio-meter', 'audio-meter-canvas', 'audio-spectrum', 'audio-waterfall',
        'audio-spectrum-view', 'audio-spectrum-angle', 'audio-waterfall-time', 'audio-signal-axis', 'audio-level-offset', 'audio-contrast', 'audio-waterfall-gradient', 'audio-contrast-output',
        'audio-frequency-min', 'audio-frequency-max', 'audio-frequency', 'audio-filter-frequency-axis', 'audio-filter-frequency', 'audio-peak-hold',
        'audio-level-value', 'audio-meter-mode', 'audio-averaging', 'audio-waterfall-speed', 'audio-waterfall-palette', 'audio-spectrum-palette'];
    const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
    elements['audio-filter-frequency'].value = '2125.25';
    for (const [id, value] of Object.entries({ 'audio-spectrum-view': '2d', 'audio-split': 50, 'audio-level-offset': 0, 'audio-contrast': 100, 'audio-frequency-min': 50,
        'audio-frequency-max': 20000, 'audio-peak-hold': 'off', 'audio-averaging': '0.3', 'audio-waterfall-speed': 'normal', 'audio-spectrum-palette': 'gray' })) elements[id].value = String(value);
    for (const id of ['audio-frequency']) elements[id].ticks = new Element();
    elements['audio-spectrum'].parentElement = new Element();
    elements['audio-spectrum-angle'].parentElement = new Element();
    elements['audio-spectrum-angle'].value = '0';
    elements['audio-plots'].clientHeight = 236;
    globalThis.document = { getElementById: id => elements[id], createElement: () => new Element() };
    const globalListeners = {};
    globalThis.window = { devicePixelRatio: 1, addEventListener(name, callback) { (globalListeners[name] ??= []).push(callback); } };
    globalThis.ResizeObserver = class { observe() {} };
    t.after(() => Object.assign(globalThis, saved));
    return elements;
}

describe('Audiospektrum', () => {
    test('Audio-Pegelskala steuert Kurvenhoehe und Wasserfallfarben gemeinsam; Zoom beider Diagramme bleibt synchron', t => {
        const elements = audioElements(t);
        const state = { audioMin: -90, audioMax: 0 };
        const analysis = { size: 16, sampleRate: 48000, generation: 1,
            read: () => ({ active: true, rmsDb: -45, peakDb: -45, clipped: false, spectrum: new Float32Array(8).fill(-45) }) };
        let receiving = true;
        const view = initAudioView(analysis, 'bar', () => {}, state, () => receiving);
        const history = elements['audio-waterfall'].context, trace = elements['audio-spectrum'].context;
        const y = () => trace.strokes.filter(stroke => stroke.color === 'rgb(255,255,255)').at(-1).path[0][1];
        const checkGrid = time => {
            trace.strokes = []; view.paint(time);
            const vertical = trace.strokes.filter(({ color }) => color === '#2b4254' || color === '#182b3c');
            const plot = elements['audio-spectrum'];
            const ticks = audioFrequencyTicks(view.spectrum.bounds(), plot.getBoundingClientRect().width).filter(tick => !tick.edge);
            assert.deepEqual(vertical.map(({ path }) => path[0][0]), ticks.map(tick => tick.position * plot.width));
            assert.deepEqual(trace.strokes.filter(line => line.color === '#24384a').map(line => line.path[0][1]), [25, 50, 75]);
        };
        view.paint(1000);
        const frequencyAxis = elements['audio-frequency'].ticks;
        let labels = frequencyAxis.context.textPaints;
        view.paint(1100); assert.equal(frequencyAxis.context.textPaints, labels, 'Statische Achse bleibt stehen');
        assert.equal(history.colors.at(-1), waterfallPalette[128]); assert.equal(y(), 50);
        const axis = elements['audio-signal-axis'];
        axis.fire('pointerdown', { clientY: 90 }); axis.fire('pointermove', { clientY: 123.333 }); axis.fire('pointerup', { clientY: 123.333 });
        assert.deepEqual(state, { audioMin: -60, audioMax: 0 });
        view.paint(1200); assert.equal(history.colors.length, 0);
        view.paint(1300);
        assert.equal(history.colors.at(-1), waterfallPalette[64]); assert.equal(y(), 75);
        view.waterfall.setZoom(2); assert.equal(view.spectrum.getZoom(), view.waterfall.getZoom());
        assert.deepEqual(view.spectrum.bounds(), view.waterfall.bounds());
        axis.fire('keydown', { key: 'Home' }); view.paint(1400); view.paint(1500);
        assert.ok(frequencyAxis.context.textPaints > labels, 'Zoom zeichnet neue Beschriftung');
        labels = frequencyAxis.context.textPaints; frequencyAxis.plotWidth = 500;
        view.paint(1501); assert.ok(frequencyAxis.context.textPaints > labels, 'Breite aktualisiert Achse');
        labels = frequencyAxis.context.textPaints; globalThis.window.devicePixelRatio = 2;
        view.paint(1502); assert.ok(frequencyAxis.context.textPaints > labels, 'Pixeldichte aktualisiert Achse');
        globalThis.window.devicePixelRatio = 1; frequencyAxis.plotWidth = 300; view.paint(1503);
        assert.equal(history.colors.at(-1), waterfallPalette[128]); assert.equal(y(), 50);
        // Stop beginnt vor Abschluss der asynchronen Audiouebertragung.
        const frozen = [...history.colors]; receiving = false;
        analysis.generation++; view.paint(1600);
        assert.deepEqual(history.colors, frozen);
        // Weitere Resets und Nachzuegler nach Stop duerfen nichts loeschen oder anfuegen.
        analysis.generation++; view.paint(1700); view.paint(9000);
        assert.deepEqual(history.colors, frozen);
        receiving = true; analysis.generation++; view.paint(10000);
        assert.equal(history.colors.length, 0);
        view.paint(10100); assert.equal(history.colors.at(-1), waterfallPalette[128]);
        const reading = analysis.read();
        analysis.read = () => reading;
        const meter = elements['audio-meter-canvas'].context;
        const marker = () => meter.rectangles.find(rect => rect.color === '#fff')?.x;
        const position = db => 8 + 282 * (db + 60) / 60;
        reading.peakDb = -10; view.paint(10200); assert.equal(marker(), position(-10));
        reading.peakDb = -40; view.paint(11199); assert.equal(marker(), position(-10));
        view.paint(11200); assert.equal(marker(), position(-40));
        reading.peakDb = -50; analysis.generation++;
        view.paint(11210); assert.equal(marker(), position(-50));
        receiving = false; view.paint(11220); assert.equal(marker(), undefined);
        receiving = true; reading.peakDb = -60;
        view.paint(11230); assert.equal(marker(), position(-60));
        elements['audio-waterfall-palette'].value = 'red';
        view.paint(11330); assert.equal(history.colors.at(-1), waterfallScheme('red').palette[128]);
        elements['audio-filter-frequency-axis'].fire('pointerdown', { clientX: 10 });
        elements['audio-filter-frequency-axis'].fire('mouseup', { clientX: 30 });
        assert.equal(elements['audio-filter-frequency'].value, '2125.25');
        assert.deepEqual(elements['audio-filter-frequency'].children, []);
        assert.deepEqual(elements['audio-filter-frequency'].listeners, {});
        assert.equal(elements['audio-frequency'].children[0].attributes['aria-valuenow'], String(view.spectrum.bounds().min));
        assert.deepEqual(view.spectrum.bounds(), view.waterfall.bounds());
        for (const width of [300, 300.375, 619.75]) for (const zoom of [1, 2, 4, 8]) {
            elements['audio-spectrum'].plotWidth = width; view.spectrum.setZoom(zoom); checkGrid(11400 + zoom * 100);
        }
        const selector = elements['audio-spectrum-view']; selector.value = '3d'; selector.fire('change');
        const profiles = () => trace.fills.filter(row => row.path.length > 10 && row.color?.stops?.length);
        trace.strokes = []; analysis.updatedAt = 13000; view.paint(13000);
        assert.equal(profiles().length, 1);
        const { stops } = profiles()[0].color;
        assert.notEqual(stops[0].color, stops.at(-1).color, '3D-Audioprofil hat einen Helligkeitsverlauf');
        trace.strokes = []; view.paint(13200); assert.equal(profiles().length, 1, 'Keine neue Zeile ohne neue Audiodaten');
        trace.strokes = []; analysis.updatedAt = 13300; view.paint(13300); assert.equal(profiles().length, 2);
        receiving = false; analysis.generation++; trace.strokes = []; view.paint(14000);
        assert.equal(profiles().length, 2, 'Stop haelt die 3D-Historie trotz Analyse-Reset');
        receiving = true; analysis.updatedAt = 15000; trace.strokes = []; view.paint(15000);
        assert.equal(profiles().length, 1, 'Neustart beginnt neue Historie');
        let resets = 0;
        analysis.reset = () => { analysis.generation++; resets++; };
        const read = analysis.read;
        analysis.read = () => assert.fail('Keine Audio-FFT waehrend ADS-B');
        view.setSilent(true);
        view.paint(15100);
        view.setSilent(true);
        assert.equal(resets, 1);
        assert.equal(history.colors.length, 0);
        assert.equal(profiles().length, 0);
        assert.equal(elements['audio-level-value'].textContent, '−∞ dBFS');
        analysis.read = read;
        view.setSilent(false);
        analysis.updatedAt = 15200;
        view.paint(15200);
        assert.equal(profiles().length, 1, 'Keine alte 3D-Zeile nach ADS-B');
        selector.value = '2d'; selector.fire('change');
        view.paint(15300);
        assert.ok(history.colors.length);
        view.setSilent(true);
        assert.equal(history.colors.length, 0);
        assert.equal(trace.fills.length, 0);
        view.setSilent(false);
        const color = elements['audio-waterfall-gradient'];
        color.fire('pointerdown', { clientY: 70 }); color.fire('pointermove', { clientY: 50 });
        const contrast = elements['audio-contrast'].value;
        color.fire('lostpointercapture', { clientY: 50 });
        assert.equal(elements['audio-contrast'].value, contrast);
        color.fire('mouseup', { clientY: 50 }); assert.equal(elements['audio-contrast'].value, contrast);
        color.fire('pointermove', { clientY: 80 }); assert.equal(elements['audio-contrast'].value, contrast);
        color.fire('pointerdown', { clientY: 70 }); color.fire('pointermove', { clientY: 60 });
        color.fire('keydown', { key: 'Escape' }); assert.equal(elements['audio-contrast'].value, contrast);
    });

    test('Audio-Regenbogen zeigt kurze Spitzen wie der Wasserfall in 2D und in der 3D-Historie', t => {
        const elements = audioElements(t), spectrum = elements['audio-spectrum'], trace = spectrum.context;
        const history = elements['audio-waterfall'].context, contrast = elements['audio-contrast'];
        const values = new Float32Array(512).fill(-90);
        const analysis = { size: 1024, sampleRate: 48000, generation: 1, updatedAt: 0,
            read: () => ({ active: true, rmsDb: -70, peakDb: -45, spectrum: values }) };
        elements['audio-spectrum-palette'].value = elements['audio-waterfall-palette'].value = 'classic';
        globalThis.window.devicePixelRatio = 2;
        const view = initAudioView(analysis, 'bar', () => {}, { audioMin: -90, audioMax: 0 });
        const draw = now => {
            trace.strokes = [];
            view.paint(now);
            return trace.strokes.filter(line => line.color?.stops);
        };
        contrast.value = '200';
        draw(1000);
        values[32] = -45;
        const [curve] = draw(1100);
        assert.equal(curve.width, 2);
        assert.equal(curve.color.stops.length, spectrum.width);
        assert.equal(curve.color.stops[0].color, 'rgb(72,108,218)');
        assert.equal(trace.fills.at(-1).alpha, .34);
        const red = waterfallPalette[255];
        const redPixels = stops => stops.flatMap((color, x) => color === red ? [x] : []);
        const peak = redPixels(curve.color.stops.map(stop => stop.color));
        assert.ok(peak.length > 0);
        assert.deepEqual(peak, redPixels(history.colors.slice(-spectrum.width)));
        assert.ok(curve.path[peak[0]][1] > spectrum.height * .8, 'Kurvenhoehe bleibt geglaettet');
        contrast.value = '100';
        assert.ok(draw(1110)[0].color.stops.every(stop => stop.color !== red));

        const selector = elements['audio-spectrum-view'];
        selector.value = '3d'; selector.fire('change');
        analysis.updatedAt = 1200;
        draw(1200);
        values.fill(-90);
        analysis.updatedAt = 1300;
        draw(1300);
        contrast.value = '200';
        const rows = draw(1310);
        assert.equal(rows.length, 2);
        const oldPeak = redPixels(rows[0].color.stops.map(stop => stop.color));
        assert.ok(oldPeak.length > 0, 'Fruehere Spitze erhaelt neuen Kontrast');
        assert.ok(Math.abs(oldPeak[0] - peak[0] / 2) <= 1, '3D und Wasserfall zeigen die gleiche Tonfrequenz');
        assert.ok(rows[1].color.stops.every(stop => stop.color !== red), 'Aktueller Momentanpegel ist wieder niedrig');
        assert.equal(rows[0].width, 2);
        contrast.value = '50';
        assert.ok(draw(1320).every(line => line.color.stops.every(stop => stop.color !== red)));
    });
});
