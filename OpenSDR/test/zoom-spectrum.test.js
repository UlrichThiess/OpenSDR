import test from 'node:test';
import assert from 'node:assert/strict';
import { CorrectedSpectrum } from '../src/iq-correction.js';
import { ScopeLevels } from '../src/scope.js';
import { RfWaterfall } from '../src/rf-waterfall.js';
import { channelLevel } from '../src/rf-meter.js';
import { RSP_RATES, RTL_RATES } from '../src/rsp-usb.js';
import { initRfControls } from '../src/rf-controls.js';
import { createRfZoom, resolutionForZoom } from '../src/plot-zoom.js';
import { normalizePreferences } from '../src/preferences.js';

const hz = 7040000;

test('438,300 MHz: stabile Rauschfarbe beim Wechsel zwischen voller FFT und Zoom-FFT', () => {
    const frequency = 438300000, rate = 8000000, width = 1346;
    // Reproduzierbares IQ-Rauschen mit schmalem Empfangsfilter und einem Traeger.
    let seed = 191;
    function noise() {
        const values = Float32Array.from({ length: 131072 }, () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return .067 * (seed / 2147483648 - 1);
        });
        for (let pass = 0; pass < 2; pass++) {
            const input = values.slice();
            let sum = 0;
            for (let i = 0; i < values.length; i++) {
                sum += input[i] - (input[i - 10] || 0);
                values[i] = sum / 10;
            }
        }
        return values;
    }
    const I = noise(), Q = noise();
    for (let i = 0; i < I.length; i++) {
        I[i] += .003 * Math.cos(2 * Math.PI * i / 256);
        Q[i] += .003 * Math.sin(2 * Math.PI * i / 256);
    }
    const spectrum = new CorrectedSpectrum(16384);
    spectrum.setSampleRate(rate);
    const full = new Float32Array(spectrum.size);
    function measure(span) {
        const view = { min: frequency - span / 2, max: frequency + span / 2 };
        spectrum.view = () => ({ span, offset: 0 });
        spectrum.receiveSamples({ I, Q, frequency });
        spectrum.getSpectrum(full);
        const frame = spectrum.zoom.frame() ?? { values: full, rate, center: frequency };
        const n = frame.values.length;
        const levels = new ScopeLevels(n).forFrame(n, frame.center, frame.rate, rate);
        levels.update(frame.values, .1, .3, false, 0, view);
        const waterfall = new RfWaterfall();
        waterfall.viewport(null, width, 10, view, Array(256).fill([0, 0, 0]));
        const at = waterfall.push(1, levels.raw, 0, frame.center, frame.rate, levels.floor - 3, levels.range, levels.display);
        const colors = Uint8Array.from({ length: width }, (_, x) => at(x)).sort();
        const half = Math.round(span * n / frame.rate / 2);
        const median = values => values.slice(n / 2 - half, n / 2 + half).sort()[half];
        const carrier = n / 2 + rate / 256 * n / frame.rate;
        assert.equal(levels.smooth[carrier], levels.raw[carrier], 'Deutlicher Traeger bleibt unveraendert');
        return { color: colors[width / 2], floor: levels.floor, bin: frame.rate / frame.values.length,
            raw: median(levels.raw), display: median(levels.smooth), meter: channelLevel(full, rate, 12500, 'NFM') };
    }
    const wide = measure(348000), narrow = measure(325000);
    assert.equal(wide.bin, 4 * narrow.bin);
    assert.equal(wide.meter, narrow.meter);
    assert.ok(Math.abs(wide.raw - narrow.raw - 10 * Math.log10(4)) < 1, 'Rauschleistung folgt der FFT-Binbreite');
    assert.ok(Math.abs(wide.display - narrow.display) < .3, 'Rauschpegel auf 100 Hz bezogen');
    assert.ok(Math.abs(wide.floor - narrow.floor) < .3, 'Gleiche automatische Skala');
    assert.ok(Math.abs(wide.color - narrow.color) < 16, 'Kein Farbsprung durch unsichtbare Filterflanken');
    assert.deepEqual(measure(348000), wide);
});

test('FFT-Raster und Dezimation bestimmen nur die Rauschanzeige lokaler IQ-Empfaenger', () => {
    for (const bin of [4, 25, 100, 250, 1000, 9765.625]) {
        const n = 1024, frame = new Float32Array(n).fill(-100 + 10 * Math.log10(bin / 100));
        frame[0] = -30;
        const levels = new ScopeLevels(n).forFrame(n, hz, n * bin, 10000000);
        levels.update(frame, .05);
        assert.ok(Math.abs(levels.smooth[0] + 100) < .001);
        assert.equal(levels.smooth[n / 2], -30);
        assert.equal(levels.raw[0], frame[1]);
        for (let db = -130; db < -25; db++) assert.ok(levels.displayLevel(db) < levels.displayLevel(db + 1));
        const remote = new ScopeLevels(n).forFrame(n, hz, n * bin);
        remote.update(frame, .05);
        assert.deepEqual(remote.display, remote.raw);
    }
});

test('FFT-Wechsel uebernimmt Glaettung und Spitzen an der richtigen Frequenz samt Restzeit', () => {
    const data = new Float32Array(16).fill(-100);
    data[3] = -35;
    const original = new ScopeLevels(16).forFrame(16, hz, 1600, 1600);
    original.update(data, .1, .3, false, 10);
    data[3] = -100;
    original.update(data, .2, .3, false, 10);
    const fine = original.forFrame(32, hz + 100, 800, 1600);
    assert.equal(fine.smooth[24], original.smooth[11]);
    assert.equal(fine.peaks[24], original.peaks[11]);
    assert.equal(fine.peakRemaining[24], 9.8);
    assert.equal(fine.range, original.range);
    fine.update(new Float32Array(32).fill(-106.0206), .05, .3, false, 10);
    assert.ok(fine.smooth[24] < original.smooth[11] && fine.smooth[24] > -95);
    assert.ok(Math.abs(fine.peakRemaining[24] - 9.75) < 1e-6);
    const coarse = fine.forFrame(8, hz, 1600, 1600);
    assert.equal(coarse.peaks[6], fine.peaks[24]);
    assert.ok(Number.isNaN(coarse.smooth[0]));
    assert.equal(fine.forFrame(32, hz + 5000, 1600, 1600).initialized, false);
    assert.equal(fine.forFrame(8, hz, 1600, 3200).initialized, false);
});

test('Spektrum und Wasserfall erreichen bei jeder festen und automatischen Rate genau 1 kHz', () => {
    for (const [kind, rates] of [['rtl', RTL_RATES], ['sdrplay', RSP_RATES]]) {
        for (const rate of rates) for (const auto of [false, true]) {
            const controls = { source:'usb', 'usb-receiver':kind, 'rate-auto':auto, 'sample-rate':rate, 'hardware-bandwidth':'0' };
            const $ = id => ({ value: controls[id], checked: controls[id], addEventListener() {} });
            const state = { hz, mode:'CW', playing:true, zoom:1 };
            const rf = initRfControls({ $, state });
            const { spectrum, waterfall } = createRfZoom(state, () => {}, rf.maxFactor);
            spectrum.setZoom(20);
            const view = waterfall.bounds(hz, rf.reference());
            assert.deepEqual(view, { min:hz - 500, max:hz + 500 });
            controls.zoom = spectrum.getZoom();
            controls['spectrum-resolution'] = String(resolutionForZoom(state.zoom));
            const saved = normalizePreferences({ controls }).controls;
            assert.equal(saved.zoom, controls.zoom);
            assert.equal(saved['spectrum-resolution'], '32768');
        }
    }
});

function tones(rate, offset, frequencies) {
    const spectrum = new CorrectedSpectrum(32768);
    spectrum.setSampleRate(rate);
    spectrum.view = () => ({ span:1000, offset });
    const length = 31237, I = new Float32Array(length), Q = new Float32Array(length);
    const step = frequencies.map(f => 2 * Math.PI * (f + offset) / rate);
    for (let start = 0; start < rate * .26; start += length) {
        for (let i = 0; i < length; i++) {
            let x = 0, y = 0;
            for (const w of step) {
                x += Math.cos(w * (start + i)); y += Math.sin(w * (start + i));
            }
            I[i] = x / step.length; Q[i] = y / step.length;
        }
        spectrum.receiveSamples({ I, Q, frequency:hz });
    }
    return spectrum;
}

for (const value of RSP_RATES) test('Zwei CW-Traeger mit 20 Hz Abstand bei ' + value + ' S/s', () => {
    const rate = Number(value), offset = rate === 8000000 ? -315800 : 0;
    const spectrum = tones(rate, offset, [75, 95]);
    const frame = spectrum.zoom.frame();
    assert.equal(frame.center, hz + offset);
    const bin = frame.rate / frame.values.length;
    assert.ok(bin <= 5, 'FFT-Raster ' + bin);
    const db = freq => frame.values[Math.round(freq / bin)];
    for (const f of [75, 95]) {
        assert.ok(db(f) > -15, 'Träger ' + f + ' Hz, ' + db(f) + ' dB');
        assert.ok(db(f) - db(85) > 15, 'Beide Maxima sind getrennt');
    }
    assert.equal(spectrum.frameRate, rate);
    assert.equal(spectrum.frequency(), hz);
    spectrum.receiveSamples({ frequency:hz + 10, I:new Float32Array(4096), Q:new Float32Array(4096) });
    assert.equal(spectrum.zoom.frame(), null, 'Kein alter Traeger nach Abstimmung');
});

test('Eine ausserhalb des Ausschnitts liegende Station wird nicht als CW-Spiegel eingeblendet', () => {
    const frame = tones(8000000, 0, [8000000 / 61 + 90]).zoom.frame();
    const bin = frame.rate / frame.values.length;
    assert.ok(frame.values[Math.round(90 / bin)] < -90);
});
