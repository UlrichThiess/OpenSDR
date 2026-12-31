import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../public/world-stations.json' with { type:'json' };
import { faxReception, faxPngName } from '../src/wfax/help.js';
import { dialLabels } from '../src/radio-dial.js';
import { worldRows, withWfaxSchedules } from '../src/world-stations.js';
import { stationIndex, dialPlan, dialEntries } from '../src/radio-dial-data.js';
import { stationHelp, stationModeLabel } from '../src/station-view.js';
import { parseEibi, matchingStations, stationMode, isOnAir } from '../src/stations.js';
import { regionalStations } from '../src/repeaters.js';
import { catalogBands } from '../src/amateur.js';
import { bandForStation } from '../src/bands.js';
import { MIN_HZ, MAX_HZ } from '../src/frequency.js';

const rows = worldRows(data), index = stationIndex(rows), plan = dialPlan('1','DE');
const center = { lat:47.94, lon:7.63 };
const dial = (hz,query='',source=index) => dialEntries({min:hz-1,max:hz+1,hz,query,plan,index:source,
    worldAir:true,country:'DE',currentOnly:false,center}).flatMap(group => group.choices);
const get = (code, band) => rows.find(row => row.band===band && row.station.startsWith(code));

test('Weltverzeichnis hat nur gueltige Empfangsfrequenzen und Standorte', () => {
    assert.ok(data.air.length>25000 && data.aids.length>10000 && data.sat.length>1500);
    assert.ok(new Set(Object.values(data.places).map(p=>p[1])).size>200);
    for (const row of rows) {
        assert.ok(row.khz*1000>=MIN_HZ && row.khz*1000<=MAX_HZ, row.station);
        assert.ok(row.station && stationMode(row));
        for (const site of row.sites || []) if ('lat' in site) {
            assert.ok(Math.abs(site.lat)<=90 && Math.abs(site.lon)<=180,row.station);
        }
    }
});

test('VHF-Kanal und Traeger getrennt, Weltsuche, Umkreis beiderseits der Grenze', () => {
    const local = get('EDTF INFO','air'), jfk = get('KJFK TWR','air');
    assert.equal(local.khz,118250);
    assert.match(stationHelp(local), /CH 118\.255/);
    assert.equal(jfk.country,'US');
    assert.ok(dial(jfk.khz*1000,'KJFK').some(c=>c.target.station===jfk));
    const near = regionalStations([local,jfk,get('ISS','sat'),get('BLM','air-nav')],[],['DE'],{...center,km:100});
    assert.ok(near.includes(local) && !near.includes(jfk) && near.some(r=>r.country==='FR'));
    assert.ok(near.some(r=>r.band==='sat'));
    const lahr = rows.find(row=>row.country==='DE' && row.station==='LHR NDB');
    assert.equal(lahr.khz,337);
    assert.equal(dial(337000,'Lahr')[0].target.mode,'AM');
});

test('Dichte Flugkanaele bleiben nach jedem Platz durchsuchbar', () => {
    const freq = new Map();
    for (const row of rows.filter(r=>r.band==='air')) {
        if (!freq.has(row.khz)) freq.set(row.khz,[]);
        freq.get(row.khz).push(row);
    }
    const group = [...freq.values()].sort((a,b)=>b.length-a.length)[0];
    const hz = group[0].khz*1000;
    assert.ok(group.length>500);
    assert.equal(dial(hz).length,12);
    const far = group.find(r=>r.country==='US');
    assert.ok(dial(hz,far.station).some(c=>c.target.station===far));
});

test('NOAA Weather Radio auf sieben Kanaelen, mit Rufzeichen und Standort', () => {
    const nwr = rows.filter(r=>r.band==='nwr');
    assert.ok(nwr.length>1000);
    assert.deepEqual([...new Set(nwr.map(r=>r.khz))],[162400,162425,162450,162475,162500,162525,162550]);
    const ny = get('KWO35','nwr');
    assert.equal(ny.khz,162550);
    assert.equal(ny.mode,'NBFM');
    assert.match(stationHelp(ny), /Empire State Building/);
    assert.equal(dial(162550000,'NOAA KWO35')[0].target.station,ny);
    assert.equal(bandForStation(plan.bands,162550000,'NBFM').id,'nwr');
    assert.equal(bandForStation(plan.bands,337000,'AM','air-ndb').id,'air-ndb');
    assert.notEqual(bandForStation(plan.bands,337000,'AM')?.id,'air-ndb');
});

test('Satellitendownlinks auf Skala und im eigenen Bereich, mit NORAD-Suche', () => {
    const iss = matchingStations(rows,{band:'sat',query:'NORAD 25544'}).find(r=>r.khz===145825);
    assert.ok(iss.station.includes('ISS'));
    assert.equal(iss.mode,'APRS');
    assert.equal(dial(145825000,'ISS')[0].target.mode,'APRS');
    assert.equal(dial(145825000,'NORAD 25544')[0].target.mode,'APRS');
    assert.equal(dial(145825000,'UOSAT 2')[0].target.mode,'NBFM');
    assert.match(stationHelp(iss),/NORAD 25544/);
    for (const r of rows.filter(r=>['sat','fax','drm'].includes(r.band))) {
        assert.equal(bandForStation(catalogBands,r.khz*1000,r.mode,r.band)?.group,r.band);
    }
});

test('BAKOM mit LV95-Umrechnung, DAB-Kanaelen und DVB-T-Mitten', () => {
    const bern = rows.find(r=>r.city==='BERN FORSTHAUS' && r.mode==='DAB');
    assert.ok(Math.abs(bern.sites[0].lat-46.952)<.002 && Math.abs(bern.sites[0].lon-7.438)<.026);
    assert.equal(bern.khz,209936);
    assert.ok(dial(209936000,'Forsthaus').some(r=>r.target.mode==='DAB'));
    assert.ok(rows.some(r=>r.mode==='DVB' && r.khz===578000 && r.country==='CH'));
    const fm = rows.find(r=>r.fm && r.country==='CH');
    assert.ok(dial(fm.khz*1000,fm.station).some(r=>r.target.mode==='WBFM'));
});

test('WFAX findet dieselben Wetterfaxsender wie WEFAX in Liste und Skala',()=>{
    const search=query=>matchingStations(rows,{query,currentOnly:false});
    const fax=rows.filter(row=>row.band==='fax');
    const matches=search('WFAX');
    assert.equal(matches.length,fax.length);
    assert.ok(matches.every(row=>row.faxCall));
    assert.ok(matches.every(row=>stationModeLabel(row)==='WFAX'));
    assert.deepEqual(matches,search('WEFAX'));
    assert.deepEqual(matches,search('Wetterfax'));
    assert.deepEqual(search('wfax Pinneberg').map(r=>r.khz),[3853.1,7878.1,13880.6]);
    assert.ok(dial(3853100,'WFAX').some(item=>item.target.mode==='WFAX'));
});

test('DRM und Aoki mit UTC-Wochentagen, NOAA mit FAX-Mittenfrequenz und passendem USB-Traeger', () => {
    const nz = get('RNZ Pacific','drm');
    assert.ok(isOnAir(nz,new Date('2026-12-20T17:00:00Z')));
    assert.ok(!isOnAir(nz,new Date('2026-12-19T17:00:00Z')));
    assert.doesNotMatch(stationHelp(nz),/Kein Decoder/);
    assert.equal(stationMode(nz),'DRM');
    assert.equal(stationModeLabel(nz),'DRM');
    assert.ok(dial(nz.khz*1000,'RNZ').some(c=>c.target.mode==='DRM'));
    assert.ok(rows.filter(r=>r.format==='DRM').every(r=>r.mode==='DRM' && r.width===10000));
    const fax = get('DDH3','fax');
    assert.equal(fax.khz,3853.1);
    assert.match(stationHelp(fax),/3855 kHz/);
    assert.ok(dial(3853100,'DDH3').some(c=>c.target.mode==='WFAX'));
    assert.equal(get('SVJ4','fax').khz,4481);
    const a = rows.find(row=>row.station==='ReflectionsEurope' && row.khz===3910);
    assert.equal(a.days,'7');
    assert.ok(isOnAir(a,new Date('2026-12-20T16:00:00Z')));
    assert.ok(!isOnAir(a,new Date('2026-12-21T16:00:00Z')));
    assert.equal(get('CHU Canada','sw').khz,3330);
});

test('DDK6 hat nur einen Rahmen, inklusive EiBi-Zeiten, auch am rechten Bildton',()=>{
    const schedule = parseEibi('header\n13882.5;0430-0545;;D;DWD Pinneberg Met Fax;;Eu;pi;1;;\n'+
        '13882.5;2035-2300;;D;DWD Pinneberg Met Fax;;Eu;pi;1;;\n13882.5;0000-2400;;D;Andere Station;E;Eu;pi;1;;');
    const all = withWfaxSchedules([...schedule,get('DDK6','fax')]);
    const results = matchingStations(all,{query:'WFAX',currentOnly:false});
    assert.equal(results.length,1);
    const [ddk6]=results;
    assert.equal(ddk6.khz,13880.6);
    assert.equal(ddk6.faxCall,'DDK6');
    assert.equal(ddk6.sources.length,2);
    assert.equal(matchingStations(all,{query:'DDK6',date:new Date('2026-12-28T20:32:34Z')}).length,0);
    assert.equal(matchingStations(all,{query:'DDK6',date:new Date('2026-12-28T20:36:00Z')}).length,0);
    assert.equal(matchingStations(all,{query:'DDK6',date:new Date('2026-12-28T21:01:00Z')}).length,1);
    assert.equal(ddk6.language,'USB');
    assert.equal(stationModeLabel(ddk6),'WFAX');
    assert.match(stationHelp(ddk6),/WFAX · USB/);
    assert.match(stationHelp(ddk6),/13882.5 kHz/);
    assert.doesNotMatch(stationHelp(ddk6),/Kein Decoder/);
    assert.equal(matchingStations(all,{query:'Andere Station',currentOnly:false})[0].khz,13882.5);
    const narrow = dial(13882924,'DDK6',stationIndex(all));
    assert.deepEqual(narrow.map(c=>[c.target.hz,c.target.mode]),[[13880600,'WFAX']]);
});

test('Alle WFAX-Kanäle im Weltkatalog haben geordnete Bildstarts mit Kartenbezeichnungen',()=>{
    const fax = rows.filter(r=>r.mode==='WFAX');
    assert.ok(fax.length>=70);
    for (const row of fax) {
        assert.ok(row.faxPlan?.length,row.station);
        let last = -1;
        for (const slot of row.faxPlan) {
            assert.ok(slot.start>last && slot.start<1440 && slot.duration>0,row.station);
            last = slot.start;
            const date = new Date(Date.UTC(2026,11,28,0,slot.start));
            assert.doesNotMatch(stationHelp(row,null,date),/undefined|Invalid|NaN/);
        }
    }
});

test('Pinneberg in Liste und Skala zeigt die Karte, die Sendepause und den Folgetag in UTC',()=>{
    const row = get('DDH3','fax');
    const now = new Date('2026-12-28T22:00:29Z');
    const help = stationHelp(row,null,now);
    assert.match(help,/22:00 UTC · Bodenanalyse · Nordatlantik und Europa/);
    assert.match(help,/Nächste Aussendung · Di.*04:30 UTC/);
    const dialAt = date=>dialEntries({min:3855600,max:3855700,hz:3853100,query:'DDH3',plan,index,now:date,
        country:'DE',currentOnly:true}).flatMap(group=>group.choices);
    assert.equal(dialAt(now)[0].target.help,help);
    const pause = new Date('2026-12-28T22:19Z');
    assert.equal(isOnAir(row,pause),false);
    assert.equal(dialAt(pause).length,0);
    assert.match(stationHelp(row,null,pause),/Sendepause laut Plan\nNächste Aussendung · Di.*04:30 UTC/);
    assert.match(stationHelp(row,null,new Date('2026-12-28T08:36Z')),/08:30 UTC .*\+24 h\n.*08:42 UTC .*\+48 h/);
});

test('WFAX berücksichtigt Nachtfrequenzen, Wochentage und kennzeichnet unbekannte Pläne',()=>{
    const at = (khz,iso)=>stationHelp(rows.find(r=>r.mode==='WFAX' && r.khz===khz),null,new Date(iso));
    assert.match(at(2616.6,'2026-12-28T22:06Z'),/22:00 UTC.*\n.*22:12 UTC/);
    assert.match(at(2616.6,'2026-12-28T05:10Z'),/Sendepause.*\n.*22:00 UTC/);
    assert.match(at(2616.6,'2026-12-28T23:59Z'),/23:48 UTC.*\n.*Di.*00:00 UTC/);
    assert.match(at(4272.1,'2026-12-28T22:00Z'),/Di.*07:00 UTC · Wassertemperatur/);
    assert.match(at(22557.7,'2026-12-28T22:00Z'),/Mi.*07:00 UTC/);
    const [unknown] = withWfaxSchedules(parseEibi('header\n5525;0000-2400;;CHN;BAF Beijing Meteo Fax;;FE;gx;1;;'));
    assert.match(stationHelp(unknown),/Kein bestätigter Kartenplan/);
});

test('DDH3 markiert beide Seitenbaender um 3855 kHz und stimmt weiter auf 3853,1 kHz ab',()=>{
    const hz = 3853100, now = new Date('2026-12-28T22:00:29Z');
    const bounds = {min:3850000,max:3860000};
    const entries = dialEntries({...bounds,hz,query:'DDH3',plan,index,now,country:'DE',currentOnly:true});
    const [frame] = dialLabels(entries,bounds,hz,1000,3,s=>s.length*6);
    assert.deepEqual([frame.low,frame.high,frame.left,frame.right,frame.x],[3853500,3856500,350,650,500]);
    assert.equal(frame.target.hz,hz);
    for (const f of [3853550,3856450]) assert.equal(dial(f,'DDH3')[0].target.hz,hz);
    const program = faxReception([get('DDH3','fax')],hz,null,now);
    assert.equal(program.call,'DDH3');
    assert.equal(faxPngName({hz,stamp:'20261228T220029Z',speed:120,program}),
        'OpenSDR-WFAX-DDH3-3853100Hz-20261228T220029Z-120LPM-Bodenanalyse-Nordatlantik-und-Europa.png');
});

test('EiBi ohne Weltkatalog trennt WFAX-Rufzeichen von Betreiber und Ortsnamen, auch ohne Kartenplan',()=>{
    const fax = withWfaxSchedules(parseEibi('header\n7880;0430-0545;;D;DWD Pinneberg Met Fax;;Eu;pi;1;;\n'+
        '5525;0000-2400;;CHN;BAF Beijing Meteo Fax;;FE;gx;1;;\n2640;1300-1325;;RUS;St.Peterburg Wx Fax;;Eu;sp;1;;'));
    const now = new Date('2026-12-28T22:00Z');
    assert.equal(faxReception(fax,7878100,null,now).call,'DDK3');
    assert.equal(faxReception(fax,2638100,null,now).call,'UGC');
    const program = faxReception(fax,5523100,null,now);
    assert.equal(faxPngName({hz:5523100,stamp:'20261228T220000Z',speed:120,program}),
        'OpenSDR-WFAX-BAF-5523100Hz-20261228T220000Z-120LPM.png');
});

test('UGS und UGC sind jeweils einmal suchbar und behalten Eiskartenzeiten, USB-Frequenz und Rufzeichen',()=>{
    const schedule = parseEibi('header\n2640;1300-1325;;RUS;St.Peterburg Wx Fax;R;NEu;pv;1;;');
    const all = withWfaxSchedules([...schedule,get('UGC','fax'),get('UGS','fax')]);
    assert.equal(all.length,2);
    assert.equal(matchingStations(all,{query:'St.Peterburg',currentOnly:false})[0].faxCall,'UGC');
    for (const [call,hz,starts] of [['UGS',146100,[330,690,870]],['UGC',2638100,[780]]]) {
        const matches = matchingStations(all,{query:'WFAX '+call,currentOnly:false});
        assert.equal(matches.length,1);
        assert.equal(matches[0].khz,hz/1000);
        assert.deepEqual(matches[0].faxPlan.map(p=>p.start),starts);
        assert.equal(dial(hz,call,stationIndex(all))[0].target.station.faxCall,call);
        const program = faxReception(all,hz,null,new Date(Date.UTC(2026,11,29,0,starts[0])));
        assert.equal(program.call,call);
        assert.equal(program.slot.type,'ice');
        assert.ok(faxPngName({hz,stamp:'stamp',speed:120,program}).startsWith('OpenSDR-WFAX-'+call+'-'));
    }
});
