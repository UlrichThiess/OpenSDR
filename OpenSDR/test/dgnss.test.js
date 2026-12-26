import test from 'node:test';
import assert from 'node:assert/strict';
import { RtcmStream } from '../src/dgnss/rtcm.js';
import { DgnssDecoder } from '../src/dgnss/decoder.js';
import { DgnssDemo } from '../src/dgnss/demo.js';
import { initDgnss } from '../src/dgnss/view.js';
import { AnalogCore } from '../src/analog-core.js';
import { dgnssPassband } from '../src/audio-filter-presets.js';
import { kiwiTuning } from '../src/kiwi-client.js';
import { normalizePreferences } from '../src/preferences.js';
import { normalizeFavorites } from '../src/favorites.js';
import { signal, telegram } from './dgnss-signal.js';

function parse(bits) {
    const stream = new RtcmStream();
    return bits.map(b=>stream.push(b)).filter(Boolean);
}

test('RTCM 2: alle Vorbits, Invertierung, Wortgrenzen und Korrekturskalen',()=>{
    for (const seed of [[0,0],[0,1],[1,0],[1,1]]) {
        const bits = telegram({type:1,id:0,sequence:7,health:3,z:5999,
            bytes:[7,255,156,15,19, 224,0,50,253,42, 4,128,0,0,3]},seed.slice());
        telegram({type:6,bytes:[]},bits);
        for (const offset of [0,1,2]) {
            const [first,second] = parse(bits.slice(offset));
            assert.deepEqual(first,{type:1,id:0,sequence:7,health:3,z:5999,length:5,corrections:[
                {satellite:7,prc:-2,rrc:.03,udre:0,iod:19},
                {satellite:32,prc:16,rrc:-.096,udre:3,iod:42},
                {satellite:4,prc:null,rrc:null,udre:0,iod:3}
            ]});
            assert.equal(second.fill,true);
        }
    }
});

test('RTCM 2: jedes einzelne gekippte Bit verwirft den Rahmen, danach erneute Synchronisation',()=>{
    const clean = telegram();
    for (let k=2;k<clean.length;k++) {
        const bits = clean.slice();
        telegram({sequence:1},bits);
        telegram({sequence:2},bits);
        bits[k] ^= 1;
        const valid = parse(bits).filter(f=>!f.error);
        assert.ok(!valid.some(f=>f.sequence===0),'Bit '+k);
        assert.equal(valid.at(-1)?.sequence,2,'Bit '+k);
    }
    assert.deepEqual(parse(clean.slice(0,-1)),[]);
    assert.equal(parse(telegram({type:3}))[0].error,'length');
    assert.equal(parse(telegram({z:6000}))[0].error,'header');
    assert.equal(parse(telegram({bytes:[0,0,0]}))[0].error,'length');
    assert.equal(parse(telegram({type:16,bytes:[65,66,67]}))[0].text,'ABC');
    assert.deepEqual(parse(telegram({type:3,bytes:[0,0,0,100,255,255,255,56,0,0,1,44]}))[0].ecef,[1,-2,3]);
    assert.deepEqual(parse(telegram({type:59,bytes:[1,2,3]}))[0].words,[0x010203]);
    assert.equal(parse(telegram({type:34,bytes:[]}))[0].fill,true);
    assert.equal(parse(telegram({type:31}))[0].corrections[0].tb,19);
});

function decode(samples,fs) {
    const events = [], decoder = new DgnssDecoder(fs,e=>events.push(e));
    for (let pos=0;pos<samples.length;pos+=619) decoder.push(samples.subarray(pos,pos+619));
    return events;
}

for (const rate of [100,200]) {
    test('Synthetisches MSK '+rate+' bit/s: versetzter Takt, Rauschen, Frequenzfehler, Polaritaet',()=>{
        const bits = [0,1,0,1,1,1,0];
        for (let sequence=0;sequence<8;sequence++) telegram({sequence},bits);
        for (const fs of [12000,44100,48000]) {
            for (const sign of [-1,1]) {
                const frames = decode(signal(bits,rate,fs,{noise:.08,offset:3,sign}),fs);
                assert.deepEqual(frames.map(f=>f.sequence),[0,1,2,3,4,5,6,7],fs+' Hz, '+sign);
                assert.ok(frames.every(f=>f.rate===rate && f.id===1001 && f.contrast>.8));
            }
        }
        bits[7+120+82] ^= 1;
        const frames = decode(signal(bits,rate,12000),12000);
        assert.deepEqual(frames.map(f=>f.error || f.sequence),[0,'parity',2,3,4,5,6,7]);
    });

    test('Synthetische I/Q-Demo '+rate+' bit/s durch AnalogCore, CW und Audiofilter',()=>{
        const demo = new DgnssDemo(), core = new AnalogCore(), events = [];
        const decoder = new DgnssDecoder(48000,e=>events.push(e));
        const config = {rate:240000,outputRate:48000,controls:{'cw-tone':1050},
            mode:{scheme:'CW',bandwidth:500,dgnss:true},filter:dgnssPassband().filter,rdsEnabled:false};
        const frequency = rate===100 ? 293500 : 284000;
        for (let i=0;i<4600/rate;i++) {
            const I = new Float32Array(24000), Q = new Float32Array(24000);
            demo.read(I,Q,config.rate,frequency);
            decoder.push(core.process({block:{I,Q,frequency},config}).left);
        }
        assert.ok(events.every(e=>e.id===1001 && e.rate===rate));
        assert.ok(events.some(e=>e.type===9 && e.corrections[0].prc===-2));
        assert.ok(events.some(e=>e.type===16 && e.text==='OPENSDR TEST'));
    });
}

test('Stille, reiner Traeger und Rauschen ergeben keine RTCM-Telegramme',()=>{
    const samples = new Float32Array(12000*20);
    assert.deepEqual(decode(samples,12000),[]);
    let seed = 92;
    for (let i=0;i<samples.length;i++) samples[i] = Math.sin(i*Math.PI/10);
    assert.deepEqual(decode(samples,12000),[]);
    for (let i=0;i<samples.length;i++) samples[i] = ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2147483648-1);
    assert.deepEqual(decode(samples,12000).filter(f=>!f.error),[]);
});

test('DGNSS-Fenster trennt Testsignal, Frequenz, Empfangsluecken, Quelle und Stopp',()=>{
    const nodes = {}, $ = id=>nodes[id] ??= {dataset:{},style:{setProperty(){}},setAttribute(k,v){this[k]=v;}};
    let opened = 0;
    const view = initDgnss({$,reveal:()=>opened++});
    const state = {mode:'DGNSS',playing:true,hz:293500};
    const bits = telegram();
    telegram({sequence:2},bits);
    const audio = signal(bits,100,12000);
    try {
        view.sync(state,'demo');
        view.receive(audio,12000,0);
        assert.equal(opened,1);
        assert.match($('dgnss-caption').textContent,/Testsignal/);
        assert.match($('dgnss-station').textContent,/ID 1001 · Typ 9/);
        assert.match($('dgnss-stats').textContent,/OK 2 · Fehler 0 · Lücken 1/);
        assert.ok(Number($('dgnss-quality')['aria-valuenow'])>80);
        view.receive(audio.subarray(0,100),12000,1);
        assert.equal($('dgnss-status').dataset.state,'lost');
        assert.equal($('dgnss-quality').textContent,'0 %');
        view.receive(audio,12000,1);
        view.sync(state,'kiwi');
        assert.equal($('dgnss-data').textContent,'');
        view.receive(audio,12000,false);
        assert.equal($('dgnss-caption').textContent,'100 bit/s');
        view.sync({...state,hz:284000},'kiwi');
        assert.equal($('dgnss-station').textContent,'');
    } finally { view.sync(state,'kiwi',false); }
    view.receive(audio,12000,false);
    assert.equal($('dgnss-status').dataset.state,'stopped');
    const favorite = {name:'Iffezheim',hz:293500,mode:'DGNSS'};
    assert.equal(normalizePreferences(favorite).mode,'DGNSS');
    assert.deepEqual(normalizeFavorites([favorite]),[favorite]);
    assert.equal(kiwiTuning(293500,'DGNSS',100,1050),'SET mod=cw low_cut=550 high_cut=650 freq=292.900');
    assert.equal(kiwiTuning(293500,'DGNSS',null,1050),'SET mod=cw low_cut=350 high_cut=850 freq=292.900');
});

test('Synthetische Langzeitfolge: 50 ppm Taktabweichung, Rauschen und bis zu 5 Hz Frequenzversatz',()=>{
    const bits = [1,0,1,1,1,1,1,0,0,0,1,0];
    for (let i=0;i<200;i++) {
        telegram({sequence:i%8,z:i+1,type:9,id:55,bytes:[1,i,45,2,7,22,23,i,30,1,7,i,26,0,3]},bits);
    }
    for (const rate of [100,200]) {
        for (const offset of [0,-5,5]) {
            const events = [], decoder = new DgnssDecoder(12000,e=>events.push(e));
            const samples = signal(bits,rate,12000.6,{offset,noise:.15,delay:.72});
            for (let i=0;i<samples.length;i+=481) decoder.push(samples.subarray(i,i+481));
            assert.equal(events.length,200);
            for (const [i,f] of events.entries()) {
                assert.deepEqual([f.rate,f.id,f.type,f.sequence,f.z],[rate,55,9,i%8,i+1]);
                assert.equal(f.corrections[1].prc,(23*256+i)*.02);
            }
        }
    }
});
