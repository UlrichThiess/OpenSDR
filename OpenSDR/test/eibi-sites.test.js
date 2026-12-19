import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSites } from '../scripts/eibi-sites.mjs';
import { matchingStations, parseEibi, stationMode } from '../src/stations.js';
import { dialEntries, dialPlan, stationIndex } from '../src/radio-dial-data.js';
import { stationHelp, stationMapUrl } from '../src/station-view.js';
import { locatorCenter } from '../src/locator.js';

const center = locatorCenter('JN37SV');
const plan = dialPlan('1', 'DE');
const rows = parseEibi(readFileSync(new URL('../public/eibi.csv', import.meta.url), 'utf8'));
const index = stationIndex(rows);

test('EiBi-Standorte erkennen Grad, Minuten, Sekunden, Vorzeichen und mehrdeutige Eintraege', () => {
    const sites = parseSites(`IV) Transmitter site codes.
   D:   n-Nauen 52N38'55"-12E54'33"
        dt-Datteln 51N39-07E21
   PLW: Koror-Babeldaob (Medorn) 07N27'22"-134E28'24"
   ASC: Ascension Island, 07S54-14W23
   CHL: v-Valparaiso 32S48-71W29 or 33S01'13"-71W38'32"
        z-Fehler 98S30-71W19
        x-A 35S12-71W05
        x-B 36S12-71W05`);
    assert.deepEqual(Object.keys(sites), ['D-n','D-dt','PLW','ASC']);
    assert.deepEqual(sites['D-n'], {name:'Nauen',lat:52.64861,lon:12.90917});
    assert.deepEqual(sites.ASC, {name:'Ascension Island',lat:-7.9,lon:-14.38333});
});

test('Heimatsender, Auslandsrelais und ungeklaerte Standorte in Liste und Skala', () => {
    const [home, relay, defaultSite, unknown, blank, upper, lower] = parseEibi('header\n' +
        ['D;Europa24;D;Eu;dt','G;BBC;E;Eu;/D-n','G;BBC;E;Eu;/UZB','G;BBC;E;Eu;/UZB-zzz',
            'TWN;Radio;E;Eu;', 'CHN;Radio;E;Eu;B','CHN;Radio;E;Eu;b']
            .map(fields => '6150;1200-1300;;' + fields + ';1;;').join('\n'));
    assert.equal(home.sites[0].name, 'Datteln');
    assert.equal(relay.sites[0].name, 'Nauen');
    assert.equal(defaultSite.sites[0].name, 'Tashkent');
    assert.notEqual(upper.sites[0].lat, lower.sites[0].lat);
    assert.equal(matchingStations([upper, lower], {currentOnly:false}).length, 2);
    for (const row of [unknown, blank]) {
        assert.equal(stationMapUrl(row), null);
        assert.doesNotMatch(stationHelp(row, [], center), /Koordinaten|Richtung|Entfernung/);
    }
    assert.match(stationMapUrl(relay), /52.64861%2C12.90917.*satellite/);
    const help = stationHelp(relay, [], center);
    assert.match(help, /Nauen · Koordinaten.*\nRichtung \d+° · Entfernung [\d.,]+ km/);
    assert.doesNotMatch(stationHelp(relay), /Richtung|Entfernung/);
    assert.deepEqual(matchingStations([relay], {currentOnly:false,query:'Nauen'}), [relay]);
    const [dial] = dialEntries({ min:6150000, max:6150000, plan, index:[relay], country:'DE', currentOnly:false, center });
    assert.ok(dial.details[0].includes(help.split('Nauen · ')[1]));
});

test('Gesamter EiBi-Plan liefert in Liste und Skala dieselben Programme, Frequenzen und Betriebsarten', () => {
    assert.ok(rows.filter(r => r.sites).length > 6000);
    for (const [currentOnly, time] of [[false, '13:00'], [true, '13:00'], [true, '00:15']]) {
        const date = new Date('2026-12-19T' + time + 'Z');
        const list = matchingStations(rows, { currentOnly, date });
        const dial = dialEntries({ min:0, max:30000000, country:'DE', plan, index, currentOnly, now:date });
        const programs = dial.flatMap(r => r.choices.filter(c => c.target.station));
        assert.deepEqual(new Set(programs.map(c => [c.target.hz,c.name,c.target.mode].join('|'))),
            new Set(list.map(r => [Math.round(r.khz*1000),r.station,stationMode(r)].join('|'))));
    }
});
