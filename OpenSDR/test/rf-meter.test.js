import test from 'node:test';
import assert from 'node:assert/strict';
import { Spectrum } from '@jtarrio/signals/demod/spectrum.js';
import { channelLevel, RfLevel, initRfMeter } from '../src/rf-meter.js';
import { normalizePreferences } from '../src/preferences.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

const rate = 2048000, size = 4096;
function spectrumOf(tones, sampleRate = rate, length = size) {
    const I = new Float32Array(length), Q = new Float32Array(length);
    for (let n = 0; n < length; n++) for (const [frequency, amplitude] of tones) {
        const phase = 2 * Math.PI * frequency * n / sampleRate;
        I[n] += amplitude * Math.cos(phase); Q[n] += amplitude * Math.sin(phase);
    }
    const analyzer = new Spectrum(length), values = new Float32Array(length);
    const block = { I, Q, frequency: 99500000 };
    analyzer.receiveSamples(block); analyzer.getSpectrum(values);
    return { block, values };
}
const close = (actual, expected, tolerance = .02) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);

test('HF-Meter summiert echte FFT-Leistungen; Fenster und FFT-Laenge aendern den Pegel nicht', () => {
    for (const sampleRate of [1024000, 2048000, 2400000]) for (const length of [2048, 4096, 8192]) {
        const { values } = spectrumOf([[0, .2]], sampleRate, length);
        close(channelLevel(values, sampleRate, 150000, 'WBFM'), 20 * Math.log10(.2));
    }
    const { values } = spectrumOf([[-5000, .2], [5000, .1]]);
    close(channelLevel(values, rate, 150000, 'WBFM'), 10 * Math.log10(.2 ** 2 + .1 ** 2));
    assert.equal(channelLevel(new Float32Array(size).fill(-Infinity), rate, 150000, 'WBFM'), -Infinity);
});

test('Nur der abgestimmte Kanal zaehlt, auch bei starkem Nachbarsender und USB/LSB', () => {
    const { values } = spectrumOf([[0, .01], [250000, .8]]);
    close(channelLevel(values, rate, 150000, 'WBFM'), -40);
    close(channelLevel(values, rate, 6000, 'AM'), -40);
    const sidebands = spectrumOf([[1500, .1], [-1500, .02], [100000, .8]]).values;
    close(channelLevel(sidebands, rate, 6000, 'USB'), -20);
    close(channelLevel(sidebands, rate, 6000, 'LSB'), 20 * Math.log10(.02));
    const dab = spectrumOf([[-500000, .1], [500000, .2], [900000, .8]]).values;
    close(channelLevel(dab, rate, 1536000, 'DAB'), 10 * Math.log10(.1 ** 2 + .2 ** 2));
});

test('Start, Stop, alte Frequenzen und ausgebliebene IQ-Bloecke zeigen keinen alten Pegel', () => {
    const { block, values } = spectrumOf([[0, .2]]), level = new RfLevel();
    const config = { receiving: true, frequency: block.frequency, rate, bandwidth: 150000, mode: 'WBFM' };
    assert.equal(level.read(values, config, 0).active, false);
    level.receiveSamples({ ...block, I: block.I.subarray(0, 100), Q: block.Q.subarray(0, 100) }, 100);
    assert.equal(level.read(values, config, 100).active, false);
    level.receiveSamples(block, 200);
    const reading=level.read(values, config, 210);
    close(reading.rmsDb, 20 * Math.log10(.2));
    for (const bandwidth of [120000,150000,165327,200000]) {
        const adjusted=level.read(values,{...config,bandwidth},212);
        assert.equal(adjusted.streamId,reading.streamId);
        close(adjusted.rmsDb,reading.rmsDb);
    }
    assert.notEqual(level.read(values,{...config,mode:'AM'},213).streamId,reading.streamId);
    assert.equal(level.read(values, { ...config, receiving: false }, 210).active, false);
    assert.equal(level.read(values, { ...config, frequency: block.frequency + 100000 }, 210).active, false);
    assert.equal(level.read(values, config, 700).active, false);
    level.reset(); assert.equal(level.read(values, config, 210).active, false);
});

test('HF- und Audio-Meter speichern ihre Darstellungsart unabhaengig, auch in JSON', () => {
    assert.equal(normalizePreferences({}).controls['rf-meter-mode'], 'bar');
    assert.equal(normalizePreferences({ controls: { 'rf-meter-mode': 'invalid' } }).controls['rf-meter-mode'], 'bar');
    const backup = createBackup({ preferences: { controls: { 'rf-meter-mode': 'needle', 'audio-meter-mode': 'bar' } } });
    const restored = parseBackup(JSON.stringify(backup), createBackup({})).preferences.controls;
    assert.equal(restored['rf-meter-mode'], 'needle'); assert.equal(restored['audio-meter-mode'], 'bar');
});

test('HF-Anzeige zeichnet Balken und Zeiger, merkt Klicks und leert sich beim Stop', () => {
    const context = { labels: [], rectangles: [], arcs: 0, clearRect() { this.labels = []; this.rectangles = []; }, setTransform() {},
        fillRect(x,y,width) { this.rectangles.push({ color: this.fillStyle, x, width }); },
        createLinearGradient() { return { addColorStop() {} }; }, fillText(text) { this.labels.push(text); },
        beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() { this.arcs++; } };
    const element = () => ({ value: '', dataset: {}, listeners: {}, attributes: {}, clientWidth: 300, clientHeight: 86,
        classList: { toggle() {} }, getContext: () => context, setAttribute(name, value) { this.attributes[name] = value; },
        addEventListener(name, callback) { this.listeners[name] = callback; } });
    const elements = Object.fromEntries(['rf-meter', 'rf-meter-canvas', 'rf-meter-mode', 'rf-level-value'].map(id => [id, element()]));
    const previous = { document: globalThis.document, window: globalThis.window };
    globalThis.document = { getElementById: id => elements[id] }; globalThis.window = { devicePixelRatio: 2 };
    try {
        let writes = 0; const meter = initRfMeter('bar', () => writes++);
        meter.paint({ active: true, rmsDb: -40, peakDb: -40 }, 100);
        assert.match(elements['rf-level-value'].textContent, /-40,0 dBFS/);
        assert.deepEqual(context.labels, ['-120', '-100', '-80', '-60', '-40', '-20', '0']);
        assert.equal(elements['rf-meter-canvas'].width, 600);
        const marker = () => context.rectangles.find(rect => rect.color === '#fff')?.x;
        const position = db => 8 + 282 * (db + 120) / 120;
        meter.paint({ active: true, rmsDb: -20, peakDb: -20, generation: 1 }, 200);
        assert.equal(marker(), position(-20));
        meter.paint({ active: true, rmsDb: -60, peakDb: -60, generation: 1 }, 1199);
        assert.equal(marker(), position(-20));
        meter.paint({ active: true, rmsDb: -60, peakDb: -60, generation: 1 }, 1200);
        assert.equal(marker(), position(-60));
        meter.paint({ active: true, rmsDb: -80, peakDb: -80, generation: 2 }, 1210);
        assert.equal(marker(), position(-80));
        const bar = () => context.rectangles.find(rect => typeof rect.color === 'object')?.width;
        meter.paint({ active:true, rmsDb:-30, peakDb:-30, streamId:'AM', generation:'AM/9000' }, 1460);
        const before = bar();
        assert.ok(before > 180);
        meter.paint({ active:true, rmsDb:-40, peakDb:-40, streamId:'AM', generation:'AM/3600' }, 1470);
        assert.equal(marker(), position(-40));
        assert.ok(bar() > 0.95 * before);
        meter.paint({ active: false, rmsDb: -Infinity, generation: 2 }, 1480);
        assert.equal(marker(), undefined);
        elements['rf-meter'].listeners.click();
        assert.equal(elements['rf-meter-mode'].value, 'needle'); assert.equal(writes, 1); assert.equal(context.arcs, 3);
        meter.paint({ active: false, rmsDb: -Infinity }, 200);
        assert.equal(elements['rf-level-value'].textContent, '−∞ dBFS');
    } finally { Object.assign(globalThis, previous); }
});

