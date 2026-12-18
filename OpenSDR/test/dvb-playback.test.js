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

test('3sat: gueltige Tonuhr bleibt bei mehr als drei Sekunden Vorlauf massgeblich',t=>{
    const {display,video,tick,drawn}=setup(t);
    const audio=32890873933;
    const frame=32893653056;
    display.audio(audio,{generation:1,startAt:.3,endAt:.46});
    video(frame);
    tick(0);
    assert.deepEqual(drawn,[]);
    for (let i=1;i<=17;i++) {
        const startAt=.3+i*.16;
        display.audio(audio+i*160000,{generation:1,startAt,endAt:startAt+.16});
        tick(startAt*1000);
    }
    assert.deepEqual(drawn,[]);
    tick(3080);
    assert.deepEqual(drawn,[frame]);
});

test('HEVC behaelt zwei Sekunden Vorlauf ueber eine Signalluecke und wartet danach auf ein Schluesselbild',t=>{
    const output=[];
    globalThis.VideoDecoder=class {
        constructor({output}) { this.output=output; }
        configure() {}
        decode(chunk) { this.output({timestamp:chunk.timestamp}); }
        close() {}
    };
    globalThis.EncodedVideoChunk=class {
        constructor(chunk) { Object.assign(this,chunk); this.byteLength=chunk.data.length; }
    };
    t.after(()=>{delete globalThis.VideoDecoder; delete globalThis.EncodedVideoChunk;});
    const media=new Media(({frame})=>output.push(frame.timestamp),null,null,1);
    const add=(i,key=false)=>media.push('HEVC',Uint8Array.of(0,0,1,key?38:2,1),i*1800);
    for(let i=0;i<142;i++) add(i,i%48===0);
    assert.equal(media.queue.length,136);
    media.discontinuity();
    add(142); add(143); add(144,true);
    for(let i=0;i<143;i++) media.presented();
    assert.deepEqual(output,[...Array.from({length:142},(_,i)=>20000*i),2880000]);
    const stats=media.statistics();
    assert.equal(stats.metrics.compressedBytes,0);
    assert.equal(stats.counts.waitingKeyDiscarded,2);
    assert.equal(stats.counts.compressedOverflows,0);
    // Bei dauerndem Rueckstau nur ab einem vollstaendigen GOP weiterfahren.
    for(let i=145;i<425;i++) add(i,i%48===0);
    assert.equal(media.statistics().counts.compressedOverflows,1);
    assert.equal(media.queue[0].type,'key');
    assert.equal(media.queue[0].timestamp,384*20000);
    media.close();
});

test('DVB-Messung trennt Bildausgabe, Rueckstand, veraltete und ueberholte Frames',t=>{
    const {display,video,tick}=setup(t);
    const values={}, counts={};
    display.history={count(k){counts[k]=(counts[k]||0)+1;},measure(k,v){values[k]=v;}};
    display.audio(1000000,{generation:1,startAt:0,endAt:1});
    video(1000000);video(1020000);video(1100000);
    tick(25);
    display.sample(25);
    assert.equal(values.audioBufferMs,975);
    assert.equal(values.avOffsetMs,-5);
    assert.equal(values.nextVideoMs,75);
    tick(340);
    assert.deepEqual(counts,{discarded:2,superseded:1,drawn:1,late:1});
});

test('HEVC setzt bei Decoderfehler mit dem ersten Schluesselbild aus 83 gepufferten Bildern fort',t=>{
    const messages=[],decoders=[];
    globalThis.VideoDecoder=class {
        constructor(options) { this.options=options; this.input=[]; decoders.push(this); }
        configure() {}
        decode(chunk) {
            this.input.push(chunk);
            if (this === decoders[0] && this.input.length===4) this.decodeQueueSize=8;
        }
        close() { this.state='closed'; }
    };
    globalThis.EncodedVideoChunk=class {
        constructor(chunk) { Object.assign(this,chunk); this.byteLength=chunk.data.length; }
    };
    t.after(()=>{delete globalThis.VideoDecoder; delete globalThis.EncodedVideoChunk;});
    const media=new Media(m=>messages.push(m),null,null,9);
    for(let i=0;i<87;i++)
        media.push('HEVC',Uint8Array.of(0,0,1,[0,20,52].includes(i)?38:2,1),i*1800);
    assert.equal(media.queue.length,83);
    decoders[0].options.error({name:'EncodingError'});
    assert.deepEqual(messages[0].videoError,{name:'EncodingError',discarded:16,retained:67,terminal:false});
    assert.equal(decoders.length,2);
    assert.equal(decoders[1].input[0].type,'key');
    assert.deepEqual(decoders[1].input.map(c=>c.timestamp),Array.from({length:67},(_,i)=>(i+20)*20000));
    assert.equal(media.queueBytes,0);
    assert.equal(media.statistics().counts.compressedDiscarded,16);
    let staleClosed=false;
    decoders[0].options.output({close(){staleClosed=true;}});
    assert.ok(staleClosed);
    decoders[1].options.output({timestamp:400000});
    assert.equal(messages[1].stream,9);
    media.close();
});

test('Synchroner Decoderfehler ohne gepuffertes Schluesselbild wartet auf den naechsten Einstieg',t=>{
    const input=[];
    globalThis.VideoDecoder=class {
        configure() {}
        decode(c) {
            if(c.timestamp===20000) throw new Error('test');
            input.push(c.timestamp);
        }
        close() {}
    };
    globalThis.EncodedVideoChunk=class {constructor(chunk){Object.assign(this,chunk);}};
    t.after(()=>{delete globalThis.VideoDecoder; delete globalThis.EncodedVideoChunk;});
    const media=new Media(()=>{});
    for(let i=0;i<5;i++) media.push('H.264',Uint8Array.of(0,0,1,i%3?1:5),i*1800);
    assert.deepEqual(input,[0,60000,80000]);
    const stats=media.statistics();
    assert.equal(stats.counts.waitingKeyDiscarded,1);
    assert.equal(stats.counts.decoderErrors,1);
    media.close();
});

test('DVB markiert Zeichenpausen und den Grund eines Audiopuffer-Neustarts',t=>{
    const {display,video,tick}=setup(t);
    const events=[];
    display.history={count(){},measure(){},event:(type,data)=>events.push({type,...data})};
    display.audio(1000000,{generation:1,startAt:0,endAt:1});
    video(1000000);
    tick(0);
    video(1200000);
    tick(200);
    display.audio(1400000,{generation:2,startAt:.4,endAt:.7,reason:'Audio-Puffer leer',aheadMs:-13});
    assert.deepEqual(events,[
        {type:'drawGap',intervalMs:200,ptsDeltaMs:200,queued:0},
        {type:'audioRestart',reason:'Audio-Puffer leer',aheadMs:-13,ptsUs:1400000}
    ]);
});

test('HEVC ueberspringt RASL nur beim Einstieg, nach Paketverlust und Decoderwechsel',t=>{
    const input=[],decoders=[];
    globalThis.VideoDecoder=class {
        constructor(options) { this.options=options; decoders.push(this); }
        configure() {}
        decode(chunk) { input.push(chunk.timestamp/20000); }
        close() { this.state='closed'; }
    };
    globalThis.EncodedVideoChunk=class {
        constructor(chunk) { Object.assign(this,chunk); this.byteLength=chunk.data.length; }
    };
    t.after(()=>{delete globalThis.VideoDecoder; delete globalThis.EncodedVideoChunk;});
    const m=new Media(()=>{},null,null,1);
    const add=(i,type)=>m.push('HEVC',Uint8Array.of(0,0,1,2*type,1),i*1800);
    add(3,21); add(1,9); add(2,8); add(4,1);
    add(7,21); add(5,9); add(6,8); add(8,1);
    assert.deepEqual(input,[3,4,7,5,6,8]);
    decoders[0].decodeQueueSize=8;
    add(9,1);
    m.videoGap();
    add(10,1); add(13,21); add(11,9); add(12,8); add(14,1);
    decoders[0].decodeQueueSize=0;
    m.drain();
    assert.deepEqual(input.slice(6),[9,13,14]);
    decoders[0].decodeQueueSize=8;
    add(17,21); add(15,9); add(16,8); add(18,1);
    decoders[0].options.error({name:'EncodingError'});
    assert.deepEqual(input.slice(9),[17,18]);
    m.discontinuity();
    add(21,21); add(19,9); add(20,8); add(22,1);
    assert.deepEqual(input.slice(11),[21,22]);
    assert.equal(m.queueBytes,0);
    m.close();
});
