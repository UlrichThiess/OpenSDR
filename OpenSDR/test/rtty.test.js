import test from 'node:test';
import assert from 'node:assert/strict';
import { RttyDecoder, rttyProfiles, dwdSignal, rttyTones, Ita2 } from '../src/rtty.js';
import { AnalogCore } from '../src/analog-core.js';
import { DemoSource } from '../src/demo.js';
import { kiwiTuning } from '../src/kiwi-client.js';
import { audioFilterSections, filterResponseDb } from '../src/audio-filter.js';
import { fixedAudioFilterFavorites, audioFilterFavoriteDetails } from '../src/audio-filter-presets.js';
import { normalizePreferences } from '../src/preferences.js';

// Unabhaengige ITA2-Prueffolge mit Buchstaben- und Ziffernumschaltung.
const codes = [31,17,14,17,14,4,9,19,9,4,27,19,31,4,22,6,12,12,1,25,1,10,26,8,8,2,
    9,9,20,27,10,7,4,23,10,7,12,1,31,4,15,20,17,8,2,12,12,12,12,8,2];
const expected = 'ZCZC DWD 2 PINNEBERG\nDDH47 147,3 KHZ\nNNNN\n';
function samples(profile,rate,sign=1,offset=0,noise=0,stop=3) {
    const bits = [1,1,1,1,1,1];
    for (const code of codes) {
        bits.push(0,0);
        for (let i=0;i<5;i++) bits.push((code>>i)&1,(code>>i)&1);
        for (let i=0;i<stop;i++) bits.push(1);
    }
    bits.push(1,1,1,1);
    let phase = .2, seed = 41;
    return Float32Array.from({length:Math.floor(bits.length*rate/(2*profile.baud))},(_,n)=>{
        const bit = bits[Math.floor(n*2*profile.baud/rate)];
        phase += 2*Math.PI*(600+offset+sign*(bit-.5)*profile.shiftHz)/rate;
        seed = (1664525*seed+1013904223)>>>0;
        return .5*Math.sin(phase)+noise*(seed/4294967296-.5);
    });
}

test('ITA2 mit CR CR LF, FIGS und LTRS, Ziffern und Satzzeichen',()=>{
    const ita = new Ita2();
    assert.equal(codes.map(n=>ita.read(n)).join(''),expected);
    assert.equal([27,23,19,1,10,16,21,7,6,24,22,28,29,30,31,1].map(n=>ita.read(n)).join(''),'1234567890./=E');
});

test('RTTY erkennt beide Polaritaeten, abweichenden Takt, Blockgrenzen und 1,5 oder 2 Stoppbits',()=>{
    for (const p of rttyProfiles) for (const sign of [-1,1]) {
        const rate = sign>0 ? 11999.9375 : 48000;
        const signal = samples(p,rate,sign,sign*6,.16,sign>0 ? 3 : 4);
        const decoder = new RttyDecoder(rate,p);
        let text = '';
        for (let i=0;i<signal.length;i+=509) text += decoder.push(signal.subarray(i,i+509));
        assert.equal(text,expected,JSON.stringify({p,sign,text}));
        assert.equal(decoder.lock,sign);
    }
});

test('DDH47 findet beim Einstieg mitten im Text die richtige Polaritaet',()=>{
    const p = dwdSignal(147300);
    for (const sign of [-1,1]) {
        const input = samples(p,12000,sign,6,.25);
        for (const bit of [27,64,108,162,170]) {
            const decoder = new RttyDecoder(12000,p);
            const text = decoder.push(input.subarray(bit*240));
            assert.ok(text.endsWith('147,3 KHZ\nNNNN\n'),text);
            assert.equal(decoder.lock,sign);
        }
    }
});

test('RTTY verwirft Stille, Dauertraeger und Rauschen und synchronisiert sich erneut',()=>{
    const p = dwdSignal(147300), decoder = new RttyDecoder(12000,p);
    const silence = new Float32Array(36000);
    assert.equal(decoder.push(silence),'');
    assert.equal(decoder.push(Float32Array.from(silence,(_,i)=>Math.sin(i*2*Math.PI*557.5/12000))),'');
    let seed=5;
    assert.equal(decoder.push(Float32Array.from(silence,()=>((seed=(seed*16807)%2147483647)/2147483647)-.5)),'');
    assert.equal(decoder.push(samples(p,12000)),expected);
    assert.equal(decoder.push(silence),'');
    assert.equal(decoder.lock,0);
    assert.equal(decoder.push(samples(p,12000,-1)),expected);
});

test('RTTY-Tonpaare und passende Audiofilter passen zu HF-Mitte, KiwiSDR und Empfaengerprofil',()=>{
    const p = dwdSignal(147300);
    assert.equal(kiwiTuning(147300,'RTTY',250,950),'SET mod=cw low_cut=475 high_cut=725 freq=146.700');
    assert.deepEqual(rttyTones(p),[557.5,642.5]);
    assert.deepEqual(rttyTones(dwdSignal(11039000)),[375,825]);
    assert.equal(normalizePreferences({mode:'RTTY',controls:{bandwidth:250}}).mode,'RTTY');
    for (const profile of rttyProfiles) {
        const presets = fixedAudioFilterFavorites(profile).filter(row=>row.name.startsWith('RTTY '));
        assert.equal(presets.length,3);
        for (const preset of presets) {
            const sections = audioFilterSections(preset.filter);
            const tones = rttyTones(profile);
            assert.deepEqual(preset.filter.bands.map(b=>b.frequency),tones);
            for (const hz of tones) assert.ok(Math.abs(filterResponseDb(sections,hz)) < .03);
            assert.ok(filterResponseDb(sections,600)<-25);
            if (profile.shiftHz===85) assert.match(audioFilterFavoriteDetails(preset),/557,5 Hz[\s\S]+642,5 Hz/);
        }
    }
});

test('Testsignal durchlaeuft I/Q-Demodulation und RTTY vor dem Audiofilter',async()=>{
    const source = new DemoSource(()=>'RTTY');
    await source.setCenterFrequency(147300);
    await source.startReceiving();
    const core = new AnalogCore(), decoder = new RttyDecoder(48000,dwdSignal(147300));
    const config = { rate:1024000, outputRate:48000, controls:{'cw-tone':1050}, mode:{scheme:'CW',rtty:true,bandwidth:250},
        filter:{bypass:false,gain:-96}, rdsEnabled:false };
    let text='';
    try {
        for (let i=0;i<92;i++) {
            source.nextAt = 0;
            const block = await source.readSamples(51200);
            const result = core.process({block,config});
            text += decoder.push(result.rtty);
        }
        assert.match(text,/RYRY OPENSDR TEST 12345/);
    } finally { await source.close(); }
});
