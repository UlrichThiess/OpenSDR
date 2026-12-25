import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { DabReceiver, DabPcm, DabDemo, dabServiceChoice, dabChannels, nearestDabChannel } from '../src/dab.js';
import { normalizePreferences } from '../src/preferences.js';
import { normalizeFavorites } from '../src/favorites.js';
import { IqCorrection } from '../src/iq-correction.js';
import { FrequencyShifter } from '@jtarrio/signals/dsp/filters.js';
import { composeDabSource } from '../scripts/dab-source.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const source = read('third_party/offgrid-dab/decoder.js');
const codecs = JSON.parse(read('third_party/offgrid-dab/codecs.json'));
const fixtures = JSON.parse(read('third_party/offgrid-dab/demo.json'));

test('DAB-Kanaele, Betriebseinstellungen und Favoriten bleiben konsistent', () => {
    assert.equal(dabChannels.length, 41);
    assert.equal(nearestDabChannel(178350000).name, '5C');
    assert.equal(nearestDabChannel(239200000).name, '13F');
    assert.equal(dabChannels.find(row => row.name === '13D').hz, 235776000);
    const prefs = normalizePreferences({ hz: 178352000, mode: 'DAB', controls: { 'dab-service': '61649', 'sample-rate': '1024000', 'direct-sampling': 'q' } });
    assert.equal(prefs.mode, 'DAB'); assert.equal(prefs.controls['dab-service'], '61649');
    assert.equal(prefs.controls['sample-rate'], '2048000'); assert.equal(prefs.controls['direct-sampling'], 'off');
    assert.equal(normalizePreferences({ controls: { 'dab-service': '99999999' } }).controls['dab-service'], '');
    assert.deepEqual(normalizeFavorites([{ hz: 178352000, mode: 'DAB', name: '5C', service: 61649 }])[0], { hz: 178352000, mode: 'DAB', name: '5C', service: 61649 });
    assert.equal(normalizeFavorites([{ hz: 178352000, mode: 'DAB', name: '5C', service: -1 }])[0].service, undefined);
});

test('DAB-Audio: Abtastratenumsetzung ist unabhaengig von Blockgrenzen und behaelt Stereo', () => {
    for (const rate of [24000, 32000, 48000]) {
        const input = Float32Array.from({ length: 24000 }, (_, i) => (i % 2 ? -.4 : .7) * Math.sin(Math.floor(i / 2) * 2 * Math.PI * 440 / rate));
        const whole = new DabPcm().convert(input, rate), split = new DabPcm(), l = [], r = [];
        for (let i = 0; i < input.length; i += 194) { const result = split.convert(input.subarray(i, i + 194), rate); l.push(...result.left); r.push(...result.right); }
        assert.ok(Math.abs(l.length - whole.left.length) <= 1);
        for (let i = 0; i < Math.min(l.length, whole.left.length); i++) { assert.ok(Math.abs(l[i] - whole.left[i]) < 1e-5); assert.ok(Math.abs(r[i] - whole.right[i]) < 1e-5); }
        assert.ok(Math.abs(l.length / 48000 - input.length / 2 / rate) < 1e-4);
        assert.ok(l.every(Number.isFinite));
    }
});

test('Worker: alte Frequenz/Generation und Audio nach Stop werden verworfen; IQ bleibt unveraendert', () => {
    const updates = [], audio = [], workers = [];
    const rx = new DabReceiver({ sampleRate: 48000, play: (...args) => audio.push(args) }, data => updates.push(data), () => {
        const worker = { sent: [], postMessage(data) { this.sent.push(data); }, terminate() { this.terminated = true; } }; workers.push(worker); return worker;
    }, codecs);
    rx.reset(178352000); rx.setEnabled(true); rx.setRunning(true);
    const worker = workers[0]; worker.onmessage({ data: { ready: true } });
    const old = rx.generation, block = { frequency: 178352000, I: new Float32Array([.1,.2]), Q: new Float32Array([.2,.3]) };
    rx.receiveSamples(block); assert.notEqual(worker.sent.at(-1).re, block.I); assert.equal(block.I.length, 2);
    rx.reset(220352000); rx.receiveSamples(block); assert.equal(worker.sent.at(-1).reset, true);
    worker.onmessage({ data: { generation: old, pcm: new Float32Array([.2,.2]), rate: 48000 } }); assert.equal(audio.length, 0);
    rx.select(123); worker.onmessage({ data: { generation: rx.generation, pcm: new Float32Array([.2,.2]), rate: 48000 } }); assert.equal(audio.length, 1);
    rx.setRunning(false); worker.onmessage({ data: { generation: rx.generation, pcm: new Float32Array([.2,.2]), rate: 48000 } }); assert.equal(audio.length, 1); assert.ok(worker.terminated);
    rx.setRunning(true); assert.equal(workers.length, 2);
});

test('DAB-Programmwechsel meldet alte Kanalfehler nicht erneut und zaehlt neue DLS-Fehler', () => {
    const entries = [], log = { warn: (key, message, details) => entries.push({ key, details }), info() {}, error() {} };
    const worker = { postMessage() {}, terminate() {} };
    const rx = new DabReceiver({ sampleRate: 48000, play() {} }, () => {}, () => worker, codecs, () => null, log);
    rx.reset(178352000); rx.setEnabled(true); rx.setRunning(true); worker.onmessage({ data: { ready: true } });
    const reply = (lost, crc) => worker.onmessage({ data: { generation: rx.generation,
        quality: { locked: true, lost }, decoderDiagnostics: { dlsCrcErrors: crc }, tpeg: { errors: 2 } } });
    reply(1, 3); assert.equal(entries.length, 3);
    rx.select(123); reply(1, 0); assert.equal(entries.length, 3);
    reply(1, 1); assert.equal(entries.at(-1).key, 'dls-crc'); assert.equal(entries.at(-1).details.added, 1);
    reply(2, 1); assert.equal(entries.at(-1).key, 'dab-sync-losses'); assert.equal(entries.at(-1).details.added, 1);
    rx.close();
});

test('DAB-Diagnose ordnet Antworten zu und verwirft Messwerte nach Session-/Senderwechsel', () => {
    const records = [], samples = [], counts = [], diagnostic = { active: true, session: 1,
        record: (...v) => records.push(v), sample: (...v) => samples.push(v), count: (...v) => counts.push(v) };
    const worker = { sent: [], postMessage(data) { this.sent.push(data); }, terminate() {} };
    const rx = new DabReceiver({ sampleRate: 48000, play() {} }, () => {}, () => worker, codecs, () => diagnostic);
    rx.reset(178352000); rx.setEnabled(true); rx.setRunning(true); worker.onmessage({ data: { ready: true } });
    const block = { frequency: 178352000, I: new Float32Array(2), Q: new Float32Array(2) };
    const reply = () => worker.onmessage({ data: { generation: rx.generation, measurement: worker.sent.at(-1).measurement,
        quality: { lost: 0 }, workMs: 8, timings: { 'DLS Worker': .2, 'TPEG Kanaldecoder Worker': 1.5 },
        sel: { unitsBad: 0 }, pcm: Float32Array.of(.1, -.1), rate: 48000 } });
    rx.receiveSamples(block); reply();
    assert.deepEqual(records.find(([name]) => name === 'TPEG Kanaldecoder Worker'), ['TPEG Kanaldecoder Worker', 1.5]);
    assert.equal(rx.pending, 0); assert.equal(rx.measurements.size, 0);
    assert.ok(records.some(([name]) => name === 'DAB Audioaufbereitung Hauptthread'));
    assert.deepEqual(counts, [['DAB-Audioeinheiten fehlerhaft', 0]]);
    rx.receiveSamples(block); const count = records.length; diagnostic.session++; reply(); assert.equal(records.length, count);
    rx.receiveSamples(block); rx.reset(); assert.equal(rx.measurements.size, 0);
    diagnostic.active = false; rx.receiveSamples(block); assert.equal(worker.sent.at(-1).measurement, undefined);
    const previous = records.length; reply(); assert.equal(records.length, previous); rx.close();
});

test('DAB und DAB+: synthetisches OFDM-IQ durch FIC, MSC, Fehlerschutz und echte WASM-Audiodecoder', async () => {
    const messages = [], self = { postMessage: data => messages.push(data) };
    new Function('self', composeDabSource(source, ['dls.js', 'tpeg.js', 'dab-packets.js', 'digital-passband.js'].map(file => read(`src/${file}`)), read('src/dab-worker.js')))(self);
    await self.onmessage({ data: { init: codecs } });
    assert.ok(messages.some(data => data.ready));
    assert.ok(!messages.some(data => data.error), JSON.stringify(messages.filter(data => data.error)));
    const library = new Function(source.split('// ---- the worker.')[0] + '; return { dabDemoSignal, D: { DAB_Tu, DAB_Tg, DAB_Tn, DAB_K, DAB_FR, DAB_PRS, DAB_PERM, DAB_BIN, DAB_FFT, DAB_OUT, DAB_PCODES, DAB_PIX, DAB_IMAP, DAB_UEP, DAB_UEP_PROF, dabPrbs, dabCrc16 } };')();
    const bytes = key => Uint8Array.from(Buffer.from(fixtures[key], 'base64'));
    const generator = library.dabDemoSignal(library.D, bytes('dabdemoplus'), bytes('dabdemomp2'), bytes('dabdemospi'));
    for (const [sid, format, rate] of [[0xf0d1, 'DAB+', 32000], [0xf0d2, 'DAB', 48000]]) {
        messages.length = 0;
        await self.onmessage({ data: { reset: true, generation: sid } });
        await self.onmessage({ data: { select: sid, generation: sid } });
        let count = 0, power = 0, units = 0, fibs = 0;
        const shifted = new FrequencyShifter(2048000), correction = new IqCorrection(2048000, 64000);
        for (let frame = 0; frame < 45; frame++) {
            const iq = generator.frame(frame);
            // Hardwareversatz und internen DC-Anteil vor der echten Dekodierung simulieren.
            shifted.inPlace(iq.re, iq.im, -64000);
            for (let n = 0; n < iq.re.length; n++) { iq.re[n] += .17; iq.im[n] -= .12; }
            // Ungerade USB-Blockgrenzen, um Frame-/Blockausrichtung auszuschliessen.
            for (let offset = 0; offset < iq.re.length; offset += 65003) {
                const re = iq.re.subarray(offset, offset + 65003), im = iq.im.subarray(offset, offset + 65003);
                correction.process(re, im);
                const measurement = frame % 2 ? frame + 1 : undefined;
                await self.onmessage({ data: { re, im, bandwidthHz:format === 'DAB+' ? 1536000 : 1750000, generation: sid, measurement } });
                for (const data of messages.splice(0)) {
                    assert.ok(!data.error, data.error);
                    if (data.quality) {
                        fibs = data.quality.fibsOk;
                        assert.equal(data.blockDurationMs, re.length / 2048000 * 1000);
                        assert.ok(Number.isInteger(data.decoderDiagnostics.dlsCrcErrors));
                        assert.ok(Number.isInteger(data.tpeg.errors));
                        assert.equal(data.measurement, measurement);
                        if (measurement === undefined) assert.equal(data.timings, undefined);
                        else for (const label of ['DLS Worker', 'TPEG Kanaldecoder Worker', 'DAB OFDM + Kanaldecoder Worker', 'DAB Verarbeitung Worker'])
                            assert.ok(Number.isFinite(data.timings[label]) && data.timings[label] >= 0, label);
                    }
                    if (data.pcm?.length) {
                        assert.equal(data.rate, rate); assert.equal(data.sel.format, format); assert.equal(data.sel.sid, sid);
                        assert.equal(data.generation, sid); units += data.sel.units;
                        for (const value of data.pcm) { assert.ok(Number.isFinite(value)); power += value * value; count++; }
                    }
                }
            }
        }
        assert.ok(fibs >= 24, `${format}: FIC ${fibs}`);
        assert.ok(units >= 20, `${format}: audio units ${units}`);
        assert.ok(count >= 48000, `${format}: PCM ${count}`);
        const rms = Math.sqrt(power / count); assert.ok(rms > .001 && rms < .9, `${format}: RMS ${rms}`);
    }
});

test('Eingebettete Codec-Binaerdateien stimmen mit dem Herkunftsmanifest ueberein', () => {
    const manifest = JSON.parse(read('third_party/offgrid-dab/MANIFEST.json'));
    for (const [key, value] of Object.entries(codecs)) {
        const wasm = gunzipSync(Buffer.from(value, 'base64'));
        assert.equal(wasm.length, manifest[key].bytes);
        assert.equal(createHash('sha256').update(wasm).digest('hex'), manifest[key].sha256);
        assert.ok(WebAssembly.validate(wasm));
    }
});


test('Demo beantwortet parallele USB-Leseauftraege in Reihenfolge, auch waehrend der Initialisierung', async () => {
    globalThis.OpenSDRDab = { demo: fixtures };
    let position = 0;
    const demo = new DabDemo(() => ({
        postMessage(data) {
            setTimeout(() => this.onmessage({ data: data.demoInit ? { ready: true } : { I: new Float32Array(data.demoRead.length).fill(++position), Q: new Float32Array(data.demoRead.length), frequency: data.demoRead.frequency } }), 2);
        }, terminate() {}
    }));
    const results = await Promise.all([demo.read(32, 178352000), demo.read(64, 220352000)]);
    assert.deepEqual(results.map(r => [r.I.length, r.I[0], r.frequency]), [[32, 1, 178352000], [64, 2, 220352000]]);
    demo.close(); await assert.rejects(demo.read(16, 0), /stopped/);
    delete globalThis.OpenSDRDab;
});


test('Teilweise Programmlisten ueberschreiben gespeicherte DAB-Programme nicht', () => {
    const partial = [{ sid: 1, start: 0, format: 'DAB+' }];
    assert.equal(dabServiceChoice(partial, 2, false, 1000), null);
    assert.equal(dabServiceChoice([...partial, { sid: 2, start: 40, format: 'DAB' }], 2, true, 5000), null);
    assert.equal(dabServiceChoice(partial, null), 1);
    assert.equal(dabServiceChoice(partial, 2, false, 9000), 1);
    assert.equal(dabServiceChoice(partial, 2, true, 1000), 1);
});
