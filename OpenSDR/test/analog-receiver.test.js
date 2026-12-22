import test from 'node:test';
import assert from 'node:assert/strict';
import { ReceiverAudio } from '../src/receiver.js';
import { AnalogReceiver, AnalogProcessingSource } from '../src/analog-receiver.js';
import { AnalogCore } from '../src/analog-core.js';
import { AudioFilterProcessor } from '../src/audio-filter.js';
import { MonitoredPlayer } from '../src/audio-analysis.js';
import { RdsDecoder } from '../src/rds.js';
import { radioFixture } from './rds-signal.js';

const controls = { deemphasis: '50', 'cw-tone': 600 };
const input = (frequency = 99500000) => ({ I: Float32Array.of(.3, .2, -.1), Q: Float32Array.of(.1, -.2, .4), frequency });
const answer = { left: Float32Array.of(.2, -.1), right: Float32Array.of(.1, -.2), messages: [{ ps: 'TEST', stationName: 'TEST' }], stationName: 'TEST' };
function fixture(options = {}) {
    const workers = [], output = [], news = [], measurements = [];
    const player = new MonitoredPlayer({ sampleRate: 48000, play: (l, r) => output.push([l, r]), setVolume() {}, getVolume: () => .5 });
    const receiver = new AnalogReceiver(controls, player, { ...options, makeWorker: () => {
        const worker = { sent: [], terminate() { this.closed = true; }, postMessage(message, transfer) {
            this.sent.push(structuredClone(message, { transfer }));
        }, reply(index = 0, result = answer) { this.onmessage({ data: { id: this.sent[index].id, result } }); } };
        workers.push(worker); return worker;
    } });
    receiver.rds.onData = data => news.push(data);
    return { receiver, player, workers, output, news, measurements };
}

test('IQ-Transfer laesst das Spektrum unberuehrt und gibt fertig gefiltertes Audio genau einmal aus', async () => {
    const f = fixture(), block = input(), expected = structuredClone(block);
    f.player.setFilter({ bypass: false, gain: -20 });
    const filtered = [];
    block.data = { rspGaps:3 };
    f.player.onFiltered = (pcm,rate,gaps) => filtered.push([pcm,rate,gaps,f.output.length]);
    const pending = f.receiver.process(block), worker = f.workers[0];
    assert.deepEqual(block, {...expected,data:{rspGaps:3}}); assert.deepEqual(worker.sent[0].block, expected);
    assert.equal(worker.sent[0].config.filter.gain, -20);
    assert.equal(f.output.length, 0); worker.reply(); await pending;
    assert.deepEqual(f.output, [[answer.left, answer.right]], 'Kein zweiter Filterdurchlauf auf dem Hauptthread');
    assert.deepEqual(filtered,[[answer.left,48000,3,1]]);
    assert.deepEqual(f.news, answer.messages); assert.equal(f.receiver.rds.stationName, 'TEST');
    assert.equal(f.receiver.pending.size, 0); f.receiver.close();
});

test('Senderwechsel, Audiostopp und beendeter Worker verwerfen alte Antworten', async () => {
    for (const reset of [f => f.receiver.rds.reset(), f => f.player.stop(), f => f.receiver.close(), f => f.receiver.setMode({ scheme: 'AM', bandwidth: 10000, squelch: 0 })]) {
        const f = fixture(), pending = f.receiver.process(input()), worker = f.workers[0];
        await reset(f); worker.reply(); await pending;
        assert.equal(f.output.length, 0); assert.equal(f.news.length, 0); f.receiver.close();
    }
    let frequency = 99500000;
    const f = fixture({ accepts: b => b.frequency === frequency }), pending = f.receiver.process(input());
    frequency = 97000000; f.workers[0].reply(); await pending;
    assert.equal(f.output.length, 0); f.receiver.close();
});

test('DAB und veraltete Frequenzen starten keinen Analog-Worker; pro Quelle sind maximal zwei Bloecke offen', async () => {
    const disabled = fixture({ accepts: () => false }); await disabled.receiver.process(input());
    assert.equal(disabled.workers.length, 0);
    const f = fixture(), p1 = f.receiver.process(input()), p2 = f.receiver.process(input());
    await assert.rejects(f.receiver.process(input()), /Zu viele/);
    assert.equal(f.workers[0].sent.length, 2);
    f.workers[0].reply(0); f.workers[0].reply(1); await Promise.all([p1, p2]);
    f.receiver.close();
});

test('Workerfehler und Zeitueberschreitungen beenden ausstehende Auftraege; Neustart ist moeglich', async () => {
    for (const fail of ['error', 'message', 'timeout']) {
        const f = fixture({ timeout: 15 }), pending = f.receiver.process(input());
        const rejected = assert.rejects(pending, /test failure|antwortet nicht/);
        if (fail === 'error') f.workers[0].onerror({ message: 'test failure' });
        if (fail === 'message') f.workers[0].onmessage({ data: { id: 1, error: 'test failure' } });
        await rejected; assert.equal(f.receiver.pending.size, 0); assert.equal(f.workers[0].closed, true);
        await assert.rejects(f.receiver.process(input()), /test failure|antwortet nicht/);
        f.receiver.close(); const next = f.receiver.process(input()); f.workers[1].reply(); await next;
        f.workers[0].onerror({ message: 'late error' }); assert.equal(f.receiver.failure, null);
        assert.equal(f.output.length, 1); f.receiver.close();
    }
});

test('Einstellungen gelangen mit dem naechsten Block in den Worker; Filteraenderungen verwerfen kein laufendes Audio', async () => {
    const f = fixture(); f.receiver.setSampleRate(2048000);
    const first = f.receiver.process(input());
    f.receiver.setMode({ scheme: 'WBFM', stereo: false }); f.receiver.configureAudio({ deemphasis: '75', 'cw-tone': 800 });
    f.player.setFilter({ bypass: false, gain: -3 });
    f.workers[0].reply(); await first; assert.equal(f.output.length, 1);
    const next = f.receiver.process(input()), config = f.workers[0].sent[1].config;
    assert.equal(config.rate, 2048000); assert.equal(config.mode.stereo, false);
    assert.equal(config.controls.deemphasis, '75'); assert.equal(config.filter.gain, -3);
    f.workers[0].reply(1); await next; f.receiver.close();
});

test('Quelle wartet vor der naechsten Lieferung auf DSP und gibt Steuerbefehle/Fehler weiter', async () => {
    const f = fixture(), calls = [], raw = {
        readSamples: async n => { calls.push(['read', n]); return input(); },
        setSampleRate: async n => n, setCenterFrequency: async n => n, setParameter: async (name, value) => value,
        startReceiving: async () => calls.push(['start']), close: async () => calls.push(['close'])
    };
    const source = new AnalogProcessingSource(raw, f.receiver);
    assert.equal(await source.setSampleRate(2048000), 2048000); assert.equal(await source.setCenterFrequency(97000000), 97000000);
    assert.equal(await source.setParameter('gain', 25), 25); await source.startReceiving();
    let delivered = false; const read = source.readSamples(3).then(b => { delivered = true; return b; });
    await Promise.resolve(); assert.equal(delivered, false); f.workers[0].reply();
    assert.deepEqual(await read, input()); await source.close(); assert.equal(f.workers[0].closed, true);
    assert.deepEqual(calls, [['start'], ['read', 3], ['close']]);
    raw.readSamples = async () => { throw new Error('USB test'); };
    await assert.rejects(source.readSamples(3), /USB test/);
});

test('Worker-Diagnose trennt Laufzeit, Antwortzeit und Hauptthread-Ausgabe und bleibt abschaltbar', async () => {
    const rows = [], diagnostic = { active: true, record: (name, ms) => rows.push([name, ms]) };
    const f = fixture({ diagnostics: () => diagnostic });
    const pending = f.receiver.process(input()); assert.equal(f.workers[0].sent[0].measure, true);
    f.workers[0].reply(0, { ...answer, timings: { 'RDS Worker': 2, 'IQ-Verarbeitung Worker': 8 } }); await pending;
    assert.equal(rows.find(([n]) => n === 'IQ-Verarbeitung Worker')[1], 8);
    assert.ok(rows.some(([n]) => n === 'Audioausgabe + RDS-Anzeige Hauptthread'));
    diagnostic.active = false; const count = rows.length, next = f.receiver.process(input());
    assert.equal(f.workers[0].sent[1].measure, false); f.workers[0].reply(1); await next;
    assert.equal(rows.length, count); f.receiver.close();
});

test('IQ-Wartezeit und RSP-Puffer gehoeren nur zum aktuellen Messfenster', async () => {
    let deliver;
    const rows = [], metrics = [], d = { active: true, session: 1, record: (...v) => rows.push(v), sample: (...v) => metrics.push(v) };
    const block = { ...input(), data: { rspGaps: 2, rspBufferedBlocks: 3, rspBufferedSamples: 1024, rspDroppedBytes: 1234 } };
    const source = new AnalogProcessingSource({ readSamples: () => new Promise(resolve => { deliver = resolve; }) },
        { diagnostics: () => d, rate: 1024000, process: async () => {} });
    const first = source.readSamples(3); deliver(block); assert.strictEqual(await first, block);
    assert.equal(rows[0][0], 'IQ-Daten warten');
    assert.deepEqual(metrics.find(([n]) => n === 'RSP-IQ-Restpuffer'), ['RSP-IQ-Restpuffer', 1, 'ms']);
    assert.deepEqual(metrics.find(([n]) => n === 'RSP-Verworfene Bytes gesamt'), ['RSP-Verworfene Bytes gesamt', 1234, 'Bytes']);
    const old = source.readSamples(3); d.session++; deliver(block); await old;
    assert.equal(rows.length, 1);
    d.active = false; const inactive = source.readSamples(3); deliver(block); await inactive; assert.equal(rows.length, 1);
});

test('DSP-Teilzeiten lassen sich waehrend laufendem Empfang zuschalten, Audio bleibt identisch', () => {
    const core = new AnalogCore(), reference = new AnalogCore();
    const config = { rate: 2048000, outputRate: 48000, mode: { scheme: 'WBFM', stereo: true }, controls,
        rdsEnabled: true, reset: 0, audioGeneration: 0, filter: { bypass: false, gain: -3 } };
    let n = 0;
    for (const block of radioFixture(config.rate, .15)) {
        const measure = ++n % 2 === 0;
        const expected = reference.process({ block, config }), actual = core.process({ block, config, measure });
        assert.deepEqual(actual.left, expected.left); assert.deepEqual(actual.right, expected.right);
        assert.deepEqual(actual.messages, expected.messages);
        if (!measure) { assert.equal(actual.timings, null); continue; }
        for (const name of ['RDS Kanalfilter Worker', 'RDS FM + Mischer Worker', 'RDS Basisbandfilter Worker',
            'RDS Bit-/Gruppendecoder Worker', 'TMC Worker', 'Audiofilter Worker', 'Audio-Kopie Worker', 'Demodulation Worker']) {
            assert.ok(Number.isFinite(actual.timings[name]) && actual.timings[name] >= 0, name);
        }
        const total = actual.timings['Audiofilter Worker'] + actual.timings['Audio-Kopie Worker'] + actual.timings['Demodulation Worker'];
        assert.ok(Math.abs(total - actual.timings['Demodulation + Audiofilter Worker']) < .001);
    }
});

test('Worker-DSP liefert bei unregelmaessigen Bloecken dieselben Audio-Samples und RDS-Gruppen wie bisher', () => {
    const rate = 2048000, outputRate = 48000, mode = { scheme: 'WBFM', stereo: true };
    const config = { rate, outputRate, mode, controls, rdsEnabled: true, reset: 0, audioGeneration: 0,
        filter: { bypass: false, gain: -3, highpass: { enabled: true, frequency: 50, slope: 24 }, lowpass: { enabled: true, frequency: 13000, slope: 96 } } };
    const core = new AnalogCore(), news = [], filter = new AudioFilterProcessor(outputRate, config.filter);
    let pcm;
    const audio = new ReceiverAudio(controls, { sampleRate: outputRate, play: (l, r) => { pcm = filter.process(l, r).map(a => a.slice()); } });
    audio.setSampleRate(rate); audio.setMode(mode);
    const rds = new RdsDecoder(data => news.push(structuredClone(data))); rds.setSampleRate(rate);
    let samples = 0, messages = 0;
    for (const block of radioFixture(rate, 1.6)) {
        news.length = 0; rds.receiveSamples(block);
        audio.receiveSamples({ ...block, I: block.I.slice(), Q: block.Q.slice() });
        const actual = core.process({ block, config, measure: true });
        assert.deepEqual(actual.left, pcm[0]); assert.deepEqual(actual.right, pcm[1]);
        assert.deepEqual(actual.messages, news); assert.equal(actual.stationName, rds.stationName);
        assert.ok(actual.timings['IQ-Verarbeitung Worker'] >= actual.timings['RDS Worker']);
        samples += actual.left.length; messages += actual.messages.length;
    }
    assert.ok(samples > outputRate * 1.5); assert.ok(messages > 10); assert.equal(rds.stationName, 'REALTEST');
});
