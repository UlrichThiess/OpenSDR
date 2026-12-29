import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSites } from '../scripts/eibi-sites.mjs';
import { matchingStations, parseEibi, stationMode, stationMatches } from '../src/stations.js';
import { dialEntries, dialPlan, stationIndex } from '../src/radio-dial-data.js';
import { dialLabels, paintDial } from '../src/radio-dial.js';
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
        assert.doesNotMatch(stationHelp(row, center), /Koordinaten|Richtung|Entfernung/);
    }
    assert.match(stationMapUrl(relay), /52.64861%2C12.90917.*satellite/);
    const help = stationHelp(relay, center);
    assert.match(help, /Nauen\n52\.64861°, 12\.90917°\n\d+° · [\d.,]+ km/);
    assert.doesNotMatch(stationHelp(relay), /Richtung|Entfernung/);
    assert.deepEqual(matchingStations([relay], {currentOnly:false,query:'Nauen'}), [relay]);
    const [dial] = dialEntries({ min:6150000, max:6150000, plan, index:[relay], country:'DE', currentOnly:false, center });
    assert.equal(dial.help,help);
});

test('Gesamter EiBi-Plan liefert in Liste und Skala dieselben Programme, Frequenzen und Betriebsarten', () => {
    assert.ok(rows.filter(r => r.sites).length > 6000);
    for (const [currentOnly, time] of [[false, '13:00'], [true, '13:00'], [true, '00:15']]) {
        const date = new Date('2026-12-19T' + time + 'Z');
        const list = matchingStations(rows, { currentOnly, date });
        const dial = dialEntries({ min:0, max:30000000, country:'DE', plan, index, currentOnly, now:date });
        const programs = dial.flatMap(r => r.choices.filter(c => Number.isFinite(c.target.station?.start)));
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
    assert.equal(mixed.target, 'Nord-Amerika');
    assert.equal(morse.target, 'Spanien');
    assert.equal(sideband.target, 'Südost-Asien');
    assert.equal(stationMode(morse), 'CW');
    assert.equal(stationMode(sideband), 'USB');
    const text = stationHelp(mixed);
    assert.match(text, /Vereinigtes Königreich · Nord-Amerika\n12:00–13:00 UTC · Täglich · Englisch, Französisch/);
    assert.doesNotMatch(text, /Sprache E|NAm/);
    for (const query of ['BBC English','BBC Nordamerika','BBC Nord-Amerika','englisch bbc französisch', 'BBC 6150 kHz French','6,150 MHz  bbc englisch', 'BBC North America']) {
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
    assert.match(stationHelp(data[0], center),/51.643333°, 7.330278°/);
});

test('Sendezeiten ohne Hoerbericht und Saisonkennungen, auch bei kombiniertem Datum', () => {
    const [south, north, dates, start, end] = parseEibi('header\n9640;1600-1700;;KOR;KBS World Radio;E;SEA;k;1;;[0126]\n'
        + '3205;1950-1800;;KRE;KCBS DIGITAL;K;KRE;k;1;;[0126]\n'
        + '6000;1600-1700;;D;Test;E;Eu;;6;0111;2802[0124]\n'
        + '6100;1600-1700;;D;Test;E;Eu;;1;0111;\n6200;1600-1700;;D;Test;E;Eu;;1;;2802');
    assert.equal(south.persistence, 1);
    assert.match(stationHelp(south), /Kimjae/);
    assert.match(stationHelp(north), /Kanggye/);
    assert.equal(stationHelp(south), ['KBS World Radio','9,640 MHz · AM','Südkorea · Südost-Asien',
        'Kimjae','35.83333°, 126.83333°','16:00–17:00 UTC · Täglich · Englisch'].join('\n'));
    assert.doesNotMatch(stationHelp(south), /EiBi|Zielgebiet|Priorität|Standortkennung|\[0126\]|…/);
    assert.match(stationHelp(dates), /01\.11\. – 28\.02\. · Englisch/);
    assert.match(stationHelp(start), /ab 01\.11\./);
    assert.match(stationHelp(end), /bis 28\.02\./);
    for (const row of rows) {
        assert.notEqual(row.countryName, row.country, row.country);
        assert.doesNotMatch(stationHelp(row), /\[\d{4}\]|Priorität|Zielgebiet|Zuletzt gehört|Koordinaten|Richtung|Entfernung/);
    }
});

test('Acht Einbuchstabenbaken bei 7039 kHz bleiben trotz gleichfrequenter Pendelbake schmal', () => {
    const dial = dialEntries({ min:7038650, max:7039450, country:'DE', plan, index, currentOnly:false });
    const beacons = dial.filter(group => group.choices.some(c => c.name.startsWith('Channel Marker '))).sort((a,b) => a.hz - b.hz);
    assert.equal(beacons.length, 8);
    beacons.forEach((group, i) => {
        assert.equal(group.hz, 7038700 + 100 * i);
        assert.equal(group.width, 50);
        assert.equal(group.target.mode, 'CW');
        assert.doesNotMatch(group.help, /Zielgebiet|EiBi/);
    });
    assert.equal(beacons.at(-1).choices.length, 2);
    const am = dialEntries({ min:9639900, max:9640100, country:'DE', plan, index, currentOnly:false });
    assert.equal(am.find(g => g.hz === 9640000).width, 9000);
});

test('Laender bleiben als Code in der Liste, eindeutige Sendeleistungen stehen in Zeile zwei', () => {
    for (const [code,name] of [['RUS','Russland'],['HOL','Niederlande'],['BOL','Bolivien']]) {
        const item = rows.find(row => row.country === code);
        assert.ok(stationHelp(item).split('\n')[2].startsWith(name));
        assert.equal(item.country, code);
    }
    const [cri, cnr, other, multiple] = parseEibi('header\n' + [
        'CHN;China Radio Int.;E;Eu;s','CHN;China National Radio 1;M;CHN;s',
        'CHN;Other;M;CHN;b','RUS;Radio;R;RUS;n'].map(row => '6150;1200-1300;;' + row + ';1;;').join('\n'));
    assert.equal(cri.powerWatts, 500000);
    assert.equal(cnr.powerWatts, 100000);
    assert.equal(other.powerWatts, undefined);
    assert.equal(multiple.powerWatts, undefined);
    assert.match(stationHelp(rows.find(r => r.station.startsWith('MIKES Espoo'))), /^MIKES Espoo\n25,000 MHz · AM · 1 W\n/);
    const romania = rows.find(r => r.station === 'Radio Romania Int.' && r.siteCode === 't');
    const lines = stationHelp(romania, center).split('\n');
    assert.match(lines[1], / · AM · 300 kW$/);
    assert.equal(lines[3], 'Tiganesti');
    assert.equal(lines[4], '44.75°, 26.08333°');
    assert.match(lines[5], /^\d+° · [\d.,]+ km$/);
    assert.match(lines[6], /^\d\d:\d\d–/);
});

test('40-m-Baken bilden links und rechts der Abstimmung dieselbe kreuzungsfreie Treppe', () => {
    function layout(first, width, tuned, height) {
        const min = 7038500 - first / .134, max = min + width / .134;
        const entries = dialEntries({ min, max, country:'DE', plan, index, currentOnly:false });
        const labels = dialLabels(entries, { min, max }, tuned, width, 3, text => text.length * 6, height)
            .sort((a, b) => a.hz - b.hz);
        const sstv = labels.filter(a => a.target.mode === 'SSTV');
        assert.equal(sstv.length, Number(min < 7036000));
        const aprs = labels.filter(a => a.target.mode === 'APRS');
        assert.equal(aprs.length, Number(min < 7035600));
        assert.equal(labels.length, 9 + sstv.length + aprs.length);
        for (const a of labels) {
            assert.ok(a.text && a.x1 >= 2 && a.x2 <= width - 2);
            for (const b of labels) {
                if (a.lane!==b.lane) continue;
                if (b.level > a.level) assert.ok(b.x < a.start || b.x > a.stop);
                if (b.level === a.level && b !== a) assert.ok(b.stop <= a.start || a.stop <= b.start);
            }
        }
        return labels.filter(a => a.target.mode === 'CW');
    }
    const before = layout(160, 526, 7038400, 240), after = layout(203, 635, 7039700, 218);
    for (const group of [before, after]) {
        assert.ok(group.every(a => a.dir === 1));
        assert.deepEqual(group.map(a => a.level), [8,7,6,5,4,3,2,1,0]);
    }
    const mirrored = layout(480, 635, 7039700, 218);
    assert.ok(mirrored.every(a => a.dir === -1));
    assert.deepEqual(mirrored.map(a => a.level), [0,1,2,3,4,5,6,7,8]);
    // Fuer dieselben fuenf Beschriftungsebenen zusaetzlich die zweite
    // Rahmenzeile der ueberlappenden SSTV- und APRS-Kanaele reservieren.
    const low = layout(600, 1400, 7039700, 115 + 41);
    assert.deepEqual(low.map(a => a.dir), [-1,-1,-1,-1,1,1,1,1,1]);
});

test('Deutsche Zielregionen mit Bindestrich lassen sich auch mit der bisherigen Schreibweise finden', () => {
    for (const [code, label, old] of [
        ['SEu','Süd-Europa','Südeuropa'], ['NAm','Nord-Amerika','Nordamerika'], ['NAf','Nord-Afrika','Nordafrika'],
        ['SEE','Südost-Europa','Südosteuropa'], ['CAs','Zentral-Asien','Zentralasien'], ['NOc','Nord-Ozeanien','Nördliches Ozeanien']
    ]) {
        const [item] = parseEibi('header\n6150;1200-1300;;KOR;Test;E;' + code + ';k;1;;');
        assert.equal(item.target, label);
        assert.equal(item.countryName, 'Südkorea');
        assert.ok(stationMatches(item, old));
        assert.ok(stationMatches(item, label));
    }
});

test('OK0EU im realen Zeichenbereich mit Bandzeilen, Zoom, wenig Hoehe und beiden Fensterrandlagen', () => {
    const ctx = {
        createLinearGradient: () => ({ addColorStop() {} }), measureText: text => ({ width: text.length * 6 }),
        clearRect() {}, fillRect() {}, fillText() {}, beginPath() {}, roundRect() {}, fill() {}, stroke() {}, moveTo() {}, lineTo() {}
    };
    for (const [first,width,height,scale] of [[160,526,220,.134],[203,635,220,.134],[480,635,220,.134],[480,635,261,.134],
        [510,1280,261,.045],
        [12,375,220,.39],[268,635,155,.067],[78,375,130,.08],[260,631,180,.135],[510,1280,220,.045]]) {
        const min = 7038500 - first / scale, max = min + width / scale;
        const entries = dialEntries({ min, max, country:'DE', plan, index, currentOnly:false });
        for (const tuned of [7038400,7039100,7039700]) {
            const cache = {};
            const hits = paintDial(ctx,width,height,{min,max},plan,entries,tuned,undefined,null,cache);
            const frames = hits.filter(h => h.target && h.bottom - h.top === 18);
            // Der USB-Kanal ab 7033 kHz reicht bis 7036 kHz in den Ausschnitt.
            const ft4 = Number(max >= 7049000), sstv = Number(min < 7036000);
            const aprs = Number(min < 7035600);
            assert.equal(frames.filter(h => h.target.mode === 'APRS').length,aprs);
            const expected = 9+ft4+sstv+aprs;
            assert.equal(frames.length, expected);
            assert.equal(frames.filter(h => h.target.mode === 'FT4').length,ft4);
            assert.equal(frames.filter(h => h.target.mode === 'SSTV').length,sstv);
            const labels = cache.labels.filter(item => item.text);
            // Bei zwei belegten Rahmenzeilen stehen 41 px weniger fuer Namen zur Verfuegung.
            if (height >= 220 + 41*aprs) assert.equal(labels.length, expected);
            assert.ok(cache.labels.every(l => !l.active || l.text));
            for (const a of labels) {
                assert.ok(a.lineY >= 7 && a.x1 >= 2 && a.x2 <= width - 2);
                for (const b of labels) {
                    if (a.lane!==b.lane) continue;
                    if (b.level > a.level) assert.ok(b.x < a.start || b.x > a.stop);
                    if (a !== b && a.level === b.level) assert.ok(b.stop <= a.start || a.stop <= b.start);
                }
            }
            if (height === 220 || first === 268) {
                const beacons = hits.filter(h => h.target?.hz === 7038500 && h.bottom - h.top === 14);
                assert.deepEqual(beacons.map(h => h.target.station.station), ['OK0EU Beacon D','OK0EU Beacon M','OK0EU Beacon U']);
                assert.ok(beacons.every(h => h.left < h.right));
            }
        }
    }
});

test('Sendersuche und Radioskala erkennen deutsche Piratensuche, Sprache und Frequenz gleich', () => {
    const rows = parseEibi('header\n6925;0000-2400;irr;USA;Various pirates;E;NAm;xx;1;;\n'
        + '6935;2200-0200;irr;ARG;AD149 AM (Pirate);S;SAm;xx;1;;');
    assert.deepEqual(rows.map(r => r.station), ['Pirat','AD149 AM (Pirate)']);
    for (const [query, count] of [['Various pirates',1], ['Piratensender',2], ['Piratensender English',1], ['Piratensender 6935 kHz',1]]) {
        const list = matchingStations(rows,{query,currentOnly:false});
        const dial = dialEntries({ min:6800000, max:7000000, index:stationIndex(rows), country:'DE',
            plan:dialPlan('1','DE'), query, currentOnly:false });
        assert.equal(list.length, count);
        assert.deepEqual(dial.map(d=>d.hz),list.map(row=>row.khz*1000));
        assert.deepEqual(dial.map(d=>d.name),list.map(row=>row.station));
    }
});
