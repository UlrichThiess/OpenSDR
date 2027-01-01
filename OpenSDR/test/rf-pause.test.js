import { MIN_HZ, MAX_HZ } from '../src/frequency.js';
import { isFtMode } from '../src/ft8/modes.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { paintSpectrumGrid, paintSpectrumTrace } from '../src/spectrum-style.js';
import { ScopeLevels, WaterfallClock } from '../src/scope.js';
import { WaterfallTimeline } from '../src/waterfall-time.js';
import { SpectrumHistory3D } from '../src/spectrum-3d.js';
import { WaterfallRow } from '../src/waterfall-row.js';
import { RfWaterfall, peakAtPixel, WaterfallMotion } from '../src/rf-waterfall.js';
import { DialPan, dialQueue } from '../src/rc28-controls.js';
import { rfFrequencyBounds } from '../src/rf-frequency.js';

const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const paint = main.slice(main.indexOf('function paintCharts('), main.indexOf('\nfunction wireChart('));

function display() {
    let now = 1000, fftReads = 0, scrolls = 0, rows = 0, lines = [], values = [-70, -45, -90, -55];
    const ctx = { beginPath: () => { lines = []; }, moveTo: (x, y) => lines.push([x, y]), lineTo: (x, y) => lines.push([x, y]),
        closePath() {}, fill() {}, stroke() {}, fillRect() {}, save() {}, restore() {}, translate() {}, createLinearGradient: () => ({ addColorStop() {} }) };
    const wctx = { drawImage: (...args) => { if (args[6] > 0) { scrolls++; rows += args[6]; } }, fillRect() {},
        createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }), putImageData() {} };
    const elements = {
        spectrum: { width: 4, height: 100, getContext: () => ctx },
        'waterfall-image': { width: 4, height: 100, style: {}, getContext: () => wctx },
        'waterfall-time': { width: 4, height: 100 },
        averaging: { value: '0.3' }, 'peak-hold': { value: '10' }, 'waterfall-speed': { value: 'normal' },
        'waterfall-palette': { value: 'classic' }, 'spectrum-palette': { value: 'gray' }, 'spectrum-view': { value: '2d' }, 'spectrum-angle': { value: '0' }, 'sample-rate': { value: '2048000' }
    };
    const levels = new ScopeLevels(4), clock = new WaterfallClock(), timeline = new WaterfallTimeline();
    const spectrum = { sampleVersion: 0, sampleTime: 0, getSpectrum: out => { fftReads++; out.set(values); } };
    const state = { playing: true, zoom: 1, frequencyOffset: 0, contrast: 100, mode: 'WBFM' };
    state.hz = 99500000;
    state.rf = { reference: () => Number(elements['sample-rate'].value) };
    const spectrumHistory = new SpectrumHistory3D();
    const palette = new Array(256).fill([255, 255, 255]);
    const context = vm.createContext({ $, state, isKiwi: () => false, kiwi: null, spectrum, spec: new Float32Array(4), levels, smooth: levels.smooth,
        lastSpectrumVersion: 0, lastSpectrumTime: 0, performance: { now: () => now }, window: { devicePixelRatio: 1 },
        waterfallClock: clock, waterfallMotion: new WaterfallMotion({ style: {} }), waterfallRow: new WaterfallRow(() => ({ getContext: () => wctx })), waterfallTimeline: timeline, waterfallSamples: new RfWaterfall(), resizeCanvas() {}, paintWaterfallTimeline() {},
        setAxes() {}, paintGrid() {}, updateScopeAxes() {}, spectrumBounds: () => ({ min: -120, max: 0 }),
        ScopeLevels, peakAtPixel, paintSpectrumTrace, spectrumHistory,
        axisTicks: new Map(), plotBounds: () => rfFrequencyBounds(state.hz, Number(elements['sample-rate'].value), state.zoom, state.frequencyOffset), plotSpan: () => 2048000,
        waterfallScheme: () => ({ rgb: palette }) });
    function $(id) { return elements[id]; }
    vm.runInContext(paint, context);
    return { context, levels, clock, timeline, state, elements, spectrumHistory, history: context.waterfallSamples,
        frame(time, next, elapsed = 100) {
            now = time;
            if (next) { values = next; spectrum.sampleVersion++; spectrum.sampleTime += elapsed; }
            context.paintCharts(1700000000000 + time);
        }, stats: () => ({ fftReads, scrolls, rows, lines: structuredClone(lines) }) };
}

test('HF-Automatik folgt dem verschobenen Ausschnitt und bewahrt die ganze Wasserfallzeile', () => {
    const ui = display();
    ui.state.zoom = 2; ui.state.frequencyOffset = .25;
    ui.frame(1000, [-Infinity, -80, -130, -10]);
    ui.frame(1100, [-Infinity, -80, -130, -10]);
    assert.equal(ui.levels.floor, -80);
    assert.equal(ui.levels.range, 43);
    assert.deepEqual([...ui.history.lines[0].values], [-130, -10, -120, -80]);
    assert.equal(ui.history.lines[0].floor, -83);
    ui.frame(1200, [-Infinity, -Infinity, -130, -10]);
    assert.equal(ui.levels.floor, -80, 'Kein sichtbarer Messwert, Skala halten');
    ui.levels.reset();
    ui.state.frequencyOffset = -.25;
    ui.frame(1300, [-Infinity, -80, -130, -10]);
    assert.equal(ui.levels.floor, -130);
    assert.equal(ui.levels.range, 130);
});

test('Zwischenbilder bewegen nur die Anzeige, mit unveraenderter Messung und passender Cursorzeit', () => {
    const ui = display(), motion = ui.context.waterfallMotion;
    ui.frame(1000, [-70, -45, -90, -55]);
    ui.frame(1100, [-65, -40, -85, -50]);
    motion.frame(1100, ui.clock.speed, true);
    motion.frame(1200, ui.clock.speed, true);
    ui.frame(1200, [-50, -30, -80, -40]);
    const before = ui.stats(), timeline = JSON.stringify(ui.timeline);
    assert.equal(before.rows, 4);
    assert.equal(motion.offset, 2);
    for (let frame = 1; frame <= 6; frame++) {
        motion.frame(1200 + frame * 1000 / 60, ui.clock.speed, true);
        assert.ok(Math.abs(motion.offset - (2 - frame / 3)) < 1e-8);
        const y = motion.sampleY(.02, 88, ui.history.height);
        const sample = ui.history.read(0, y);
        assert.equal(sample.utc, 1700000000000 + (frame <= 5 ? 1100 : 1200));
    }
    assert.deepEqual(ui.stats(), before);
    assert.equal(JSON.stringify(ui.timeline), timeline);
    assert.equal(ui.history.lines.length, 2);
    assert.match(motion.layer.style.height, /100%/);
    motion.frame(1500, ui.clock.speed, true);
    assert.equal(motion.offset, 0);
    assert.equal(motion.layer.style.transform, '');
});

test('Vorschub bleibt fuer alle Geschwindigkeiten, Pixeldichten und Bildschirmraten messzeitgetreu', () => {
    for (const [speed, rate] of [['slow', 8], ['normal', 20], ['fast', 40]]) {
        for (const ratio of [1, 1.5, 2]) for (const fps of [60, 120]) {
            const motion = new WaterfallMotion({ style: {} }), clock = new WaterfallClock();
            let rows = 0, last = 0;
            for (let frame = 0; frame <= fps * 5; frame++) {
                const time = frame * 1000 / fps;
                if (frame % (fps / 10) === 0) {
                    const added = clock.rows(time, speed, ratio);
                    rows += added;
                    motion.push(added, ratio);
                }
                motion.frame(time, clock.speed, true);
                const y = rows / ratio - motion.offset;
                assert.ok(y >= last - 1e-8 && y - last <= rate / fps + 1e-8);
                last = y;
            }
            motion.frame(5500, clock.speed, true);
            assert.equal(motion.offset, 0);
            assert.ok(Math.abs(rows / ratio - 5 * rate) <= 1 / ratio);
            motion.push(2, ratio);
            motion.frame(5510, clock.speed, false);
            assert.equal(motion.offset, 0);
            assert.equal(motion.layer.style.transform, '');
        }
    }
});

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

test('3D-Historie waechst nur mit neuen Empfangsdaten und bleibt bei Pause, Stopp und Resize stehen', () => {
    const ui = display(); ui.elements['spectrum-view'].value = '3d';
    ui.frame(1000);
    assert.equal(ui.spectrumHistory.length, 0);
    ui.frame(1100, [-70, -45, -90, -55]); ui.frame(1200, [-65, -40, -85, -50]);
    assert.equal(ui.spectrumHistory.length, 2);
    const before = ui.spectrumHistory.rows.map(row => row?.slice()), scrolls = ui.stats().scrolls;
    for (let time = 1300; time <= 10000; time += 100) ui.frame(time);
    ui.state.playing = false; ui.elements.spectrum.width = 8; ui.elements.spectrum.height = 200; ui.frame(10100);
    assert.deepEqual(ui.spectrumHistory.rows, before); assert.equal(ui.stats().scrolls, scrolls);
    ui.state.playing = true; ui.frame(10200, [-50, -30, -80, -40]);
    assert.equal(ui.spectrumHistory.length, 3); assert.equal(ui.stats().scrolls, scrolls + 1);
    ui.state.hz += 100000; ui.frame(10300, [-60, -35, -90, -40]);
    assert.equal(ui.spectrumHistory.length, 4, 'Ueberlappende Messungen behalten ihren Frequenzbezug');
});

test('RC-28 bei 0,200 MHz verschiebt die Kurve auch vor dem ersten neuen USB-Block', () => {
    const ui = display();
    ui.state.hz = 200000;
    ui.elements['sample-rate'].value = '4000'; // Vier FFT-Bins mit je 1 kHz.
    ui.elements['peak-hold'].value = 'Infinity';
    const initial = [-30, -90, -90, -70];
    ui.frame(1000, initial);
    const before = ui.stats().lines;
    let flush;
    const dial = dialQueue({
        read: () => ({ hz: ui.state.hz, step: 1000, source: 'usb' }),
        schedule: callback => { flush = callback; },
        tune(hz) {
            const previous = ui.state.hz;
            ui.state.hz = hz;
            ui.context.shiftHistory(hz - previous);
        }
    });
    dial.turn(16, 16); flush();
    ui.frame(1030);
    assert.equal(ui.state.hz, 201000);
    assert.equal(ui.levels.initialized, true);
    assert.equal(ui.stats().fftReads, 1);
    assert.deepEqual(ui.stats().lines, before.slice(1).map(([x,y]) => [x - 1,y]));
    ui.context.spectrum.frequency = () => 200000;
    ui.frame(1100, initial);
    assert.equal(ui.history.read(1, 0).db, -30);
    assert.equal(ui.history.read(3, 0).db, null);
    ui.context.spectrum.frequency = () => 201000;
    ui.frame(1200, [-90, -80, -70, -60]);
    assert.deepEqual([...ui.levels.peaks], [-70, -30, -90, -80]);
    assert.ok(ui.levels.smooth[1] < -30 && ui.levels.smooth[1] > -60);
    assert.equal(ui.levels.smooth[3], -80);
    assert.equal(ui.history.read(1, 0).db, -60);
    dial.turn(-16, 16); flush();
    ui.frame(1230);
    assert.equal(ui.state.hz, 200000);
    assert.deepEqual(ui.stats().lines.map(([x]) => x), [1, 2, 3]);
    let clears = 0;
    ui.context.clearCharts = () => clears++;
    ui.context.shiftHistory(3999); assert.equal(clears, 0);
    ui.context.shiftHistory(-4000); assert.equal(clears, 1);
});

test('RC-28 animiert nur die Ansicht, steuert den Tuner direkt an und kehrt ohne Nachlauf um', async () => {
    const state = { hz:7040000, mode:'USB' }, calls = [];
    const idle = () => {};
    let now = 0;
    const source = main.slice(main.indexOf('async function tune('), main.indexOf('function changeMode('));
    const tracked = [];
    const tune = vm.runInNewContext(source + 'tune', {
        MIN_HZ, activeMaxHz:()=>MAX_HZ, isFtMode, followStationBand:() => tracked.push(state.hz),
        state, DialPan, dialSave:null, setTimeout:idle, clearTimeout:idle, performance:{now:()=>now}, plotSpan:()=>96000, isKiwi:()=>false, receiverSource:()=>'usb',
        $:()=>({}), formatMHz:String, renderDigits:idle, renderPresets:{refreshActive:idle}, cancelDabSearch:idle,
        dabView:null, dvb:null, dab:{reset:idle}, rds:{reset:idle}, clearRds:idle, audioPlayer:{reset:idle},
        shiftHistory:idle, scheduleStations:idle, setAxes:idle, persistPreferences:idle, updateReceiverControls:idle,
        tuner:{set:hz=>calls.push(hz)}
    });
    await tune(7060000,{byDial:true});
    assert.equal(state.hz,7060000);
    assert.equal(state.mode,'USB');
    assert.deepEqual(calls,[7060000]);
    const pan = state.pan;
    pan.advance(10); assert.equal(pan.hz,7044000);
    pan.advance(25); assert.equal(pan.hz,7050000);
    now = 30;
    await tune(7040000,{byDial:true});
    assert.equal(state.pan.hz,7050000);
    state.pan.advance(40); assert.equal(state.pan.hz,7048000);
    state.pan.advance(80); assert.equal(state.pan.hz,7040000);
    assert.equal(state.pan.done,false);
    state.pan.advance(181); assert.equal(state.pan.done,true);
    assert.deepEqual(calls,[7060000,7040000]);
    await tune(7045000,{byDial:true});
    await tune(7100000);
    assert.equal(state.pan,null);
    await tune(7300000,{byDial:true});
    assert.deepEqual(tracked,[7060000,7040000,7045000,7100000,7300000]);
    assert.equal(state.pan,null);
});

test('Horizontales Verschieben kopiert den Bestand und berechnet nur den neuen Rand ohne Drift', () => {
    const w = 12, h = 4, palette = Array.from({length:256},(_,i) => [i,i,i]);
    const pixels = new Uint32Array(w*h), columns = [];
    const ctx = {
        canvas:{},
        createImageData: (width,height) => ({ width, height, data:new Uint8ClampedArray(width*height*4) }),
        putImageData(image,left,y,sx,sy,width,height) {
            columns.push(width);
            const bytes = new Uint32Array(image.data.buffer);
            for (let j=0;j<height;j++) pixels.set(bytes.subarray(j*image.width,j*image.width+width),j*w+left);
        },
        drawImage(canvas,from,y,width,height,to) {
            assert.equal(canvas,ctx.canvas);
            for (let j=0;j<height;j++) pixels.copyWithin(j*w+to,j*w+from,j*w+from+width);
        }
    };
    const history = new RfWaterfall(), at = x => ({ min:100+x, max:112+x });
    history.viewport(ctx,w,h,at(0),palette);
    for (let i=0;i<2;i++) history.push(2,Float32Array.from({length:20},(_,j)=>j+50*i),1000+i,106+i,20,0,255);
    history.project(ctx,0,w);
    const original = pixels.slice();
    const check = (offset,cols) => {
        columns.length = 0;
        history.viewport(ctx,w,h,at(offset),palette,true);
        assert.deepEqual(columns, cols ? [cols] : []);
        assert.ok(Math.abs(history.rasterMin - history.min) <= .5);
        const snapshot = pixels.slice();
        history.project(ctx,0,w);
        assert.deepEqual(snapshot,pixels);
    };
    check(.2,0); check(.4,0); check(.6,1); check(2.7,2); check(5.8,3);
    check(1,5); check(-3,4); check(-.3,3);
    assert.deepEqual(pixels,original);
    history.viewport(ctx,w,h,at(-.3),palette,false);
    assert.equal(history.rasterMin,99.7);
    assert.equal(columns.at(-1),w);
    history.viewport(ctx,w,h,{min:99.7,max:105.7},palette,true);
    assert.equal(columns.at(-1),w);
    assert.equal(history.lines.length,2);
});

test('Kleine Schritte sammeln sich ohne Rundungsdrift oder umlaufende Spitzenwerte', () => {
    const levels = new ScopeLevels(1024), reference = new ScopeLevels(1024);
    const fft = new Float32Array(1024).fill(-100);
    const sample = hz => {
        levels.align(hz, 1024000);
        levels.update(fft, .1, .3, false, 10);
        reference.update(fft, .1, .3, false, 10);
    };
    fft[0] = -20; fft[512] = -10;
    sample(200000); fft.fill(-100);
    for (let i = 1; i <= 10; i++) sample(200000 + 100 * i);
    assert.equal(levels.peaks[511], reference.peaks[512]);
    assert.ok(Math.abs(levels.peakRemaining[511] - 9) < .001);
    assert.equal(levels.peaks[1023], -100);
    assert.ok(levels.smooth[511] > -100);
    for (let i = 9; i >= 0; i--) sample(200000 + 100 * i);
    assert.equal(levels.peaks[512], reference.peaks[512]);
    assert.equal(levels.peaks[0], -100);
});

test('3D verschiebt bestehende Profile mit der Achse und erhaelt die Originalmessung', () => {
    const ui = display();
    ui.state.hz = 200000;
    ui.elements['sample-rate'].value = '4000';
    ui.elements['spectrum-view'].value = '3d';
    ui.frame(1000, [-30, -90, -90, -70]);
    const original = ui.spectrumHistory.row(0);
    ui.state.hz += 1000; ui.context.shiftHistory(1000); ui.frame(1050);
    assert.deepEqual([...ui.spectrumHistory.paintedProfiles[0]].slice(0,4), [-70,-30,-90,-Infinity]);
    ui.frame(1100, [-90, -80, -70, -60]);
    assert.equal(ui.spectrumHistory.row(1), original);
    assert.equal(ui.spectrumHistory.paintedProfiles[1][1], -30);
    ui.state.hz -= 1000; ui.context.shiftHistory(-1000); ui.frame(1150);
    assert.deepEqual([...ui.spectrumHistory.paintedProfiles[1]].slice(0,4), [...original]);
    assert.equal(ui.spectrumHistory.paintedProfiles[0][0], -Infinity);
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


test('2D-Raster laesst aeussere Frequenzlinien aus und behaelt Abstimmungsmarkierung', () => {
    const grid = main.slice(main.indexOf('function paintGrid('), main.indexOf('function paintCharts('));
    const lines = []; let path;
    const ctx = { fillRect() {}, beginPath() { path = []; }, moveTo(x, y) { path.push([x, y]); }, lineTo(x, y) { path.push([x, y]); }, stroke() { lines.push(path); } };
    const context = vm.createContext({ paintSpectrumGrid, axisTicks: new Map([['spectrum', [{ position: 0 }, { position: .25 }, { position: 1 }]]]), state: { hz: 50 }, plotBounds: () => ({ min: 0 }), plotSpan: () => 100 });
    vm.runInContext(grid, context); context.paintGrid(ctx, 100, 100);
    assert.deepEqual(lines.filter(line => line[0][0] === line[1][0]).map(line => line[0][0]), [25, 50]);
});

test('2D und Wasserfall zeigen auch nach Stopp die beim Zoom ausgeblendeten Messwerte wieder', () => {
    const ui = display();
    ui.state.zoom = 2; ui.state.frequencyOffset = -.25;
    ui.frame(1000, [-70, -45, -90, -55]);
    ui.frame(1100, [-70, -45, -90, -55]);
    const seen = ui.stats();
    assert.deepEqual(ui.history.read(0, 0), { db: -90, utc: 1700000001100 });
    ui.state.playing = false;
    ui.state.frequencyOffset = .25; ui.frame(1200);
    assert.deepEqual(ui.history.read(0, 0), { db: -70, utc: 1700000001100 });
    assert.notDeepEqual(ui.stats().lines, seen.lines);
    ui.state.zoom = 1; ui.state.frequencyOffset = 0; ui.frame(1300);
    const full = ui.stats();
    assert.deepEqual([0,1,2,3].map(x => ui.history.read(x, 0).db), [-90,-55,-70,-45]);
    for (let i = 0; i < 10; i++) {
        ui.state.zoom = 32; ui.frame(1500 + i * 20);
        ui.state.zoom = 1; ui.frame(1510 + i * 20);
    }
    assert.deepEqual(ui.stats(), full);
    assert.equal(full.fftReads, seen.fftReads);
    assert.equal(full.scrolls, seen.scrolls);
    assert.deepEqual(ui.history.read(3, 0), { db: -45, utc: 1700000001100 });
});

test('HF-Historie behaelt FFT, Farben und Zeit bei Zoom, neuer Mitte, anderer Breite und FFT-Groesse', () => {
    const history = new RfWaterfall(), palette = Array.from({ length: 256 }, (_, i) => [i, i, i]);
    let data;
    const ctx = { createImageData: (width,height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
        putImageData(image) { data = image.data; } };
    const source = Float32Array.of(-98, -20, -86, -84, -56, -45, -60, -10);
    history.viewport(ctx, 4, 6, { min: 99, max: 101 }, palette);
    history.push(2, source, 1000, 100, 8, -100, 255);
    source.fill(0);
    history.push(1, Float32Array.of(-64,-60,-56,-50), 2000, 101, 8, -100, 255);
    history.viewport(ctx, 8, 12, { min: 96, max: 104 }, palette);
    assert.equal(history.read(0, 0).db, null, 'Kein erfundener Pegel ausserhalb der tatsaechlich empfangenen Zeile');
    assert.equal(history.read(1, 0).db, -64);
    assert.deepEqual(history.read(7, 5), { db: -10, utc: 1000 });
    assert.deepEqual(Array.from({ length: 8 }, (_, i) => data[(16+i)*4]), [2,80,14,16,44,55,40,90]);
    history.viewport(ctx, 4, 12, { min: 96, max: 104 }, palette);
    assert.deepEqual([0,1,2,3].map(x => history.read(x, 2).db), [-20,-84,-45,-10]);
    assert.deepEqual([0,1,2,3].map(x => data[(8+x)*4]), [80,16,55,90]);
    history.viewport(ctx, 4, 12, { min: 110, max: 118 }, palette);
    assert.equal(history.read(0, 2).db, null);
    history.viewport(ctx, 4, 12, { min: 96, max: 104 }, palette);
    assert.equal(history.read(0, 2).db, -20);
    const arrays = new Set();
    for (let i = 0; i < 100; i++) {
        history.push(1, source, i, 100, 8, -100, 255);
        arrays.add(history.lines[0].values);
    }
    assert.equal(history.lines.length, 12);
    assert.ok(arrays.size <= 12);
    history.reset();
    assert.deepEqual(history.read(0, 0), { db: null, utc: null });
});

test('Schmale Traeger gehen weder im 2D-Spektrum noch im Wasserfall zwischen Pixeln verloren', () => {
    const values = new Float32Array(16384).fill(-100);
    values[15] = -20; values[16383] = -10;
    assert.equal(peakAtPixel(values, 0, 0, 16), -20);
    assert.equal(peakAtPixel(values, 1, 0, 16), -100);
    assert.equal(peakAtPixel(values, 1023, 0, 16), -10);
});

test('Abtastrate wechselt bei laufendem Empfang ohne Loeschen der HF-Historie', () => {
    const ui = display();
    ui.elements['spectrum-view'].value = '3d';
    ui.frame(1000, [-70, -45, -90, -55]);
    ui.frame(1100, [-70, -45, -90, -55]);
    const old = ui.history.read(0, 0), first = ui.spectrumHistory.row(0);
    ui.elements['sample-rate'].value = '4096000';
    ui.frame(1150);
    assert.equal(ui.history.read(0, 0).db, null);
    assert.equal(ui.history.read(1, 0).utc, old.utc);
    assert.equal(ui.spectrumHistory.length, 2);
    assert.equal(ui.spectrumHistory.paintedProfiles[0][0], -Infinity);
    ui.frame(1200, [-80, -60, -55, -65]);
    assert.equal(ui.spectrumHistory.row(1), first);
    assert.equal(ui.history.read(0, 0).db, -55);
    ui.elements['sample-rate'].value = '2048000';
    ui.frame(1250);
    assert.deepEqual(ui.history.read(0, 2), old);
    assert.equal(ui.spectrumHistory.length, 3);
    const handler = readFileSync(new URL('../src/rf-controls.js', import.meta.url), 'utf8');
    assert.match(handler, /radio.setSampleRate/);
    assert.doesNotMatch(handler, /clearCharts|clearWaterfall/);
});

test('Aufbau der Zoom-FFT blendet weder die grobe FFT noch doppelte Messungen ein', () => {
    for (const mode of ['2d', '3d']) {
        const ui = display(), spectrum = ui.context.spectrum;
        ui.elements['spectrum-view'].value = mode;
        ui.elements['sample-rate'].value = '1600';
        spectrum.frameRate = 1600;
        ui.frame(1000, [-35, -94, -94, -94]);
        ui.frame(1100, [-35, -94, -94, -94]);
        ui.state.zoom = 4;
        ui.frame(1110);
        const before = ui.stats().lines, historyLength = ui.spectrumHistory.length;
        spectrum.zoom = { pending: true, frame: () => null };
        ui.frame(1150, [-110, -111, -115, -116], 50);
        assert.deepEqual(ui.stats().lines, before);
        assert.equal(ui.history.lines.length, 1);
        assert.equal(ui.spectrumHistory.length, historyLength);
        assert.equal(ui.context.spec[0], -110, 'Die Messung laeuft im Hintergrund weiter');
        spectrum.zoom = { pending: false, frame: () => ({
            center: ui.state.hz, rate: 400, values: new Float32Array([-90, -100, -100, -100])
        }) };
        ui.frame(1200, [-102, -100, -105, -110], 50);
        assert.equal(ui.context.levels.rate, 400);
        assert.ok(ui.context.smooth[2] > -60, 'Uebergang statt Neustart');
        assert.equal(ui.history.lines.length, 2);
        assert.equal(ui.history.read(2, 0).db, -90);
        assert.equal(ui.history.lines[1].values[2], -35);
    }
});

test('FFT-Wechsel in Empfangspause erhaelt das letzte Spektrum bis zur ersten neuen Messung', () => {
    const ui = display();
    ui.frame(1000, [-75, -47, -91, -55]);
    ui.frame(1100, [-75, -47, -91, -55]);
    const before = ui.stats();
    ui.state.playing = false;
    ui.elements['spectrum-resolution'] = { value: '8' };
    ui.context.changeSpectrumResolution();
    ui.frame(1150);
    assert.deepEqual(ui.stats(), before);
    ui.state.playing = true;
    ui.frame(1200, [-72,-85,-75,-98,-87,-78,-99,-56]);
    assert.equal(ui.context.smooth.length, 8);
    assert.equal(ui.history.lines[0].values.length, 8);
    assert.equal(ui.history.lines[1].values.length, 4);
});

test('Ein verspaeteter schmaler FFT-Block erzeugt keine roten Streifen am neuen Rand', () => {
    const waterfall = new RfWaterfall();
    waterfall.viewport({}, 4, 8, { min: 0, max: 4000 }, []);
    const indexAt = waterfall.push(1, new Float32Array([-70,-60]), 1000, 2000, 2000, -100, 50);
    assert.deepEqual([0,1,2,3].map(indexAt), [null,153,204,null]);
    const context = { createImageData: () => ({ data: new Uint8ClampedArray(16) }), putImageData() {} };
    const row = new WaterfallRow(() => ({ getContext: () => context }));
    row.paint({ drawImage() {} }, 4, 1, new Array(256).fill([255,0,0]), indexAt);
    assert.deepEqual([...row.image.data], [12,23,36,255,255,0,0,255,255,0,0,255,12,23,36,255]);
});
