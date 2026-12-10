import test from 'node:test';
import assert from 'node:assert/strict';
import * as original from './fixtures/audio-filter-2.2.6.11.js';
import * as adaptive from '../src/audio-filter.js';
import { fixedAudioFilterFavorites } from '../src/audio-filter-presets.js';

// Qualitaetsraster aus dem zuvor separat erprobten Filterbenchmark.
// Die Referenz bleibt eingefroren; der Vergleich nutzt den echten Produktionscode.
const config = (slope, frequency = 300, upper = 3200, attenuation = 96) => ({
    bypass: false, gain: attenuation < 0 ? -96 : 0,
    highpass: { slope, frequency, attenuation },
    lowpass: { slope, frequency: upper, attenuation }
});

// Rotate by exp(jw), so evaluating each quadratic needs only sin(w) and cos(w).
function transfer(sections, c, s) {
    let real = 1, imag = 0;
    for (const { coefficients: [b0, b1, b2, a1, a2] } of sections) {
        const nr = b1 + (b0 + b2) * c, ni = (b0 - b2) * s;
        const dr = a1 + (1 + a2) * c, di = (1 - a2) * s;
        const norm = dr * dr + di * di;
        const r = (nr * dr + ni * di) / norm, i = (ni * dr - nr * di) / norm;
        const nextReal = real * r - imag * i;
        imag = real * i + imag * r;
        real = nextReal;
    }
    return [real, imag];
}

function maxPole(sections) {
    let radius = 0;
    for (const { coefficients: [, , , a1, a2] } of sections) {
        const discriminant = a1 * a1 - 4 * a2;
        const local = discriminant < 0 ? Math.sqrt(a2) :
            (Math.abs(a1) + Math.sqrt(discriminant)) / 2;
        radius = Math.max(radius, local);
    }
    return radius;
}

function check() {
    const metrics = { cases: 0, points: 0, pole: 0, db: 0, phase: 0, endpoint: 0, peakError: 0 };
    function compare(value, rate, edgeFrequencies, expectedCount, grid = 280) {
        const a = original.audioFilterSections(value, rate);
        const b = adaptive.audioFilterSections(value, rate);
        if (expectedCount !== undefined) assert(a.length === expectedCount, 'Abweichende Referenz-Stufenzahl');
        metrics.pole = Math.max(metrics.pole, maxPole(b));
        assert(metrics.pole < 1, 'Instabiler Pol');
        const frequencies = [0, rate / 2];
        for (const edge of edgeFrequencies) {
            const corner = Math.tan(Math.PI * Math.min(edge, rate * .49) / rate);
            for (let i = 0; i <= grid; i++) {
                frequencies.push(rate / Math.PI * Math.atan(corner * Math.exp(12 * i / grid - 6)));
            }
            // Enges Raster fuer Resonanzen nahe der Flanke.
            for (let i = -64; i <= 64; i++) {
                frequencies.push(rate / Math.PI * Math.atan(corner * Math.exp(i / 512)));
            }
        }
        for (const f of frequencies) {
            const w = 2 * Math.PI * f / rate;
            const c = Math.cos(w), s = Math.sin(w);
            const [ar, ai] = transfer(a, c, s), [br, bi] = transfer(b, c, s);
            const db = Math.abs(20 * Math.log10(Math.hypot(br, bi) / Math.hypot(ar, ai)));
            const phase = Math.abs(Math.atan2(bi * ar - br * ai, br * ar + bi * ai));
            assert(Number.isFinite(db) && Number.isFinite(phase), 'Ungueltige Transferfunktion');
            if (db > metrics.db) {
                metrics.db = db;
                metrics.worst = { rate, frequency: f, highpass: value.highpass, lowpass: value.lowpass };
            }
            metrics.phase = Math.max(metrics.phase, phase);
            if (f === 0 || f === rate / 2) metrics.endpoint = Math.max(metrics.endpoint, db);
        }
        metrics.cases++;
        metrics.points += frequencies.length;
    }

    // Jede benachbarte Butterworth-Ordnung, beide Flankentypen sowie mehrere
    // Bruchteile und Absenkungen. Analoge Frequenzen werden bilinear abgebildet.
    for (const type of ['highpass', 'lowpass']) {
        for (let order = 0; order < 64; order++) {
            for (const fraction of [0.000833333333, .02, .10, .25, .50, .75, .90, .98, .999166666667]) {
                for (const attenuation of [24, 60, 96, 114, -114]) {
                    const value = config(0, 300, 3200, attenuation);
                    value[type] = { slope: 12 * (order + fraction), attenuation, frequency: 3000 };
                    compare(value, 48000, [3000], undefined, 140);
                }
            }
        }
    }
    const slopes = [96, 96.01, 384, 767.5, 768, 'vertical'];
    const expected = [16, 272, 64, 2032, 128, 128];
    slopes.forEach((slope, i) => compare(config(slope), 48000, [300, 3200], expected[i]));
    for (const rate of [44100, 48000, 96000]) {
        for (const [low, high] of [[20, 21], [20, 20000], [300, 301], [1000, 1001], [19999, 20000]]) {
            for (const slope of [6, 96.01, 390, 762, 767.5, 768]) {
                for (const attenuation of [96, 114, -114]) {
                    compare(config(slope, low, high, attenuation), rate, [low, high]);
                }
            }
        }
    }

    // Stereoimpuls und Filterwechsel mit gefuellter Historie auf Float32-Ausgang.
    for (const rate of [44100, 48000, 96000]) {
        const first = config(767.5, 20, 20000);
        const processors = [original, adaptive].map(m => new m.AudioFilterProcessor(rate, first));
        const count = 512, l = new Float32Array(count), r = new Float32Array(count);
        for (let block = 0; block < 64; block++) {
            l[0] = block === 0 ? 1 : 0;
            r[11] = block === 1 ? -.5 : 0;
            if (block === 32) processors.forEach(p => p.set(config(762, 25, 18000)));
            const [a, b] = processors.map(p => p.process(l, r));
            for (let channel = 0; channel < 2; channel++) {
                for (let i = 0; i < count; i++) {
                    const error = Math.abs(a[channel][i] - b[channel][i]);
                    assert(Number.isFinite(error), 'Ungueltiges Sample');
                    metrics.peakError = Math.max(metrics.peakError, error);
                }
            }
        }
    }
    assert(metrics.db <= .10 && metrics.phase <= .02 && metrics.endpoint <= .001 &&
        metrics.peakError <= .005, 'Qualitaetsgrenze verletzt: ' + JSON.stringify(metrics));
    return metrics;
}


test('Adaptive HP/TP erfuellen das vollstaendige Betrags-, Phasen-, Pol- und Impulsraster', t => {
    const metrics = check();
    t.diagnostic(JSON.stringify(metrics));
});
test('Standardflanken, 12er-Schritte, senkrechte Flanken und alle festen Favoriten bleiben exakt gleich', () => {
    const slopes = [0, .1, 6, 17.5, 95.9, ...Array.from({ length: 64 }, (_, n) => 12 * (n + 1)), 'vertical'];
    for (const rate of [44100, 48000, 96000]) {
        for (const slope of slopes) for (const attenuation of [24, 96, 114, -114]) {
            assert.deepEqual(adaptive.audioFilterSections(config(slope, 300, 3200, attenuation), rate),
                original.audioFilterSections(config(slope, 300, 3200, attenuation), rate));
        }
        for (const { filter } of fixedAudioFilterFavorites()) {
            assert.deepEqual(adaptive.audioFilterSections(filter, rate), original.audioFilterSections(filter, rate));
        }
    }
});
test('Gebrochene hohe HP/TP-Flanken sparen Stufen ohne gespeicherte Werte zu runden', () => {
    for (const [slope, oldCount, newCount] of [[96, 16, 16], [96.01, 272, 54], [384, 64, 64],
        [390, 1040, 500], [762, 2032, 652], [767.5, 2032, 402], [768, 128, 128], ['vertical', 128, 128]]) {
        const value = config(slope);
        assert.equal(original.audioFilterSections(value).length, oldCount);
        assert.equal(adaptive.audioFilterSections(value).length, newCount);
        assert.equal(adaptive.normalizeAudioFilter(value).highpass.slope, slope);
    }
});
test('Reglerwechsel an Ordnungs- und Teilstufengrenzen erhalten Stereo und begrenzen Sampleabweichungen', () => {
    const methods = [original, adaptive], processors = methods.map(m => new m.AudioFilterProcessor(48000, config(97)));
    const left = Float32Array.from({ length: 512 }, (_, i) => .2 * Math.sin(i * 2 * Math.PI * 1300 / 48000));
    const right = Float32Array.from({ length: 512 }, (_, i) => .15 * Math.sin(i * 2 * Math.PI * 700 / 48000));
    let peakError = 0;
    for (const slope of [97, 96.99, 98, 96, 384, 385, 390, 762, 767, 767.5, 768, 'vertical', 0]) {
        processors.forEach(p => p.set(config(slope)));
        for (let block = 0; block < 32; block++) {
            const [a, b] = processors.map(p => p.process(left, right));
            for (let ch = 0; ch < 2; ch++) for (let i = 0; i < 512; i++) {
                assert.ok(Number.isFinite(b[ch][i]) && Math.abs(b[ch][i]) < 1);
                peakError = Math.max(peakError, Math.abs(a[ch][i] - b[ch][i]));
            }
            assert.notDeepEqual(b[0], b[1]);
        }
    }
    assert.ok(peakError < .005, String(peakError));
});

