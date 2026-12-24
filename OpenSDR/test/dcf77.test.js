import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Dcf77Decoder, decodeMinute } from '../src/dcf77/decoder.js';
import { Dcf77Demo } from '../src/dcf77/demo.js';
import { parseEibi, stationMode, stationWidth, stationMatcher } from '../src/stations.js';
import { stationHelp, stationLanguage } from '../src/station-view.js';
import { kiwiTuning } from '../src/kiwi-client.js';
import { dialEntries, dialPlan, modeAtFrequency } from '../src/radio-dial-data.js';
import { normalizePreferences } from '../src/preferences.js';
import { normalizeFavorites } from '../src/favorites.js';

// Donnerstag, 24.12.2026 12:35 MEZ. Bitpositionen nach PTB, niederwertiges Bit zuerst.
const frame = Array.from({length:59},(_,i)=>Number([18,20,21,23,25,26,30,33,38,41,44,46,49,51,52,55].includes(i)));
test('DCF77 kontrolliert Paritaet, Bereich, Zeitzone, Wochentag und Schaltsekunde',()=>{
    const result = decodeMinute(frame);
    assert.equal(result?.utc,Date.UTC(2026,11,24,11,35));
    assert.equal(result?.local,Date.UTC(2026,11,24,12,35));
    const flip = (...ids) => frame.map((bit,i)=>bit^Number(ids.includes(i)));
    assert.equal(decodeMinute(flip(17,18)).utc,Date.UTC(2026,11,24,10,35));
    for (const i of [0,17,18,20,...Array.from({length:38},(_,k)=>k+21)]) assert.equal(decodeMinute(flip(i)),null,String(i));
    for (const ids of [[42,58],[24,28],[32,33],[36,37,39,58]]) assert.equal(decodeMinute(flip(...ids)),null);
    assert.equal(decodeMinute([...frame,0]), null);
    assert.equal(decodeMinute([...flip(19),0])?.leap,true);
    assert.equal(decodeMinute([...flip(19),1]), null);
    assert.equal(decodeMinute(frame.slice(0,58)), null);
});

test('DCF77 Mainflingen startet den Decoder aus der Senderliste und der Radioskala',()=>{
    const rows = parseEibi(readFileSync(new URL('../public/eibi.csv',import.meta.url),'utf8')).filter(stationMatcher('DCF 77 Mainflingen'));
    assert.equal(rows.length,1);
    const [row] = rows;
    assert.equal(row.khz,77.5);
    assert.equal(stationMode(row),'DCF77');
    assert.equal(stationLanguage(row),'DCF77');
    assert.equal(stationWidth(row),100);
    assert.match(stationHelp(row),/77,5 kHz · DCF77/);
    const plan = dialPlan('1','DE');
    assert.equal(modeAtFrequency(77500,rows,plan),'DCF77');
    const dial = dialEntries({min:77000,max:78000,plan,index:rows,country:'DE',region:'1',query:'DCF77'});
    assert.equal(dial.flatMap(g=>g.choices)[0]?.target.mode,'DCF77');
    const p = {name:'DCF77',hz:77500,mode:'DCF77'};
    assert.deepEqual(normalizeFavorites([p]),[p]);
    assert.equal(normalizePreferences(p).mode,'DCF77');
    assert.equal(kiwiTuning(77500,'DCF77',6000,1000),'SET mod=cw low_cut=550 high_cut=650 freq=76.900');
});

test('DCF77 erkennt die Folgeminute mit Versatz, Rauschen und schwankender Feldstaerke',()=>{
    for (const rate of [44100,48000]) {
        const events = [], decoder = new Dcf77Decoder(rate,e=>events.push(e));
        let phase = 0, seed = 43;
        for (let second=-3;second<=60;second++) {
            const samples = new Float32Array(rate);
            const low = second===-1 || second===59 ? 0 : (1+(frame[second]||0))*rate/10;
            for (let i=0;i<rate;i++) {
                seed = (1664525*seed+1013904223)>>>0;
                phase += 2*Math.PI*606/rate;
                samples[i] = Math.sin(phase)*(i<low ? .15 : 1)*(.5+.18*Math.cos(second/3))+.11*(seed/2147483648-1);
            }
            for (let i=0;i<rate;i+=1793) decoder.push(samples.subarray(i,i+1793));
        }
        assert.equal(events.at(-1)?.clock?.utc,Date.UTC(2026,11,24,11,35));
        decoder.push(new Float32Array(rate));
        assert.equal(events.at(-1).status,'lost');
    }
});

test('DCF77 durch den gesamten I/Q-, CW- und Filterpfad mit abweichender Hoerton-Einstellung',async()=>{
    const { AnalogCore } = await import('../src/analog-core.js');
    const { dcfPassband } = await import('../src/audio-filter-presets.js');
    const demo = new Dcf77Demo(), core = new AnalogCore(), events=[];
    const decoder = new Dcf77Decoder(48000,e=>events.push(e));
    const config={rate:240000,outputRate:48000,controls:{'cw-tone':1050},
        mode:{scheme:'CW',bandwidth:100,dcf77:true},filter:dcfPassband().filter,rdsEnabled:false};
    for (let i=0;i<64*10;i++) {
        const I = new Float32Array(24000), Q = new Float32Array(24000);
        demo.read(I,config.rate);
        decoder.push(core.process({block:{I,Q,frequency:77500},config}).left);
    }
    assert.equal(events.at(-1)?.clock?.utc,Date.UTC(2026,11,24,11,35),JSON.stringify(events.slice(-2)));
});
