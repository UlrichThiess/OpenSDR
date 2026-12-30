import { HfdlActivity } from '../src/hfdl/activity.js';
import { paintDial } from '../src/radio-dial.js';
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
import { markHfdl, stationCount, stationHelp, stationLanguage } from '../src/station-view.js';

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
    assert.deepEqual([item.kind,item.altitude,item.speed,item.track,item.hourSeconds],['ADS-C',35000,480,90,0]);
    const model=new HfdlAircraft();
    model.receive(item,0);
    const [row]=model.snapshot(0);
    assert.match(row.reportText,/^↓ 01\.01\.1970 00:00:00 UTC · ADS-C · Shannon/);
    assert.match(row.reportText,/35000 ft · 480 kn · 90°/);
    assert.doesNotMatch(row.reportText,/TEST\.ADS/);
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
    assert.deepEqual(parseFrame(valid),[{gs:7,kind:'SPDU',version:52,stations:[{id:7,mask:0}]}]);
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
    function report(body,flip=0,label='B6') {
        const msg=new TextEncoder().encode('2.D-TEST!'+label+'1\x02001ATST001'+body+'\x03');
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
    assert.equal(report(body.slice(0,-1)+'3')[0]?.message,undefined);
    assert.match(r.message,/Basic report/);
    const [text]=report('GATE 14\r\nCALL OPS',0,'H1');
    assert.equal(text.message,'GATE 14\nCALL OPS');
    assert.deepEqual(report(body,1),[]);
    assert.equal(r.hourSeconds,0);
    const cruise='STABLE CRUISE REPORT AID:000000 TAT: -88 SAT: -385 ALT: 34004 MACH:0795';
    const [h1]=report(cruise,0,'H1');
    assert.equal(h1.altitude,34004);
    assert.equal(h1.speed,undefined);
    assert.equal(report(cruise.slice(7),0,'H1')[0].altitude,undefined);
    assert.equal(report(cruise)[0].altitude,undefined);
    assert.deepEqual(report(cruise,1,'H1'),[]);
});

test('HFDL berechnet über Mitternacht aus der Bordzeit, übermittelte Werte haben Vorrang',()=>{
    const [a]=parseFrame(demoPacket(0,179.5,86100));
    const frequency=demoPacket(0,-179.5,300).slice(9,25);
    frequency[2]=0xd5;
    const packet=withFcs(frequency);
    const [b]=parseFrame(Uint8Array.from([...withFcs([7,0x87,42,0,3,0,packet.length-1]),...packet]));
    assert.deepEqual([a.kind,a.utcSeconds,b.kind,b.utcSeconds],['Performance',86100,'Frequency',300]);
    const model=new HfdlAircraft();
    model.receive(a,0);
    model.changeChannel();
    const update=model.receive({...b,gs:2,ac:5},100);
    const [row]=model.snapshot(100);
    assert.equal(Math.round(row.speed),360);
    assert.equal(row.track,90);
    assert.ok(row.estimatedSpeed && row.estimatedTrack);
    assert.equal(row.altitude,undefined);
    assert.equal(update.estimatedSpeed,true);
    assert.equal(row.reports.length,2);
    assert.match(row.reports[1],/Frequenzbericht .*\n00:05:00 UTC · 0\.00000°, -179\.5/);
    assert.doesNotMatch(row.reports[1],/kn/);
    assert.equal(b.track,undefined);
    model.receive({...b,utcSeconds:200,lat:12,altitude:30000},101);
    assert.equal(row.lat,0);
    assert.equal(row.altitude,undefined);
    assert.equal(row.trail.length,2);
    model.receive({...b,lon:-178.5,utcSeconds:900,altitude:34000,speed:451,track:88},102);
    assert.deepEqual([row.altitude,row.speed,row.track],[34000,451,88]);
    assert.ok(!row.estimatedTrack && !row.estimatedSpeed);
    model.receive({...b,lon:-177.5,utcSeconds:1500,track:89},103);
    assert.equal(row.track,89);
    assert.ok(row.estimatedSpeed && !row.estimatedTrack);
    assert.equal(row.altitude,34000);
    model.receive({...b,lat:undefined,lon:undefined},100000);
    model.snapshot(1800103);
    assert.equal(row.altitude,undefined);
    model.snapshot(1800104);
    assert.deepEqual([row.speed,row.track,row.lat],[undefined,undefined,undefined]);
});

test('Gemischte ADS-C- und HFDL-Berichte über den Stundenwechsel, Duplikate und fehlende Zeit',()=>{
    const model=new HfdlAircraft();
    const [a]=parseFrame(demoPacket(48,7,7200));
    const [bad]=parseFrame(demoPacket(48,7,99998));
    assert.equal(bad.utcSeconds,undefined);
    model.receive({...a,utcSeconds:undefined,hourSeconds:3300,altitude:28000},1);
    const [row]=model.snapshot(1);
    assert.equal(row.speed,undefined);
    model.receive({...a,lat:a.lat+.5},2);
    assert.equal(Math.round(row.speed),360);
    assert.equal(row.track,0);
    model.receive({...a,lat:a.lat+.5},3);
    assert.equal(row.trail.length,2);
    assert.equal(row.track,0);
    model.receive({...a,lat:a.lat+.5,utcSeconds:7210},4);
    assert.equal(row.speed,undefined);
    model.receive({...a,utcSeconds:7212},5);
    assert.equal(row.speed,undefined);
    assert.equal(row.track,undefined);
    model.receive({...bad,lat:a.lat+.1},6);
    assert.equal(row.speed,undefined);
    assert.equal(row.altitude,28000);
});

test('Performance und ACARS bleiben mit Empfangszeit beim Flugzeug, auch nach Kanalwechsel',()=>{
    const now=Date.UTC(2026,11,30,23,59,58);
    const bytes=demoPacket(48,7,86380).slice(9,-2);
    bytes.set([7,2],18);
    bytes.set([3,1],22);
    bytes.set([6,0],26);
    bytes.set([1,2,3,4,0,1,1,0,3,1,5,0,0,1,2,0,0,0,2],28);
    const packet=withFcs(bytes);
    const [item]=parseFrame(Uint8Array.from([...withFcs([7,0x87,42,0,3,0,packet.length-1]),...packet]));
    const model=new HfdlAircraft();
    model.receive(item,now);
    model.receive(item,now+1);
    const [row]=model.snapshot(now+2);
    assert.equal(row.reports.length,1);
    assert.match(row.reportText,/^↓ 30\.12\.2026 23:59:58 UTC · Performance · Shannon · Kanal-ID 2\n23:59:40 UTC/);
    assert.match(row.reportText,/10 empfangen, 2 fehlerhaft, 3 gesendet, 2 beim ersten Versuch bestätigt/);
    assert.match(row.reportText,/259 empfangen, 5 fehlerhaft oder verpasst/);
    assert.match(row.reportText,/Frequenzwechsel 259 .*HFDL deaktiviert 6 s/);
    const acars={gs:7,ac:42,link:'DATA',kind:'ACARS H1',message:'GATE 14\nCALL OPS'};
    model.receive(acars,now+3000);
    model.receive({...acars,message:''},now+3100);
    assert.equal(row.count,4);
    assert.equal(row.reports.length,3);
    model.receive({...acars,call:'ABC333',ac:12,message:'OTHER'},now+3200);
    model.changeChannel();
    model.receive({...acars,message:'UNKNOWN'},now+3300);
    model.receive({...acars,call:item.call,gs:3,message:'FINAL'},now+4000);
    assert.equal(row.reports.length,4);
    assert.match(row.reportText,/\n\n31\.12\.2026 00:00:01 UTC · ACARS H1 · Shannon\nGATE 14\nCALL OPS\n\n31\.12\.2026 00:00:01 UTC · ACARS H1 · Ohne Klartext · Shannon\n\n31\.12\.2026 00:00:02 UTC · ACARS H1 · Reykjavík\nFINAL$/);
    assert.doesNotMatch(row.reportText,/OTHER|UNKNOWN/);
    assert.equal(model.snapshot(now+4000).length,2);
    for(let i=0;i<210;i++) model.receive({...acars,gs:3,message:String(i)},now+5000+i);
    assert.equal(row.reports.length,200);
    assert.ok(row.reportText.endsWith('\n209'));
    assert.equal(model.snapshot(now+31*60*1000).length,0);
});

test('Textlose HFDL-Meldungen zeigen Typ, Empfangszeit und Bodenstation beim zugeordneten Flugzeug',()=>{
    const model=new HfdlAircraft();
    const now=Date.UTC(2026,11,30,0,25,23);
    function receive(bytes,msg) {
        const block=withFcs(bytes);
        const frame=Uint8Array.from([...withFcs([1,7,42,16,block.length-1]),...block]);
        const [item]=parseFrame(frame,()=>msg);
        model.receive(item,now);
    }
    receive([0x9f,0x3c,0x48,0x2c,42,0,0,0]);
    receive([0x5f,0x3c,0x48,0x2c,42,0,0,0]);
    for (const fields of [{label:'_d',ack:'2'},{label:'_d',ack:'!'},{label:'SA',msg_text:'  '},
        {label:'H1',reassembly:'duplicate'},{label:'H1',msg_text:'GATE 14'}]) {
        receive([0x1d,255,255,1],{crc_ok:true,...fields});
    }
    receive([0x1d,255,208]);
    receive([0x1d,255,210]);
    receive([0x1d,255,222]);
    receive([0x1d]);
    const [row]=model.snapshot(now);
    assert.equal(row.icao,'3C1234');
    assert.deepEqual(row.reports,[
        'Anmeldebestätigung','Wiederanmeldung bestätigt','ACARS _d · Empfangsbestätigung · Block 2',
        'ACARS _d · Allgemeine Antwort','ACARS SA · Statusmeldung','ACARS H1 · Wiederholung',
        'ACARS H1','Systemtabelle','Systemtabelle angefordert','Echomeldung','Datenmeldung'
    ].map(label=>'↑ 30.12.2026 00:25:23 UTC · '+label+' · Shannon'+(label==='ACARS H1' ? '\nGATE 14' : '')));
    assert.equal(row.count,row.reports.length);
    assert.equal(row.reportText,row.reports.join('\n\n'));
    model.receive({gs:7,ac:42,link:'LOGON',kind:'Frequency',icao:row.icao},now+1000);
    assert.match(row.reportText,/00:25:24 UTC · Anmeldeanfrage · Frequenzbericht · Shannon$/);
    model.receive({gs:7,ac:42,link:'LOGOFF',icao:row.icao},now+2000);
    receive([0x1d]);
    assert.match(row.reportText,/00:25:25 UTC · Abmeldeanfrage · Shannon$/);
});

test('Gleiche ACARS-Texte in Gegenrichtung bleiben sichtbar, unbekannte Richtung bleibt offen',()=>{
    const model=new HfdlAircraft();
    const item={gs:7,ac:42,link:'DATA',kind:'ACARS H1',call:'TST001',message:'TEST'};
    model.receive({...item,down:false},0);
    model.receive({...item,down:true},1000);
    model.receive({...item,down:true},2000);
    model.receive(item,3000);
    const [row]=model.snapshot(3000);
    assert.deepEqual(row.reports,[
        '↑ 01.01.1970 00:00:00 UTC · ACARS H1 · Shannon\nTEST',
        '↓ 01.01.1970 00:00:01 UTC · ACARS H1 · Shannon\nTEST',
        '01.01.1970 00:00:03 UTC · ACARS H1 · Shannon\nTEST'
    ]);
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

function squitter(id,hex) {
    const packet=new Uint8Array(64);
    packet[1]=id|128;
    packet.set(Buffer.from(hex,'hex'),53);
    return parseFrame(Uint8Array.from(withFcs(packet)))[0];
}

test('SPDU trennt alle drei Masken einschließlich geteilter Bytes und hoher Kanalnummern',()=>{
    const report=squitter(4,'3450000082a10030780000');
    assert.deepEqual(report.stations,[{id:4,mask:5},{id:2,mask:161},{id:3,mask:7}]);
    const activity=new HfdlActivity();
    activity.receive(report,21931000,0);
    const channels=()=>hfdlRows.filter(r=>activity.label(r)).map(r=>[r.hfdl,r.khz]);
    assert.deepEqual(channels(),[[2,21937],[2,11348],[2,10027],[3,17985],[3,15025],[3,11184],[4,21931],[4,13276]]);
    const upper=squitter(4,'34000000890000f4080000');
    assert.deepEqual(upper.stations,[{id:4,mask:0},{id:9,mask:1<<18},{id:15,mask:0}]);
    activity.receive(upper,21931000,20000);
    assert.deepEqual(channels().slice(-1),[[9,2944]]);
    assert.equal(channels().some(([id])=>id===4),false);
    assert.deepEqual(squitter(4,'3400000089000010190000').stations.at(-1),{id:17,mask:1});
    activity.expire(600000);
    assert.deepEqual(channels(),[[9,2944]]);
    activity.expire(620000);
    assert.deepEqual(channels(),[]);
});

test('Ältere Systemtabelle bestätigt nur den tatsächlich empfangenen Kanal der passenden Station',()=>{
    const activity=new HfdlActivity();
    const report=squitter(7,'2380010083680040080012');
    activity.receive(report,21931000,0);
    assert.equal(activity.reports.size,0);
    activity.receive(report,8942000,0);
    const active=hfdlRows.filter(r=>activity.label(r));
    assert.deepEqual(active.map(r=>[r.hfdl,r.khz]),[[7,8942]]);
    assert.match(activity.label(active[0]),/SPDU · Shannon · 00:00:00 UTC/);
});

test('HFDL auf gemeinsamer Frequenz markiert nur gemeldete Stationen in Liste und Skala',()=>{
    const activity=new HfdlActivity();
    const index=stationIndex(hfdlRows), plan=dialPlan('1','DE');
    const data=JSON.parse(readFileSync(new URL('../public/radio-dial-de.json',import.meta.url)));
    const bounds={min:21930000,max:21935000}, tuned=21931000;
    const entries=()=>dialEntries({...bounds,hz:tuned,index,plan,data,country:'DE',hfdlActivity:activity,query:'HFDL'});
    const target=()=>entries().find(e=>e.hz===tuned);
    const station=hfdlRows.find(r=>r.khz===21931 && r.hfdl===4);
    const element={dataset:{help:'Riverhead'},classList:{toggle(key,value){this[key]=value;}}};
    assert.equal(target().choices.some(r=>r.target.hfdlActive),false);
    activity.receive(squitter(4,'3450000082a10030780000'),tuned,0);
    markHfdl(element,station,activity);
    assert.equal(element.classList['hfdl-active'],true);
    assert.match(element.dataset.help,/Aktiv gemeldet · SPDU · Riverhead/);
    const choices=target().choices;
    assert.equal(choices.length,2);
    assert.deepEqual(choices.filter(r=>r.target.hfdlActive).map(r=>r.target.station.hfdl),[4]);
    assert.equal(choices[0].target.dialName,station.station);
    assert.match(choices[0].target.help,/SPDU/);
    assert.doesNotMatch(choices[1].target.help,/SPDU/);
    const labels=[];
    const ctx=new Proxy({measureText:t=>({width:t.length*6}),fillText:t=>labels.push(t),
        createLinearGradient:()=>({addColorStop(){}})},{get:(target,key)=>target[key]??(()=>{})});
    paintDial(ctx,1200,220,bounds,plan,entries(),tuned);
    assert.ok(labels.some(t=>t.includes('● HFDL · Riverhead')));
    assert.ok(!labels.some(t=>t.includes('● HFDL · Muan')));
    activity.expire(600001);
    markHfdl(element,station,activity);
    assert.equal(element.classList['hfdl-active'],false);
    assert.equal(element.dataset.help,'Riverhead');
    assert.equal(target().choices.some(r=>r.target.hfdlActive),false);
});

test('HFDL behält bekannte Flugwege beim Kanalwechsel, aber keine temporären Nummern',()=>{
    const model=new HfdlAircraft();
    const [item]=parseFrame(demoPacket());
    model.receive(item,0);
    model.receive({...item,call:null,ac:33},0);
    assert.equal(model.rows.size,2);
    model.changeChannel();
    assert.equal(model.rows.size,1);
    assert.equal(model.links.size,0);
    model.receive({...item,call:'ABC333',lat:35},1000);
    model.receive({...item,ac:55,gs:4,lat:49},2000);
    const rows=model.snapshot(2000);
    assert.equal(rows.length,2);
    assert.deepEqual(rows[0].trail.map(p=>p.lat),[item.lat,49]);
    assert.equal(rows[1].trail.length,1);
});
