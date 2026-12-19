import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { parseEibi, parseFm, matchingStations, stationMode, mergeStations, digitalSources, dabStationRows } from '../src/stations.js';
import { sortStations, stationFrequency, stationHelp, stationCells } from '../src/station-view.js';
import { localStationRows, stationWindow } from '../src/radio-dial-data.js';
import { createRfZoom } from '../src/plot-zoom.js';

const read = file => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
const rows = parseEibi('header\n6150;1200-1300;Mo-Fr;F;Radio B;D;Eu;Paris;4;2810;2312\n'
    + '6125;0500-1600;;D;Radio C;E;NAm;;2;;\n6190;1200-1250;;G;Radio A;F;SAm;;1;;\n');

test('Grenze einschliesslich 1 MHz, Nachkommastellen und numerische Reihenfolge', () => {
    const input = [1000.001, 6150, 999.5, 1000, 118008.333].map(khz => ({ khz }));
    sortStations(input, { key: 'frequency', direction: 1 });
    assert.deepEqual(input.map(stationFrequency), ['999,5 kHz', '1000 kHz', '1,000001 MHz', '6,150 MHz', '118,008333 MHz']);
    assert.deepEqual(matchingStations(rows, { currentOnly:false, hz:6150000 }).map(row => row.khz), [6125,6150,6190]);
    const sorted = (key, direction = 1) => sortStations(rows.slice(), { key, direction }).map(row => row.station.at(-1)).join('');
    assert.equal(sorted('frequency', -1), 'ABC');
    assert.equal(sorted('name'), 'ABC');
    assert.equal(sorted('name', -1), 'CBA');
    assert.equal(sorted('detail'), 'BCA');
    assert.equal(sorted('time'), 'CAB');
    assert.equal(sorted('country'), 'CBA');
    const html = read('index.html');
    assert.doesNotMatch(html, /stations-foot|UKW-Daten sind|EiBi|OnAir-channels/);
    assert.deepEqual([...html.split('id="station-columns"')[1].split('</div>')[0].matchAll(/data-sort="(\w+)"/g)].map(m => m[1]), ['frequency','name','detail','time','country']);
});

test('Verschobener Kiwi-Ausschnitt umfasst beide Randfrequenzen, auch bei Suche und UTC-Filter', () => {
    const plot = createRfZoom({ zoom:1 }, () => {}).spectrum;
    const directory = rows.slice().sort((a,b) => a.khz - b.khz);
    function search(query = '', currentOnly = false) {
        const bounds = plot.bounds(6150000,96000);
        const visible = stationWindow(directory,bounds);
        const options = { bounds, query, currentOnly, date:new Date('2026-12-19T12:15:00Z') };
        assert.deepEqual(matchingStations(visible,options),matchingStations(rows,options));
        return matchingStations(visible,options).map(row => row.khz);
    }
    assert.deepEqual(search(),[6125,6150,6190]);
    plot.setBounds({ min:6150000,max:6190000 },6150000,96000);
    assert.deepEqual(search(),[6150,6190]);
    assert.deepEqual(search('6,150'),[6150]);
    assert.deepEqual(search('Radio C'),[]);
    assert.deepEqual(search('',true),[6190]);
    plot.setBounds({ min:6150001,max:6189999 },6150000,96000);
    assert.deepEqual(search(),[]);
    plot.setZoom(0);
    assert.deepEqual(search(),[6125,6150,6190]);
});

test('KW-Klick meldet Direct Sampling nur bei RTL mit ausgeschalteter Direktabtastung', async () => {
    const main = read('main.js');
    const code = main.slice(main.indexOf('function stationElement('), main.indexOf('// Skala und Senderliste'));
    let receiver = 'kiwi', direct = 'off';
    const calls = [], errors = [];
    const document = { createElement: () => ({ ownerDocument: document, dataset:{}, append(){}, addEventListener(name,fn){ this[name]=fn; } }) };
    const station = runInNewContext(code + '\nstationElement', { document, stationMode, stationCells, state:{custom:[]},
        receiverSource:()=>receiver, $:()=>({ value:direct }), t:text=>text,
        tunePreset:preset=>calls.push(preset.hz), showMessage:text=>errors.push(text), window:{scrollTo(){}} });
    const button = station(rows[0]);
    assert.match(button.dataset.help, /Paris/);
    for (receiver of ['kiwi','sdrplay','demo']) await button.click();
    assert.equal(errors.length,0);
    receiver = 'usb'; direct = 'q'; await button.click();
    assert.equal(errors.length,0);
    direct = 'off'; await button.click();
    assert.match(errors[0],/Direct Sampling/);
    assert.deepEqual(calls,Array(5).fill(6150000));
});

test('Erklaerung erhaelt Sendeplan, Beobachtungen, RDS, Standort und Favorit getrennt nach Programm', () => {
    const schedule = stationHelp(rows[0]);
    for (const part of ['6,150 MHz','Radio B','AM','EiBi','12:00–13:00 UTC','Mo-Fr','Sprache D','Zielgebiet Eu','Paris','Priorität 4','28.10.','23.12.']) assert.ok(schedule.includes(part), part);
    const observations = parseFm('header\nBlauen,97.0,0.2,FM,SWR3 Baden,Service A,42,3,2026-01-01,2026-12-03\n');
    const local = localStationRows({ country:'DE',region:'1',hz:97000000,live:{name:'SWR 3',mode:'WBFM',pi:'D3A5'},
        data:{ fm:[[970,'SWR3 · Blauen',47.75,7.68],[970,'SWR1 · Blauen',47.75,7.68]] } });
    const station = mergeStations(observations,local).find(r=>r.station==='SWR3');
    const help = stationHelp(station,[{name:'SWR3',mode:'WBFM',hz:97000000}]);
    for (const part of ['Blauen','47.75°','7.68°','SWR3 Baden','OnAir','SNR 42 dB','Service A','2026-01-01','2026-12-03','Beobachtungen 3','RDS','D3A5','Favoriten']) assert.ok(help.includes(part),part);
    assert.doesNotMatch(help,/SWR1/);
    const digital = dabStationRows([{sid:4,label:'Dlf',format:'DAB+',start:13,subch:9}],220352000,'Live','11C');
    const [service] = digitalSources(digital, [{mode:'DAB',local:true,khz:220352,station:'Deutschlandfunk',target:'DR Deutschland'},
        {mode:'DAB',local:true,khz:220352,station:'Deutschlandfunk Kultur',target:'Anderes Programm'}]);
    const details = stationHelp(service);
    for (const part of ['DAB+','Programm-ID 4','Live','11C','DR Deutschland','SubCh 9']) assert.ok(details.includes(part),part);
    assert.doesNotMatch(details,/Anderes Programm/);
});
