import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withLongwave } from '../src/longwave.js';
import { parseEibi, matchingStations, stationMode } from '../src/stations.js';
import { stationHelp, stationLanguage } from '../src/station-view.js';
import { dialEntries, dialPlan, stationIndex, modeAtFrequency } from '../src/radio-dial-data.js';
import { bandForStation } from '../src/bands.js';
import { worldRows } from '../src/world-stations.js';

const read = file => readFileSync(new URL('../public/'+file,import.meta.url),'utf8');
const sources = parseEibi(read('eibi.csv')).filter(row => row.khz <= 300);
const catalog = withLongwave(sources);
const directory = [...catalog, ...worldRows(JSON.parse(read('world-stations.json'))).filter(row => row.khz <= 300)];
const index = stationIndex(directory);
const plan = dialPlan('1','DE');
const list = (query = '', date) => matchingStations(directory,{ query, currentOnly:!!date, date });
const dial = (query = '', now) => dialEntries({ min:3000, max:300000, hz:17200, country:'DE',
    plan, index, currentOnly:!!now, now, query }).flatMap(group => group.choices.map(choice => choice.target));
const key = (hz, name, mode) => [hz,name,mode].join('|');

test('VLF und LF gelten weltweit, 30 kHz gehoeren nur zu VLF, engere Dienste behalten ihre Zuordnung', () => {
    for (const [region,country] of [['1','DE'],['2','US'],['3','JP']]) {
        const {bands} = dialPlan(region,country);
        const band = (hz,mode,kind) => bandForStation(bands,hz,mode,kind)?.id;
        assert.equal(band(2999,'CW'),undefined);
        assert.equal(band(3000,'CW'),'vlf');
        assert.equal(band(30000,'AM'),'vlf');
        assert.equal(band(30001,'CW'),'lf');
        assert.equal(band(77500,'DCF77'),'lf');
        assert.equal(band(300000,'AM'),'lf');
        assert.notEqual(band(300001,'AM'),'lf');
    }
    assert.equal(bandForStation(plan.bands,136000,'CW')?.id,'ham-2200');
    assert.equal(bandForStation(plan.bands,225000,'AM')?.id,'lw');
    assert.equal(bandForStation(plan.bands,225000,'AM','air-ndb')?.id,'air-ndb');
    assert.equal(bandForStation(plan.bands,162000,'CW','lf')?.id,'lf');
});

test('Alle Katalogeintraege sind mit gleicher Frequenz und Empfangsart auf der Skala erreichbar', () => {
    const targets = dial();
    const tunable = new Set(targets.map(item => key(item.hz,item.dialName,item.mode)));
    const stations = matchingStations(catalog,{currentOnly:false});
    assert.ok(stations.length >= 260);
    for (const row of stations) {
        const id = key(Math.round(row.khz*1000),row.station,stationMode(row));
        assert.ok(tunable.has(id),id);
        assert.doesNotMatch(stationHelp(row), /undefined|NaN/);
    }
    assert.deepEqual(dial('VLF').map(item=>item.hz).sort(), list('VLF').map(row=>Math.round(row.khz*1000)).sort());
    assert.equal(dial('LF').length,list('LF').length);
    assert.ok(list('LF').filter(row=>row.nav).length > 2000);
    assert.ok(list('LF').every(row=>row.khz>30 && row.khz<=300));
    assert.equal(list('LF SAQ Grimeton').length,0);
    assert.equal(list('VLF SAQ Grimeton').length,1);
    assert.equal(list('LF 60 kHz').length,3);
    assert.equal(dial('MNB 209 kHz').length,3);
    assert.equal(list('LF DGNSS').length,114);
    assert.ok(list('DGNSS').every(row=>row.emission==='MSK' && stationMode(row)==='DGNSS' && row.rxBandwidth===500));
    for (const [rate,count] of [[100,61],[200,52],[null,1]]) {
        assert.equal(list('DGNSS').filter(row=>row.dgnss.rate===rate).length,count);
    }
    assert.ok(list('DGNSS').every(row=>!stationHelp(row).includes('Hörkontrolle')));
    assert.equal(list('DGNSS Dziwnów')[0].khz,283.5);
});

test('Zeitzeichen, Telegrafie, Rundfunk und Funkrundsteuerung verwenden ihre passenden Empfangsfilter', () => {
    for (const [query,hz,mode,bandwidth] of [
        ['Iffezheim',293500,'DGNSS',500], ['Helgoland',298500,'DGNSS',500],
        ['SAQ',17200,'CW',250], ['DHO38',23400,'CW',500], ['DCF77',77500,'DCF77'],
        ['DCF49',129100,'CW',1000], ['HGA22',135600,'CW',1000], ['DCF39',139000,'CW',1000],
        ['DDH47',147300,'RTTY'], ['Jedynka',225000,'AM',10000], ['ALS162',162000,'CW',250]
    ]) {
        const row = list(query).find(item=>Math.round(item.khz*1000)===hz);
        assert.equal(stationMode(row),mode,query);
        const target = dial(query).find(item=>item.hz===hz);
        assert.equal(target.mode,mode,query);
        assert.equal(target.station.rxBandwidth,bandwidth,query);
        assert.equal(modeAtFrequency(hz,index,plan),mode,query);
    }
    assert.match(stationHelp(list('SAQ Grimeton')[0]),/Sondersendungen/);
    assert.match(stationHelp(list('DCF49')[0]),/FSK.*200 Bd/);
    assert.equal(stationLanguage(list('DHO38')[0]),'MSK');
    const radio = list('Jedynka')[0];
    assert.equal(stationLanguage(radio),'Polnisch');
    assert.equal(stationLanguage(radio,new Date(),true),'AM');
    assert.equal(stationLanguage(list('DDH47')[0],new Date(),true),'RTTY');
    assert.match(stationHelp(list('DHO38')[0]),/Hörkontrolle · CW/);
    assert.equal(list('DDH47')[0].rtty.shiftHz,85);
    assert.deepEqual(list('EFR Teleswitch').map(row=>row.khz),[129.1,135.6,139]);
    assert.deepEqual(list('RBU Time').map(row=>row.khz),[66.667]);
});

test('Sondersendungen, Zeitfenster und der Tageswechsel stimmen in Liste und Skala ueberein', () => {
    const early = new Date('2026-12-24T04:43:00Z'), late = new Date('2026-12-24T19:30:00Z');
    for (const view of [list,dial]) {
        assert.equal(view('SAQ Grimeton',early).length,0);
        assert.equal(view('RTZ Irkutsk',late).length,0);
        assert.equal(view('RTZ Irkutsk',early).length,1);
        assert.equal(view('RJH86 20.5 kHz',early).length,1);
        assert.equal(view('RJH86 20.5 kHz',late).length,0);
        assert.equal(view('MNB 209 kHz',early).length,3);
        assert.equal(view('MNB 209 kHz',late).length,0);
    }
});
