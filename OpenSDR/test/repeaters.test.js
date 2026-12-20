import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
    assert.match(info,/DB0FRG\n438,700 MHz · FM\nRelais · Deutschland\nFreiburg\/Schauinsland/);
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
