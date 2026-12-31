import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DrmDemo } from '../src/drm/demo.js';
import { DrmDecoder } from '../src/drm/decoder.js';
import { AnalogCore } from '../src/analog-core.js';
import { playDrm } from '../src/drm/view.js';
import { xheConfig, usacBridge } from '../src/drm/codec.js';
import { kiwiTuning, decodeKiwiMessage, KiwiClient } from '../src/kiwi-client.js';
import { BufferedAudioPlayer } from '../src/audio-player.js';
import { defaultFilterWidth } from '../src/bandwidth.js';
import { parseEibi, stationMode, stationWidth } from '../src/stations.js';

function check(result) {
    assert.equal(result.mode,'B');
    assert.equal(result.fac,3);
    assert.ok(result.sdc && result.msc);
    assert.equal(result.bandwidth,10000);
    assert.equal(result.qam,16);
    assert.equal(result.selected,0x0d0123);
    assert.equal(result.services[0].name,'OpenSDR Test');
    assert.equal(result.services[0].codec,'AAC');
    assert.equal(result.services[0].bitrate,11640);
    assert.ok(result.quality>=90);
    assert.equal(result.decoded+result.concealed,15);
    assert.ok(result.pcm.some(v=>Math.abs(v)>100));
    const player = new BufferedAudioPlayer();
    player.setDigital('DRM');
    let frames = 0;
    player.play = (left,right)=>{
        assert.equal(left.length,right.length);
        frames += left.length;
    };
    playDrm(player,result);
    assert.equal(frames,57600);
    assert.ok(frames/player.sampleRate+player.targetBuffer < player.maxBuffer);
    player.setDigital(false);
    assert.equal(player.maxBuffer,.8);
}

test('DRM30 vom USB-I/Q-Block bis zum ausgabefaehigen Ton, kein AM-Ton',()=>{
    const source = new DrmDemo(), receiver = new AnalogCore(), decoder = new DrmDecoder(), output = [];
    const config = {rate:1024000,mode:{scheme:'AM',drm:true,bandwidth:10000},reset:0};
    for (let i=0;i<145;i++) {
        const I = new Float32Array(32768), Q = new Float32Array(I.length);
        source.read(I,Q,config.rate);
        const result = receiver.process({block:{I,Q,frequency:6070000},config});
        assert.ok(result.drm);
        assert.equal(result.restart,i===0);
        decoder.push(result.left,result.right,48000,r=>output.push(r));
    }
    assert.ok(output.length>=2);
    output.forEach(check);
    assert.equal(output.at(-1).quality,100);
});

function iqPacket(seq,I,Q,little) {
    const packet = new Uint8Array(20+4*I.length), view = new DataView(packet.buffer);
    packet.set([83,78,68,8|(little?128:0)]);
    view.setUint32(4,seq,true);
    for (let i=0;i<I.length;i++) {
        view.setInt16(20+i*4,I[i]*32768,little);
        view.setInt16(22+i*4,Q[i]*32768,little);
    }
    return decodeKiwiMessage(packet.buffer);
}
test('KiwiSDR: I/Q mit GPS-Kopf, beide Bytefolgen und blockuebergreifende Nachfuehrung',()=>{
    assert.equal(kiwiTuning(6070000,'DRM',10000,600,12000),'SET mod=iq low_cut=-5000 high_cut=5000 freq=6070.000');
    assert.equal(decodeKiwiMessage(Uint8Array.of(83,78,68,8,0,0,0,0,0,0).buffer),null);
    const source = new DrmDemo(), decoder = new DrmDecoder(), output = [];
    const client = new KiwiClient({url:'http://localhost:8073',player:{play:()=>assert.fail('I/Q als Ton')},
        tuning:()=>({mode:'DRM',hz:6070000}),onIq:(i,q,rate,gap)=>{
            assert.ok(!gap);
            decoder.push(i,q,rate,r=>output.push(r));
        }});
    Object.assign(client,{resampler:{},inputRate:12000,started:true});
    for (let seq=0;seq<240;seq++) {
        const I = new Float32Array(256), Q = new Float32Array(I.length);
        source.read(I,Q,12000);
        const packet = iqPacket(seq,I,Q,seq%2);
        assert.ok(packet.I.every((x,j)=>Math.abs(x-I[j])<=1/32768));
        assert.ok(packet.Q.every((x,j)=>Math.abs(x-Q[j])<=1/32768));
        client.receive('SND',client.sound,packet,1044);
    }
    assert.ok(output.length>=2);
    output.forEach(check);
    decoder.reset();
    decoder.push(new Float32Array(38000),new Float32Array(38000),12000,r=>output.push(r));
    assert.equal(output.at(-1).locked,false);
    assert.equal(output.at(-1).quality,null);
});

test('DRM und DMR getrennt, 10 kHz Standard und explizite Katalogkennzeichnung',()=>{
    assert.equal(defaultFilterWidth('DRM',6070000),10000);
    assert.equal(stationMode({mode:'AM',format:'DRM'}),'DRM');
    const rows = parseEibi('header\n6070;0100-0200;;D;DRM Test;D;Eu;\n7285;1651-1758;Su-Fr;NZL;RNZ Pacific DIGITAL;E;Oc;r;\n7285;2000-2100;;NZL;RNZ Pacific;E;Oc;r;');
    assert.deepEqual(rows.map(stationMode),['DRM','DRM','AM']);
    assert.equal(stationWidth({mode:'DRM'}),10000);
    assert.equal(stationMode({mode:'DMR'}),'DMR');
});

test('SDC xHE-AAC: Mono mit 24 kHz, Trunkierung und ungueltige Codierung',()=>{
    assert.equal(Buffer.from(xheConfig(4,0,[0])).toString('hex'),'f94c26210000');
    assert.throws(()=>xheConfig(0,0,[0]),RangeError);
    assert.throws(()=>xheConfig(7,2,[255]),RangeError);
    const memory = new ArrayBuffer(100);
    const codec = usacBridge(()=>memory);
    assert.equal(codec.configure(4,0,0,1),true);
    codec.close();
});

test('xHE-AAC vom DRM30-Signal bis zu Mono-PCM mit 24 kHz, auch nach Programmauswahl',()=>{
    const raw = new Int8Array(readFileSync(new URL('./fixtures/drm-b-xhe.iq8',import.meta.url)));
    const decoder = new DrmDecoder(), output = [];
    const I = new Float32Array(5000);
    const Q = new Float32Array(I.length);
    for (let k=0;k<16;k++) {
        for (let i=0;i<I.length;i++) {
            const j = (k*I.length+i)*2 % raw.length;
            I[i] = raw[j]/128; Q[i] = raw[j+1]/128;
        }
        decoder.push(I,Q,12000,r=>output.push(r));
        if (k===9) decoder.select(0x0d0123);
    }
    assert.ok(output.length>=3);
    for (const r of output) {
        assert.equal(r.services[0].codec,'xHE-AAC');
        assert.equal(r.rate,24000);
        assert.equal(r.channels,1);
        assert.equal(r.quality,100);
        assert.ok(r.pcm.some(v=>Math.abs(v)>500));
    }
    assert.equal(output.at(-1).decoded,27);
});
