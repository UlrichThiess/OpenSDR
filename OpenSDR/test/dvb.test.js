import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeLayout } from '../src/layout.js';
import { channels, savedChannels } from '../src/dvb/channels.js';
import { Terrestrial, Transform } from '../src/dvb/ofdm.js';
import { correct, Fec } from '../src/dvb/fec.js';
import { Transport } from '../src/dvb/transport.js';
import { Mpeg2, mp2Module, Media } from '../src/dvb/media.js';
import demo from '../src/dvb/demo.js';

const bytes = Buffer.from(demo,'base64');
function receive(ts, corruptPat = false) {
    ts.cc.clear();
    for (let i=0; i<bytes.length; i+=188) {
        const p = Uint8Array.from(bytes.subarray(i,i+188));
        if (corruptPat && !(p[1]&31) && !p[2]) p[11] ^= 1;
        ts.push(p);
    }
    for (const pid of ts.pes.keys()) ts.finish(pid);
}

test('DVB und Video folgen DAB im alten Layout und behalten die Position ohne feste Videohoehe', () => {
    const initial = normalizeLayout({ side:['dab','stations'] });
    assert.deepEqual(initial.side.slice(0,4),['dab','drm','dvb','video']);
    const own = normalizeLayout({ top:['video'], main:['dvb'], heights:{video:353}, collapsed:{video:false} });
    assert.equal(own.top[0],'video');
    assert.equal(own.main[0],'dvb');
    assert.equal(own.collapsed.video,false);
    assert.equal(own.heights.video,undefined);
    assert.deepEqual(normalizeLayout(own),own);
});

test('DVB-Kanalsuche speichert nur eindeutige UHF-Kanaele pro Quelle', () => {
    assert.equal(channels.length,28);
    assert.deepEqual(channels[0],{number:21,hz:474000000});
    assert.deepEqual(channels.at(-1),{number:48,hz:690000000});
    assert.deepEqual(savedChannels({demo:[474e6],sdrplay:[690e6,690e6,450e6,482e6],usb:[474e6]}),
        {demo:[474e6],sdrplay:[482e6,690e6]});
});

test('Reed-Solomon korrigiert acht Symbolfehler einschliesslich der beiden Raender', () => {
    const word = new Uint8Array(204);
    for (const i of [0,5,14,66,100,187,190,203]) word[i] = i+1;
    assert.equal(correct(word),8);
    assert.deepEqual(word,new Uint8Array(204));
    for (let i=0;i<9;i++) word[i] = 45+i;
    assert.equal(correct(word),-1);
});

test('Stille loest kein DVB-Signal aus, auch bei wechselnder Blocklaenge', () => {
    const rx = new Terrestrial(()=>assert.fail(),lock=>assert.fail(JSON.stringify(lock)));
    for (const n of [4096,32768,65536,100000,8192]) rx.push(new Float32Array(n),new Float32Array(n));
    assert.equal(rx.lock,null);
    for (let rate=0;rate<5;rate++) {
        const decoder = new Fec(rate,()=>assert.fail());
        decoder.push(new Int8Array(6048*6));
        assert.equal(decoder.good,0);
    }
});

test('Fehlerhafte Programmzuordnung wird verworfen, danach sind beide TV-Programme umschaltbar', () => {
    let rows = [], id, codecs = new Set();
    const ts = new Transport((r,s)=>{ rows=r; id=s; }, codec=>codecs.add(codec));
    receive(ts,true);
    assert.equal(rows.length,0);
    receive(ts);
    assert.deepEqual(rows.map(r=>r.label),['OpenSDR','Testbild']);
    assert.equal(id,1);
    assert.deepEqual(codecs,new Set(['MPEG-2','MP2']));
    codecs.clear();
    ts.select(2);
    receive(ts);
    assert.equal(id,2);
    assert.deepEqual(codecs,new Set(['H.264']));
});

test('DVB-Testsignal liefert farbige MPEG-2-Bilder und dekodierten MP2-Ton', async () => {
    const codecs = JSON.parse(readFileSync(new URL('../third_party/offgrid-dab/codecs.json',import.meta.url)));
    let samples=0, frames=0, peak=0;
    const audio = new Media(({pcm,rate,timestamp})=>{
        assert.ok(Math.abs(timestamp - (128698/90000 + samples/48000)*1e6) < 1);
        assert.equal(rate,48000);
        peak = Math.max(peak,...pcm);
        samples += pcm.length/2;
    },await mp2Module(codecs.mp2wasm));
    const video = new Mpeg2();
    receive(new Transport(()=>{},(codec,data,pts)=>{
        if (codec==='MP2') return audio.push(codec,data,pts);
        video.feed(data,(pixels,fmt)=>{
            assert.equal(fmt.displayWidth,320);
            assert.equal(fmt.displayHeight,180);
            assert.ok(new Set(pixels.subarray(0,320)).size>5);
            frames++;
        });
    }));
    assert.ok(frames>=20 && samples>=44000 && peak>.01,JSON.stringify({frames,samples,peak}));
    audio.close();
});


test('DVB-FFT erhaelt Traeger an beiden Bandraendern und gleicht den Frequenzversatz aus', () => {
    for (const n of [1792,7168]) {
        const fft = new Transform(n);
        const edge = n/1792*852;
        const x = new Float32Array(n+17), y = new Float32Array(n+17);
        const offset = .27;
        for (let j=0; j<n; j++) for (const [k,v] of [[-edge,.4],[0,.8],[edge,1]]) {
            const angle=2*Math.PI*(k+offset)*j/n;
            x[j+17] += v*Math.cos(angle);
            y[j+17] += v*Math.sin(angle);
        }
        fft.run(x,y,17,offset*2*Math.PI);
        for (let i=0; i<n; i++) {
            const k=i-n/2;
            const expected = k===-edge ? .4 : k===0 ? .8 : k===edge ? 1 : 0;
            assert.ok(Math.abs(fft.X[i]/n-expected)<1e-5 && Math.abs(fft.Y[i]/n)<1e-5);
        }
    }
});

test('Bei einer DVB-Luecke bleiben Programmdaten, aber keine Paketfragmente bestehen',()=>{
    const ts=new Transport(()=>{},()=>{},2);
    receive(ts);
    ts.pes.set(1,{size:11});
    ts.sections.set(0,{pos:7});
    ts.discontinuity();
    assert.equal(ts.selected.id,2);
    assert.equal(ts.names.get(2),'Testbild');
    assert.equal(ts.cc.size+ts.pes.size+ts.sections.size,0);
});

test('Kanal 21 speist das DVB-T2-Testsignal lueckenlos in die HF-Anzeige ein', async () => {
    const { DemoSource } = await import('../src/demo.js');
    const { normalizePreferences } = await import('../src/preferences.js');
    const { controls } = normalizePreferences({ mode:'DVB', controls:{ source:'demo' } });
    assert.equal(controls['sample-rate'], '8000000');
    const bytes = new Int8Array(readFileSync(new URL('./fixtures/dvbt2-16k.iq8', import.meta.url)));
    let loads = 0;
    const source = new DemoSource(() => 'DVB', async () => { loads++; return bytes; });
    await source.setSampleRate(Number(controls['sample-rate']));
    await source.setCenterFrequency(474e6);
    await source.startReceiving();
    let at = 0;
    for (const length of [1024, 400000, 1999]) {
        const {I,Q,frequency} = await source.readSamples(length);
        assert.equal(frequency, 474e6);
        assert.equal(I.length, length);
        assert.ok(I.some(x => x !== 0) && Q.some(x => x !== 0));
        for (let n=0; n<length; n++) {
            assert.equal(I[n], bytes[at] / 128);
            assert.equal(Q[n], bytes[at+1] / 128);
            at = (at + 2) % bytes.length;
        }
    }
    assert.equal(loads, 1);
    await source.setCenterFrequency(482e6);
    const {I,Q} = await source.readSamples(1024);
    assert.ok(!I.some(Boolean) && !Q.some(Boolean));
    await source.close();
});

test('Transport meldet Paketfehler nur auf Bild und Ton des ausgewaehlten Programms',()=>{
    const gaps=[];
    const ts=new Transport(()=>{},()=>{},null,gap=>gaps.push(gap));
    ts.services.set(2100,{ready:true,id:1,video:'HEVC',videoPid:2110,audioPid:2120});
    ts.services.set(2200,{ready:true,id:2,video:'HEVC',videoPid:2210,audioPid:2220});
    ts.select(1);
    const packet=(pid,cc)=>{
        const b=new Uint8Array(188);
        b.set([71,pid>>8,pid&255,16|cc]);
        ts.push(b);
    };
    for(const pid of [2110,2120,2210,2220]) {
        for(const cc of [15,0,0,2]) packet(pid,cc);
    }
    ts.select(2); ts.select(1); packet(2110,9);
    assert.deepEqual(gaps,[
        {pid:2110,track:'video',reason:'continuity',previous:0,current:2},
        {pid:2120,track:'audio',reason:'continuity',previous:0,current:2}
    ]);
});

test('Neue PAT desselben Transportstroms behaelt bekannte Programme bis zur vollstaendigen Zuordnung',()=>{
    const updates=[];
    const ts=new Transport((rows,id)=>updates.push({rows,id}),()=>{},2);
    receive(ts);
    const rows=[...ts.services.values()], current=ts.selected;
    const stream=ts.patVersion>>5, version=(ts.patVersion+1)&31;
    const pat=(id,part,last,entries)=>{
        const bytes=[0,0xb0,9+4*entries.length,id>>8,id&255,0xc1|(version<<1),part,last];
        for (const r of entries) bytes.push(r.id>>8,r.id&255,0xe0|(r.pmt>>8),r.pmt&255);
        let crc=-1;
        for (const v of bytes) {
            crc^=v<<24;
            for(let i=0;i<8;i++) crc=(crc<<1)^(crc<0?0x04c11db7:0);
        }
        ts.table(0,Uint8Array.from([...bytes,crc>>>24,crc>>>16,crc>>>8,crc]));
    };
    updates.length=0;
    pat(stream,1,1,rows.slice(1));
    assert.equal(ts.selected,current);
    ts.discontinuity();
    pat(stream,0,1,rows.slice(0,1));
    assert.notEqual(ts.patVersion&31,version);
    pat(stream,1,1,rows.slice(1));
    assert.equal(ts.patVersion&31,version);
    assert.equal(ts.selected.id,2);
    assert.equal(ts.selected.label,'Testbild');
    assert.equal(updates.length,0);
    pat(stream+1,0,0,rows);
    assert.equal(ts.selected,undefined);
    assert.equal(ts.names.size,0);
    assert.equal(updates.at(-1).rows.length,0);
});
