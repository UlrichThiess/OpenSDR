import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { reconcile, transmission, readSites } from '../scripts/update-hfcc.mjs';
import { applyHfcc, scheduleKey } from '../src/hfcc.js';
import { parseEibi, isOnAir, matchingStations, mergeStations, stationMatches } from '../src/stations.js';
import { stationHelp, stationMapUrl, stationBandHelp } from '../src/station-view.js';
import { dialEntries, dialPlan, stationIndex } from '../src/radio-dial-data.js';
import { bandForStation, matchingBands } from '../src/bands.js';
import { locatorCenter } from '../src/locator.js';
import { favoriteBand } from '../src/favorites.js';
import { normalizePreferences } from '../src/preferences.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const hfcc = JSON.parse(read('public/shortwave/hfcc.json'));
const base = parseEibi(read('public/eibi.csv'));
const rows = applyHfcc(base, hfcc);
const plan = dialPlan('1','DE');

test('Die lokalen HFCC-Ergaenzungen passen zum Sendeplan und sind im Offline-Paket enthalten', () => {
    const meta = JSON.parse(read('public/eibi-meta.json'));
    assert.equal(hfcc.season, meta.season);
    assert.equal(hfcc.eibi, meta.updated);
    assert.equal(new Set(hfcc.patches.map(([key])=>key)).size, hfcc.patches.length);
    assert.equal(rows.length, base.length + hfcc.stats.additions);
    const changed = rows.slice(0,base.length).filter(row=>row.hfcc);
    assert.equal(changed.length, hfcc.stats.matched);
    assert.ok(changed.length > 2000);
    assert.equal(changed.filter(row=>!row.hfcc.previous).length, hfcc.stats.addedPower);
    assert.equal(changed.filter(row=>row.hfcc.previous && row.hfcc.previous!==row.hfcc.watts).length, hfcc.stats.differentPower);
    assert.equal(new Set(rows.map(r=>r.khz)).size - new Set(base.map(r=>r.khz)).size,hfcc.stats.newFrequencies);
    assert.ok(rows.every(r=>!r.hfcc || (r.countryName && r.countryName!==r.country && r.station && r.powerWatts>0)));
    const window = {};
    runInNewContext(read('assets/stations.js'),{window});
    assert.equal(JSON.stringify(window.OpenSDRStations.hfcc),JSON.stringify(hfcc));
    assert.equal(window.OpenSDRStations.eibi, read('public/eibi.csv'));
});

test('ITU-Festbreiten, Sonntag, Datumsgrenzen und Koordinaten werden korrekt umgerechnet', () => {
    const tx = transmission(' 6145 2300 0200 2,3,4,6,7,8,9,10               NAU  125 300       0 216 1       251026 270327 D  9600 NldEng     D   MBR MBR  3748');
    assert.equal(tx.start,1380);
    assert.equal(tx.days,'7');
    assert.equal(tx.lang,'NldEng');
    assert.equal(tx.loc,'NAU');
    assert.equal(tx.kw,125);
    assert.equal(tx.azimuth,300);
    assert.equal(tx.brc,'MBR');
    const on = iso => isOnAir(tx,new Date(iso+'Z'));
    assert.equal(on('2026-10-19T01:00'),false);
    assert.equal(on('2026-10-25T23:00'),true);
    assert.equal(on('2026-10-26T01:59'),true);
    assert.equal(on('2026-10-26T02:00'),false);
    assert.equal(on('2027-03-28T23:00'),false);
    const sites = readSites('ANK Ankum                          HOL 52N32 06E15\nRAN Rangitaiki                     NZL 38S50 176E25\nWOF Woofferton                     G   52N19 002W43');
    assert.equal(sites.ANK.lon,6.25);
    assert.equal(sites.RAN.lat,-38.83333);
    assert.equal(sites.WOF.lon,-2.71667);
});

test('Gleiche Frequenz allein reicht nicht aus. Standort, Sprache, Wochentag und Mehrdeutigkeit bleiben getrennt', () => {
    const [row] = parseEibi('header\n6150;1200-1300;Mo-Fr;G;BBC;E;Eu;/D-n;1;;');
    const tx = {khz:6150,start:720,end:780,days:'12345',loc:'NAU',country:'D',kw:100,brc:'BBC',
        lang:'Eng',azimuth:250,ciraf:'28',digital:false,from:20261025,until:20270327};
    const check = (...items) => reconcile([row],items,hfcc.sites);
    for (const change of [{days:'67'},{lang:'Deu'},{loc:'WOF'},{brc:'CRI'},{digital:true},{start:780,end:810}]) {
        assert.equal(check({...tx,...change}).patches.length,0);
    }
    const match = check(tx);
    assert.equal(match.patches[0][0],scheduleKey(row));
    assert.equal(match.additions.length,0);
    const conflict = check(tx,{...tx,kw:250});
    assert.equal(conflict.stats.ambiguous,1);
    assert.equal(conflict.patches.length,0);
    const enriched = applyHfcc([row],{...hfcc,...match})[0];
    assert.equal(enriched.powerWatts,100000);
    assert.equal(enriched.sites,row.sites);
    assert.equal(row.powerWatts,undefined);
});

test('Sendeleistung je Sendung, abweichende Standortleistung, Relais und Antennenrichtung', () => {
    const rro = rows.find(row=>row.station==='Radio Romania Int.' && row.khz===5955 && row.start===900);
    assert.equal(rro.powerWatts,100000);
    assert.equal(rro.hfcc.previous,300000);
    const help = stationHelp(rro);
    assert.equal(help.split('\n')[1],'5,955 MHz · AM · 100 kW');
    assert.doesNotMatch(help.split('\n')[1],/HFCC/);
    assert.match(stationHelp({...rro,target:'Eu, Nord-Amerika'}),/Europa, Nord-Amerika/);
    assert.match(help,/\n270°\n15:00–15:30 UTC · Täglich · Italienisch/);
    assert.doesNotMatch(help,/Senderichtung/);
    assert.equal(stationHelp(rro,locatorCenter('JN37TV')).split('\n')[5], '97° · 1.456,1 km · 270°');
    const relay = rows.find(row=>row.station==='BBC' && row.khz===5845 && row.start===990);
    assert.equal(relay.country,'G');
    assert.equal(relay.hfcc.loc,'DB');
    assert.equal(relay.powerWatts,250000);
    assert.match(stationMapUrl(relay),/38\.66667%2C68\.83333/);
    assert.ok(stationMatches(relay,'BBC HFCC Koreanisch'));
    assert.equal(rows.filter(r=>r.station==='Radio Horizon' && r.khz===5900).length,1);
    assert.ok(rows.filter(r=>r.station.includes('Jammer')).every(r=>!r.hfcc));
});

test('Die sechste Zeile zeigt Peilung, Entfernung und alle Antennenrichtungen je einmal', () => {
    const center = locatorCenter('JN37TV');
    const slots = rows.filter(r=>r.khz===5955 && r.station==='Radio Romania Int.' && r.siteCode==='t');
    const index = stationIndex(slots);
    const expected = '97° · 1.456,1 km · 270° / 210° / 30°';
    const date = new Date('2026-12-20T15:15:00Z');
    for (const currentOnly of [false,true]) {
        const [station] = matchingStations(slots,{currentOnly,date});
        const lines = stationHelp(station,center).split('\n');
        assert.equal(lines[5],expected);
        assert.equal(lines.length,6+slots.length);
        assert.ok(lines.slice(6).every(line => line.includes(' UTC') && !line.includes('°')));
        const [dial] = dialEntries({min:5955000,max:5955000,country:'DE',plan,index,center,currentOnly,now:date});
        assert.equal(dial.help,lines.join('\n'));
        assert.doesNotMatch(dial.help,/Senderichtung|UTC.*°/);
    }
    const without = stationHelp({...slots[0],hfcc:undefined},center).split('\n');
    assert.equal(without[5],'97° · 1.456,1 km');
});

test('Zusaetzlicher HFCC-Sendeplatz ist zur selben UTC-Zeit in Skala und Senderliste verfuegbar', () => {
    const index = stationIndex(rows);
    for (const [iso,expected] of [['2026-12-18T16:30',0],['2026-12-21T16:30',1],['2026-12-21T17:00',0],['2026-12-26T16:30',0]]) {
        const date = new Date(iso+'Z'), query = 'BBC Koreanisch 5920';
        const list = matchingStations(rows,{query,currentOnly:true,date});
        const dial = dialEntries({min:5919000,max:5921000,country:'DE',plan,index,query,currentOnly:true,now:date});
        assert.equal(list.length,expected);
        assert.equal(dial.length,expected);
        if (expected) {
            assert.deepEqual(dial[0].target.station,list[0]);
            assert.doesNotMatch(stationHelp(list[0]),/HFCC/);
            assert.match(stationHelp(list[0]),/21\.12\.2026/);
            assert.match(dial[0].help,/100 kW/);
        }
    }
});

test('Eine 60-m-Bandwahl, getrennte Rundfunkbereiche und die fuenf Zeitzeichensender', () => {
    const bands = matchingBands('sw');
    const band = bands.find(b=>b.id==='sw-60');
    assert.deepEqual(stationBandHelp(band).split('\n'),['60 m Tropenband','4,750 MHz - 4,995 MHz','60,06 m – 63,158 m',
        '5,005 MHz - 5,060 MHz','59,289 m – 59,94 m','4,995 MHz - 5,005 MHz · Normalfrequenzen und Zeitzeichen','59,94 m – 60,06 m']);
    for (const id of ['sw-60a','sw-60b']) assert.equal(normalizePreferences({controls:{'station-band':id}}).controls['station-band'],'sw-60');
    for (const hz of [4750000,4995000,5005000,5060000]) assert.equal(bandForStation(bands,hz,'AM').id,'sw-60');
    assert.equal(bandForStation(bands,5000000,'AM'),undefined);
    assert.notEqual(favoriteBand({hz:5000000,mode:'AM'},bands),'sw-60');
    assert.equal(bandForStation(bands,5000000,'AM','time').id,'sw-60');
    const time = rows.filter(row=>row.band==='time');
    assert.equal(time.length,5);
    assert.ok(time.every(row=>stationMatches(row,'Zeitzeichen') && stationMapUrl(row)));
    const markers = dialEntries({min:4995000,max:5005000,country:'DE',plan,index:stationIndex(rows)});
    assert.equal(markers[0].target.mode,'CW');
    assert.equal(markers[0].hz,4996000);
    assert.equal(markers[1].hz,5000000);
    assert.equal(markers[1].choices.length,4);
    const hawaii = stationHelp(time.find(row=>row.station==='WWVH Hawaii'));
    assert.match(hawaii,/5,000 MHz · AM · 10 kW/);
    assert.doesNotMatch(hawaii,/Frauenstimme/);
});

test('Channel 292 zeigt die Leistung auch bei einer laufenden Sendung ohne eigene Leistungsangabe', () => {
    const slots = rows.filter(r=>r.khz===3955 && r.station==='Channel 292');
    const date = new Date('2026-12-20T21:30:00Z');
    const index = stationIndex(slots);
    const times = ['07:00–20:00', '21:00–04:59', '22:00–04:59'].map(time=>time+' UTC · Täglich · Deutsch, Englisch');
    for (const currentOnly of [false,true]) {
        const [station] = matchingStations(slots,{currentOnly,date});
        const lines = stationHelp(station).split('\n');
        assert.equal(lines[1],'3,955 MHz · AM · 1 kW');
        assert.deepEqual(lines.slice(6),times);
        const [dial] = dialEntries({min:3955000,max:3955000,country:'DE',plan,index,currentOnly,now:date});
        assert.deepEqual(dial.help.split('\n'),lines);
    }
});

test('Verschiedene Leistungen stehen aufsteigend und ohne doppelte Werte im dritten Feld', () => {
    const [row] = parseEibi('header\n6150;1200-1300;Mo-Fr;G;BBC;E;Eu;/D-n;1;;');
    const slots = [250000,undefined,100000,500,250000].map(powerWatts=>({...row,powerWatts}));
    const [station] = matchingStations(slots,{currentOnly:false});
    const lines = stationHelp(station).split('\n');
    assert.equal(lines[1],'6,150 MHz · AM · 500 W / 100 kW / 250 kW');
    assert.deepEqual(lines.filter(line=>line.includes(' UTC')),['12:00–13:00 UTC · Mo-Fr · Englisch']);
});

test('Im gesamten Kurzwellenplan stehen Leistungsangaben ausschliesslich in Zeile zwei', () => {
    for (const station of matchingStations(rows,{currentOnly:false})) {
        const lines = stationHelp(station).split('\n');
        const known = (station.sources || [station]).some(slot=>slot.powerWatts>0);
        const fields = lines[1].split(' · ');
        assert.equal(fields.length,known ? 3 : 2,lines[1]);
        if (known) assert.match(fields[2],/\d k?W\b/);
        assert.doesNotMatch(lines.slice(2).join('\n'),/\d\s*k?W(?!\p{L})/iu,lines[0]+' '+lines[1]);
    }
});

test('Shortwave Radio Gold bleibt mit und ohne Zeitplan eine Zeile mit allen sieben Zeiten', () => {
    const name = 'Shortwave Radio Gold', hz = 3975000;
    const records = rows.filter(r=>r.khz===3975);
    const favorite = { name, hz, mode:'AM' };
    const directory = mergeStations(records,[{ local:true, favorite:true, station:name, khz:3975, mode:'AM' }]);
    const index = stationIndex(records);
    assert.equal(index.length,1);
    const all = matchingStations(directory,{currentOnly:false});
    assert.equal(all.length,1);
    assert.equal(all[0].sources.length,7);
    const text = stationHelp(all[0]);
    assert.equal((text.match(/ UTC/g)||[]).length,7);
    assert.equal(text.split('\n')[1],'3,975 MHz · AM · 5 kW');
    assert.equal((text.match(/5 kW/g)||[]).length,1);
    assert.equal((text.match(/Rundstrahlung/g)||[]).length,1);
    assert.equal(stationHelp(all[0],locatorCenter('JN37TV')).split('\n')[5],'15° · 551,8 km · Rundstrahlung');
    assert.doesNotMatch(text,/23:00–01:00 UTC.*5 kW|Favoriten/);
    const dial = (currentOnly,now) => dialEntries({min:hz,max:hz,country:'DE',plan,index,now,currentOnly,favorites:[favorite]});
    const help = dial(false)[0].help;
    assert.equal(help,text);
    assert.equal((help.match(/ UTC/g)||[]).length,7);
    assert.equal((help.match(/5 kW/g)||[]).length,1);
    for (const [time,visible] of [['00:59',true],['01:00',false],['07:59',false],['08:00',true],['15:22',true],['23:30',true]]) {
        const date = new Date('2026-12-20T'+time+':00Z');
        const list = matchingStations(directory,{currentOnly:true,date}), scale = dial(true,date);
        assert.equal(list.length,visible?1:0,time);
        assert.equal(scale.length,list.length,time);
        if (!visible) continue;
        assert.equal(stationHelp(list[0]),text);
        assert.equal(scale[0].help,help);
    }
});

test('Die DRM-Kennungen aus EiBi, HFCC-Ergaenzungen und HFCC-Abgleich bleiben bis zur Skala erhalten',()=>{
    const read = name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
    const rows = applyHfcc(parseEibi(read('eibi.csv')),JSON.parse(read('shortwave/hfcc.json')));
    const drm = rows.filter(r=>r.format==='DRM');
    assert.ok(drm.some(r=>r.hfcc?.only));
    assert.ok(drm.some(r=>r.hfcc && !r.hfcc.only));
    assert.ok(drm.some(r=>!r.hfcc));
    assert.ok(drm.every(r=>r.mode==='DRM' && r.width===10000));
    const index = stationIndex(rows), plan = dialPlan('1','DE');
    const choices = dialEntries({min:7284999,max:7285001,hz:7285000,query:'RNZ',index,plan,country:'DE',currentOnly:false}).flatMap(g=>g.choices);
    assert.ok(choices.some(c=>c.target.mode==='DRM'));
});
