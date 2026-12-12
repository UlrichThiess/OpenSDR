import test from 'node:test';
import assert from 'node:assert/strict';
import { DemodWBFMStage1 } from '@jtarrio/signals/demod/demod-wbfm.js';
import { ReceiverAudio } from '../src/receiver.js';
import { radioFixture } from './rds-signal.js';

test('UKW-FFT-Kanalfilter erhaelt den FM-Multiplex bis auf feste Verzoegerung und Rundung', () => {
    for (const rate of [1024000, 2048000, 4000000]) {
        const mode = { scheme: 'WBFM', stereo: true }, interRate = 336000;
        const direct = new DemodWBFMStage1(rate, interRate, mode);
        const fft = new DemodWBFMStage1(rate, interRate, mode, { useFftFilter: true });
        const a = [], b = [];
        for (const block of radioFixture(rate, .5)) {
            a.push(...direct.demodulate(block.I.slice(), block.Q.slice(), 0).left);
            b.push(...fft.demodulate(block.I.slice(), block.Q.slice(), 0).left);
        }
        assert.equal(a.length, b.length);
        // 512-Punkt-FFT mit 150 Samples Ueberlappung: 362 zusaetzliche Samples.
        let error = 0, power = 0, delta = 0;
        for (let i = 2000; i < a.length - 362; i++) {
            const d = a[i] - b[i + 362]; error = Math.max(error, Math.abs(d)); delta += d * d; power += a[i] * a[i];
        }
        assert.ok(error < .0001, rate + ': ' + error);
        assert.ok(delta / power < 1e-10, rate + ': ' + delta / power);
    }
});

function amplitude(samples, frequency) {
    const start = samples.length - 48000;
    let re = 0, im = 0;
    for (let i = start; i < samples.length; i++) {
        re += samples[i] * Math.cos(2 * Math.PI * frequency * i / 48000);
        im += samples[i] * Math.sin(2 * Math.PI * frequency * i / 48000);
    }
    return Math.hypot(re, im) / 24000;
}

test('UKW-Optimierung erhaelt Mono, Stereo, Pegel und beide Deemphasis-Einstellungen', () => {
    for (const stereo of [false, true]) for (const deemphasis of ['50', '75']) {
        const output = [[], [], [], []], controls = { deemphasis, 'cw-tone': 600 };
        const player = index => ({ sampleRate: 48000, play: (l, r) => { output[index].push(...l); output[index + 1].push(...r); } });
        const old = new ReceiverAudio(controls, player(0), { useFftFilter: false });
        const fast = new ReceiverAudio(controls, player(2));
        for (const receiver of [old, fast]) { receiver.setSampleRate(2048000); receiver.setMode({ scheme: 'WBFM', stereo }); }
        for (const block of radioFixture(2048000, 2.2)) {
            old.receiveSamples({ ...block, I: block.I.slice(), Q: block.Q.slice() });
            fast.receiveSamples({ ...block, I: block.I.slice(), Q: block.Q.slice() });
        }
        assert.equal(output[0].length, output[2].length); assert.equal(output[1].length, output[3].length);
        assert.equal(old.latestStereo, fast.latestStereo);
        for (let ch = 0; ch < 2; ch++) {
            assert.ok(output[ch + 2].every(Number.isFinite));
            for (const f of [1100, 2300]) {
                const a = amplitude(output[ch], f), b = amplitude(output[ch + 2], f);
                assert.ok(Math.abs(a - b) < Math.max(.0005, a * .01), stereo + '/' + deemphasis + '/' + f + ': ' + a + '/' + b);
            }
        }
    }
});
