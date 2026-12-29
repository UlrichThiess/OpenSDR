import test from 'node:test';
import assert from 'node:assert/strict';
import { SstvDecoder } from '../src/sstv/decoder.js';
import { sstvModes } from '../src/sstv/modes.js';

// Unabhaengige Zeit- und Farbvektoren, ohne Zugriff auf Decoderzustand.
// Kopf und Zeilen werden mit beliebigen, auch ungeraden Blockgrenzen eingespeist.
function decode(parts, {rate=12000, offset=0, noise=0, speed=1, interrupted, filter}={}) {
    const events = [];
    const decoder = new SstvDecoder(rate, event=>events.push(event),interrupted);
    const push = samples=>decoder.push(filter ? filter.process(samples)[0] : samples);
    let phase=0, time=0, count=0, pos=0, seed=100;
    const block = new Float32Array(851);
    for (const [ms,hz] of [...parts,[4,0]]) {
        time += ms*rate*speed/1000;
        for (; count<Math.round(time); count++) {
            phase = (phase+2*Math.PI*(hz+offset)/rate)%(2*Math.PI);
            seed = (1664525*seed+1013904223)>>>0;
            block[pos++] = (hz ? .4*Math.cos(phase) : 0) + noise*(seed/2147483648-1);
            if (pos===block.length) { push(block); pos=0; }
        }
    }
    push(block.subarray(0,pos));
    return events;
}
function header(code) {
    return [[300,1900],[10,1200],[300,1900],[30,1200],
        ...Array.from({length:8},(_,i)=>[30,code>>i&1 ? 1100 : 1300]),[30,1200]];
}
const red = [255,0,0], white = [255,255,255];
function pixel(event, expected, index=150) {
    const actual = event.pixels.slice(4*index,4*index+4);
    assert.ok([...expected,255].every((v,i)=>Math.abs(v-actual[i])<15),actual+' / '+expected);
}
const martin = s => [[4.862,1200],[.572,1500],[s,1500],[.572,1500],[s,1500],[.572,1500],[s,2300],[.572,1500]];
const scottie = s => [[1.5,1500],[s,1500],[1.5,1500],[s,1500],[9,1200],[1.5,1500],[s,2300]];
const pd = s => [[20,1200],[2.08,1500],[s,1757],[s,2253],[s,1782],[s,1757]];
const even = [[9,1200],[3,1500],[88,1757],[4.5,1500],[1.5,1900],[44,2253]];
const odd = [[9,1200],[3,1500],[88,1757],[4.5,2300],[1.5,1900],[44,1782]];
const robot72 = [[9,1200],[3,1500],[138,1757],[4.5,1500],[1.5,1900],[69,2253],[4.5,2300],[1.5,1500],[69,1782]];

test('VIS mit Paritaet, Robot 36 und 72, Martin, Scottie und alle PD-Formate liefern rote Bildzeilen',()=>{
    const cases = [
        [44,320,256,martin(146.432)], [40,320,256,martin(73.216)],
        [60,320,256,scottie(138.24)], [56,320,256,scottie(88.064)], [76,320,256,scottie(345.6)],
        [8,320,240,[...even,...odd]],[12,320,240,robot72],
        [93,320,256,pd(91.52)],[99,320,256,pd(170.24)],[95,640,496,pd(121.6)],
        [98,512,400,pd(195.584)],[96,640,496,pd(183.04)],[97,640,496,pd(244.48)],[94,800,616,pd(228.8)]
    ];
    assert.equal(cases.length,sstvModes.length);
    for (const [vis,width,height,line] of cases) {
        const parity = vis.toString(2).split('1').length%2===0 ? 128 : 0;
        const initial = [60,56,76].includes(vis) ? [[9,1200]] : [];
        const [start,a,b] = decode([...header(vis+parity),...initial,...line,...line],{offset:61});
        assert.equal(start?.vis,vis);
        assert.equal(start.partial,false);
        assert.equal(start.width,width);
        assert.equal(start.height,height);
        assert.ok(Math.abs(start.offset-61)<2);
        const lines = vis>=93 || vis===8 ? 2 : 1;
        assert.equal(a.row,0);
        assert.equal(b.row,lines);
        for (const event of [a,b]) {
            assert.equal(event.pixels.length,width*lines*4);
            pixel(event,red);
            pixel(event,red,width*lines-20);
        }
    }
});
test('VIS mit Paritaetsfehler, reine Stille und Rauschen starten kein Bild',()=>{
    assert.deepEqual(decode([...header(8),...even,...odd]),[]);
    assert.deepEqual(decode([[3000,0]]),[]);
    assert.deepEqual(decode([[9500,0]],{noise:.2}),[]);
    assert.deepEqual(decode([[9500,1200]],{noise:.05}),[]);
    assert.deepEqual(decode(header(3)),[{type:'unknown',vis:3}]);
});
test('Einstieg ohne VIS und langsame Uhrabweichung bei 44,1 kHz',()=>{
    const events = decode(Array(12).fill(martin(73.216)).flat(),{speed:1.0008,noise:.01,rate:44100,offset:-58});
    assert.equal(events[0]?.name,'Martin M2');
    assert.equal(events[0].partial,true);
    assert.equal(events.at(-1).row,11);
    pixel(events.at(-1),red);
});
test('Verrauschtes Scottie S1 ohne VIS erkennt den Takt und liest die gepufferten Zeilen',()=>{
    const events = decode(Array(20).fill(scottie(138.24)).flat(),{noise:.8});
    assert.equal(events[0]?.name,'Scottie S1');
    assert.equal(events[0].partial,true);
    const rows = events.filter(e=>e.type==='rows');
    assert.deepEqual(rows.map(e=>e.row),Array.from({length:20},(_,i)=>i));
    assert.ok(rows.every(e=>e.quality>0 && e.quality<80));
    // Trotz Rauschen muss die rote Flaeche erkennbar bleiben.
    const mean = c=>rows.reduce((s,e)=>s+e.pixels.filter((v,i)=>i%4===c).reduce((a,b)=>a+b),0)/(320*rows.length);
    assert.ok(mean(0)>210 && mean(1)<45 && mean(2)<45);
});

test('Martin M2 schreibt nach Ausfall weiter, erst ein neuer VIS-Kopf beginnt wieder oben',()=>{
    const block = n=>Array(n).fill(martin(73.216)).flat();
    const events = decode([...header(40),...block(5),[1800,0],...block(7),...header(40),...block(1)]);
    assert.deepEqual(events.filter(e=>e.type==='start'||e.type==='lost'||e.type==='resume').map(e=>e.type),
        ['start','lost','resume','start']);
    assert.equal(events.find(e=>e.type==='lost').row,5);
    assert.equal(events.find(e=>e.type==='resume').row,13);
    assert.deepEqual(events.filter(e=>e.type==='rows').map(e=>e.row),[0,1,2,3,4,13,14,15,16,17,18,19,0]);
    assert.ok(events[1].quality>95);
    assert.ok(events.find(e=>e.type==='quality').quality<events[1].quality);
    assert.ok(!events.some(e=>e.complete));
    pixel(events.at(-1),red);
});

test('Stumme Einzelzeile bleibt schwarz, nach einem Workerwechsel zaehlt die wirkliche Luecke',()=>{
    const line=martin(73.216);
    const events=decode([...header(40),...line,[226.798,0],...line]);
    const rows=events.filter(e=>e.type==='rows');
    assert.equal(rows.length,3);
    pixel(rows[0],red);
    pixel(rows[1],[0,0,0]);
    pixel(rows[2],red);
    const interrupted={vis:40,row:15,nextSyncMs:-3*226.798+4.862};
    const restart = decode(Array(5).fill(line).flat(),{interrupted});
    assert.deepEqual(restart[0],{type:'lost',row:15,count:3});
    const resume = restart.findIndex(event=>event.type==='resume');
    assert.ok(resume>0);
    const first = restart[resume+1];
    assert.equal(first.row,18);
    pixel(first,red);
});

test('SSTV erkennt bis 250 Hz Versatz mit VIS und beim Einstieg ins laufende Bild',()=>{
    for (const offset of [-250,-160,160,250]) {
        const start = decode([...header(40),...martin(73.216),...martin(73.216)],{offset,noise:.01});
        assert.equal(start[0]?.vis,40);
        assert.equal(start[0].partial,false);
        assert.ok(Math.abs(start[0].offset-offset)<3);
        pixel(start[1],red);
        const mid = decode(Array(8).fill(scottie(138.24)).flat(),{offset,noise:.01});
        assert.equal(mid[0]?.vis,60);
        assert.equal(mid[0].partial,true);
        assert.ok(Math.abs(mid[0].offset-offset)<6);
        pixel(mid.at(-1),red);
    }
});

test('Beim Ausfall beruecksichtigt die Zeilenposition beide Robot-Farbanteile und doppelte PD-Zeilen',()=>{
    for (const [code,line,silence,next] of [[136,[...even,...odd],1200,18],[95,pd(121.6),3050.88,22]]) {
        const rows=Array(5).fill(line).flat();
        const events=decode([...header(code),...rows,[silence,0],...rows]);
        const resumed=events.findIndex(e=>e.type==='resume');
        assert.equal(events.find(e=>e.type==='lost').row,10);
        assert.equal(events[resumed].row,next);
        assert.equal(events[resumed+1].row,next);
        pixel(events[resumed+1],red);
    }
});

test('Ganzes Robot-36-Bild und erneute Synchronisation auf nachfolgenden PD120-Kopf',()=>{
    const events = decode([...header(136),...Array(120).fill([...even,...odd]).flat(),[80,0],
        ...header(95),...pd(121.6)],{noise:.017,offset:-53});
    assert.equal(events[0].name,'Robot 36');
    assert.equal(events[120].row,238);
    assert.equal(events[120].complete,true);
    pixel(events[120],red);
    assert.equal(events[121].name,'PD120');
    pixel(events[122],red);
});

function cwId(pattern,hz=1000,dot=60) {
    const parts = [[180,0]];
    for (const [i,word] of pattern.split(' / ').entries()) {
        if (i) parts.push([7*dot,0]);
        for (const [j,letter] of word.split(' ').entries()) {
            if (j) parts.push([3*dot,0]);
            for (const [k,symbol] of [...letter].entries()) {
                if (k) parts.push([dot,0]);
                parts.push([symbol==='.' ? dot : 3*dot,hz]);
            }
        }
    }
    return [...parts,[1300,0]];
}
function fskId(bytes) {
    const parts=[[300,1500],[100,2100],[22,1900]];
    for (const byte of bytes) {
        for (let bit=0;bit<6;bit++) parts.push([22,(byte>>bit)&1 ? 1900 : 2100]);
    }
    return [...parts,[100,1900],[1000,0]];
}
const dl1abc = '-.. . / -.. .-.. .---- .- -... -.-.';
const m2Tail = Array(11).fill(martin(73.216)).flat();
const resumeM2 = {vis:40,row:245};
const footer = [[300,1500],[100,1900],[100,1500],[100,1900],[100,1500]];
const visTrailer = [[300,2300],[10,1200],[100,2300],[30,1200]];
const fskCall = fskId([42,36,44,17,33,34,35,15,48,1,6]);

test('Bildende vor der Sollhoehe beendet die Zeilen und wartet auf CW oder FSK',()=>{
    for (const [tail,rate,offset,noise,speed,encoding] of [
        [[...footer,...cwId(dl1abc,950)],12000,0,.03,1,'CW'],
        [[...visTrailer,...cwId(dl1abc,1050)],44100,156,.1,1.001,'CW'],
        [[[30,1200],...cwId(dl1abc,1000)],48000,-124,.1,1,'CW'],
        [fskCall,12000,181,.10,.999,'FSK'],
        [[...footer,...fskCall],48000,-170,.13,1,'FSK'],
        [[...visTrailer,...fskCall],44100,72,.10,1,'FSK']
    ]) {
        const events=decode([...m2Tail,...tail],{rate,offset,noise,speed});
        const end=events.findIndex(e=>e.type==='end');
        const label=rate+' Hz, Versatz '+offset+' Hz';
        assert.ok(end>0,label);
        assert.equal(events.slice(0,end).filter(e=>e.type==='rows').at(-1).row,10,label);
        assert.deepEqual(events.slice(end).map(e=>e.type),['end','id-active','id'],label);
        assert.deepEqual(events.at(-1),{type:'id',encoding,call:encoding==='CW'?'DL1ABC':'DL1ABC/P'},label);
    }
});

test('Spaeter Einstieg bei Martin M2 mit kurzem Schwarzpegel sowie weitere SSTV-Formate',()=>{
    for (const [head,lines,n,level,rows] of [
        [[],martin(73.216),50,226.798,50],
        [header(136),[...even,...odd],5,150,10],
        [header(12),robot72,5,300,5],
        [header(95),pd(121.6),5,500,10],
        [[...header(60),[9,1200]],scottie(138.24),6,428.22,6]
    ]) {
        const events=decode([...head,...Array(n).fill(lines).flat(),[level,1500],...footer.slice(1),[3400,0]],
            {rate:11999,offset:-15,noise:.06});
        assert.deepEqual(events.slice(-2),[{type:'end'},{type:'id'}]);
        const last=events.filter(e=>e.type==='rows').at(-1);
        assert.equal(last.row+last.pixels.length/(4*events[0].width),rows,events[0].name);
    }
});

test('Teilbild ohne Rufzeichen wartet drei Sekunden nach dem Abschluss, auch nach Syncverlust',()=>{
    for (const ending of [footer,visTrailer,[[30,1200]],[[1800,0],...footer]]) {
        const image=[...header(40),...m2Tail,...ending];
        const waiting=decode([...image,[2700,0]]);
        assert.equal(waiting.at(-1).type,'end',JSON.stringify(ending));
        const events=decode([...image,[3200,0]]);
        assert.deepEqual(events.slice(-2),[{type:'end'},{type:'id'}]);
        assert.equal(events.filter(e=>e.type==='end').length,1);
        assert.ok(!events.some(e=>e.complete));
    }
});

test('Keine Endmeldung bei Zeilensync, Bildtoenen, VOX-Vorspann, neuem VIS oder reinem Ausfall',()=>{
    for (const ending of [
        [[20,1200],[500,1500]],[[500,1900]],[[1300,0]],[[950,1200]],
        [...footer.slice(0,-1),[100,2300]], [...visTrailer.slice(0,3),[9,1200]],
        [...footer,[100,2300],[100,1500],[100,2300],[100,1500],...header(40)],
        [...header(40),...martin(73.216)]
    ]) {
        const events=decode([...m2Tail,...ending,[500,0]],{noise:.06});
        assert.ok(!events.some(e=>e.type==='end'),JSON.stringify(ending));
    }
    assert.ok(!decode([...footer,...visTrailer,...fskCall]).some(e=>e.type==='end'));
});

test('SSTV liest eine nachgesendete CW-Kennung bei unterschiedlichen Tonhoehen und Geschwindigkeiten',()=>{
    for (const [dot,hz,rate,noise] of [[60,1000,12000,0],[90,1720,48000,.06],[42,800,44100,.12],
        [100,1200,12000,.09],[60,2200,12000,.1],[60,1050,48000,.3]]) {
        const events = decode([...m2Tail,...cwId(dl1abc,hz,dot)],{rate,noise,interrupted:resumeM2});
        assert.deepEqual(events.filter(e=>e.type==='id'),[{type:'id',encoding:'CW',call:'DL1ABC'}],String(hz));
        assert.equal(events.at(-2).type,'id-active');
        assert.equal(events.at(-3).row,255);
        assert.equal(events.filter(e=>e.type==='start').length,0);
    }
});

test('Der automatische SSTV-Audiofilter laesst auch eine tiefe CW-Kennung durch',async()=>{
    const {AudioFilterProcessor}=await import('../src/audio-filter.js');
    const {sstvPassband}=await import('../src/audio-filter-presets.js');
    const filter=new AudioFilterProcessor(48000,sstvPassband().filter);
    const events=decode([...m2Tail,...cwId(dl1abc,600)],{rate:48000,filter,noise:.055,interrupted:resumeM2});
    assert.deepEqual(events.at(-1),{type:'id',encoding:'CW',call:'DL1ABC'});
});

test('Beim Einstieg ins laufende Bild bleibt die CW-Kennung waehrend der Sync-Suche erhalten',()=>{
    const events=decode([...m2Tail,...cwId(dl1abc,950)],{noise:.03});
    assert.ok(events[0].partial);
    assert.deepEqual(events.at(-1),{type:'id',encoding:'CW',call:'DL1ABC'});
    assert.ok(events.some(e=>e.type==='lost'));
});

test('SSTV prueft FSK-ID mit Rufzeichen und Portabel-Zusatz, verwirft falsche Pruefsummen',()=>{
    // DL1ABC/P, jeweils ASCII minus 32, XOR 6.
    const bytes=[42,36,44,17,33,34,35,15,48,1];
    for (const [rate,offset,noise] of [[12000,-132,.06],[44100,169,.1],[48000,-21,.18]]) {
        const events=decode([...m2Tail,...fskId([...bytes,6])],{rate,offset,noise,interrupted:resumeM2});
        assert.deepEqual(events.at(-1),{type:'id',encoding:'FSK',call:'DL1ABC/P'});
    }
    const invalid=decode([...m2Tail,...fskId([...bytes,7]),[4000,0]],{interrupted:resumeM2});
    assert.deepEqual(invalid.filter(e=>e.type==='id'),[{type:'id'}]);
});

test('Kein SSTV-Rufzeichen aus Rauschen, Schlusstoenen, freiem CW-Text oder nach dem naechsten Bildstart',()=>{
    for (const tail of [[[4000,0]],[[300,1500],[100,1900],[100,1500],[100,1900],[3500,0]],
        [...cwId('... --- ... / --... ...--'),[3500,0]]]) {
        const events=decode([...m2Tail,...tail],{interrupted:resumeM2,noise:.04});
        assert.deepEqual(events.filter(e=>e.type==='id'),[{type:'id'}]);
    }
    const events=decode([...m2Tail,...header(40),...martin(73.216),...martin(73.216)],{interrupted:resumeM2});
    assert.equal(events.at(-3).type,'start');
    assert.equal(events.at(-1).row,1);
    assert.ok(!events.some(e=>e.call));
});

test('Schwaches VIS-Signal wird mit Frequenzversatz erkannt, Paritaetsfehler bleiben ungueltig',()=>{
    for (const offset of [-150,65,215]) {
        const events=decode([...header(60),[9,1200],...scottie(138.24),...scottie(138.24)],{noise:.65,offset});
        assert.equal(events[0]?.vis,60);
        assert.equal(events[0].partial,false);
        assert.ok(Math.abs(events[0].offset-offset)<12);
        assert.deepEqual(decode(header(188),{noise:.65,offset}),[]);
    }
});

test('Die senkrechte Testkante bleibt bei schwachen Signalen mit schneller und langsamer Uhr ausgerichtet',()=>{
    const line=scottie(138.24).flatMap(([t,hz])=>t===138.24 ? [[t/2,1500],[t/2,2300]] : [[t,hz]]);
    for (const [speed,noise] of [[1.00045,.8],[.9992,.72],[.999,.45]]) {
        const events=decode(Array(50).fill(line).flat(),{speed,noise});
        const rows=events.filter(e=>e.type==='rows');
        assert.equal(events[0].name,'Scottie S1');
        assert.equal(rows.length,50);
        // Ueber mehrere Zeilen mitteln, damit einzelne gestoerte Pixel
        // keinen systematischen Versatz der Testkante vortaeuschen.
        const edge=block=>{
            let light=0;
            for (const {pixels} of block) for (let x=120;x<200;x++) light+=pixels[x*4]/255;
            return 200-light/block.length;
        };
        const top=edge(rows.slice(0,12)), bottom=edge(rows.slice(-12));
        assert.ok(Math.abs(top-bottom)<4,top+' / '+bottom);
        assert.ok(Math.abs(bottom-160)<4);
    }
});

test('Testempfaenger sendet Robot 36 durch I/Q, USB und den SSTV-Filter bei 48 kHz', async t=>{
    const { DemoSource } = await import('../src/demo.js');
    const { AnalogCore } = await import('../src/analog-core.js');
    const { sstvPassband } = await import('../src/audio-filter-presets.js');
    t.mock.method(globalThis,'setTimeout',fn=>fn());
    const source = new DemoSource(()=>'SSTV');
    await source.setCenterFrequency(14230000);
    await source.setSampleRate(240000);
    await source.startReceiving();
    const events = [], decoder = new SstvDecoder(48000, e=>events.push(e)), core = new AnalogCore();
    const config = {rate:240000,outputRate:48000,controls:{},mode:{scheme:'USB',bandwidth:3000,squelch:0},
        filter:sstvPassband().filter,rdsEnabled:false};
    try {
        for (let i=0;i<38;i++) {
            const block = await source.readSamples(12000);
            decoder.push(core.process({block,config}).left);
        }
        assert.equal(events[0]?.name,'Robot 36');
        assert.equal(events[0].partial,false);
        assert.equal(events[1].row,0);
        pixel(events[1],white,20);
        pixel(events[1],red,220);
        pixel(events[1],[0,0,255],260);
        pixel(events[1],[0,255,0],320+140);
        pixel(events[2],[0,0,0],310);
    } finally { await source.close(); }
});

test('SSTV-Einstiege in Senderliste, Skala, Satelliten, DX, KiwiSDR und Favoriten',async()=>{
    const { dialPlan, dialEntries, localStationRows } = await import('../src/radio-dial-data.js');
    const { sstvChannels, sstvScheme } = await import('../src/sstv/channels.js');
    const { stationMode, stationWidth, stationMatcher } = await import('../src/stations.js');
    const { favoriteStationName } = await import('../src/station-list.js');
    const { stationLanguage, stationHelp } = await import('../src/station-view.js');
    const { kiwiTuning } = await import('../src/kiwi-client.js');
    const { normalizeFavorites } = await import('../src/favorites.js');
    const { normalizePreferences } = await import('../src/preferences.js');
    const { worldRows } = await import('../src/world-stations.js');
    const { dxRows } = await import('../src/dx-cluster.js');
    const opts = {country:'DE',region:'1',data:[]};
    const plan = dialPlan('1','DE');
    const rows = localStationRows(opts).filter(stationMatcher('SSTV'));
    assert.equal(rows.length,sstvChannels.length);
    assert.equal(new Set(rows.map(r=>r.khz)).size,rows.length);
    for (const row of rows) {
        assert.equal(row.station,'SSTV');
        assert.equal(stationLanguage(row),'SSTV');
        assert.equal(stationLanguage(row,undefined,true),'SSTV');
        const label = row.scheme==='NBFM' ? 'FM' : row.scheme;
        const [title,frequency] = stationHelp(row).split('\n');
        assert.equal(title,row.khz===144887.5 ? 'SSTV · PI1DFT' : 'SSTV');
        assert.ok(frequency.endsWith(' · SSTV · '+label),frequency);
    }
    const [relay] = rows.filter(stationMatcher('SSTV PI1DFT'));
    assert.equal(relay.khz,144887.5);
    assert.deepEqual(rows.filter(stationMatcher('SSTV LSB')).map(row=>row.khz),[3730,3735,7165,7170,7171]);
    for (const [khz,scheme] of [[3730,'LSB'],[7165,'LSB'],[7033,'USB'],[14230,'USB'],[21340,'USB'],[28680,'USB'],
        [50680,'NBFM'],[144500,'NBFM'],[144550,'USB'],[433400,'NBFM']]) {
        const hz = khz*1000;
        const row = rows.find(r=>r.khz===khz);
        assert.equal(stationMode(row),'SSTV');
        assert.equal(sstvScheme(hz+100),scheme);
        assert.equal(stationWidth(row),scheme==='NBFM' ? 15000 : 3000);
        const label = scheme==='NBFM' ? 'FM' : scheme;
        const entry = dialEntries({...opts,plan,min:hz-1,max:hz+1,query:'SSTV '+label}).flatMap(g=>g.choices).find(c=>c.target.hz===hz);
        assert.equal(entry.name,'SSTV · '+label);
        assert.equal(favoriteStationName(rows,{hz,station:{khz,dialName:entry.target.dialName}}),'SSTV');
        assert.equal(entry.target.mode,'SSTV');
        assert.equal(entry.target.hz,hz);
    }
    const sat = worldRows({air:[],aids:[],gaps:[],swiss:[],aoki:[],drm:[],fax:[],sat:[
        [145800000,0,'ISS',25544,'SSTV','Mode V Imaging',0], [145800000,0,'ISS',25544,'FM','Crew']
    ]});
    assert.equal(sat[0].mode,'SSTV');
    assert.equal(stationLanguage(sat[0]),'SSTV');
    assert.match(stationHelp(sat[0]),/SSTV · FM/);
    assert.equal(sat[1].mode,'NBFM');
    assert.equal(stationMatcher('ISS SSTV')(sat[0]),true);
    assert.equal(sstvScheme(145800000),'NBFM');
    assert.equal(kiwiTuning(14230000,'SSTV',3000),'SET mod=usb low_cut=100 high_cut=3000 freq=14230.000');
    assert.equal(kiwiTuning(3730000,'SSTV',3000),'SET mod=lsb low_cut=-3000 high_cut=-100 freq=3730.000');
    const at = new Date();
    const [dx] = dxRows([{id:1,source:'cluster',mode:'SSTV',callsign:'DL1ABC',frequency_mhz:14.230,
        spotted_utc:at.toISOString()}],at.getTime());
    assert.equal(dx.mode,'SSTV');
    assert.match(stationHelp(dx),/SSTV · USB/);
    const preset = {name:'Bild',hz:14230000,mode:'SSTV'};
    assert.equal(normalizeFavorites([preset])[0].mode,'SSTV');
    assert.equal(normalizePreferences(preset).mode,'SSTV');
});

test('Radioskala und Senderliste markieren dieselben SSTV-Seitenbaender bis zur Kanalgrenze',async()=>{
    const { dialPlan, dialEntries, stationWindow } = await import('../src/radio-dial-data.js');
    const { dialLabels } = await import('../src/radio-dial.js');
    const { sstvChannels, sstvScheme } = await import('../src/sstv/channels.js');
    const { stationCovers } = await import('../src/stations.js');
    const plan = dialPlan('1','DE');
    function labels(min,max,tuned) {
        const entries = dialEntries({min,max,plan,country:'DE',region:'1',data:[],query:'SSTV'});
        return dialLabels(entries,{min,max},tuned,900,3,s=>s.length*6);
    }
    for (const row of sstvChannels) {
        const hz = row.khz*1000;
        const low = hz-({USB:0,LSB:3000,NBFM:7500})[row.scheme], high = low+row.width;
        const label = labels(low-1,high+1,hz).find(item=>item.target.hz===hz);
        assert.deepEqual([label.low,label.high,label.active],[low,high,true]);
        assert.equal(stationCovers(row,low),row.scheme!=='LSB');
        assert.equal(stationCovers(row,high),row.scheme==='LSB');
        assert.equal(stationCovers(row,low-1),false);
        assert.equal(stationCovers(row,high+1),false);
        assert.equal(sstvScheme(high-1),row.scheme);
        const inside = row.scheme==='LSB' ? low+50 : high-50;
        assert.deepEqual(stationWindow([row],{min:inside,max:inside+1}),[row]);
        assert.deepEqual(stationWindow([row],{min:high+1,max:high+2}),[]);
        assert.equal(labels(inside,inside+1,inside).some(l=>l.target.hz===hz && l.active),true);
    }
    assert.deepEqual(labels(14227000,14236000,14230000).filter(l=>l.active).map(l=>l.target.hz),[14230000]);
    assert.deepEqual(labels(14229000,14229999,14229500).map(l=>l.target.hz),[14227000]);
});

test('LSB und FM liefern ueber den echten Demodulator und Audiofilter dieselben Farben',async()=>{
    const { AnalogCore } = await import('../src/analog-core.js');
    const { sstvPassband } = await import('../src/audio-filter-presets.js');
    const { SstvDemo } = await import('../src/sstv/demo.js');
    const { getMode, modeParameters } = await import('@jtarrio/signals/demod/modes.js');
    for (const [scheme,frequency] of [['LSB',3730000],['NBFM',145800000]]) {
        const params = modeParameters(getMode(scheme));
        params.setBandwidth(scheme==='LSB' ? 3000 : 15000);
        const events = [], decoder = new SstvDecoder(48000, e=>events.push(e)), core = new AnalogCore();
        const config = {rate:240000,outputRate:48000,controls:{},mode:params.mode,
            filter:sstvPassband().filter,rdsEnabled:false};
        const source = new SstvDemo();
        let phase = 0;
        for (let k=0;k<38;k++) {
            const I = new Float32Array(12000), Q = new Float32Array(12000);
            source.read(I,Q,config.rate);
            for (let j=0;j<I.length;j++) {
                if (scheme==='LSB') Q[j] *= -1;
                else {
                    phase += 2*Math.PI*3000*I[j]/(.35*config.rate);
                    I[j] = .5*Math.cos(phase);
                    Q[j] = .5*Math.sin(phase);
                }
            }
            decoder.push(core.process({block:{I,Q,frequency},config}).left);
        }
        assert.equal(events[0]?.name,'Robot 36',scheme);
        assert.equal(events[0].partial,false);
        pixel(events[1],red,220);
        pixel(events[1],[0,255,0],140);
    }
});

test('Syncverlust meldet kein falsches vollstaendiges Bild und erlaubt einen neuen VIS-Start',()=>{
    const events = decode([...header(136),...even,...odd,[1500,0],...header(40),...martin(73.216)]);
    assert.equal(events[0].name,'Robot 36');
    assert.equal(events.filter(e=>e.type==='lost').length,1);
    assert.ok(!events.some(e=>e.complete));
    assert.equal(events.at(-2).name,'Martin M2');
    pixel(events.at(-1),red);
});

test('SSTV-Fenster ignoriert alte Zeilen nach Luecken, Frequenzwechsel und Stopp', async t=>{
    const {initSstv} = await import('../src/sstv/view.js');
    const before = Object.getOwnPropertyDescriptor(globalThis,'ImageData');
    t.after(()=>{if(before) Object.defineProperty(globalThis,'ImageData',before);else delete globalThis.ImageData;});
    globalThis.ImageData = class { constructor(data,width){this.height=data.length/(width*4);} };
    let shown=0,cleared=0;
    const painted=[];
    const context={fillRect(){cleared++;},putImageData(data,x,y){painted.push(y);}};
    const nodes={}, workers=[];
    const $=id=>nodes[id]??=Object.assign(new EventTarget(),{dataset:{},style:{setProperty(){}},setAttribute(){},getContext:()=>context});
    const view=initSstv({$,reveal:()=>shown++,makeWorker(){
        const worker={terminate(){this.closed=true;},postMessage(msg,transfer){this.block=structuredClone(msg,{transfer});}};
        workers.push(worker);
        return worker;
    }});
    const state={playing:true,hz:14230000,mode:'SSTV'};
    view.sync(state,'kiwi');
    assert.equal(shown,1);
    assert.equal($('sstv-status').textContent,'Warte...');
    const samples=new Float32Array(851);
    view.receive(samples,48000,0);
    const start={type:'start',vis:8,width:320,height:240,name:'Robot 36',offset:15};
    const lines={type:'rows',quality:87,pixels:new Uint8ClampedArray(320*8),row:0,offset:12};
    workers[0].onmessage({data:start});
    workers[0].onmessage({data:lines});
    assert.equal($('sstv-info').textContent,'USB · 320\u00a0×\u00a0240 · +12\u00a0Hz');
    assert.equal($('sstv-save').disabled,false);
    assert.equal($('sstv-status').textContent,'\u2007\u20072 / 240');
    assert.equal($('sstv-quality').textContent,'87 %');
    assert.equal(samples.length,851);
    view.receive(samples,48000,1);
    assert.ok(workers[0].closed);
    workers[0].onmessage({data:lines});
    assert.deepEqual(painted,[0]);
    assert.equal($('sstv-quality').textContent,'0 %');
    assert.deepEqual(workers[1].block.interrupted,{vis:8,row:2});
    workers[1].onmessage({data:{...start,type:'resume',row:2,partial:true}});
    workers[1].onmessage({data:{...lines,row:2}});
    assert.deepEqual(painted,[0,2]);
    assert.equal(cleared,1);
    assert.match($('sstv-status').textContent,/4 \/ 240/);
    assert.equal($('sstv-quality').textContent,'87 %');
    t.mock.method(console,'error',()=>{});
    workers[1].onerror(new Error('Worker'));
    assert.equal($('sstv-quality').textContent,'0 %');
    view.receive(samples,48000,1);
    assert.deepEqual(workers[2].block.interrupted,{vis:8,row:4});
    assert.equal(cleared,1);
    workers[2].onmessage({data:start});
    assert.equal(cleared,2);
    assert.equal($('sstv-quality').textContent,'0 %');
    view.sync({...state,hz:3730000},'kiwi');
    assert.ok(workers[1].closed && workers[2].closed);
    assert.equal($('sstv-info').textContent,'LSB');
    assert.equal($('sstv-image').hidden,true);
    view.receive(samples,44100,false);
    view.sync({...state,playing:false,hz:3730000},'kiwi');
    assert.ok(workers[3].closed);
    workers[3].onmessage({data:start});
    view.receive(samples,44100,false);
    assert.equal(workers.length,4);
    assert.equal($('sstv-save').disabled,true);
    assert.equal($('sstv-image').hidden,true);
});

async function sstvView(t) {
    const {initSstv} = await import('../src/sstv/view.js');
    const {normalizePreferences} = await import('../src/preferences.js');
    assert.equal(normalizePreferences({}).controls['sstv-autosave'],false);
    const saved=normalizePreferences({controls:{'sstv-autosave':true}});
    assert.equal(normalizePreferences(JSON.parse(JSON.stringify(saved))).controls['sstv-autosave'],true);
    const downloads=[], painted=[], shifts=[];
    const context={
        fillRect(x,y,w,h){painted.push([this.fillStyle,y,h]);},
        putImageData(data,x,y){painted.push(['image',y,data.height]);}
    };
    const nodes={},worker={postMessage({shift}){if(shift) shifts.push(shift);},terminate(){}};
    const $=id=>nodes[id]??=Object.assign(new EventTarget(),{dataset:{},style:{setProperty(){}},setAttribute(){},
        getContext:()=>context,toBlob(callback,type){callback(new Blob([],{type}));}});
    for(const id of ['document','ImageData']) {
        const original=Object.getOwnPropertyDescriptor(globalThis,id);
        t.after(()=>{if (original) Object.defineProperty(globalThis,id,original); else delete globalThis[id];});
    }
    t.mock.timers.enable({apis:['setTimeout']});
    globalThis.ImageData=class {constructor(pixels,width){this.height=pixels.length/(width*4);}};
    globalThis.document={body:{append(){}},createElement:()=>({
        click(){downloads.push([this.download,painted.at(-1)]);}, remove(){}
    })};
    const view=initSstv({$,makeWorker:()=>worker,reveal(){}});
    const state={playing:true,hz:14230000,mode:'SSTV'};
    view.sync(state,'kiwi');
    view.receive(new Float32Array(512),48000,false);
    const emit=data=>worker.onmessage({data});
    return {$,view,state,downloads,painted,shifts,emit};
}

test('Teilbilder erst nach der Kennungssuche und nur mit Autospeichern einmal herunterladen',async t=>{
    const {$,downloads,emit}=await sstvView(t);
    const badId=fskId([42,36,44,17,33,34,35,15,48,1,7]);
    for (const [tail,suffix] of [
        [[...footer,[3400,0]],/Z\.png$/],
        [[...footer,...cwId(dl1abc)],/Z-DL1ABC\.png$/],
        [fskCall,/Z-DL1ABC-P\.png$/],
        [[...badId,[4100,0]],/Z\.png$/],
        [[...visTrailer,[3400,0]],null]
    ]) {
        $('sstv-autosave').checked=!!suffix;
        const before=downloads.length;
        const events=decode([...m2Tail,...tail]);
        assert.equal(events.filter(e=>e.type==='end').length,1);
        assert.equal(events.at(-1).type,'id');
        for (const data of events) {
            assert.equal(downloads.length,before);
            emit(data);
            if (data.type==='end') {
                assert.equal($('sstv-status').textContent,'\u200711 / 256');
                t.mock.timers.tick(2900);
            }
            if (data.type==='id-active') t.mock.timers.tick(5000);
        }
        const expected=before+(suffix ? 1 : 0);
        assert.equal(downloads.length,expected);
        if (suffix) assert.match(downloads.at(-1)[0],suffix);
        const call=events.at(-1).call;
        assert.equal($('sstv-status').textContent,'\u200711 / 256'+(call ? ' · '+call : ''));
        emit({type:'end'});
        emit({type:'id'});
        t.mock.timers.tick(60000);
        assert.equal(downloads.length,expected);
    }
});

test('Autospeichern bleibt gespeichert, schreibt schwarze Luecken mit und speichert genau einmal pro Bild',async t=>{
    const {$,view,state,downloads,painted,shifts,emit}=await sstvView(t);
    const start={type:'start',vis:40,width:320,height:256,name:'Martin M2',offset:0};
    const row=n=>emit({type:'rows',pixels:new Uint8ClampedArray(1280),row:n,quality:94,offset:0,complete:n===255});
    emit(start);
    row(255);
    assert.equal(downloads.length,0);
    $('sstv-autosave').checked=true;
    emit(start);
    row(0);
    view.sync({...state,hz:14230250},'kiwi');
    assert.deepEqual(shifts,[-250]);
    assert.equal($('sstv-image').hidden,false);
    emit({type:'lost',row:1,count:5});
    assert.deepEqual(painted.at(-1),['#000',1,5]);
    assert.equal($('sstv-status').textContent,'\u2007\u20076 / 256');
    emit({...start,type:'resume',row:9,partial:true});
    assert.deepEqual(painted.at(-1),['#000',1,8]);
    row(9);
    for (const next of [10,99,100]) {
        emit({type:'quality',next,quality:0});
        const line = $('sstv-status').textContent;
        assert.equal(line.indexOf('/'),4);
        assert.equal(line.trimStart(),next+' / 256');
    }
    assert.equal(downloads.length,0);
    row(255);
    row(255);
    assert.equal(downloads.length,0);
    assert.equal($('sstv-status').textContent,'256 / 256');
    emit({type:'id'});
    assert.equal(downloads.length,1);
    assert.match(downloads[0][0],/^OpenSDR-SSTV-14230250Hz-.*Z\.png$/);
    assert.deepEqual(downloads[0][1],['image',255,1]);
    emit(start);
    row(255);
    emit({type:'id',encoding:'CW',call:'DL1ABC/P'});
    emit({type:'id',encoding:'CW',call:'DL1ABC/P'});
    assert.equal(downloads.length,2);
    assert.match(downloads[1][0],/Z-DL1ABC-P\.png$/);
    assert.equal($('sstv-status').textContent,'256 / 256 · DL1ABC/P');
    $('sstv-autosave').checked=false;
    emit(start);
    row(0);
    $('sstv-save').dispatchEvent(new Event('click'));
    row(255);
    assert.equal(downloads.length,3);
    emit({type:'id',encoding:'FSK',call:'F4ABC'});
    $('sstv-save').dispatchEvent(new Event('click'));
    assert.match(downloads[3][0],/Z-F4ABC\.png$/);
    $('sstv-autosave').checked=true;
    emit(start);
    row(255);
    $('sstv-save').dispatchEvent(new Event('click'));
    emit({type:'id',encoding:'CW',call:'DL1ABC'});
    assert.equal(downloads.length,5);
    assert.match(downloads[4][0],/Z\.png$/);
    emit(start);
    row(255);
    t.mock.timers.tick(20000);
    assert.equal(downloads.length,6);
    emit(start);
    row(255);
    emit(start);
    assert.equal(downloads.length,7);
    assert.deepEqual(downloads[6][1],['image',255,1]);
    row(2);
    emit({type:'lost',row:3,count:5});
    emit({type:'id',encoding:'CW',call:'G3ABC'});
    assert.match(downloads[7][0],/Z-G3ABC\.png$/);
    emit(start);
    row(255);
    view.sync({...state,hz:3730000},'kiwi');
    assert.equal(downloads.length,9);
    assert.match(downloads[8][0],/^OpenSDR-SSTV-14230250Hz-.*Z\.png$/);
    view.receive(new Float32Array(512),48000,false);
    emit(start);
    row(255);
    view.sync({...state,playing:false,hz:3730000},'kiwi');
    t.mock.timers.tick(60000);
    assert.equal(downloads.length,10);
    assert.match(downloads[9][0],/^OpenSDR-SSTV-3730000Hz-.*Z\.png$/);

    // Ausfall bis zum Bildende. Zeiten und Kennungen kommen aus dem echten Decoder.
    view.sync(state,'kiwi');
    view.receive(new Float32Array(512),48000,false);
    const tail=[...Array(5).fill(martin(73.216)).flat(),[17*226.798,0]];
    const interrupted={vis:40,row:234};
    for (const withId of [false,true]) {
        emit(start);
        const events=decode([...tail,...(withId ? cwId(dl1abc) : [[3100,0]])],{interrupted});
        const expected=downloads.length;
        for (const data of events) {
            if (data.type==='id') assert.equal(downloads.length,expected);
            emit(data);
            if (data.type==='gap' && data.row+data.count===256) {
                assert.equal($('sstv-status').textContent,'256 / 256');
                assert.deepEqual(painted.at(-1),['#000',255,1]);
                t.mock.timers.tick(2900);
                assert.equal(downloads.length,expected);
            }
            if (data.type==='id-active') t.mock.timers.tick(5000);
        }
        assert.equal(downloads.length,expected+1);
        assert.match(downloads.at(-1)[0],withId ? /Z-DL1ABC\.png$/ : /Z\.png$/);
        t.mock.timers.tick(60000);
        assert.equal(downloads.length,expected+1);
    }
    emit(start);
    row(253);
    emit({type:'lost',row:254,count:2});
    t.mock.timers.tick(3600);
    assert.equal(downloads.length,13);
    $('sstv-autosave').checked=false;
    emit(start);
    row(253);
    emit({type:'lost',row:254,count:2});
    emit({type:'id'});
    t.mock.timers.tick(60000);
    assert.equal(downloads.length,13);
});

test('Bei ausbleibender Synchronisation zaehlen Martin, Robot und PD bis zur Bildhoehe',()=>{
    for (const [vis,first,step,ms,line] of [
        [40,236,1,226.798,martin(73.216)],
        [8,218,1,150,[...even,...odd]],
        [95,470,2,508.48,pd(121.6)]
    ]) {
        const mode=sstvModes.find(m=>m.vis===vis);
        const events=decode([...Array(5).fill(line).flat(),[14000,0]],{interrupted:{vis,row:first}});
        const lost=events.findIndex(e=>e.type==='lost');
        assert.ok(lost>0,mode.name);
        let next=events.filter(e=>e.type==='rows').at(-1);
        let row=next.row+next.pixels.length/(mode.width*4);
        const initial=row;
        for (const gap of events.slice(lost).filter(e=>e.type==='lost'||e.type==='gap')) {
            assert.equal(gap.row,row,mode.name);
            if (gap.type==='gap') assert.equal(gap.count,step,mode.name);
            row+=gap.count;
            assert.ok(row<=mode.height,mode.name);
        }
        assert.equal(row,mode.height,mode.name);
        assert.equal(events.at(-2).row+events.at(-2).count,mode.height);
        assert.deepEqual(events.filter(e=>e.type==='id'),[{type:'id'}]);
        assert.ok(!events.some(e=>e.complete));
        const tooEarly=decode([...Array(5).fill(line).flat(),[(mode.height-initial)/step*ms+2700,0]],{interrupted:{vis,row:first}});
        assert.ok(!tooEarly.some(e=>e.type==='id'));
    }
});

test('Auch bei fehlendem letztem Sync bleibt Zeit fuer eine verspaetete CW-Kennung',()=>{
    const signal=[...Array(5).fill(martin(73.216)).flat(),[226.798,0],[2050,0],...cwId(dl1abc)];
    const events=decode(signal,{interrupted:{vis:40,row:250}});
    assert.deepEqual(events.find(e=>e.type==='lost'),{type:'lost',row:255,count:1});
    assert.deepEqual(events.at(-1),{type:'id',encoding:'CW',call:'DL1ABC'});
});

test('Neustart kurz vor dem Bildende beruecksichtigt den Zeittakt und die Audioluecke',()=>{
    const interrupted={vis:40,row:245,nextSyncMs:-8*226.798+4.862,periodMs:226.798,offset:0};
    const events=decode([[3*226.798,0],...cwId(dl1abc)],{interrupted});
    assert.deepEqual(events[0],{type:'lost',row:245,count:8});
    assert.deepEqual(events.filter(e=>e.type==='gap').map(e=>e.row),[253,254,255]);
    assert.deepEqual(events.at(-1),{type:'id',encoding:'CW',call:'DL1ABC'});
});

test('Bildende und unmittelbar folgender VIS-Start bleiben auch bei gleichem Modus getrennt',()=>{
    for (const trailer of [footer,visTrailer,[[30,1200]]]) {
        const events=decode([...header(40),...m2Tail,...trailer,...header(40),...m2Tail,...visTrailer,[3200,0]],
            {noise:.045,offset:65});
        const signals=events.filter(e=>['start','end','id'].includes(e.type));
        assert.deepEqual(signals.map(e=>e.type),['start','end','start','end','id'],JSON.stringify(trailer));
        assert.deepEqual(signals.filter(e=>e.type==='start').map(e=>[e.row,e.vis]),[[0,40],[0,40]]);
        assert.deepEqual(events.filter(e=>e.type==='rows').map(e=>e.row),Array.from({length:22},(_,i)=>i%11));
    }
});
