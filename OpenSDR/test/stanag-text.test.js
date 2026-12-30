import test from 'node:test';
import assert from 'node:assert/strict';
import { AnalogCore } from '../src/analog-core.js';
import { stanagPassband } from '../src/audio-filter-presets.js';
import { StanagDecoder } from '../src/stanag/decoder.js';
import { StanagDemo } from '../src/stanag/demo.js';
import { Output } from '../src/stanag/output.js';
import { stanagChannels, stanagScheme, stanagWidth } from '../src/stanag/channels.js';
import { stanagRows, withStanag } from '../src/stanag/stations.js';
import { channelSpan } from '../src/channel-span.js';
import { kiwiTuning } from '../src/kiwi-client.js';
import { passbandPosition } from '../src/rf-passband.js';
import { matchingBands, bandForStation } from '../src/bands.js';
import { matchingStations, stationMode, stationCovers } from '../src/stations.js';
import { stationModeLabel, stationHelp } from '../src/station-view.js';
import { dialEntries, dialPlan, stationIndex, stationWindow } from '../src/radio-dial-data.js';

function serial(codes,format='5n1',marks=false) {
    return codes.flatMap((code,i)=>{
        const bits=code.toString(2).padStart(format==='8n1'?8:5,'0').split('').reverse().map(Number);
        if (format==='5e1') bits.push(bits.reduce((a,b)=>a+b,0)%2);
        return [0,...bits,1,...Array(marks ? i%4 : 0).fill(1)];
    });
}
const sample=[31,10,21,10,21,4,27,23,19,1,16,22,4,31,3,25,14,8,8,2];

for (const format of ['5n1','5e1','8n1']) test('STANAG · '+format+' ueber Blockgrenzen mit Pausen und Zeichenwechsel',()=>{
    const ascii=format==='8n1';
    const codes=ascii ? Array.from(new TextEncoder().encode('TEST 12345 ABC\r\n')) : sample;
    const expected=ascii ? 'TEST 12345 ABC\n' : 'RYRY 12350 ABC\n';
    for (const marks of [false,true]) {
        const bits=serial(Array(8).fill(codes).flat(),format,marks);
        const out=new Output();
        for (let i=0;i<bits.length;i+=13) out.append(bits.slice(i,i+13));
        assert.equal(out.auto,format);
        assert.equal(out.text('auto'),expected.repeat(8));
        assert.equal(out.text(format),expected.repeat(8));
        assert.equal(out.text('hex').split(' ').length,Math.floor(bits.length/8));
    }
});

test('STANAG · Einstieg mitten im ITA2-Zeichen, mit und ohne Sendepausen',()=>{
    for (const format of ['5n1','5e1']) for (const marks of [false,true]) {
        const bits=serial(Array(8).fill(sample).flat(),format,marks);
        for (let offset=1;offset<bits.length/8;offset++) {
            const out=new Output();
            out.append(bits.slice(offset));
            assert.equal(out.auto,format);
            assert.ok(out.text('auto').endsWith('RYRY 12350 ABC\n'.repeat(2)));
        }
    }
});

test('STANAG · Fehlerhafte Paritaet, Stoppbit, Leeren und Empfangsluecken',()=>{
    const out=new Output();
    const wrong=serial([3],'5e1');
    wrong[6]^=1;
    out.append([...wrong,...serial([25],'5e1')]);
    assert.equal(out.text('5e1'),'B');
    out.gap();
    out.clear();
    out.append([0,1,1,0,0,0,0,1,1,1,1,1,1,1,...serial([31,3,27,23])]);
    assert.ok(out.text('5n1').endsWith('A1'));
    out.clear();
    out.append(serial([19]));
    assert.equal(out.text('5n1'),'2');
    out.append([0,0,0]);
    out.gap();
    out.append(serial([3]));
    assert.equal(out.text('5n1'),'2A');
});

test('STANAG · Auto behaelt bei Binaerdaten HEX und erkennt keine zufaelligen ITA2-Fragmente',()=>{
    const out=new Output();
    let x=47;
    for (let i=0;i<500;i++) {
        out.append(Array.from({length:128},()=>((x=Math.imul(x,1664525)+1013904223)>>>31)));
        assert.equal(out.auto,'hex');
    }
    assert.equal(out.bytes.length,4096);
});

test('STANAG · alle Kanaele aus Liste und Skala stimmen dasselbe Seitenband ab',()=>{
    const rows=matchingStations(withStanag(withStanag([])),{query:'STANAG 4285'});
    assert.equal(rows.length,stanagChannels.length);
    assert.ok(rows.length>=70);
    assert.equal(new Set(rows.map(r=>r.khz)).size,rows.length);
    assert.equal(matchingStations(rows,{query:'ITA2 FUJ 5e1'}).length,4);
    assert.ok(matchingStations(rows,{query:'STANAG CTA LSB'}).length>=10);
    assert.ok(matchingStations(rows,{query:'STANAG FUE'}).some(row=>row.khz===4295));
    const bands=matchingBands('all'), plan=dialPlan('1','DE'), index=stationIndex(stanagRows);
    for (const row of rows) {
        const {hz,side}=row.stanag;
        assert.equal(stationMode(row),'STANAG');
        assert.equal(stationModeLabel(row),'STANAG');
        assert.ok(stationHelp(row).includes('STANAG 4285 · '+side));
        assert.equal(bandForStation(bands,hz,'STANAG',row.band).id,'utility-stanag');
        const sign=side==='USB'?1:-1;
        assert.equal(stanagScheme(hz+75),side);
        assert.equal(kiwiTuning(hz,'STANAG',3300),'SET mod='+side.toLowerCase()+
            (sign>0 ? ' low_cut=100 high_cut=3300' : ' low_cut=-3300 high_cut=-100')+' freq='+row.khz.toFixed(3));
        assert.ok(stationCovers(row,hz) && stationCovers(row,hz+sign*3299));
        assert.ok(!stationCovers(row,hz-sign) && !stationCovers(row,hz+sign*3300));
        const bounds={min:hz+sign*1800-1,max:hz+sign*1800+1};
        assert.ok(stationWindow(index,bounds).includes(row));
        assert.equal(passbandPosition({mode:'STANAG',hz,bounds},stanagWidth).side,sign);
        const span=channelSpan('STANAG',hz,stanagWidth);
        assert.equal(span.high-span.low,3300);
        const entry=dialEntries({...bounds,hz,country:'DE',plan,index,query:'STANAG',data:{fm:[],air:[]}})
            .find(e=>e.target.hz===hz && e.target.mode==='STANAG');
        assert.ok(entry,row.station+' '+hz);
        assert.equal(entry.target.station,row);
    }
});

for (const [hz,format] of [[4295000,'5n1'],[4262000,'5n1'],[8646000,'5e1']]) {
    test('STANAG · '+hz+' Test-I/Q mit 600L durch Demodulator und Audiofilter',()=>{
        const demo=new StanagDemo(hz), core=new AnalogCore(), decoder=new StanagDecoder(48000), out=new Output();
        const config={rate:96000,outputRate:48000,controls:{'cw-tone':600},mode:{scheme:stanagScheme(hz),bandwidth:3300,squelch:0},
            filter:stanagPassband().filter,rdsEnabled:false};
        for (let i=0;i<130;i++) {
            const I=new Float32Array(9600), Q=new Float32Array(I.length);
            demo.read(I,Q,config.rate);
            const {left}=core.process({block:{I,Q,frequency:hz},config});
            out.append(decoder.push(left).bits);
        }
        assert.equal(decoder.channel.profile,'600L');
        assert.equal(out.auto,format);
        assert.match(out.text('auto'),/OPENSDR 4285\nOPENSDR 4285/);
    });
}
