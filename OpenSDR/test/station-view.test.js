import { MIN_HZ, MAX_HZ } from '../src/frequency.js';
import { catalogBands, isCatalog } from '../src/amateur.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { parseEibi, parseFm, matchingStations, stationMode, mergeStations, digitalSources, dabStationRows } from '../src/stations.js';
import { locatorCenter, bearingDegrees } from '../src/locator.js';
import { matchingBands } from '../src/bands.js';
import { sortStations, stationFrequency, stationHelp, stationCells, stationBandHelp, stationModeLabel, stationBandName, stationCount, stationMapUrl } from '../src/station-view.js';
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
    const sorted = (key, direction = 1) => sortStations(rows.slice(), { key, direction }, new Date('2026-12-18T12:15:00Z')).map(row => row.station.at(-1)).join('');
    assert.equal(sorted('frequency', -1), 'ABC');
    assert.equal(sorted('name'), 'ABC');
    assert.equal(sorted('name', -1), 'CBA');
    assert.equal(sorted('mode'), 'CBA');
    assert.equal(sorted('country'), 'CBA');
    const html = read('index.html');
    assert.doesNotMatch(html, /stations-foot|UKW-Daten sind|EiBi|OnAir-channels/);
    assert.deepEqual([...html.split('id="station-columns"')[1].split('</div>')[0].matchAll(/data-sort="(\w+)"/g)].map(m => m[1]), ['frequency','name','mode','country']);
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
    const code = main.slice(main.indexOf('function limitKiwiFrequency('), main.indexOf('async function tune(')) +
        main.slice(main.indexOf('function stationElement('), main.indexOf('// Skala und Senderliste'));
    let receiver = 'kiwi', direct = 'off';
    const calls = [], errors = [], modes = [];
    const document = { createElement: () => ({ ownerDocument: document, dataset:{}, append(){}, addEventListener(name,fn){ this[name]=fn; } }) };
    const station = runInNewContext(code + '\nstationElement', { MIN_HZ, MAX_HZ,
        isKiwi:()=>receiver==='kiwi', selectedKiwi:()=>({bands:[6000000,7000000]}), document, stationMode, stationCells, locatorCenter, state:{custom:[]},
        receiverSource:()=>receiver, $:id=>({ value:id==='direct-sampling'?direct:'' }), t:text=>text,
        stationTime:new Date(), tunePreset:preset=>{ calls.push(preset.hz); modes.push(preset.mode); }, showMessage:text=>errors.push(text), window:{scrollTo(){}} });
    for (const khz of [5999.999,7000.001]) {
        const unavailable = station({...rows[0],khz});
        assert.equal(unavailable.disabled,true);
        await unavailable.click();
    }
    assert.equal(calls.length,0);
    const button = station(rows[0]);
    assert.equal(button.disabled,false);
    assert.match(button.dataset.help, /Frankreich · Europa/);
    for (receiver of ['kiwi','sdrplay','demo']) await button.click();
    assert.equal(errors.length,0);
    receiver = 'usb'; direct = 'q'; await button.click();
    assert.equal(errors.length,0);
    direct = 'off'; await button.click();
    assert.match(errors[0],/Direct Sampling/);
    assert.deepEqual(calls,Array(5).fill(6150000));
    receiver='demo';
    for (const [source,label,mode] of [
        [{mode:'STANAG',world:true},'STANAG','STANAG'],
        [{languageCode:'-USB'},'USB','USB'],
        [{fm:true},'WFM','WBFM'],
        [{mode:'NBFM',language:'D-Star'},'NFM','NBFM'],
        [{language:'Englisch'},'AM','AM']
    ]) {
        const item={khz:4295,station:'Test',...source};
        const before=modes.length;
        await station(item).click();
        assert.equal(modes.length,before+1);
        assert.equal(modes.at(-1),mode);
        assert.equal(stationModeLabel(item),label);
    }
});

test('Erklaerung enthaelt nur die bekannten Senderdaten und den Sendeplan', () => {
    const schedule = stationHelp(rows[0]);
    for (const part of ['6,150 MHz','Radio B','AM','12:00–13:00 UTC','Mo-Fr','Deutsch','Europa','28.10.','23.12.']) assert.ok(schedule.includes(part), part);
    assert.doesNotMatch(schedule,/Standortkennung|Paris/);
    const observations = parseFm('header\nBlauen,97.0,0.2,FM,SWR3 Baden,Service A,42,3,2026-01-01,2026-12-03\n');
    const local = localStationRows({ country:'DE',region:'1',hz:97000000,live:{name:'SWR 3',mode:'WBFM',pi:'D3A5'},
        data:{ fm:[[970,'SWR3 · Blauen',47.75,7.68],[970,'SWR1 · Blauen',47.75,7.68]] } });
    const station = mergeStations(observations,local).find(r=>r.station==='SWR3');
    const help = stationHelp({ ...station, sources:[...station.sources, {local:true,favorite:true,station:'Eigener Name'}] });
    assert.equal(help,'SWR3\n97,000 MHz · WFM\nDeutschland\nBlauen\n47.75°, 7.68°');
    assert.doesNotMatch(help,/OnAir|SNR|D3A5|RDS|Favoriten|Eigener Name|Radioskala|150 kHz|0\.2 MHz/);
    const digital = dabStationRows([{sid:4,label:'Dlf',format:'DAB+',start:13,subch:9}],220352000,'Live','11C');
    const [service] = digitalSources(digital, [{mode:'DAB',local:true,khz:220352,station:'Deutschlandfunk',target:'DR Deutschland'},
        {mode:'DAB',local:true,khz:220352,station:'Deutschlandfunk Kultur',target:'Anderes Programm'}]);
    const details = stationHelp(service);
    assert.equal(details,'Dlf\n220,352 MHz · DAB+');
    assert.equal(stationHelp({ local:true, station:'Test', khz:100, credit:'Quelle' }), 'Test\n100 kHz');
    assert.equal(stationHelp({local:true, station:'Test', khz:145750, mode:'NBFM', powerWatts:5,
        country:'DE', operator:'VFDB Z06', sites:[{ place:'Kaiserstuhl' }] }), 'Test\n145,750 MHz · NFM · 5 W\nVFDB Z06\nKaiserstuhl');
});

test('Bandauswahl nutzt den regionalen Plan und die Anzahl nach der Filterung', () => {
    const plan = matchingBands('all', '', '1', 'DE');
    const band = id => plan.find(item => item.id === id);
    assert.equal(stationBandName(band('ham-80')), '80 m Amateurfunk');
    assert.equal(stationBandName(band('ham-17')), '17 m Amateurfunk');
    assert.equal(stationBandName(band('cb')), 'CB-Funk');
    for (const [id,label] of Object.entries({
        vlf:'Längstwelle (VLF)', lf:'Langwelle (LF)', lw:'Langwelle (LF) Rundfunk',
        mw:'Mittelwelle (MF) Rundfunk', fm:'UKW (VHF) Rundfunk', 'sw-49':'49 m Rundfunk'
    })) assert.equal(stationBandName(band(id)),label);
    for (const item of plan) assert.doesNotMatch(stationBandName(item), /KW-Rundfunk/);
    assert.equal(stationBandName(band('pirate-9025')), '9,025 MHz Piratensender');
    assert.equal(stationBandHelp(band('mw')).split('\n')[1],'526,5 kHz - 1,6065 MHz');
    assert.equal(stationCount(2,null,{min:1000000,max:1000001}),'2 Einträge · 1000 kHz - 1,000 MHz');
    assert.equal(stationCount(10000, band('sw-120')), '10.000 Einträge · 2,300 MHz - 2,495 MHz · 120 m Tropenband');
    assert.equal(stationCount(2, band('sw-120'), { min:2277000, max:2373000 }), '2 Einträge · 2,277 MHz - 2,373 MHz · 120 m Tropenband');
    assert.equal(stationCount(1, null, null), '1 Eintrag');
    assert.equal(stationCount(120, null, { min: 6150125, max: 6230560 }), '120 Einträge · 6,150 MHz - 6,231 MHz');
    assert.equal(stationCount(1, band('ham-60')), '1 Eintrag · 5,352 MHz - 5,367 MHz · 60 m Amateurfunk');
    assert.equal(stationBandHelp(band('ham-60')).split('\n')[1], '5,3515 MHz - 5,3665 MHz');
    const html = read('index.html');
    assert.match(html, /Bereich<\/span><select id="station-area"><option value="all">Alle<\/option><\/select>/);
    assert.match(html, /id="station-band"[^>]+aria-haspopup="dialog"/);
    assert.doesNotMatch(html, /id="station-tune-band"/);
    assert.match(html, /Spektrum<\/span><input id="station-spectrum"[^>]+role="switch"/);
    assert.ok(html.indexOf('id="station-spectrum"') < html.indexOf('id="station-radius"'));
    assert.ok(html.indexOf('id="station-radius"') < html.indexOf('id="station-now"'));
    assert.match(html, /Zeitplan<\/span><input id="station-now"[^>]+role="switch"/);
    assert.ok(html.indexOf('id="station-now"') < html.indexOf('id="station-date"'));
    assert.doesNotMatch(html, /UTC \/ Modus|station-schedule-state|station-use-frequency|Empfangsfrequenz suchen|Zeitplan beachten/);
    assert.match(read('style.css'), /search-field input, \.stations-filter select \{[^}]*height: 34px/);
    assert.match(read('style.css'), /\.station-schedule \{[^}]*justify-content: space-between/);
    assert.match(read('style.css'), /\.station-frequency[^{}]*\{[^}]*white-space: nowrap/);
});

test('Der Zeitplan verbindet nur identische Sender und behaelt alle Sendezeiten der Quellen', () => {
    const entries = parseEibi('header\n6150;1200-1300;;D;Radio A;D;Eu;b;1;;\n'
        + '6150;0800-0930;;D;Radio A;E;NAm;b;1;;\n6150;0900-1000;;D;Radio A;-USB;Eu;c;2;;\n'
        + '6150;1000-1100;;F;Radio A;F;Eu;d;1;;\n6151;0800-0900;;D;Radio A;D;Eu;e;1;;\n');
    const before = structuredClone(entries);
    const grouped = matchingStations(entries, { currentOnly: false });
    assert.equal(grouped.length, 4);
    assert.equal(grouped[0].sources.length, 2);
    assert.equal(grouped[0].language, 'Deutsch, Englisch');
    assert.equal(grouped[0].target, 'Europa, Nord-Amerika');
    const help = stationHelp(grouped[0]);
    assert.equal(help.split('\n')[2], 'Deutschland · Europa, Nord-Amerika');
    assert.match(help, /12:00–13:00 UTC · Täglich · Deutsch/);
    assert.match(help, /08:00–09:30 UTC · Täglich · Englisch/);
    const active = matchingStations(entries, { currentOnly:true, date:new Date('2026-12-19T12:15:00Z') });
    assert.equal(active.length,1);
    assert.equal(stationHelp(active[0]),help);
    assert.equal(stationModeLabel(active[0]), 'AM');
    assert.equal(matchingStations(entries, { currentOnly:true, date:new Date('2026-12-19T07:30:00Z') }).length,0);
    assert.deepEqual(entries, before);
});

test('Kartenlink ist vom Abstimmen getrennt und verwendet nur gueltige Standortdaten', () => {
    const center = locatorCenter('JN37TV');
    assert.ok(center);
    assert.equal(locatorCenter('???'), null);
    assert.equal(bearingDegrees({lat:0,lon:0}, 0, -1), 270);
    assert.equal(bearingDegrees({lat:0,lon:0}, 0, 0), null);
    const site = {name:'Test', place:'Ort', lat:center.lat+1, lon:center.lon};
    const row = {local:true, khz:99000, country:'DE', station:'Test', mode:'WBFM', sites:[site]};
    assert.match(stationHelp(row, center), /\nOrt\n[^\n]+°, [^\n]+°\n0° · 111,2 km/);
    assert.doesNotMatch(stationHelp(row), /Richtung|Entfernung/);
    assert.doesNotMatch(stationHelp(row), /Koordinaten/);
    assert.equal(stationMapUrl({country:'DE',sites:[{lat:null,lon:7},{lat:91,lon:0}]}), null);
    const document = { createElement: tag => ({ tag, dataset:{}, children:[], append(node) {this.children.push(node);},
        setAttribute(name,value) {this[name]=value;} }) };
    const button = document.createElement('button');
    const wrapper = stationCells(button, { ...row, sites:undefined, sources:[row] }, document, center);
    const [tune, link] = wrapper.children;
    assert.equal(tune, button);
    assert.equal(button.children.length, 3);
    assert.equal(link.tag, 'a');
    assert.equal(link.target, '_blank');
    assert.equal(link.textContent, 'DE');
    assert.equal(link.rel, 'noopener noreferrer');
    const url = new URL(link.href);
    assert.equal(url.host, 'www.google.com');
    assert.equal(url.searchParams.get('basemap'), 'satellite');
    assert.equal(url.searchParams.get('center'), site.lat + ',' + site.lon);
    assert.equal(url.searchParams.size, 5);
});

test('Jetzt folgt der UTC-Uhr jede Sekunde, wechselt das Datum und laesst manuelle Eingaben stehen', () => {
    const main = read('main.js'), state = {followNow:false};
    const controls = {}, $ = id => controls[id] ??= { value:'', addEventListener(name, fn) { this[name] = fn; } };
    let renders = 0, saved = false;
    const sync = runInNewContext(main.slice(main.indexOf('function syncStationClock('),main.indexOf('function selectedDate(')) +
        main.slice(main.indexOf("    for (const id of ['station-date', 'station-time'])"),main.indexOf("    for (const canvas of [$('spectrum'), $('waterfall')])",main.indexOf("$('station-reset-time').addEventListener"))) +
        '\nsyncStationClock', { state, $, radioDial:{refresh(){}}, renderStations(){ renders++; }, persistPreferences(){ saved=state.followNow; } });
    $('station-reset-time').click();
    assert.equal(saved, true);
    assert.equal(renders, 1);
    sync(new Date('2026-12-31T23:59:58Z'));
    assert.equal(sync(new Date('2026-12-31T23:59:59Z')), false);
    assert.equal($('station-time').value, '23:59:59');
    assert.equal(sync(new Date('2027-01-01T00:00:00Z')), true);
    assert.equal($('station-date').value, '2027-01-01');
    assert.equal($('station-time').value, '00:00:00');
    $('station-time').value = '08:10:15';
    $('station-time').input();
    assert.equal(sync(new Date('2027-01-01T00:00:01Z')), false);
    assert.equal($('station-time').value, '08:10:15');
    assert.match(read('index.html'), /id="station-time" type="time" step="1"/);
    assert.match(main, /const updateClock = [^]*syncStationClock\(now\)[^]*setInterval\(updateClock, 1000\)/);
});

test('Die Betriebsart bleibt bei wechselnden Sprachen gleich, der Sendeplan zeigt alle Sprachen', () => {
    const [row] = matchingStations(parseEibi('header\n6100;0100-0400;;G;Radio;E;Eu;;1;;\n'
        + '6100;0400-0500;;G;Radio;D;Eu;;1;;\n6100;0430-0500;;G;Radio;F;Eu;;1;;'), { currentOnly:false });
    assert.equal(stationModeLabel(row),'AM');
    assert.equal(stationModeLabel({ dab:true, format:'DAB+' }), 'DAB');
    assert.equal(stationModeLabel({ dvb:true }), 'DVB');
    assert.equal(stationModeLabel({ fm:true }), 'WFM');
    assert.equal(stationModeLabel({ mode:'NBFM', language:'DMR' }), 'NFM');
    assert.match(read('index.html'), /data-sort="mode" id="station-mode-heading">Betriebsart</);
    assert.match(stationHelp(row), /Englisch[\s\S]*Deutsch[\s\S]*Französisch/);
});

test('Die Frequenzbaender nennen beide Grenzen in Frequenz und Wellenlaenge', () => {
    const labels = matchingBands('frequency').map(band => stationBandHelp(band).split('\n').slice(0,3));
    assert.deepEqual(labels, [
        ['Längstwelle (VLF)','3 kHz - 30 kHz','10.000 m – 100.000 m'],
        ['Langwelle (LF)','30 kHz - 300 kHz','1.000 m – 10.000 m'],
        ['Mittelwelle (MF)','300 kHz - 3,000 MHz','100 m – 1.000 m'],
        ['UKW (VHF)','30,000 MHz - 300,000 MHz','1 m – 10 m'],
        ['UHF','300,000 MHz - 3000,000 MHz','10 cm – 100 cm']
    ]);
});

test('Nur die Zusammenfassung rundet die regionalen Bandgrenzen auf ganze kHz', () => {
    for (const [region, country] of [['1','DE'],['1','CH'],['2','US'],['3','AU']]) {
        for (const band of matchingBands('all', '', region, country)) {
            if (band.id === 'marine-navtex') {
                const help=stationBandHelp(band).split('\n');
                assert.equal(help.length,15);
                for (const [i,hz] of [424000,486000,490000,518000,4209500].entries()) {
                    assert.equal(help[3*i+1],stationFrequency({khz:(hz-170)/1000})+' - '+stationFrequency({khz:(hz+170)/1000}));
                }
                assert.match(stationCount(5,band),/490.*518.*4,2095.*NAVTEX/);
                continue;
            }
            if (band.id === 'adsb') {
                const help=stationBandHelp(band).split('\n');
                assert.equal(help[1],'977,000 MHz - 979,000 MHz');
                assert.equal(help[4],'1089,000 MHz - 1091,000 MHz');
                assert.equal(stationCount(2,band),'2 Einträge · 978,000 MHz / 1090,000 MHz · ADS-B');
                continue;
            }
            const [label, range] = stationBandHelp(band).split('\n');
            const limit = hz => hz > 1000000 ? (Math.round(hz / 1000) / 1000).toFixed(3).replace('.',',') + ' MHz' : Math.round(hz / 1000) + ' kHz';
            assert.equal(range, stationFrequency({khz:band.low/1000}) + ' - ' + stationFrequency({khz:(band.timeSignals?.low ?? band.high)/1000}));
            const rounded = limit(band.low) + ' - ' + limit(band.high);
            assert.equal(stationCount(5, band), '5 Einträge · ' + rounded + ' · ' + label);
        }
    }
});

test('Bereich waehlt nur vor, das Band stimmt sofort ab und schaltet nur den Spektrumsfilter aus', async () => {
    const { bandCenter, bandSettings, bandGroups, bandForStation } = await import('../src/bands.js');
    const main = read('main.js');
    const code = main.slice(main.indexOf('const stationBands ='), main.indexOf('function updateStationSchedule(')) +
        main.slice(main.indexOf('function wireStationBands('), main.indexOf('function updateScopeControls('));
    const state = { hz:225648000, zoom:4, frequencyOffset:.15, mode:'DAB', rf:{reference:()=>Number($('sample-rate').value)} }, rfZoom = createRfZoom(state, () => {});
    const fields = {}, $ = id => fields[id] ??= { value:'', dataset:{} };
    const area = $('station-area'), button = $('station-band');
    button.parentElement = { dataset:{} };
    let change, options, pick, opens = 0, renders = 0, saves = 0;
    Object.assign(area, { options:[{}], add(option) { this.options.push(option); },
        addEventListener(type, cb) { assert.equal(type,'change'); change = cb; } });
    $('station-spectrum').checked = $('station-now').checked = true;
    $('sample-rate').value = '2048000';
    const calls = [];
    const app = runInNewContext(code + '({updateStationBands, setStationBands, wireStationBands, followStationBand})', {
        state, rfZoom, MIN_HZ, MAX_HZ, bandSettings, bandCenter, catalogBands, isCatalog, bandGroups, bandForStation, stationBandHelp, stationBandName, $,
        Option:class {}, canTuneFrequency:()=>true, t:v=>v, bandRegion:()=>'1', bandCountry:()=>'DE',
        favoriteBandPlan:()=>matchingBands('all','','1','DE'), radioDial:{refresh(){}},
        wireBandPicker(trigger,popup,read,select) { assert.equal(trigger,button); options=read; pick=select; return () => opens++; },
        renderStations() { renders++; }, persistPreferences() { saves++; },
        changeMode(mode) { state.mode=mode; $('sample-rate').value='1024000'; },
        tune(hz,{kind}) { state.hz=hz; calls.push([hz,kind]); app.followStationBand(kind); }
    });
    app.updateStationBands();
    assert.equal(button.textContent,'Band wählen …');
    app.setStationBands('broadcast','dab');
    app.wireStationBands();
    area.value='ham';
    change();
    assert.equal(opens,1);
    assert.ok(options().length > 1 && options().every(b=>b.group==='ham'));
    assert.equal(button.value,'');
    assert.equal(button.parentElement.dataset.help,'');
    assert.deepEqual([state.hz,state.mode,state.frequencyOffset,renders,saves,calls.length],[225648000,'DAB',.15,0,0,0]);
    assert.equal($('station-spectrum').checked,true);
    await pick(options().find(b=>b.id==='ham-40'));
    assert.deepEqual(calls,[[7100000,'ham-40']]);
    assert.equal(button.value,'ham-40');
    assert.equal(state.mode,'LSB');
    assert.equal(state.frequencyOffset,0);
    assert.equal(state.zoom,4);
    assert.equal($('station-spectrum').checked,false);
    assert.equal($('station-now').checked,true);
    $('station-spectrum').checked=true;
    const previousRenders=renders, previousSaves=saves;
    area.value='all';
    change();
    assert.equal(button.value,'all');
    assert.equal(renders,previousRenders+1);
    assert.equal(saves,previousSaves+1);
    assert.deepEqual([state.hz,state.mode,state.zoom],[7100000,'LSB',4]);
    assert.equal(calls.length,1);
    assert.equal($('station-spectrum').checked,true);
    await pick([...options()].find(b=>b.id==='fm'));
    assert.equal(area.value,'broadcast');
    assert.equal(state.hz,97750000);
    assert.equal(state.mode,'WBFM');
    assert.equal(state.zoom,1);
    assert.equal($('station-spectrum').checked,false);
    assert.match($('band-status').textContent,/breiter/);
    area.value='ham';
    change();
    assert.equal(opens,3);
    assert.equal(button.textContent,'Band wählen …');
    assert.equal(area.value,'ham');
    assert.equal(calls.length,2);
    assert.equal(state.hz,97750000);
    area.value='dx';
    change();
    assert.equal(button.textContent,'Alle Bänder');
    assert.equal(calls.length,2);
    assert.equal(opens,3);
    assert.equal(options()[0].allBands,true);
    await pick(options().find(b=>b.id==='dx-3cm'));
    assert.equal(button.value,'dx-3cm');
    assert.equal(state.hz,97750000);
    assert.match($('band-status').textContent,/außerhalb/);
    await pick(options()[0]);
    assert.equal(button.textContent,'Alle Bänder');
    area.value='frequency';
    change();
    await pick(options().find(b=>b.id==='uhf'));
    assert.equal(button.value,'uhf');
    assert.equal(state.hz,1650000000);
    assert.ok(state.hz<=MAX_HZ);
    state.hz=439e6;
    app.followStationBand(null);
    assert.equal(button.value,'uhf');
    state.hz=145e6;
    app.followStationBand(null);
    assert.equal(button.value,'ham-2');
});
