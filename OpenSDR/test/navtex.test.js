import test from 'node:test';
import assert from 'node:assert/strict';
import { NavtexDecoder, navtexWidth } from '../src/navtex/decoder.js';
import { NavtexDemo, navtexBits } from '../src/navtex/demo.js';
import { navtexRows, withNavtex } from '../src/navtex/stations.js';
import { AnalogCore } from '../src/analog-core.js';
import { navtexPassband } from '../src/audio-filter-presets.js';
import { kiwiTuning } from '../src/kiwi-client.js';
import { defaultFilterWidth } from '../src/bandwidth.js';
import { bandForStation, bandSettings, bands } from '../src/bands.js';
import { isOnAir, matchingStations, stationMode } from '../src/stations.js';
import { stationHelp, stationModeLabel } from '../src/station-view.js';
import { stationIndex, dialPlan, dialEntries, modeAtFrequency } from '../src/radio-dial-data.js';

function audio(bits,rate,offset=0,sign=1,drift=0) {
    let phase = 0, seed = 1342;
    const length = rate*(1+drift)/100;
    return Float32Array.from({length:Math.floor(bits.length*length)},(_,i)=>{
        seed = (1664525*seed+1013904223)>>>0;
        phase += 2*Math.PI*(1700+offset+sign*(bits[Math.floor(i/length)]?85:-85))/rate;
        return .4*Math.cos(phase)+.25*(seed/2**32-.5);
    });
}
function decode(samples,rate) {
    let text = '';
    const decoder = new NavtexDecoder(rate,ch=>{text+=ch;});
    for (let i=0;i<samples.length;i+=371) decoder.push(samples.subarray(i,i+371));
    return {text,decoder};
}

test('NAVTEX · ITU-R M.476, B vor Y, Fehlerkorrektur bei gestoerter Erst- und Zweitsendung',()=>{
    // Unabhaengig vom Testsender. DX Z C Z C mit je zwei folgenden
    // DX-Zeichen vor der zweiten Aussendung desselben Zeichens.
    const words = [...Array(8).fill('YBBYYBB BBBBYYY'),
        'BBYYYBY BBBBYYY', 'BYBBBYY BBBBYYY','BBYYYBB BBYYYBB',
        'BYBBBYY BYBBBYB','YBBYYBB BBYYYBB','YBBYYBB BYBBBYY','YBBYYBB BBBBYYY'];
    const bits = Array.from(words.join('').replaceAll(' ',''),x=>Number(x==='B'));
    const {text,decoder} = decode(audio(bits,12000),12000);
    assert.equal(text,'ZCZC');
    assert.ok(decoder.locked && decoder.quality>60 && decoder.quality<97);
});

test('NAVTEX · FSK mit Versatz, Taktfehler, Paketgrenzen, umgekehrten Toenen und Sendepause',()=>{
    const message = 'ZCZC LE28\r\nTEST 1013 HPA / 54-45N 007-12E\r\nNNNN\r\n';
    for (const [rate,offset,sign] of [[12000,-22,-1],[44100,15,1],[48000,22,-1]]) {
        const bits = navtexBits(message);
        const samples = audio(bits,rate,offset,sign,.0003);
        const {text,decoder} = decode(samples.subarray(Math.floor(.347*rate)),rate);
        assert.equal(text,message.replaceAll('\r',''));
        assert.ok(decoder.quality>=65);
        decoder.push(new Float32Array(rate*2));
        assert.equal(decoder.quality,0);
        assert.equal(decoder.locked,false);
    }
});

test('NAVTEX · Einstieg mitten im Text, Rauschen und Dauerton liefern keine Meldung',()=>{
    const samples = audio(navtexBits('WEATHER FORECAST GERMAN BIGHT NORTHEAST FORCE SIX\r\nNNNN\r\n'),12000);
    assert.match(decode(samples.subarray(12000*3),12000).text,/GERMAN BIGHT NORTHEAST FORCE SIX\nNNNN/);
    let seed = 1;
    const noise = Float32Array.from({length:360000},()=>((seed=(seed*1664525+1013904223)>>>0)/2**32-.5));
    for (const signal of [noise,noise.map((_,i)=>Math.sin(i*2*Math.PI*1785/12000)),new Float32Array(36000)]) {
        const {text,decoder} = decode(signal,12000);
        assert.equal(text,'');
        assert.equal(decoder.quality,0);
    }
});

test('NAVTEX · I/Q-Testsignal durch CW-Demodulator und Audiofilter, Kiwi auf identischer Kanalmitte',()=>{
    const demo = new NavtexDemo(), core = new AnalogCore();
    let text = '';
    const decoder = new NavtexDecoder(48000,ch=>{text+=ch;});
    const config = {rate:240000,outputRate:48000,controls:{'cw-tone':1050},
        mode:{scheme:'CW',bandwidth:navtexWidth,navtex:true},filter:navtexPassband().filter,rdsEnabled:false};
    for (let i=0;i<96;i++) {
        const I = new Float32Array(24000), Q = new Float32Array(I.length);
        demo.read(I,Q,config.rate);
        decoder.push(core.process({block:{I,Q,frequency:518000},config}).left);
    }
    assert.match(text,/ZCZC ZE01\nOPENSDR NAVTEX TEST 12345\nNNNN\n/);
    assert.equal(defaultFilterWidth('NAVTEX',490000),340);
    assert.equal(kiwiTuning(490000,'NAVTEX',340,750),'SET mod=cw low_cut=1530 high_cut=1870 freq=488.300');
});

const directory = navtexRows();
const index = stationIndex(directory), plan = dialPlan('1','DE');
const utc = hm=>new Date('2026-12-29T'+hm+':00Z');
const pinneberg = (khz,hm)=>matchingStations(directory,{query:'navtex Pinneberg',date:utc(hm)}).some(r=>r.khz===khz);
test('NAVTEX · getrennte Frequenzfenster, Sendezeiten und Kennungen',()=>{
    assert.ok(directory.length>250);
    assert.equal(new Set(directory.map(row=>row.khz+' '+row.station)).size,directory.length);
    assert.deepEqual([...new Set(directory.map(r=>r.khz))],[424,486,490,518,4209.5]);
    const band = bands.find(b=>b.id==='marine-navtex');
    assert.equal(bandSettings(band,1024000).hz,518000);
    assert.notEqual(bandForStation(bands,550000,'AM')?.id,band.id);
    for (const row of directory) {
        const hz = row.khz*1000;
        assert.equal(bandForStation(bands,hz,row.mode,row.band)?.id,band.id);
        assert.equal(stationMode(row),'NAVTEX');
        assert.equal(stationModeLabel(row),'NAVTEX');
        assert.match(row.navtex.id,/^[A-X]$/);
        assert.match(row.country,/^[A-Z]{2}$/);
        assert.ok(row.navtex.starts.length>0);
        assert.ok(row.navtex.starts.every((t,i,ts)=>Number.isInteger(t)&&t>=0&&t<1440&&(!i||t>ts[i-1])),row.station);
        assert.ok(row.sites.every(({lat,lon})=>Math.abs(lat)<=90&&Math.abs(lon)<=180));
        assert.match(stationHelp(row),/UTC/);
    }
    assert.ok(pinneberg(490,'17:50') && pinneberg(490,'17:59'));
    assert.ok(!pinneberg(490,'18:00') && !pinneberg(490,'18:50'));
    assert.ok(pinneberg(518,'23:00') && !pinneberg(518,'22:59'));
    const taiwan = hm=>directory.filter(row=>row.country==='TW' && row.khz===518 && row.navtex.id==='P' && isOnAir(row,utc(hm)));
    assert.deepEqual(taiwan('02:35').map(r=>r.navtex.name),['Linyuan']);
    assert.deepEqual(taiwan('06:35').map(r=>r.navtex.name),['Chi-Lung (Keelung)']);
    const tiksi = directory.find(r=>r.navtex.name==='Tiksi');
    assert.equal(isOnAir(tiksi,utc('02:40')),false);
    assert.equal(isOnAir(tiksi,new Date('2026-10-30T02:40Z')),true);
});

test('NAVTEX · Gleichwellen und Zeitfilter auf der Radioskala entsprechen der Senderliste',()=>{
    for (const khz of [424,486,490,518,4209.5]) {
        const hz = khz*1000, now = utc('03:02');
        assert.equal(modeAtFrequency(hz,directory,plan,now),'NAVTEX');
        for (const currentOnly of [true,false]) {
            const rows = matchingStations(directory,{query:'NAVTEX',bounds:{min:hz,max:hz},date:now,currentOnly});
            const picks = dialEntries({min:hz-1,max:hz+1,hz,index,plan,query:'NAVTEX',country:'DE',now,currentOnly})
                .flatMap(group=>group.choices);
            assert.deepEqual(picks.map(r=>r.name).sort(),rows.map(r=>r.station).sort());
            assert.ok(picks.every(item=>item.target.hz===hz && item.width===340 && item.target.mode==='NAVTEX'));
            assert.ok(picks.every(item=>item.target.help.includes(item.target.station.navtex.schedule)));
        }
    }
    const hf = withNavtex([{khz:22376,station:'NRV NAVTEX Guam',start:150,end:160}])[0];
    assert.equal(stationMode(hf),'NAVTEX');
    assert.match(hf.station,/SITOR-B/);
});
