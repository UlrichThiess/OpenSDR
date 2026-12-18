import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferedAudioPlayer } from '../src/audio-player.js';

function context() {
    return {
        state: 'suspended', currentTime: 0, destination: {}, nodes: [], closeCount: 0,
        createGain() { return { gain: { value: 0 }, connect() {}, disconnect() {} }; },
        createBuffer(channels, length, rate) { const data = Array.from({ length: channels }, () => new Float32Array(length)); return { duration: length / rate, data, copyToChannel(samples, channel) { data[channel].set(samples); } }; },
        createBufferSource() { const node = { connect() {}, disconnect() { this.disconnected = true; }, start(time) { this.at = time; }, stop() { this.stopped = true; } }; this.nodes.push(node); return node; },
        async resume() { this.state = 'running'; this.onstatechange?.(); },
        async close() { this.state = 'closed'; this.closeCount++; this.onstatechange?.(); }
    };
}
const samples = seconds => new Float32Array(Math.round(seconds * 48000)).fill(.1);

test('Audio-Diagnose unterscheidet Start, knappen Puffer, Leerstand und Rueckstau ohne Aenderung der Ausgabe', async () => {
    const counts = {}, metrics = [], diagnostics = { active: true,
        count: (name, value) => { counts[name] = (counts[name] || 0) + value; },
        sample: (...args) => metrics.push(args) };
    const ac = context(), reference = context();
    const player = new BufferedAudioPlayer(() => ac, () => diagnostics), old = new BufferedAudioPlayer(() => reference);
    await player.start(); await old.start();
    for (const time of [0, .168, .5, ...Array(20).fill(.5)]) {
        ac.currentTime = reference.currentTime = time;
        const block = samples(.05); const timing = player.play(block); old.play(block);
        if (time === .168) {
            assert.equal(timing.reason,'Audio-Puffer knapp');
            assert.equal(Math.round(timing.aheadMs),2);
        }
        assert.equal(ac.nodes.at(-1).at, reference.nodes.at(-1).at);
        assert.deepEqual(ac.nodes.at(-1).buffer.data, reference.nodes.at(-1).buffer.data);
        assert.equal(player.nextAt, old.nextAt);
    }
    assert.equal(counts['Audio-Pufferstarts'], 1);
    assert.equal(counts['Audio-Puffer knapp'], 1);
    assert.equal(counts['Audio-Puffer leer'], 1);
    assert.ok(counts['Audio-Rueckstau verworfen'] > 0);
    assert.ok(metrics.some(([name, value]) => name === 'Audio-Vorlauf vor Block' && value < 0));
    const previous = metrics.length; diagnostics.active = false; player.play(samples(.05)); assert.equal(metrics.length, previous);
    await player.stop(); await old.stop();
});

test('Audio: variable DAB-Blocklaengen schliessen ohne Luecke oder Ueberlappung aneinander an', async () => {
    const ac = context(), player = new BufferedAudioPlayer(() => ac); player.setDigital(true); await player.start();
    let end = .3;
    for (const duration of [.12, .06, .12, .03, .09]) {
        const block = samples(duration); player.play(block, block);
        assert.ok(Math.abs(ac.nodes.at(-1).at - end) < 1e-10);
        end += duration; ac.currentTime += duration;
    }
    // Der Decoder darf seine Float32Arrays sofort wiederverwenden.
    const block = samples(.02); player.play(block); block.fill(.8);
    assert.ok(Math.abs(ac.nodes.at(-1).buffer.data[0][0] - .1) < 1e-6);
});

test('Audio: Stop schliesst den Context und entfernt alle alten Bloecke, Neustart behaelt Lautstaerke', async () => {
    const contexts = [], player = new BufferedAudioPlayer(() => { const ac = context(); contexts.push(ac); return ac; });
    player.setVolume(.45); await player.start(); player.play(samples(.05)); const previous = contexts[0];
    await player.stop(); assert.equal(previous.closeCount, 1); assert.ok(previous.nodes.every(node => node.stopped && node.disconnected));
    player.play(samples(.05)); assert.equal(previous.nodes.length, 1); assert.equal(player.context, null);
    await player.start(); player.play(samples(.03)); assert.equal(contexts.length, 2);
    assert.equal(player.getVolume(), .45); assert.equal(player.output.gain.value, .45); assert.equal(contexts[1].nodes[0].at, .12);
    await player.stop(); await player.stop(); assert.equal(contexts[1].closeCount, 1);
});

test('Audio: Stumm behaelt Lautstaerke, laufende Wiedergabe und Zustand bei Neustart und DAB-Wechsel', async () => {
    const player = new BufferedAudioPlayer(context);
    player.setVolume(.45); await player.start(); player.play(samples(.05));
    const source = player.context.nodes[0];
    player.setMuted(true);
    assert.equal(player.getVolume(), .45); assert.equal(player.output.gain.value, 0);
    assert.equal(source.stopped, undefined); assert.equal(player.active, true);
    player.setVolume(.7); assert.equal(player.output.gain.value, 0);
    player.setDigital(true); player.play(samples(.12));
    assert.equal(player.getMuted(), true); assert.equal(player.output.gain.value, 0);
    await player.stop(); await player.start(); player.play(samples(.12));
    assert.equal(player.getMuted(), true); assert.equal(player.output.gain.value, 0);
    assert.equal(player.context.nodes.length, 1);
    player.setMuted(false);
    assert.equal(player.getVolume(), .7); assert.equal(player.output.gain.value, .7);
    player.setVolume(0); player.setMuted(true); player.setMuted(false);
    assert.equal(player.output.gain.value, 0);
    await player.stop();
});

test('Audio: Pause, Unterlauf und zu grosser Rueckstau starten mit begrenztem Puffer neu', async () => {
    const ac = context(), player = new BufferedAudioPlayer(() => ac); player.setDigital(true); await player.start();
    player.play(samples(.12)); ac.state = 'interrupted'; ac.onstatechange();
    player.play(samples(.12)); assert.equal(ac.nodes.length, 1); assert.ok(ac.nodes[0].stopped);
    await player.resume(); ac.currentTime = 100; player.play(samples(.12)); assert.equal(ac.nodes.at(-1).at, 100.3);
    ac.currentTime = 101; player.play(samples(.12)); assert.equal(ac.nodes.at(-1).at, 101.3);
    for (let i = 0; i < 50; i++) player.play(samples(.12));
    assert.ok(player.nextAt - ac.currentTime <= .8); assert.ok(player.sources.size < 8);
});

test('Audio: regelmaessiger Empfang mit variablen Bloecken bleibt ueber Minuten kontinuierlich', async () => {
    const ac = context(), player = new BufferedAudioPlayer(() => ac); player.setDigital(true); await player.start();
    let expected = .3, elapsed = 0;
    for (let i = 0; i < 6000; i++) {
        const duration = [.03, .06, .09, .12][i % 4];
        ac.currentTime = elapsed + .025 * Math.sin(i); player.play(samples(duration));
        const node = ac.nodes.at(-1);
        assert.ok(Math.abs(node.at - expected) < 1e-8, `${i}: ${node.at} != ${expected}`);
        expected += duration; elapsed += duration;
        node.onended();
    }
    assert.ok(elapsed > 400);
});


test('Konsolendiagnose ignoriert normalen Start und Stop, meldet aber Pufferfehler und Browser-Unterbrechungen', async () => {
    const entries = [], log = Object.fromEntries(['info', 'warn'].map(level => [level, (key, message, details) => entries.push({ level, key, message, details })]));
    const ac = context(), player = new BufferedAudioPlayer(() => ac, () => null, log);
    await player.start(); player.play(samples(.05)); assert.equal(entries.length, 0);
    ac.currentTime = .5; player.play(samples(.05));
    assert.equal(entries.length, 1); assert.equal(entries[0].message, 'Audio-Puffer leer'); assert.ok(entries[0].details.aheadMs < 0);
    player.reset(); player.play(samples(.05)); assert.equal(entries.length, 1, 'Geplanter Pufferneustart ist keine Stoerung');
    ac.state = 'suspended'; ac.onstatechange();
    assert.equal(entries.at(-1).key, 'audio-context');
    await player.resume(); assert.equal(entries.at(-1).key, 'audio-resumed');
    const count = entries.length; await player.stop(); await player.start(); player.play(samples(.05));
    assert.equal(entries.length, count); await player.stop();
});
