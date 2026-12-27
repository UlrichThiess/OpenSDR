import test from 'node:test';
import assert from 'node:assert/strict';
import { CorrectedSpectrum } from '../src/iq-correction.js';
import { RSP_RATES, RTL_RATES } from '../src/rsp-usb.js';
import { initRfControls } from '../src/rf-controls.js';
import { createRfZoom, resolutionForZoom } from '../src/plot-zoom.js';
import { normalizePreferences } from '../src/preferences.js';

const hz = 7040000;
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
