import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HfdlDecoder } from '../src/hfdl/decoder.js';
import { parseFrame } from '../src/hfdl/packet.js';
import { HfdlAircraft } from '../src/hfdl/aircraft.js';
import { HfdlDemo, demoPacket, withFcs } from '../src/hfdl/demo.js';
import { groundStations, hfdlRows, hfdlFrequencies, withHfdl } from '../src/hfdl/stations.js';
import { AnalogCore } from '../src/analog-core.js';
import { hfdlPassband } from '../src/audio-filter-presets.js';
import { filterOffsets } from '../src/rf-passband.js';
import { kiwiTuning } from '../src/kiwi-client.js';
import { defaultFilterWidth } from '../src/bandwidth.js';
import { matchingStations, parseEibi, stationCovers, stationMode } from '../src/stations.js';
import { matchingBands, bandForStation } from '../src/bands.js';
import { dialEntries, dialPlan, stationIndex, stationWindow } from '../src/radio-dial-data.js';
import { stationCount, stationHelp, stationLanguage } from '../src/station-view.js';

test('HFDL ersetzt EiBi-Kanäle einmalig, behält Gleichwellen und stimmt auf USB ab',()=>{
    assert.equal(Object.keys(groundStations).length,16);
    assert.equal(hfdlFrequencies.length,105);
    const eibi=parseEibi(readFileSync(new URL('../public/eibi.csv',import.meta.url),'utf8'));
    const rows=matchingStations(withHfdl(withHfdl(eibi)),{query:'hfdl',band:'air'});
    assert.equal(rows.length,131);
    assert.equal(rows.filter(x=>x.hfdl===14).length,7);
    const bands=matchingBands('all'), band=bandForStation(bands,8942000,'HFDL','air');
    assert.equal(band.id,'air-hfdl');
    assert.ok(stationCount(rows.length,band).length<65);
    const index=stationIndex(rows);
    for (const row of hfdlRows) {
        const hz=row.khz*1000;
        assert.equal(stationMode(row),'HFDL');
        assert.equal(stationLanguage(row),'HFDL');
        assert.ok(stationCovers(row,hz+2999) && !stationCovers(row,hz-1) && !stationCovers(row,hz+3000));
        assert.ok(stationWindow(index,{min:hz+1500,max:hz+1550}).some(x=>x.hfdl===row.hfdl));
    }
    const data=JSON.parse(readFileSync(new URL('../public/radio-dial-de.json',import.meta.url)));
    const channels=dialEntries({min:8943300,max:8943500,country:'DE',plan:dialPlan('1','DE'),data,index});
    const tx=channels.find(entry=>entry.target.mode==='HFDL')?.target;
    assert.equal(tx.hz,8942000);
    assert.match(stationHelp(tx.station),/Shannon/);
    assert.equal(defaultFilterWidth('HFDL',tx.hz),3000);
    assert.deepEqual(filterOffsets('HFDL',3000),{low:0,high:3000});
    assert.equal(kiwiTuning(tx.hz,'HFDL',3000),'SET mod=usb low_cut=100 high_cut=3000 freq=8942.000');
});

test('HFDL-Testsignal durch I/Q, USB, Audiofilter, WASM und Paketprüfung',()=>{
    const rate=240000,outputRate=48000,core=new AnalogCore(),demo=new HfdlDemo();
    const decoder=new HfdlDecoder(outputRate),result=[];
    const config={rate,outputRate,controls:{},mode:{scheme:'USB',bandwidth:3000,squelch:0},filter:hfdlPassband().filter,rdsEnabled:false};
    for (let i=0;i<rate*2.7;i+=8192) {
        const I=new Float32Array(8192),Q=new Float32Array(8192);
        demo.read(I,Q,rate);
        result.push(...decoder.push(core.process({block:{I,Q,frequency:8942000},config}).left));
    }
    assert.equal(result.length,1);
    const [item]=result;
    assert.equal(item.bitRate,600);
    assert.equal(item.call,'TST001');
    assert.equal(item.gs,7);
    assert.ok(item.quality>95);
    assert.ok(Math.abs(item.lat-48)<.001 && Math.abs(item.lon-7.6)<.001);
});

test('HFDL 12 kHz in unregelmäßigen Blöcken, Stille und Neustart nach Empfangslücke',()=>{
    const v=new Float32Array(36000);
    new HfdlDemo().read(v,v.slice(),12000);
    const decoder=new HfdlDecoder(12000);
    const rows=[];
    for (let i=0;i<v.length;i+=701) rows.push(...decoder.push(v.subarray(i,i+701)));
    assert.equal(rows.length,1);
    assert.equal(new HfdlDecoder(12000).push(v.subarray(12000)).length,0);
    assert.deepEqual(decoder.push(new Float32Array(120000)),[]);
});

test('CRC für MPDU, LPDU und SPDU getrennt, mehrere Empfänger pro Uplink',()=>{
    const spdu=new Uint8Array(64);
    spdu[1]=0x87;
    spdu[53]=52;
    const valid=Uint8Array.from(withFcs(spdu));
    assert.deepEqual(parseFrame(valid),[{gs:7,kind:'SPDU',version:52}]);
    valid[8]^=1;
    assert.deepEqual(parseFrame(valid),[]);
    for (const offset of [2,8,13,57]) {
        const damaged=demoPacket();
        damaged[offset]^=1;
        assert.deepEqual(parseFrame(damaged),[]);
    }
    const p=demoPacket(-32,-61);
    const [item]=parseFrame(p);
    assert.ok(Math.abs(item.lat+32)<.001 && Math.abs(item.lon+61)<.001);
    for (let i=0;i<p.length;i++) assert.deepEqual(parseFrame(p.subarray(0,i)),[]);
    const a=withFcs([0x9f,0x3c,0x48,0x2c,33,0,0,0]);
    const b=withFcs([0x9f,0x3c,0x48,0x3c,34,0,0,0]);
    const up=Uint8Array.from([...withFcs([0x11,7,255,16,a.length-1,255,16,b.length-1]),...a,...b]);
    assert.deepEqual(parseFrame(up).map(m=>[m.ac,m.icao]),[[33,'3C1234'],[34,'3C123C']]);
    up[12]^=1;
    assert.deepEqual(parseFrame(up).map(m=>m.ac),[34]);
});

test('libacars liest synthetischen ADS-C-Basisbericht und prüft beide inneren Prüfsummen',()=>{
    const decoder=new HfdlDecoder(12000);
    function report(body,flip=0) {
        const msg=new TextEncoder().encode('2.D-TEST!B61\x02001ATST001'+body+'\x03');
        let crc=0;
        for (const b of msg) {
            crc^=b;
            for (let i=0;i<8;i++) crc=crc&1 ? (crc>>1)^0x8408 : crc>>1;
        }
        const payload=withFcs([0x1d,255,255,1,...msg,(crc&255)^flip,crc>>8,127]);
        const header=withFcs([7,0x87,42,0,3,0,payload.length-1]);
        return parseFrame(Uint8Array.from([...header,...payload]),(data,down)=>decoder.decodeAcars(data,down));
    }
    const body='TEST.ADS.D-TEST072000004000088B800000AFD2';
    const [r]=report(body);
    assert.deepEqual([r.kind,r.call,r.registration,r.lat,r.lon,r.altitude],['ADS-C','TST001','D-TEST',45,11.25,35000]);
    assert.equal(report(body.slice(0,-1)+'3')[0]?.lat,undefined);
    assert.deepEqual(report(body,1),[]);
});

test('Temporäre IDs gelten pro Bodenstation, Positionsverlauf enthält nur empfangene Punkte',()=>{
    const model=new HfdlAircraft();
    model.receive({kind:'SPDU',gs:7},1);
    assert.deepEqual(model.snapshot(2),[]);
    const confirm={gs:7,ac:42,link:'CONFIRM',icao:'3C1234'};
    model.receive(confirm,3);
    const [fix]=parseFrame(demoPacket());
    model.receive(fix,4);
    model.receive(fix,5);
    model.receive({...fix,lon:8},6);
    model.receive({...confirm,gs:1,icao:'A00001'},7);
    const rows=model.snapshot(8);
    assert.equal(rows.length,2);
    assert.equal(rows[0].trail.length,2);
    assert.equal(rows[1].lat,undefined);
    model.receive({...confirm,icao:'A00002'},9);
    assert.equal(model.snapshot(10).at(-1).lat,undefined);
    assert.deepEqual(model.snapshot(31*60*1000),[]);
});
