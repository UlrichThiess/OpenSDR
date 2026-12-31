import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioAnalysis, MonitoredPlayer } from '../src/audio-analysis.js';
import { BufferedAudioPlayer } from '../src/audio-player.js';
import { SpectrumHistory3D } from '../src/spectrum-3d.js';

const rate = 48000;
const tone = (hz, seconds = .12) => Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => .4 * Math.sin(2 * Math.PI * hz * i / rate));
const peak = reading => reading.spectrum.indexOf(Math.max(...reading.spectrum));
function context() {
    return { currentTime: 0, state: 'suspended', destination: {}, nodes: [],
        createGain: () => ({ gain: {}, connect() {}, disconnect() {} }),
        createBuffer(channels, length) { return { data: Array.from({ length: channels }, () => new Float32Array(length)), copyToChannel(a, i) { this.data[i].set(a); } }; },
        createBufferSource() { const n = { connect() {}, disconnect() {}, start(at) { this.at = at; }, stop() { this.stopped = true; } }; this.nodes.push(n); return n; },
        async resume() { this.state = 'running'; }, async close() { this.state = 'closed'; }
    };
}

test('120-ms-DAB-Block zeigt sechs echte 20-ms-Abschnitte erst zur Wiedergabe', () => {
    const clock = { generation: 1, running: true, time: 0 }, events = [], diagnostics = { active: true,
        sample: (...args) => events.push(args), count: (...args) => events.push(args) };
    const analysis = new AudioAnalysis(rate, 512, () => diagnostics, () => clock);
    const samples = new Float32Array(5760);
    for (let i = 0; i < 6; i++) samples.set(tone(1500 * (i + 1), .02), i * 960);
    const right = Float32Array.from(samples, x => -x), original = samples.slice();
    analysis.schedule(samples, right, { startAt: .3, endAt: .42, generation: 1 });
    samples.fill(0); right.fill(0);
    clock.time = .319; assert.equal(analysis.read(1000).active, false);
    const reference = new AudioAnalysis(rate, 512);
    for (let i = 0; i < 6; i++) {
        clock.time = .32 + i * .02;
        const now = 1020 + i * 20, reading = analysis.read(now);
        reference.push(original.subarray(i * 960, (i + 1) * 960), Float32Array.from(original.subarray(i * 960, (i + 1) * 960), x => -x), now);
        assert.equal(peak(reading) * rate / 512, 1500 * (i + 1));
        assert.deepEqual(reading.spectrum, reference.read(now).spectrum);
        assert.ok(Math.abs(reading.rmsDb - reference.read(now).rmsDb) < 1e-10);
    }
    assert.equal(analysis.queue.length, 0);
    assert.equal(events.filter(([n]) => n === 'Audio-Block RMS').length, 1);
    assert.equal(events.filter(([n]) => n === 'Audio-Bloecke ab 0 dBFS').length, 1);
    const updated = analysis.updatedAt; analysis.read(1150); assert.equal(analysis.updatedAt, updated);
});

test('Ausgabeuhr folgt Hardware-Zeitstempel und verwendet sonst die gemeldete Latenz', async () => {
    const ac = context(), player = new BufferedAudioPlayer(() => ac); await player.start();
    ac.currentTime = 1; ac.baseLatency = .02; ac.outputLatency = .04;
    assert.equal(player.playbackState(1000).time, .94);
    ac.getOutputTimestamp = () => ({ contextTime: .8, performanceTime: 1000 });
    assert.ok(Math.abs(player.playbackState(1050).time - .85) < 1e-10);
    assert.equal(player.playbackState(2000).time, 1, 'Nie ueber die Renderposition hinaus');
    ac.state = 'suspended'; assert.equal(player.playbackState(3000).running, false);
    await player.stop(); assert.equal(player.playbackState(4000).running, false);
});

test('Anzeigeplanung veraendert weder PCM noch Blockstart, Laenge, Lautstaerke oder Stumm', async () => {
    const ac = context(), referenceContext = context();
    const raw = new BufferedAudioPlayer(() => ac), reference = new BufferedAudioPlayer(() => referenceContext);
    const monitor = new MonitoredPlayer(raw); monitor.setDigital(true); reference.setDigital(true);
    await monitor.start(); await reference.start(); monitor.setVolume(.6); monitor.setMuted(true);
    for (const [i, duration] of [.12, .06, .12, .03, .09].entries()) {
        const left = tone(1500 + i * 150, duration), right = Float32Array.from(left, x => -x);
        monitor.playProcessed(left, right); reference.play(left, right);
        assert.equal(ac.nodes.at(-1).at, referenceContext.nodes.at(-1).at);
        assert.deepEqual(ac.nodes.at(-1).buffer.data, referenceContext.nodes.at(-1).buffer.data);
        const nodes = ac.nodes.length;
        for (let t = 0; t < duration; t += .02) { ac.currentTime += .02; monitor.analysis.read(ac.currentTime * 1000); }
        referenceContext.currentTime = ac.currentTime;
        assert.equal(ac.nodes.length, nodes, 'Analyse erzeugt keine Audioquellen');
    }
    assert.equal(monitor.getVolume(), .6); assert.equal(monitor.getMuted(), true);
    assert.ok(monitor.analysis.read(ac.currentTime * 1000).active, 'Stumm schaltet die Analyse nicht ab');
    await monitor.stop(); await reference.stop();
    monitor.playProcessed(tone(1500)); assert.equal(monitor.analysis.queue.length, 0);
});

test('Pause, Stop, Unterlauf und Betriebsartwechsel verwerfen alte Analyseabschnitte', async () => {
    const ac = context(), raw = new BufferedAudioPlayer(() => ac), monitor = new MonitoredPlayer(raw);
    await monitor.start(); monitor.playProcessed(tone(1500));
    ac.currentTime = .16; assert.equal(monitor.analysis.read(160).active, true);
    ac.state = 'suspended'; ac.onstatechange();
    assert.equal(monitor.analysis.read(10000).active, false); assert.equal(monitor.analysis.queue.length, 0);
    await monitor.resume(); monitor.playProcessed(tone(3000));
    assert.equal(monitor.analysis.read(10010).active, false, 'Neuen Wiedergabestart abwarten');
    ac.currentTime = .32; assert.equal(peak(monitor.analysis.read(10160)), 128);
    ac.currentTime = 2; monitor.playProcessed(tone(4500));
    assert.equal(monitor.analysis.read(2000).active, false, 'Unterlauf entfernt alte Spektren');
    monitor.setDigital(true); assert.equal(monitor.analysis.queue.length, 0);
    monitor.playProcessed(tone(6000)); await monitor.stop();
    assert.equal(monitor.analysis.read(3000).active, false); assert.equal(monitor.analysis.queue.length, 0);
});

test('Hintergrundpause haelt Analysespeicher begrenzt; FFT-Wechsel behaelt geplante Audiodaten', () => {
    const clock = { generation: 1, running: true, time: 0 }, analysis = new AudioAnalysis(rate, 2048, () => null, () => clock);
    for (let i = 0; i < 1000; i++) {
        analysis.schedule(tone(1500), tone(1500), { startAt: i * .12, endAt: (i + 1) * .12, generation: 1 });
        assert.ok(analysis.queue.length <= 10);
    }
    const length = analysis.queue.length; analysis.setSize(8192); assert.equal(analysis.queue.length, length);
    clock.time = 119.99;
    const reading = analysis.read(120000); assert.equal(peak(reading) * rate / 8192, 1500);
    assert.ok(Math.abs(Math.max(...reading.spectrum) - 20 * Math.log10(.4)) < .01);
    clock.generation++; assert.equal(analysis.read(120010).active, false); assert.equal(analysis.queue.length, 0);
});

test('DAB-Anlieferung mit 120-ms-Bloecken erreicht bei 30 Zeichenlaeufen den 20-Hz-3D-Zieltakt', () => {
    const clock = { generation: 1, running: true, time: 0 }, analysis = new AudioAnalysis(rate, 1024, () => null, () => clock);
    const history = new SpectrumHistory3D(); let block = 0, changed = 0, last = null;
    for (let frame = 0; frame < 300; frame++) {
        const now = frame / 30;
        while (block * .12 <= now + 1e-8) {
            analysis.schedule(tone(1500), tone(3000), { startAt: block * .12 + .3, endAt: (block + 1) * .12 + .3, generation: 1 }); block++;
        }
        clock.time = now;
        const reading = analysis.read(now * 1000);
        if (reading.active && analysis.updatedAt !== last) {
            if (history.push(reading.spectrum, now * 1000)) changed++;
            last = analysis.updatedAt;
        }
    }
    assert.ok(changed >= 190 && changed <= 195, String(changed));
});

test('Bei DRM bleiben beide beim Einrasten gelieferten Superframes bis zur Wiedergabe sichtbar',async()=>{
    const ctx = context(), player = new BufferedAudioPlayer(()=>ctx);
    const monitor = new MonitoredPlayer(player);
    monitor.setDigital('DRM');
    await monitor.start();
    for (let i=0;i<60;i++) monitor.playProcessed(tone(1500,.04));
    for (const offset of [.025,.77,1.22,2.38]) {
        ctx.currentTime = player.targetBuffer + offset;
        const reading = monitor.analysis.read(ctx.currentTime*1000);
        assert.equal(reading.active,true);
        assert.ok(reading.rmsDb>-20);
    }
    await monitor.stop();
});
