import { MIN_HZ, MAX_HZ } from '../src/frequency.js';
import { defaultFilterWidth, filterWidth, selectBandwidth, setFilterWidth } from '../src/bandwidth.js';
import { isFtMode } from '../src/ft8/modes.js';
import { isCatalog } from '../src/amateur.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { normalizeAudioFilter } from '../src/audio-filter.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';
import { isFavoriteActive, normalizeFavorites, favoriteDetails } from '../src/favorites.js';
import { initDabView } from '../src/dab-view.js';
import { repeaterPreset, toggleRepeater } from '../src/repeaters.js';
import { nearestDabChannel } from '../src/dab.js';
import { stationWidth, dabStationRows, digitalSources, matchingStations, parseEibi, stationMode, stationCovers } from '../src/stations.js';
import { createStationList, favoriteStationName } from '../src/station-list.js';
import { sortStations } from '../src/station-view.js';
import { dialEntries, dialPlan, localStationRows, stationWindow } from '../src/radio-dial-data.js';
import { element } from './helpers/element.js';

const hz = 178352000;
const favorites = [
    { hz, mode: 'DAB', service: 1, name: 'Mein Sender A' },
    { hz, mode: 'DAB', service: 2, name: 'Mein Sender B' },
    { hz, mode: 'DAB', name: '  SENDER   B  ' },
    { hz: 220352000, mode: 'DAB', service: 2, name: 'Sender B anderer Kanal' },
    { hz, mode: 'AM', name: 'Analog' }
];

test('DAB-Favoriten vergleichen nach Sendererkennung Programm-ID oder alten Sendernamen', () => {
    const active = selected => favorites.map(preset => isFavoriteActive(preset, { hz, mode: 'DAB', ...selected }));
    assert.deepEqual(active({}), [true, true, true, false, false]);
    assert.deepEqual(active({ service: 2, name: ' ' }), [true, true, true, false, false]);
    assert.deepEqual(active({ service: 1, name: 'Sender A' }), [true, false, false, false, false]);
    assert.deepEqual(active({ service: 2, name: 'Sender B' }), [false, true, true, false, false]);
    assert.deepEqual(active({ service: 3, name: 'Sender C' }), [false, false, false, false, false]);
    assert.equal(isFavoriteActive({ hz, mode: 'DAB', service: 1, name: 'Sender B' }, { hz, mode: 'DAB', service: 2, name: 'Sender B' }), false);
    assert.equal(isFavoriteActive({ hz, mode: 'DAB', service: 0, name: 'Eigener Name' }, { hz, mode: 'DAB', service: 0, name: 'Sender Null' }), true);
    assert.deepEqual(favorites.map(preset => isFavoriteActive(preset, { hz, mode: 'AM' })), [false, false, false, false, true]);
    assert.equal(isFavoriteActive(undefined, { hz, mode: 'DAB' }), false);
});

test('Empfangene Namen, automatische Auswahl, Sender- und Kanalwechsel aktualisieren die Favoriten', t => {
    const previous = { document: globalThis.document, Option: globalThis.Option };
    t.after(() => Object.assign(globalThis, previous));
    const make = () => ({ ...element(), value: '', addEventListener() {}, append(...children) { this.children.push(...children); } });
    const fields = new Map(), $ = id => { if (!fields.has(id)) fields.set(id, make()); return fields.get(id); };
    globalThis.document = { getElementById: $, createElement: make };
    globalThis.Option = function (text, value) { this.textContent = text; this.value = value; };
    const state = { hz, mode: 'DAB', custom: favorites };
    const noop = () => {};
    let api, active = [], refreshes = 0;
    const view = initDabView({ onChannel: noop, onSearch: noop,
        getSelected: () => $('dab-service').value === '' ? null : Number($('dab-service').value),
        onSelect: sid => api.selectDabService(sid) });
    const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    const code = main.slice(main.indexOf('function updateDab('), main.indexOf('const favoriteBandPlan ='))
        + main.slice(main.indexOf('const renderPresets ='), main.indexOf('initFavoriteSortMenu('))
        + '\n({ updateDab, selectDabService, renderPresets });';
    api = runInNewContext(code, { $, state, dabView: view, isFavoriteActive, nearestDabChannel, dabStationRows,
        dabScanner: { receive: noop }, dab: { select: noop }, audioPlayer: { reset: noop },
        dlsHistory: { receive: noop, select: noop }, tpegTraffic: { reset: noop }, tpegStatus: () => '',
        receiverSource: () => 'usb', cancelDabSearch: noop, renderStations: noop, persistPreferences: noop,
        favoriteBandPlan: () => [],
        initFavorites: (_list, options) => ({ refreshActive() {
            active = favorites.map(preset => options.isActive(preset)); refreshes++;
        } })
    });
    api.updateDab({ reset: true });
    assert.deepEqual(active, [true, true, true, false, false]);
    api.updateDab({ stations: [{ sid: 1, label: '', format: 'DAB+', start: 0 }] });
    assert.equal($('dab-service').value, '1');
    assert.deepEqual(active, [true, true, true, false, false]);
    const stations = [{ sid: 1, label: 'Sender A', format: 'DAB+', start: 0 }, { sid: 2, label: 'Sender B', format: 'DAB', start: 36 }];
    api.updateDab({ stations });
    assert.deepEqual(active, [true, false, false, false, false]);
    api.selectDabService(2);
    assert.deepEqual(active, [false, true, true, false, false]);
    const before = refreshes;
    api.updateDab({ quality: { locked: true } });
    assert.equal(refreshes, before, 'Reine Qualitaetsmeldungen zeichnen Favoriten nicht neu');
    state.hz = 220352000;
    api.updateDab({ reset: true });
    assert.equal(view.selectedName(), '');
    assert.deepEqual(active, [false, false, false, true, false]);
    state.hz = hz; $('dab-service').value = '';
    api.updateDab({ reset: true });
    assert.deepEqual(active, [true, true, true, false, false]);
    api.updateDab({ stations });
    assert.deepEqual(active, [true, false, false, false, false]);
});

function favoriteDialog(directory = [], extra = {}) {
    const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    const section = (start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
    const fields = {}, $ = id => fields[id] ??= { value:'', checked:false, ownerDocument:{createElement:()=>({})}, replaceChildren(...options){this.options=options;}, setCustomValidity(){}, showModal(){} };
    $('bandwidth').id='bandwidth';
    const state = { hz:6150000, mode:'AM', custom:favorites };
    const rds = { stationName:'RDS', reset(){} };
    const stationBands = new Map(), stationSelection = {area:'all', band:'all'};
    const noop = () => {};
    const api = runInNewContext(section('function limitKiwiFrequency(', 'function changeMode(') +
        section('async function tunePreset(', 'const favoriteBandPlan =') +
        section('function openFavoriteDialog(', 'function syncStationClock(') +
        section('function selectedDigitalService(', 'function digitalStationElement(') +
        section('function stationFilters(', 'function renderStations(') +
        '({tunePreset, tune, canTuneFrequency, openFavoriteDialog, draft:()=>favoriteDraft.preset})', {
        MIN_HZ, MAX_HZ, activeMaxHz:()=>MAX_HZ, isFtMode, defaultFilterWidth, filterWidth, selectBandwidth, stationWidth, applyBandwidth:noop, $, state, isCatalog, stationMode, stationCovers, favoriteDraft:null, stationFocusHz:null, t:text=>text, formatMHz:String,
        renderStations:noop, renderDigits:noop, followStationBand:noop, setAxes:noop, persistPreferences:noop,
        isKiwi:()=>false, cancelDabSearch:noop, updateReceiverControls:noop, renderPresets:{refreshActive:noop},
        dabView:{setFrequency:noop,selectedName:()=>'DAB Radio'}, dvb:{setFrequency:noop,station:()=>({id:42,label:'TV'})},
        dab:{reset:noop}, shiftHistory:noop, audioPlayer:{reset:noop}, clearRds:noop, tuner:{set:noop},
        rds, stationDirectory:()=>directory, stationBands, stationSelection, stationAreas:new Map(), stationSort:{ key:'frequency', direction:1 },
        stationWindow, favoriteStationName, digitalSources, matchingStations, sortStations,
        selectedDate:()=>new Date('2026-12-19T13:00:00Z'), ...extra
    });
    const name = index => { api.openFavoriteDialog(index); return $('favorite-name').value; };
    return { api, $, name, state, stationBands, stationSelection };
}

test('RTTY-Favorit behaelt Baud, Shift, Polaritaet, Bandbreite und Audiofilter in Sicherung, Liste und Skala',async()=>{
    const profile={baud:50,shiftHz:85,auto:true,polarity:'reverse',offsetHz:-20};
    const filter=normalizeAudioFilter({bypass:false,gain:-35,highpass:{frequency:390,slope:48},
        bands:[{id:2,type:'filter',frequency:622.5,bandwidth:70,slope:48,gain:35}]});
    const restored=[];
    const {api,state,$}=favoriteDialog([],{
        rtty:{snapshot:()=>profile,sync(){}},receiverSource:()=>'kiwi',audioFilterView:{snapshot:()=>structuredClone(filter)},
        changeMode:(mode,bw,hz,selection)=>restored.push([mode,bw,hz,selection.saved])
    });
    state.mode='RTTY';state.hz=147320;
    $('bandwidth').value='500';
    api.openFavoriteDialog();
    const settings={...profile,bandwidthHz:500,filter:structuredClone(filter)};
    const row={...api.draft(),name:'Mein Fernschreiber'};
    filter.bands[0].frequency=900;
    const saved=createBackup({favorites:[row]});
    const [preset]=parseBackup(JSON.stringify(saved),{}).favorites;
    assert.deepEqual(preset.rttySettings,settings);
    assert.match(favoriteDetails(preset),/50 Bd \/ 85 Hz.*500 Hz/);
    const plan=dialPlan('1','DE'),favorites=[preset], country='DE';
    const group=dialEntries({min:147319,max:147321,country,plan,favorites}).find(item=>item.hz===state.hz);
    const station=localStationRows({region:'1',country,favorites}).find(r=>r.favorite);
    for(const target of [preset,group.target,{hz:preset.hz,mode:'RTTY',station}]) {
        await api.tunePreset(target);
        assert.deepEqual(restored.pop(),['RTTY',500,147320,settings]);
    }
    api.openFavoriteDialog(null,{station:'DDH9',khz:11039,mode:'RTTY',local:true});
    assert.equal(api.draft().rttySettings,undefined);
    const old={name:'Alt',hz:147300,mode:'RTTY'};
    assert.deepEqual(normalizeFavorites([old,{...old,rttySettings:{baud:10,shiftHz:85}}, {...row,mode:'AM'}]),
        [old,old,{name:row.name,hz:row.hz,mode:'AM',hardwareBandwidth:0,rxBandwidth:500}]);
});

test('Neue Favoriten uebernehmen den angeklickten Namen aus Senderliste und Skala, bestehende behalten ihren Namen', async () => {
    const { api, $, name, state } = favoriteDialog();
    for (const station of ['Radio A','Radio B','Pirat']) {
        await api.tunePreset({hz:6150000,mode:'AM',station:{station,khz:6150}});
        assert.equal(name(),station);
    }
    await api.tunePreset({hz:6150000,mode:'AM',dialName:'Skalenname',width:9000});
    await api.tune(6154499);
    assert.equal(name(),'Skalenname');
    await api.tune(6154500);
    assert.equal(name(),'');
    await api.tunePreset({hz:6150000,mode:'AM',dialName:'Skalenname'});
    assert.equal(name(),'Skalenname');
    assert.equal(name(0),'Mein Sender A');
    await api.tune(6100000);
    assert.equal(name(),'');
    state.mode='WBFM';
    assert.equal(name(),'RDS');
    await api.tunePreset({hz:97000000,mode:'WBFM',station:{station:'SWR3'}});
    assert.equal(name(),'SWR3');
    state.mode='DAB';
    $('dab-service').value='123';
    assert.equal(name(),'DAB Radio');
    assert.equal(api.draft().service,123);
    state.mode='DVB';
    assert.equal(name(),'TV');
    assert.equal(api.draft().service,42);
});

test('Manuelle Abstimmung nutzt Namen, Bandbreite und Filter der Senderliste auch bei eingeklapptem Fenster', async () => {
    const rows = parseEibi('header\n6150;0000-0100;;D;Nacht;E;Eu;;1;;\n6150;0000-2400;;D;Tag;E;Eu;;1;;\n6155;0000-2400;;D;Nachbar;E;Eu;;1;;');
    rows.unshift({ local:true, favorite:true, station:'Alter Favorit', khz:6150, mode:'AM' });
    // Ohne Zeitplan verwendet stationFilters die aktuelle UTC-Zeit.
    // Auch zwischen 00 und 01 UTC muss die Teststation Nacht inaktiv sein.
    const { api, $, name, stationBands, stationSelection } = favoriteDialog(rows,{
        Date:class extends Date { constructor() { super('2026-12-19T13:00:00Z'); } }
    });
    $('panel-content-stations').hidden = true;
    await api.tune(6151000);
    assert.equal(name(),'Tag');
    assert.equal(api.draft().hz,6151000);
    $('station-search').value = 'Nacht';
    assert.equal(name(),'Nacht');
    $('station-now').checked = true;
    assert.equal(name(),'');
    $('station-search').value = '';
    assert.equal(name(),'Tag');
    await api.tune(6153000);
    assert.equal(name(),'Nachbar');
    stationBands.set('test',{ low:6100000, high:6154000 });
    stationSelection.band = 'test';
    assert.equal(name(),'Tag');
    await api.tune(6154500);
    assert.equal(name(),'');
    assert.equal(name(0),'Mein Sender A');
});

test('Skalenklick markiert alle passenden Sender und behaelt den angeklickten Namen fuer den Favoriten', async () => {
    const rows = parseEibi('header\n6150;0000-2400;;D;Radio A;E;Eu;;1;;\n6150;0000-2400;;D;Radio B;E;Eu;;1;;\n6155;0000-2400;;D;Radio C;E;Eu;;1;;');
    const { api, name, state } = favoriteDialog(rows);
    const scroll = { ownerDocument:{ defaultView:{ ResizeObserver:class {observe(){}} } },
        addEventListener(){}, clientHeight:190, scrollTop:0 };
    const list = Object.assign(element(),{style:{setProperty(){}}});
    const ui = createStationList(scroll,{offsetHeight:0},list, row=>({
        ...element(),row,getAttribute(key){return this[key];}
    }));
    const marked = () => {
        ui.show(rows,{tuned:{hz:state.hz,mode:state.mode,station:state.tunedStation},direction:1});
        return list.children.filter(item=>item['aria-current']==='true').map(item=>item.row.station);
    };
    const [group] = dialEntries({ min:6149000, max:6151000, plan:dialPlan('1','DE'), country:'DE', index:rows });
    const target = group.choices.find(row=>row.name==='Radio B').target;
    assert.equal(target.station,rows[1]);
    await api.tunePreset({hz:6150000,mode:'AM',station:rows[0]});
    assert.deepEqual(marked(),['Radio A','Radio B']);
    assert.equal(name(),'Radio A');
    await api.tunePreset(target);
    assert.deepEqual(marked(),['Radio A','Radio B']);
    assert.equal(name(),'Radio B');
    await api.tune(6153000);
    assert.deepEqual(marked(),['Radio A','Radio B','Radio C']);
    assert.equal(name(),'Radio B');
    await api.tune(6154500);
    assert.deepEqual(marked(),['Radio C']);
    assert.equal(name(),'Radio C');
});

test('Kanalnamen aus der Liste ersetzen kurze Skalenbeschriftungen, Bandabschnitte sind keine Sender', async () => {
    const rows = localStationRows({region:'1',country:'DE'}).sort((a,b)=>a.khz-b.khz);
    const { api, name } = favoriteDialog(rows);
    const cb = rows.find(row=>row.alias==='CB 1');
    assert.notEqual(cb.station,cb.alias);
    await api.tunePreset({hz:cb.khz*1000,mode:'AM',dialName:cb.alias,width:cb.width});
    assert.equal(name(),cb.station);
    await api.tune(7070000);
    assert.equal(name(),'');
    await api.tune(cb.khz*1000+1000);
    assert.equal(name(),cb.station);
});

test('Favorit aus dem Kontextmenue bezieht sich auf die Zeile statt auf den laufenden Empfang', () => {
    const {api,state,$} = favoriteDialog();
    for (const [row,mode] of [[{station:'Radio B',khz:3975},'AM'],
        [{station:'Bake',khz:7039.15,languageCode:'-CW'},'CW'],
        [{station:'Programm C',khz:178352,service:127,dab:true},'DAB'],
        [{station:'Kanal D',khz:570000,service:32,dvb:true},'DVB']]) {
        api.openFavoriteDialog(null,row);
        assert.equal($('favorite-name').value,row.station);
        assert.equal(api.draft().hz,Math.round(row.khz*1000));
        assert.equal(api.draft().mode,mode);
        assert.equal(api.draft().service,row.service);
        assert.equal(state.hz,6150000);
        assert.equal(state.mode,'AM');
    }
});

test('Skala und Liste behalten das gewaehlte Relais beim Umschalten, manuelle Frequenzwechsel loesen die Auswahl', async () => {
    const row = {local:true,repeater:true,station:'DM0DOS',band:'ham',khz:439187.5,mode:'NBFM',width:12500,inputs:[431587500,29560000]};
    const {api,name,state} = favoriteDialog([row]);
    state.mode='NBFM';
    const [group]=dialEntries({min:439187000,max:439188000,plan:dialPlan('1','DE'),country:'DE',index:[row]});
    for (const target of [group.target, {hz:439187500,station:row,mode:'NBFM',fromList:true}]) {
        await api.tunePreset(target);
        await api.tunePreset(toggleRepeater(state,[]));
        assert.equal(state.hz,431587500);
        await api.tunePreset(repeaterPreset(row,29560000));
        assert.equal(state.hz,29560000);
        assert.equal(name(),'DM0DOS');
        assert.equal(api.draft().hz,29560000);
        await api.tunePreset(toggleRepeater(state,[]));
        assert.equal(state.hz,439187500);
        await api.tunePreset(toggleRepeater(state,[]));
        assert.equal(state.hz,29560000);
        await api.tune(29000000);
        assert.equal(toggleRepeater(state,[]),undefined);
    }
});

test('Senderliste und Radioskala setzen Auto auch bei gleicher Betriebsart und nach manuellem Ziehen',async()=>{
    const applied=[];
    const {api,$}=favoriteDialog([],{applyBandwidth:()=>applied.push(filterWidth($('bandwidth')))});
    const field=$('bandwidth');
    selectBandwidth(field,'AM',6150000,3600);
    const station={station:'A',khz:6150,mode:'AM',width:9000,local:true};
    await api.tunePreset({hz:6150000,mode:'AM',station,fromList:true});
    assert.equal(field.value,'auto');
    assert.equal(filterWidth(field),9000);
    setFilterWidth(field,5170);
    await api.tunePreset({hz:6160000,mode:'AM',dialName:'B',width:7000});
    assert.equal(field.value,'auto');
    assert.equal(filterWidth(field),7000);
    api.openFavoriteDialog();
    assert.equal(api.draft().rxBandwidth,7000);
    const row={...station,rxBandwidth:10000};
    await api.tunePreset({hz:6150000,mode:'AM',dialName:'A',width:9000,station:row});
    await api.tunePreset({hz:6150000,mode:'AM',station:row,fromList:true});
    assert.equal(field.value,'auto');
    assert.deepEqual(applied,[9000,7000,10000]);
});

test('WFM-Favoriten stellen die individuelle Filterbreite auch ohne Wechsel der Betriebsart wieder her',async()=>{
    const restored=[];
    const {api,state,$}=favoriteDialog([],{
        applyBandwidth:()=>restored.push([state.mode,filterWidth($('bandwidth'))])
    });
    state.mode='WBFM'; state.hz=97500000;
    const hardware=[];
    state.rf={select:value=>hardware.push(value),favorite:value=>{ $('favorite-hardware-bandwidth').value=String(value); }};
    $('hardware-bandwidth').value='600000';
    $('bandwidth').value='120000';
    api.openFavoriteDialog();
    assert.equal($('favorite-bandwidth').value,'120000');
    const saved=createBackup({favorites:[{...api.draft(),name:'Mein UKW'}]});
    const [preset]=parseBackup(JSON.stringify(saved),{}).favorites;
    assert.equal(preset.rxBandwidth,120000);
    assert.equal(preset.hardwareBandwidth,600000);
    assert.equal($('favorite-hardware-bandwidth').value,'600000');
    assert.match(favoriteDetails(preset),/120 kHz/);
    const plan=dialPlan('1','DE'),favorites=[preset], country='DE';
    const group=dialEntries({min:97499000,max:97501000,country,plan,favorites}).find(item=>item.hz===state.hz);
    const station=localStationRows({region:'1',country,favorites}).find(r=>r.favorite);
    for(const target of [preset,group.target,{hz:preset.hz,mode:'WBFM',station}]) {
        $('bandwidth').value='200000';
        await api.tunePreset(target);
        assert.deepEqual(restored.pop(),['WBFM',120000]);
        assert.equal(hardware.pop(),600000);
        assert.equal(state.bandwidthSelected,true);
    }
});

test('KiwiSDR begrenzt freie Diagrammabstimmung lautlos und weist unerreichbare Sender unveraendert ab', async () => {
    let bands = [6000000, 10000000];
    const updates = [];
    const { api, state } = favoriteDialog([], {
        isKiwi:()=>!!bands, selectedKiwi:()=>({bands}), kiwi:{configure:()=>updates.push(state.hz)},
        showMessage:assert.fail, changeMode:assert.fail
    });
    for (const hz of [6000000, 10000000]) assert.ok(api.canTuneFrequency(hz));
    for (const hz of [5999999, 10000001, NaN]) assert.equal(api.canTuneFrequency(hz),false);
    await api.tunePreset({hz:99500000,mode:'WBFM'});
    await api.tunePreset({hz:5100000,mode:'USB',fromList:true,station:{khz:5100}});
    await api.tunePreset({hz:10200000,mode:'USB',fromChart:true,dialName:'Test'});
    assert.deepEqual([state.hz,state.mode,updates.length],[6150000,'AM',0]);
    for (const hz of [5000000, 4900000, 11000000, 12000000, 7500000]) await api.tune(hz,{fromChart:true});
    assert.deepEqual(updates,[6000000,10000000,7500000]);
    bands = [0,30000000];
    await api.tune(0,{fromChart:true});
    assert.equal(state.hz,MIN_HZ);
    assert.equal(api.canTuneFrequency(30000000),true);
    bands = null;
    assert.equal(api.canTuneFrequency(99500000),true);
});
