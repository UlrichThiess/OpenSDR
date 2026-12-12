import test from 'node:test';
import assert from 'node:assert/strict';
import { RdsDecoder } from '../src/rds.js';
import { radioFixture } from './rds-signal.js';

// Referenz der Mischstufe aus 2.2.6.37, mit frischen Nullpuffern je Aufruf.
function originalReceive(block) {
    if (!this.enabled) return;
    const [I, Q] = this.channel.resample(block.I, block.Q);
    this.inputSamples += block.I.length;
    const increment = 2 * Math.PI * 57000 / this.mixedRate;
    const mixedI = new Float32Array(I.length), mixedQ = new Float32Array(I.length);
    for (let n = 0; n < I.length; n++) {
        const i = I[n], q = Q[n];
        if (this.previousI !== null) {
            const re = i * this.previousI + q * this.previousQ, im = q * this.previousI - i * this.previousQ;
            const fm = Math.atan2(im, re);
            mixedI[n] = fm * Math.cos(this.mixerPhase); mixedQ[n] = fm * Math.sin(this.mixerPhase);
        }
        this.previousI = i; this.previousQ = q;
        this.mixerPhase += increment;
        if (this.mixerPhase > 2 * Math.PI) this.mixerPhase -= 2 * Math.PI;
    }
    const [baseI, baseQ] = this.baseband.resample(mixedI, mixedQ);
    for (let n = 0; n < baseI.length; n++) this.pushBaseband(baseI[n], baseQ[n]);
}

test('Wiederverwendete RDS-Puffer liefern identische Basisbandsamples und Meldungen, auch nach Reset und Ratenwechsel', () => {
    const messages = [], expected = [], actual = new RdsDecoder(value => messages.push(structuredClone(value)));
    const reference = new RdsDecoder(value => expected.push(structuredClone(value)));
    reference.receiveSamples = originalReceive;
    let decoded = 0, reused = 0;
    for (const rate of [2048000, 1024000, 2048000]) {
        actual.setSampleRate(rate); reference.setSampleRate(rate);
        for (const block of radioFixture(rate, rate === 1024000 ? .2 : 1.6)) {
            const buffer = actual.mixedI;
            actual.receiveSamples(block); reference.receiveSamples(block);
            if (buffer === actual.mixedI) reused++;
            assert.deepEqual(actual.samplesI, reference.samplesI);
            assert.deepEqual(actual.samplesQ, reference.samplesQ);
            assert.deepEqual(actual.diagnostics(), reference.diagnostics());
        }
        assert.deepEqual(messages, expected);
        decoded += messages.length; messages.length = expected.length = 0;
        actual.setEnabled(false); reference.setEnabled(false);
        actual.setEnabled(true); reference.setEnabled(true);
    }
    assert.ok(reused > 100); assert.ok(decoded > 10);
});

test('RDS-Mischer vergroessert nur bei Bedarf und reicht keine alten Pufferenden weiter', () => {
    const decoder = new RdsDecoder(() => {}), captured = [];
    decoder.channel = { resample: (I, Q) => [I, Q] };
    decoder.baseband = { resample: (I, Q) => { captured.push([I.slice(), Q.slice()]); return [[], []]; } };
    for (const length of [16, 5, 1, 0, 32, 7]) {
        decoder.receiveSamples({ I: new Float32Array(length).fill(.2), Q: new Float32Array(length).fill(.1) });
        assert.equal(captured.at(-1)[0].length, length);
    }
    assert.equal(decoder.mixedI.length, 32);
    assert.equal(captured[0][0][0], 0); assert.equal(captured[0][1][0], 0);
});
