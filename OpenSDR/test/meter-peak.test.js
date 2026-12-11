import test from 'node:test';
import assert from 'node:assert/strict';
import { MeterPeakHold, paintLevelMeter, needleGeometry } from '../src/audio-meter.js';
import { RfLevel } from '../src/rf-meter.js';

test('Peak-Strich steht genau eine Sekunde ohne Abfall; hoehere Spitzen gelten sofort', () => {
    const peak = new MeterPeakHold();
    assert.equal(peak.update(-30, 0), -30);
    assert.equal(peak.update(-10, 100), -10);
    assert.equal(peak.update(-40, 1099), -10);
    assert.equal(peak.update(-40, 1100), -40);
    assert.equal(peak.update(-4, 1150), -4);
    assert.equal(peak.update(-20, 2149), -4);
    assert.equal(peak.update(-20, 2150), -20);
});

test('Erneute Spitze verlaengert die Haltezeit; Pause, Neustart und Zeitruecksprung setzen zurueck', () => {
    const peak = new MeterPeakHold();
    peak.update(-10, 0); peak.update(-10, 900);
    assert.equal(peak.update(-60, 1899), -10);
    assert.equal(peak.update(-Infinity, 1900), -Infinity);
    peak.update(-5, 2000);
    assert.equal(peak.update(-5, 2010, false), -Infinity);
    assert.equal(peak.update(-50, 2020), -50);
    peak.reset(); assert.equal(peak.update(-60, 2030), -60);
    peak.update(-5, 3000); assert.equal(peak.update(-40, 100), -40);
    assert.equal(peak.update(NaN, 1100), -Infinity);
});

test('Balken und Zeiger zeichnen den gehaltenen Peak getrennt vom aktuellen Pegel', () => {
    const ctx = { rectangles: [], lines: [],
        fillRect(x, y, width, height) { this.rectangles.push({ color: this.fillStyle, x, y, width, height }); },
        createLinearGradient: () => ({ addColorStop() {} }), fillText() {}, beginPath() { this.path = []; },
        moveTo(x, y) { this.path.push([x, y]); }, lineTo(x, y) { this.path.push([x, y]); }, arc() {},
        stroke() { this.lines.push({ color: this.strokeStyle, path: this.path }); }
    };
    for (const minimum of [-60, -120]) {
        ctx.rectangles = [];
        paintLevelMeter({ ctx, width: 300, height: 86 }, { mode: 'bar', displayed: -40, peakDb: -10, active: true, minimum });
        const marker = ctx.rectangles.find(rect => rect.color === '#fff');
        assert.equal(marker.x, 9 + 282 * (-10 - minimum) / -minimum - 1); assert.equal(marker.width, 2);
        ctx.lines = [];
        paintLevelMeter({ ctx, width: 300, height: 86 }, { mode: 'needle', displayed: -40, peakDb: -10, active: true, minimum });
        const line = ctx.lines.find(line => line.color === '#fff');
        const { cx, cy, radius, angle } = needleGeometry(300, 86, minimum);
        assert.deepEqual(line.path, [[cx + Math.cos(angle(-10)) * (radius - 9), cy + Math.sin(angle(-10)) * (radius - 9)],
            [cx + Math.cos(angle(-10)) * (radius + 9), cy + Math.sin(angle(-10)) * (radius + 9)]]);
        assert.ok(Math.abs(Math.hypot(line.path[1][0] - line.path[0][0], line.path[1][1] - line.path[0][1]) - 18) < 1e-10);
    }
    ctx.lines = [];
    paintLevelMeter({ ctx, width: 300, height: 86 }, { mode: 'needle', displayed: -40, peakDb: -10, active: false });
    assert.equal(ctx.lines.some(line => line.color === '#fff'), false);
});

test('Neuer Sender, Filter oder Empfangsstart bekommt eine eigene HF-Peak-Generation', () => {
    const level = new RfLevel(), spectrum = new Float32Array(16).fill(-40);
    const config = { receiving: true, frequency: 99500000, rate: 2048000, bandwidth: 150000, mode: 'WBFM' };
    const block = { frequency: config.frequency, I: new Float32Array(16), Q: new Float32Array(16) };
    level.receiveSamples(block, 0);
    const initial = level.read(spectrum, config, 1).generation;
    assert.equal(level.read(spectrum, config, 2).generation, initial);
    assert.notEqual(level.read(spectrum, { ...config, bandwidth: 6000 }, 2).generation, initial);
    assert.notEqual(level.read(spectrum, { ...config, mode: 'AM' }, 2).generation, initial);
    level.receiveSamples({ ...block, frequency: config.frequency + 100000 }, 3); level.receiveSamples(block, 4);
    assert.notEqual(level.read(spectrum, config, 5).generation, initial);
    const returned = level.read(spectrum, config, 5).generation;
    level.reset(); level.receiveSamples(block, 6);
    assert.notEqual(level.read(spectrum, config, 7).generation, returned);
});

test('Balken ist durchgehend, mit blauer Skala, rotem Ende und getrenntem aktuellem Zeiger', () => {
    const rectangles = [], lines = [], colors = [], labels = [];
    const ctx = { fillRect(x, y, w, h) { rectangles.push({ x, y, w, h, color: this.fillStyle }); },
        createLinearGradient: () => ({ addColorStop(at, color) { colors.push({ at, color }); } }),
        fillText(text) { labels.push(text); }, beginPath() {}, moveTo() {}, lineTo() {}, stroke() { lines.push(this.strokeStyle); } };
    paintLevelMeter({ ctx, width: 300, height: 190 }, { mode: 'bar', displayed: -30, peakDb: -10, active: true });
    assert.equal(rectangles.length, 3); // Hintergrund, durchgehender Pegel, Peak.
    assert.equal(rectangles[1].w, 141); assert.ok(lines.includes('#eef4ff'));
    assert.ok(colors.some(c => c.at === 1 && c.color === '#e44f66'));
    assert.deepEqual(labels, ['-60', '-50', '-40', '-30', '-20', '-10', '0']);
});
