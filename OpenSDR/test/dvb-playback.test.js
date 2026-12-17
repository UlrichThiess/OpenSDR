import test from 'node:test';
import assert from 'node:assert/strict';
import { DvbPlayback } from '../src/dvb/playback.js';
import { Media } from '../src/dvb/media.js';
import { MonitoredPlayer } from '../src/audio-analysis.js';

function setup(t) {
    const clock = { generation:1, running:true, time:0 };
    const drawn = [], closed = [];
    let next, now = 0;
    t.mock.method(performance, 'now', () => now);
    globalThis.requestAnimationFrame = fn => { assert.equal(next, undefined); next = fn; return 1; };
    globalThis.cancelAnimationFrame = () => { next = undefined; };
    t.after(() => { delete globalThis.requestAnimationFrame; delete globalThis.cancelAnimationFrame; });
    const player = new MonitoredPlayer({ sampleRate:48000, playbackState:() => clock,
        play:() => ({ generation:clock.generation, startAt:.3, endAt:.492 }) });
    const display = new DvbPlayback(player, frame => drawn.push(frame.timestamp));
    function tick(ms, time = ms / 1000) {
        now = ms; clock.time = time;
        const fn = next;
        next = undefined;
        fn?.();
    }
    const video = timestamp => display.video({ timestamp, close:() => closed.push(timestamp) });
    return { player, display, video, tick, clock, drawn, closed };
}

test('DVB richtet voreilende Bilder am hoerbaren Ton aus, auch wenn dieser spaeter dekodiert wird', t => {
    const { player, display, video, tick, drawn, closed } = setup(t);
    const pts = 93813637456;
    video(pts + 184000);
    video(pts + 164000);
    tick(80);
    const samples = new Float32Array(9216);
    display.audio(pts, player.play(samples, samples));
    tick(500, .455);
    assert.deepEqual(drawn, []);
    tick(510, .465);
    tick(530, .485);
    assert.deepEqual(drawn, [pts + 164000, pts + 184000]);
    assert.deepEqual(closed, drawn);
});

test('Nur der aktuelle Audioblock steuert das Bild, auch nach Luecke und Pufferneustart', t => {
    const { display, video, tick, drawn, closed, clock } = setup(t);
    display.audio(1000000, { generation:1, startAt:.3, endAt:.5 });
    display.audio(1700000, { generation:1, startAt:.5, endAt:.7 });
    for (const pts of [1000000,1020000,1040000,1700000,1750000]) video(pts);
    tick(345);
    assert.deepEqual(drawn, [1040000]);
    tick(500);
    assert.deepEqual(drawn, [1040000,1700000]);
    clock.generation++;
    display.audio(1750000, { generation:2, startAt:.85, endAt:1 });
    tick(620);
    assert.equal(drawn.length, 2);
    tick(850);
    assert.equal(drawn.at(-1), 1750000);
    assert.equal(closed.length, 5);
});

test('DVB behandelt den 33-Bit-PTS-Ueberlauf und schliesst offene Bilder beim Umschalten', t => {
    const { display, video, tick, drawn, closed } = setup(t);
    display.audio(Math.round(2**33 * 100 / 9) - 40000, { generation:1, startAt:.3, endAt:.5 });
    video(0); video(20000);
    tick(330);
    assert.equal(drawn.length, 0);
    tick(340);
    assert.deepEqual(drawn, [0]);
    display.reset();
    tick(365);
    assert.deepEqual(closed, [0,20000]);
    assert.deepEqual(drawn, [0]);
});

test('Ein TV-Programm ohne Ton spielt nach der Anlaufzeit weiter', t => {
    const { video, tick, drawn } = setup(t);
    video(9000000); video(9040000);
    tick(290);
    assert.deepEqual(drawn, []);
    tick(300); tick(340);
    assert.deepEqual(drawn, [9000000,9040000]);
});

test('HEVC puffert eine Sekunde komprimiert und dekodiert nach Freigabe weiter', t => {
    const frames = [];
    globalThis.VideoDecoder = class {
        constructor({output}) { this.output = output; }
        configure() {}
        decode(chunk) { this.output({ timestamp:chunk.timestamp }); }
        close() {}
    };
    globalThis.EncodedVideoChunk = class { constructor(chunk) { Object.assign(this,chunk); } };
    t.after(() => { delete globalThis.VideoDecoder; delete globalThis.EncodedVideoChunk; });
    const media = new Media(item => frames.push(item), null, null, 7);
    for (let i=0; i<50; i++) media.push('HEVC', Uint8Array.of(0,0,1,i ? 2 : 38,1), i*1800);
    assert.equal(frames.length, 6);
    for (let i=0; i<50; i++) {
        assert.equal(frames[i].stream, 7);
        assert.equal(frames[i].frame.timestamp, i*20000);
        media.presented();
    }
    assert.equal(frames.length, 50);
    media.close();
});
