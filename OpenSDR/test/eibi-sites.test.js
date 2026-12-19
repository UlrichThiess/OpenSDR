import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSites } from '../scripts/eibi-sites.mjs';
import { matchingStations, parseEibi, stationMode, stationMatches } from '../src/stations.js';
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

test('Alle Sprachen und Zielgebiete im B26-Plan sind ausgeschrieben, Funkdienste behalten ihre Abstimmart', () => {
    for (const row of rows) {
        if (row.languageCode) assert.notEqual(row.language, row.languageCode, row.languageCode);
        if (row.targetCode) assert.notEqual(row.target, row.targetCode, row.targetCode);
    }
    const [mixed, morse, sideband] = parseEibi('header\n6150;1200-1300;;G;BBC;E,F;NAm;;1;;\n'
        + '6100;1200-1300;;D;Test;-CW;E;;1;;\n6240;1100-1200;;D;Radio;-USB;SEA;;1;;');
    assert.equal(mixed.language, 'Englisch, Französisch');
    assert.equal(mixed.target, 'Nordamerika');
    assert.equal(morse.target, 'Spanien');
    assert.equal(sideband.target, 'Südostasien');
    assert.equal(stationMode(morse), 'CW');
    assert.equal(stationMode(sideband), 'USB');
    const text = stationHelp(mixed);
    assert.ok(text.includes('Englisch, Französisch · Nordamerika'));
    assert.doesNotMatch(text, /Sprache E|NAm/);
    for (const query of ['BBC English','englisch bbc französisch', 'BBC 6150 kHz French','6,150 MHz  bbc englisch', 'BBC North America']) {
        assert.ok(stationMatches(mixed,query),query);
    }
    for (const query of ['BBC German','BBC Deutsch', 'BBC English 6145 kHz', 'BBC English Asien']) {
        assert.equal(stationMatches(mixed,query),false,query);
    }
});

test('BBC English findet alle englischen Sendezeiten vor der Gruppierung und auch in der Radioskala', () => {
    const expected = rows.filter(r => r.station.includes('BBC') && r.languageCode.split(',').includes('E'));
    assert.ok(expected.length > 10);
    const list = matchingStations(rows,{query:'BBC English', currentOnly:false});
    assert.deepEqual(new Set(list.flatMap(r => r.sources || [r])),new Set(expected));
    const dial = dialEntries({ min:0, max:30000000, country:'DE', plan, index, currentOnly:false, query:'BBC English' });
    assert.deepEqual(new Set(dial.map(g=>g.hz)), new Set(expected.map(r=>Math.round(r.khz*1000))));
});

test('Praezisere Sendestandorte und groessere Kartenausschnitte bei gerundeten Koordinaten', () => {
    const data = parseEibi('header\n' + ['D;Europa24;D;Eu;dt','G;BBC;E;Eu;w','J;NHK;J;Eu;y','G;BBC;E;Eu;/UZB']
        .map(fields => '6150;1200-1300;;' + fields + ';1;;').join('\n'));
    const maps = data.map(row => new URL(stationMapUrl(row)).searchParams);
    assert.deepEqual(maps.slice(0,3).map(p=>p.get('center')), ['51.643333,7.330278','52.3098,-2.7204','36.17222,139.825']);
    assert.deepEqual(maps.map(p=>p.get('zoom')), ['17','17','17','14']);
    assert.ok(maps.every(p=>p.get('basemap')==='satellite'));
    assert.match(stationHelp(data[0],[],center),/51.643333°, 7.330278°/);
});

test('Standort und letzter Empfang statt interner Saisonkennungen, auch bei kombiniertem Datum', () => {
    const [south, north, dates, start, end] = parseEibi('header\n9640;1600-1700;;KOR;KBS World Radio;E;SEA;k;1;;[0126]\n'
        + '3205;1950-1800;;KRE;KCBS DIGITAL;K;KRE;k;1;;[0126]\n'
        + '6000;1600-1700;;D;Test;E;Eu;;6;0111;2802[0124]\n'
        + '6100;1600-1700;;D;Test;E;Eu;;1;0111;\n6200;1600-1700;;D;Test;E;Eu;;1;;2802');
    assert.equal(south.persistence, 1);
    assert.match(stationHelp(south), /Kimjae/);
    assert.match(stationHelp(north), /Kanggye/);
    assert.match(stationHelp(south), /Englisch · Südostasien/);
    assert.match(stationHelp(south), /Zuletzt gehört im Januar 2026/);
    assert.doesNotMatch(stationHelp(south), /EiBi|Zielgebiet|Priorität|Standortkennung|\[0126\]|…/);
    assert.match(stationHelp(dates), /01\.11\. – 28\.02\.\nZuletzt gehört im Januar 2024/);
    assert.match(stationHelp(start), /ab 01\.11\./);
    assert.match(stationHelp(end), /bis 28\.02\./);
    for (const row of rows) assert.doesNotMatch(stationHelp(row), /\[\d{4}\]|Priorität|Zielgebiet/);
});

test('Acht Einbuchstabenbaken bei 7039 kHz bleiben trotz gleichfrequenter Pendelbake schmal', () => {
    const dial = dialEntries({ min:7038650, max:7039450, country:'DE', plan, index, currentOnly:false });
    const beacons = dial.filter(group => group.choices.some(c => c.name.startsWith('Channel Marker '))).sort((a,b) => a.hz - b.hz);
    assert.equal(beacons.length, 8);
    beacons.forEach((group, i) => {
        assert.equal(group.hz, 7038700 + 100 * i);
        assert.equal(group.width, 50);
        assert.equal(group.target.mode, 'CW');
        assert.doesNotMatch(group.details.join(' '), /Zielgebiet|EiBi/);
    });
    assert.equal(beacons.at(-1).choices.length, 2);
    const am = dialEntries({ min:9639900, max:9640100, country:'DE', plan, index, currentOnly:false });
    assert.equal(am.find(g => g.hz === 9640000).width, 9000);
});
