import test from 'node:test';
import assert from 'node:assert/strict';
import { SpectrumHistory3D, spectrum3DPlane, spectrum3DHeight } from '../src/spectrum-3d.js';
import { spectrum3DStroke } from '../src/spectrum-style.js';
import { waterfallScheme } from '../src/waterfall-colors.js';
import { normalizePreferences } from '../src/preferences.js';

test('3D-Ringpuffer begrenzt Speicher und Zeitaufloesung und kopiert statt Live-Daten festzuhalten', () => {
    const history = new SpectrumHistory3D(), values = new Float32Array(16384).fill(-80);
    history.sync('frequency/rate/size'); history.push(values, 0); values[0] = -20;
    assert.equal(history.row(0)[0], -80);
    for (let time = 1; time < 50; time++) history.push(values, time);
    assert.equal(history.length, 1);
    history.push(values, 50); assert.equal(history.length, 2, '3D nimmt bis zu 20 neue Profile je Sekunde an');
    for (let time = 100; time <= 20000; time += 100) { values[0] = -time; history.push(values, time); }
    assert.equal(history.length, 48); assert.equal(history.rows.length, 48);
    assert.equal(history.row(0)[0], -20000); assert.equal(history.row(47)[0], -15300);
    assert.equal(history.rows.reduce((sum, row) => sum + row.byteLength, 0), 3 * 1024 * 1024);
    const buffers = new Set(history.rows); history.push(values, 20100);
    assert.ok(history.rows.every(row => buffers.has(row)), 'Vorhandene Puffer werden wiederverwendet');
    history.sync('frequency/rate/size'); assert.equal(history.length, 48);
    history.sync('other/rate/size'); assert.equal(history.length, 0);
    history.push(values, 30000); history.push(values, 10); assert.equal(history.length, 1);
});

test('Perspektive haelt Frequenzachse und Pegelhoehe vorne fest und rueckt Historie nach hinten', () => {
    const front = spectrum3DPlane(1000, 400, 0), back = spectrum3DPlane(1000, 400, 1);
    assert.equal(front.left, 0); assert.equal(front.width, 1000); assert.equal(front.bottom, 400);
    assert.equal(front.height, 400 * spectrum3DHeight);
    assert.ok(back.width < front.width); assert.ok(back.bottom < front.bottom);
    assert.ok(back.bottom - back.height >= 0);
    assert.equal(back.left + back.width / 2, 500);
});

test('Fluchtpunkt verschiebt nur die Tiefe; Ursprung, vordere Frequenzpositionen und Pegelhoehe bleiben fest', () => {
    for (const width of [240, 1200]) for (const height of [100, 400]) {
        const front = spectrum3DPlane(width, height, 0), center = spectrum3DPlane(width, height, 1);
        for (const perspective of [-45, -25, 0, 25, 45]) {
            assert.deepEqual(spectrum3DPlane(width, height, 0, perspective), front);
            const back = spectrum3DPlane(width, height, 1, perspective);
            assert.equal(back.width, center.width); assert.equal(back.height, center.height); assert.equal(back.bottom, center.bottom);
            assert.ok(Math.abs(back.left - center.left - width * .18 * Math.tan(perspective * Math.PI / 180)) < 1e-8);
            for (const frequency of [.25, .75]) {
                const start = frequency * width, end = back.left + frequency * back.width;
                const intersection = start + (end - start) / .18;
                assert.ok(Math.abs(intersection - width * (.5 + Math.tan(perspective * Math.PI / 180))) < 1e-8, 'Frequenzlinien laufen zum gewaehlten Fluchtpunkt');
            }
        }
        assert.deepEqual(spectrum3DPlane(width, height, 1, NaN), center);
        assert.deepEqual(spectrum3DPlane(width, height, 1, 200), spectrum3DPlane(width, height, 1, 45));
    }
});

test('Fluchtpunkte werden fuer Signal und Audio getrennt gespeichert und sicher begrenzt', () => {
    const controls = normalizePreferences({ controls: { 'spectrum-angle': -33, 'audio-spectrum-angle': 42 } }).controls;
    assert.equal(controls['spectrum-angle'], -33); assert.equal(controls['audio-spectrum-angle'], 42);
    const roundtrip = normalizePreferences(JSON.parse(JSON.stringify({ controls }))).controls;
    assert.equal(roundtrip['spectrum-angle'], -33); assert.equal(roundtrip['audio-spectrum-angle'], 42);
    for (const id of ['spectrum-angle', 'audio-spectrum-angle']) {
        assert.equal(normalizePreferences({}).controls[id], 0);
        assert.equal(normalizePreferences({ controls: { [id]: 'oops' } }).controls[id], 0);
        assert.equal(normalizePreferences({ controls: { [id]: -200 } }).controls[id], -45);
        assert.equal(normalizePreferences({ controls: { [id]: 200 } }).controls[id], 45);
    }
});

test('Bisherige prozentuale Fluchtpunkte werden einmalig in Grad umgerechnet', () => {
    const migrated = normalizePreferences({ controls: { 'spectrum-perspective': -73, 'audio-spectrum-perspective': 42 } }).controls;
    assert.equal(migrated['spectrum-angle'], -36); assert.equal(migrated['audio-spectrum-angle'], 23);
    assert.equal(migrated['spectrum-perspective'], undefined);
    const explicit = normalizePreferences({ controls: { 'spectrum-perspective': 100, 'spectrum-angle': -20 } });
    assert.equal(explicit.controls['spectrum-angle'], -20);
    assert.deepEqual(normalizePreferences({ controls: migrated }).controls, migrated);
});

test('3D zeichnet endliche Koordinaten und behaelt einzelne starke FFT-Bins beim Verdichten', () => {
    const history = new SpectrumHistory3D(), values = new Float32Array(16384).fill(-100);
    values[8193] = 0; history.push(values, 0);
    const lines = [], fills = [], gradients = [], stack = [];
    let path, dy = 0;
    const ctx = { fillRect() {}, fill() { if (typeof this.fillStyle === 'object') fills.push(path.slice(0, -2)); }, closePath() {},
        save() { stack.push(dy); }, restore() { dy = stack.pop(); }, translate(_x, y) { dy += y; },
        beginPath() { path = []; }, moveTo(x, y) { path.push([x, y + dy]); }, lineTo(x, y) { path.push([x, y + dy]); },
        stroke() { lines.push(path.slice()); }, createLinearGradient(_x, y, _x2, y2) {
            const gradient = { bottom: y + dy, top: y2 + dy, stops: [], addColorStop(at, color) { this.stops.push([at, color]); } };
            gradients.push(gradient); return gradient;
        }
    };
    for (const zoom of [1, 16]) {
        history.paint(ctx, { width: 1000, height: 400, bounds: { min: -100, max: 0 }, colorBounds: { min: -90, max: -10 }, palette: 'classic', zoom, tuned: -1 });
        const trace = fills.at(-1), peak = trace.reduce((best, point) => point[1] < best[1] ? point : best);
        assert.ok(trace.flat().every(Number.isFinite)); assert.ok(trace.length <= 513);
        assert.ok(Math.abs(peak[0] - 500) < 3); assert.equal(peak[1], 400 * (1 - spectrum3DHeight));
        assert.equal(gradients.at(-1).bottom, 400); assert.equal(gradients.at(-1).stops.length, 32);
        const fill = gradients.at(-1);
        assert.equal(fill.stops.at(-1)[1], waterfallScheme('classic').palette[255], 'Signalspitzen bleiben voll gesaettigt');
    }
    history.paint(ctx, { width: 1000, height: 400, bounds: { min: -100, max: 0 }, palette: 'classic', tuned: -1,
        binAt: position => 1 * (16384 ** position) });
    const audioPeak = fills.at(-1).reduce((best, point) => point[1] < best[1] ? point : best);
    assert.ok(Math.abs(audioPeak[0] - Math.log(8193) / Math.log(16384) * 1000) < 3, 'Audio folgt logarithmischer Frequenzachse');
    assert.equal(normalizePreferences({ controls: { 'audio-spectrum-view': '3d' } }).controls['audio-spectrum-view'], '3d');
    assert.equal(normalizePreferences({ controls: { 'audio-spectrum-view': 'oops' } }).controls['audio-spectrum-view'], '2d');
    for (const value of [undefined, 'invalid', '2D', null]) assert.equal(normalizePreferences({ controls: { 'spectrum-view': value } }).controls['spectrum-view'], '2d');
    assert.equal(normalizePreferences({ controls: { 'spectrum-view': '3d' } }).controls['spectrum-view'], '3d');
});


test('3D-Regenbogen zeigt blaues Rauschen und unverfaelschte Signalspitzen', () => {
    const ctx = { createLinearGradient: () => ({ stops: [], addColorStop(at, color) { this.stops.push({ at, color }); } }) };
    const bounds = { min: 0, max: 1 }, original = structuredClone(waterfallScheme('classic'));
    const surface = spectrum3DStroke(ctx, 200, 'classic', bounds).stops;
    const contour = spectrum3DStroke(ctx, 200, 'classic', bounds, bounds, 100, true).stops;
    for (let i = 0; i < surface.length; i++) {
        const { at, color } = surface[i], rgb = color.match(/\d+/g).map(Number);
        if (at < .18) { assert.equal(rgb[0], 0); assert.ok(rgb[2] >= 90 && rgb[2] < 180); }
        if (at < .18) assert.ok(contour[i].color.match(/\d+/g).map(Number)[0] > rgb[0], 'Helle Konturen heben sich vom blauen Rauschen ab');
        if (at >= .72) { assert.equal(color, original.palette[Math.round(at * 255)]); assert.equal(contour[i].color, color); }
    }
    assert.deepEqual(waterfallScheme('classic'), original);
});

test('3D behaelt Messfarbe und geglaettete Hoehe bei Zoom, Kontrastwechsel und Ringumlauf getrennt', () => {
    const history = new SpectrumHistory3D(2), red = waterfallScheme('classic').palette[255];
    const contours = [];
    const ctx = { beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, stroke() {
        if (this.strokeStyle?.stops) contours.push(this.strokeStyle.stops);
    }, fillRect() {}, fill() {}, save() {}, restore() {}, translate() {},
    createLinearGradient: () => ({ stops: [], addColorStop(at, css) { this.stops.push(css); } }) };
    const smooth = new Float32Array(8).fill(-90), display = smooth.slice();
    smooth[4] = -85; display[4] = -70;
    history.push(smooth, 0, 800, 1000, display);
    display.fill(-90);
    history.push(smooth, 50, 800, 1000, display);
    const paint = (zoom, centerHz, max) => {
        contours.length = 0;
        history.paint(ctx, { width: 8, height: 100, palette: 'classic', zoom, rate: 800, centerHz,
            bounds: { min: -100, max: -50 }, colorBounds: { min: -93, max } });
    };
    paint(1, 1000, -71.5);
    assert.equal(contours[0].indexOf(red), 4);
    assert.equal(history.paintedProfiles[1][4], -85);
    assert.ok(!contours[1].includes(red));
    paint(2, 1100, -71.5);
    assert.equal(contours[0].indexOf(red), 2);
    assert.equal(history.paintedProfiles[1][2], -85);
    paint(2, 1100, -7);
    assert.ok(contours.every(row => !row.includes(red)));
    display[6] = -70;
    history.push(smooth, 100, 800, 1000, display);
    paint(1, 1000, -71.5);
    assert.ok(!contours[0].includes(red));
    assert.equal(contours[1].indexOf(red), 6);
    assert.equal(history.paintedProfiles[0][6], -90);
});

test('3D-Raster zeichnet keine aeusseren Frequenzlinien', () => {
    const lines = []; let path;
    const ctx = { fillRect() {}, beginPath() { path = []; }, moveTo(x, y) { path.push([x, y]); }, lineTo(x, y) { path.push([x, y]); }, stroke() { lines.push(path); } };
    new SpectrumHistory3D().paint(ctx, { width: 100, height: 100, bounds: { min: -100, max: 0 }, palette: 'classic', tuned: -1,
        ticks: [{ position: 0 }, { position: .5 }, { position: 1 }] });
    const frequency = lines.filter(line => line[0][1] === 100 && line[1][1] < 100);
    assert.equal(frequency.length, 1); assert.equal(frequency[0][0][0], 50);
    assert.equal(lines.length, 7, 'Frequenz- und horizontales Tiefenraster bleiben erhalten');
});


test('Jede Abtastung zeichnet wieder ihre Kontur oberhalb der Grundlinie; Spitzenwerte bleiben optional', () => {
    let strokes = 0, fills = 0;
    const ctx = { fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, save() {}, restore() {}, translate() {},
        stroke() { strokes++; }, fill() { fills++; }, createLinearGradient: () => ({ addColorStop() {} }) };
    const history = new SpectrumHistory3D(), values = new Float32Array(64).fill(-60);
    const options = { width: 300, height: 100, bounds: { min: -100, max: 0 }, palette: 'classic', tuned: -1, ticks: [{ position: .5 }] };
    history.paint(ctx, options); const grid = strokes; assert.ok(grid > 0);
    for (let i = 0; i < 48; i++) history.push(values, i * 100);
    strokes = 0; history.paint(ctx, options);
    assert.equal(strokes, grid + 48, 'Jede Abtastung erhaelt ihre Signalkontur'); assert.equal(fills, 96);
    strokes = 0; history.paint(ctx, { ...options, peaks: values }); assert.equal(strokes, grid + 49, 'Bewusst aktivierte Spitzenwerte bleiben sichtbar');
    history.reset(); values.fill(-100);
    for (let i = 0; i < 48; i++) history.push(values, i * 100);
    strokes = 0; fills = 0; history.paint(ctx, { ...options, peaks: values });
    assert.equal(strokes, grid, 'Abtastungen auf der Grundlinie erzeugen keine zusaetzlichen Linien'); assert.equal(fills, 96);
});

test('Konturen unterbrechen nur die Grundlinie und erhalten Flanken, getrennte Signale und den oberen Grenzwert', () => {
    for (const bounds of [{ min: -100, max: 0 }, { min: -60, max: 40 }]) for (const ratio of [1, 2]) {
        const history = new SpectrumHistory3D();
        history.push(new Float32Array([NaN, bounds.min, bounds.min, bounds.max, bounds.min + 30,
            bounds.min, bounds.min - 20, bounds.min, bounds.min + 60, bounds.min, bounds.min, NaN]), 0);
        const contours = [], fills = [], stack = []; let path, point, dy = 0;
        const ctx = { fillRect() {}, closePath() {}, beginPath() { path = []; point = null; },
            moveTo(x, y) { point = [x, y + dy]; }, lineTo(x, y) { const next = [x, y + dy]; path.push([point, next]); point = next; },
            save() { stack.push(dy); }, restore() { dy = stack.pop(); }, translate(_x, y) { dy += y; },
            stroke() { if (typeof this.strokeStyle === 'object') contours.push(path); },
            fill() { if (typeof this.fillStyle === 'object') fills.push(path.slice()); },
            createLinearGradient: () => ({ addColorStop() {} }) };
        history.paint(ctx, { width: 12 * ratio, height: 100 * ratio, bounds, palette: 'classic', tuned: -1, ratio });
        assert.equal(contours.length, 1);
        assert.deepEqual(contours[0].map(([a, b]) => [a[0] / ratio, b[0] / ratio]), [[2, 3], [3, 4], [4, 5], [7, 8], [8, 9]],
            'Keine Verbindung ueber den flachen Zwischenraum und keine gekuerzten Flanken');
        assert.ok(contours[0].every(([a, b]) => a[1] < 100 * ratio || b[1] < 100 * ratio));
        assert.equal(Math.min(...contours[0].flat().map(point => point[1])), 100 * ratio * (1 - spectrum3DHeight),
            'Auch Signalspitzen bei 0 dBFS bleiben sichtbar');
        assert.ok(fills[0].some(([a, b]) => a[1] === 100 * ratio && b[1] === 100 * ratio), 'Die Flaeche bleibt geschlossen');
    }
});

test('Die vordere 3D-Pegelskala nutzt dieselbe volle Hoehe wie 2D; entfernte Spitzen bleiben im Bild', () => {
    for (const height of [80, 232, 600]) {
        const front = spectrum3DPlane(1000, height, 0);
        assert.equal(front.bottom, height); assert.equal(front.height, height);
        for (const level of [0, .25, .5, .75, 1]) assert.equal(front.bottom - front.height * level, height * (1 - level));
        for (const depth of [0, .25, .5, .75, 1]) {
            const plane = spectrum3DPlane(1000, height, depth);
            assert.ok(plane.bottom <= height); assert.ok(plane.bottom - plane.height >= 0);
        }
    }
});
