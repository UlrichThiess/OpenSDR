import test from 'node:test';
import assert from 'node:assert/strict';
import { FFT } from '@jtarrio/signals/dsp/fft.js';
import { AudioAnalysis } from '../src/audio-analysis.js';

// Referenz der bisherigen Anzeige: pro Kanal eine eigene FFT, Leistungen mitteln.
function reference(analysis) {
    const { size, position, window, scale } = analysis, fft = FFT.ofLength(size);
    const power = new Float64Array(size / 2), input = new Float32Array(size);
    for (const channel of [analysis.left, analysis.right]) {
        const mean = channel.reduce((sum, value) => sum + value, 0) / size;
        for (let i = 0; i < size; i++) input[i] = (channel[(position + i) % size] - mean) * window[i];
        const [real, imag] = fft.transform(input);
        for (let i = 0; i < power.length; i++) power[i] += (real[i] ** 2 + imag[i] ** 2) * scale / 2;
    }
    return power;
}

test('Gemeinsame Stereo-FFT stimmt mit zwei Einzel-FFTs bei allen Aufloesungen ueberein', () => {
    for (const size of [256, 512, 1024, 2048, 4096, 8192, 16384]) {
        const analysis = new AudioAnalysis(48000, size);
        const left = Float32Array.from({ length: size + 117 }, (_, i) => .2 + .4 * Math.sin(i * 1.17) + .03 * Math.cos(i * .037));
        const right = Float32Array.from(left, (value, i) => -.1 - value * .3 + .2 * Math.cos(i * .71));
        for (const channels of [[left, left], [left, right], [left, Float32Array.from(left, x => -x)], [left, new Float32Array(left.length)]]) {
            analysis.reset(); analysis.push(...channels, 100);
            const expected = reference(analysis), maximum = Math.max(...expected), original = channels.map(x => x.slice());
            const actual = analysis.read(100).spectrum;
            for (let i = 0; i < actual.length; i++) {
                const power = 10 ** (actual[i] / 10);
                assert.ok(Math.abs(power - Math.max(1e-12, expected[i])) < maximum * 2e-7 + expected[i] * 2e-5, `${size}, Bin ${i}`);
            }
            assert.deepEqual(channels, original);
        }
    }
});

test('Schwacher Stereokanal, DC, FFT-Wechsel und Lesecache bleiben erhalten', () => {
    const analysis = new AudioAnalysis(48000, 2048);
    for (const size of [2048, 8192, 1024]) {
        analysis.setSize(size); analysis.reset();
        const left = Float32Array.from({ length: size }, (_, i) => .3 + .8 * Math.sin(2 * Math.PI * 24 * i / size));
        const right = Float32Array.from({ length: size }, (_, i) => -.2 + .0001 * Math.cos(2 * Math.PI * 176 * i / size));
        analysis.push(left, right, 100);
        let transforms = 0; const transform = analysis.fft.transform.bind(analysis.fft);
        analysis.fft.transform = (...args) => { transforms++; return transform(...args); };
        const reading = analysis.read(100);
        assert.ok(Math.abs(reading.spectrum[24] - (20 * Math.log10(.8) - 3.0103)) < .01);
        assert.ok(Math.abs(reading.spectrum[176] - (-80 - 3.0103)) < .03);
        assert.equal(transforms, 1);
        assert.strictEqual(analysis.read(101).spectrum, reading.spectrum); assert.equal(transforms, 1);
        assert.equal(analysis.read(1000).active, false);
    }
});
