import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afuSnapshot, mergeRepeaters, snapshotText } from '../scripts/repeater-import.mjs';
import { regionalStations } from '../src/repeaters.js';
import { locatorRange } from '../src/locator.js';
import { matchingStations, stationCovers, stationMode } from '../src/stations.js';
import { stationHelp, stationMapUrl } from '../src/station-view.js';
import { dialEntries, dialPlan, stationIndex, modeAtFrequency } from '../src/radio-dial-data.js';

const repeaters = JSON.parse(readFileSync(new URL('../public/repeaters.json',import.meta.url)));
test('Relaisausgaben in Liste, Suche und Skala verwenden denselben Standort und Traeger', () => {
    const source = [], areas = ['DE'], plan = dialPlan('1','DE');
    const range = locatorRange('JN37TV',30);
    const rows = regionalStations(source,repeaters,areas,range);
    assert.equal(regionalStations(source,repeaters,['DE'],range),rows);
    const query = 'Relais DB0FRG Schauinsland';
    const [row] = matchingStations(rows,{query,currentOnly:true});
    assert.equal(row.khz,438700);
    assert.equal(stationMode(row),'NBFM');
    assert.equal(stationCovers(row,438705000),true);
    assert.equal(stationCovers(row,438706250),false);
    assert.match(stationMapUrl(row),/47.95039%2C7.87548/);
    const info = stationHelp(row,range);
    assert.match(info,/DB0FRG\n438,700 MHz · FM\nDARC A05\nFreiburg\/Schauinsland/);
    assert.match(info,/° · 19,6 km/);
    assert.doesNotMatch(info,/Radioskala|kHz/);
    const index = stationIndex(rows);
    assert.equal(modeAtFrequency(438700000,index,plan),'NBFM');
    const [group] = dialEntries({min:438690000,max:438710000,country:'DE',plan,index,query,center:range});
    assert.equal(group.target.station,row);
    assert.equal(group.target.hz,438700000);
    assert.ok(rows.some(r=>r.station==='DB0ZF' && r.khz===145750));
    assert.equal(new Set(repeaters.map(r=>r.slice(0,3).join('/'))).size,repeaters.length);
    assert.ok(!repeaters.some(r=>r[2]==='DE' && /^OE\d/.test(r[1])));
    assert.ok(repeaters.some(r=>r[1]==='DB0HEL' && r[2]==='DE' && r[4]>54));
});

test('Grenznahe Relais, fehlende Koordinaten und Kurzwelle beim Radiuswechsel', () => {
    const data = [
        [145750000,'DB0A','DE','Nah',47.9,7.62,'FM'],
        [145750000,'DB0B','DE','Fern',52,8,'DMR'],
        [438700000,'HB9C','CH','Grenze',47.58,7.6,'FM'],
        [438700000,'DB0D','DE','Ort',null,null,'DMR'],
        [29600000,'DB0E','DE','KW',52,8,'FM']
    ];
    const select = km => regionalStations([],data,['DE'],locatorRange('JN37TV',km)).map(row=>row.station);
    assert.deepEqual(select(15),['DB0A','DB0D','DB0E']);
    assert.deepEqual(select(60),['DB0A','HB9C','DB0D','DB0E']);
    assert.deepEqual(select(0),['DB0A','DB0B','DB0D','DB0E']);
});

test('DB0YE findet genau die Ausgabe DB0DB am Hochblauen, auch in der Radioskala', () => {
    const center = locatorRange('JN37TV', 40);
    const rows = regionalStations([],repeaters,['DE'],center);
    const plan = dialPlan('1','DE'), index = stationIndex(rows);
    for (const query of ['DB0YE', 'db0db hochblauen 439.175', 'db0ye JN37US C4FM', 'DARC A47 439.175']) {
        const hits = matchingStations(rows,{query});
        assert.equal(hits.length,1,query);
        const [row] = hits;
        assert.equal(row.station,'DB0DB');
        assert.equal(row.khz,439175);
        assert.equal(row.mode,'NBFM');
        assert.equal(row.format,'FM/C4FM');
        assert.match(stationMapUrl(row),/47.77838%2C7.70124/);
        const detail = stationHelp(row,center);
        assert.match(detail,/Hochblauen, Aussichtsturm/);
        assert.equal(detail, ['DB0DB','439,175 MHz · FM/C4FM','DARC A47','Hochblauen, Aussichtsturm',
            '47.77838°, 7.70124°','156° · 14,2 km'].join('\n'));
        const dial = dialEntries({min:439165000,max:439185000,country:'DE',plan,index,query,center});
        assert.equal(dial.length,1);
        assert.equal(dial[0].target.station,row);
        assert.equal(dial[0].target.hz,439175000);
        assert.equal(dial[0].help,detail);
    }
    const far = regionalStations([],repeaters,['DE'],locatorRange('JN37TV',5));
    assert.equal(matchingStations(far,{query:'DB0YE'}).length,0);
    assert.ok(!repeaters.some(r=>r[0]===431575000 && r[1]==='DB0DB'));
});

test('Vereinsangaben haben Vorrang. Andere Ausgaben und Gleichwellen bleiben erhalten', () => {
    const rows = regionalStations([],repeaters,['DE']);
    for (const [station,khz,format] of [
        ['DB0ZF',438850,'FM'], ['DB0FB',438900,'FM'], ['DB0TN',439000,'FM/C4FM'], ['DB0LHR',439400,'FM'],
        ['DB0WBD',438475,'D-STAR'], ['DB0WBD',438375,'C4FM'], ['DB0TIT',439487.5,'D-STAR/C4FM'],
        ['DB0EWB',439175,'DMR/FM'], ['DB0DB-B',439587.5,'D-STAR'], ['DM0RLB',438762.5,'DMR']
    ]) {
        assert.deepEqual(rows.filter(r=>r.station===station && r.khz===khz).map(r=>r.format),[format],station);
    }
    const club = matchingStations(rows,{query:'VFDB Z06 DB0ZF'});
    assert.deepEqual(club.map(r=>r.khz), [145750,438850,1298550]);
    assert.ok(club.every(r=>stationHelp(r).split('\n')[2]==='VFDB Z06'));
    assert.ok(!rows.some(r=>r.station==='DM0RLB' && r.khz===438762.6));
    assert.ok(!rows.some(r=>r.station==='DB0YE'));
});

test('afu.tools-Import trennt Ausgabe, Eingabe und Simplex und behaelt nur Empfangsdaten', () => {
    const source = {callsign:'db0xyz', qth:'Teststadt', land:'DE', rx_mhz:438.7125, tx_mhz:431.1125,
        locator:'jn37tv', mode:'DStar', keeper:'Intern', remarks:'Intern'};
    const data = { quellenangabe:{nennung:'afu.tools · Beispiel'}, repeaters:[
        source, {...source,tx_mhz:source.rx_mhz}, {...source,mode:'ATV'}, {...source,rx_mhz:5700},
        {...source,tx_mhz:null}, {...source,callsign:'<script>'}, {...source,callsign:'DB0XYZ-XLX'}
    ] };
    const snapshot = afuSnapshot(data);
    assert.deepEqual(snapshot.rows,[[438712500,'DB0XYZ','DE','Teststadt','JN37TV','D-STAR']]);
    assert.deepEqual(JSON.parse(snapshotText(snapshot)),snapshot);
    assert.doesNotMatch(snapshotText(snapshot),/Intern|431112500/);
    assert.throws(()=>afuSnapshot({...data,count:100}),/Unvollstaendig/);
    assert.throws(()=>afuSnapshot({...data,quellenangabe:null}),/Unvollstaendig/);
    assert.throws(()=>afuSnapshot({...data,repeaters:[]}),/Keine Relais/);
    const [row] = matchingStations(regionalStations([],mergeRepeaters([],snapshot),['DE']),{query:'db0xyz'});
    assert.match(stationHelp(row),/≈ 47.89583°, 7.625°/);
    assert.equal(matchingStations([row],{query:'Beispiel'}).length,0);
});

test('Quellenabgleich erhaelt Betriebsarten, genaue Positionen und benachbarte Traeger', () => {
    const old = [
        [438712500,'DB0XYZ','DE','Ort',47.9,7.62,'FM'],
        [438712501,'DB0XYZ','DE','Ort',47.9,7.62,'FM'],
        [439175000,'DB0YE','DE','Alt',null,null,'DMR']
    ];
    const afu = {credit:'afu.tools',rows:[
        [438712500,'DB0XYZ-B','DE','Ort','JN37TV','D-STAR'],
        [438712500,'DB0Q','DE','Ort','JN37TV','FM',47.93,7.65],
        [439175000,'DB0YE','DE','Alt','','FM'], [439175000,'DB0DB','DE','Alt','','DMR']
    ]};
    const merged = mergeRepeaters(old,afu);
    const matches = merged.filter(r=>r[1]==='DB0XYZ');
    assert.equal(matches.length,2);
    assert.deepEqual(matches[0].slice(4,7),[47.9,7.62,'D-STAR/FM']);
    assert.equal(matches[0][7].alias,'DB0XYZ-B');
    assert.equal(matches[1][0],438712501);
    assert.deepEqual(merged.find(r=>r[1]==='DB0Q').slice(4,6),[47.93,7.65]);
    assert.deepEqual(merged.filter(r=>r[0]===439175000).map(r=>[r[1],r[6]]),[['DB0DB','FM/C4FM']]);
});
