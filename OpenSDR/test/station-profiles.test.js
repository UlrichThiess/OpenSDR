import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {normalizePreferences} from '../src/preferences.js';
import {stationProfile, stationDefaults, stationReceiverKey, StationProfiles} from '../src/station-profiles.js';
import {createBackup, parseBackup} from '../src/settings-backup.js';

const kiwiReceivers = ['north','south','west'].map(name=>({name,url:'https://'+name+'.example/'}));
const [north,south,west] = kiwiReceivers.map(row=>'kiwi:'+row.url);
const rtlA='rtl:0bda:2838:A', rtlB='rtl:0bda:2838:B', rsp='sdrplay:1df7:3020:RSP-A';
const usb = {selected:rtlA,devices:{[rtlA]:{},[rtlB]:{},[rsp]:{}}};
const view = {
    controls:{'station-area':'ham','station-band':'ham-40','station-radius':false,'station-spectrum':true,
        'station-now':true,'station-date':'2026-12-28','station-time':'14:33:21','band-search':'40m'},
    sort:{key:'mode',direction:-1},followNow:false,scrollTop:386
};

test('USB-Geraete mit verschiedener Seriennummer und Testsignal bleiben unabhaengig',()=>{
    const p=new StationProfiles(normalizePreferences({}).stationProfiles);
    const controls={source:'usb','usb-receiver':'rtl'};
    assert.equal(stationReceiverKey(controls,null),'rtl');
    assert.equal(stationReceiverKey(controls,rsp),'rtl');
    p.select('rtl');
    p.remember(view);
    assert.equal(p.select(stationReceiverKey(controls,rtlA)).controls['station-band'],'ham-40');
    p.remember({...view,controls:{'station-area':'air','station-band':'adsb'}});
    p.select(stationReceiverKey(controls,rtlB));
    p.remember({controls:{'station-search':'BBC'}});
    assert.equal(p.select(stationReceiverKey({...controls,source:'demo'},rtlA)).controls['station-search'],'');
    assert.equal(p.select(stationReceiverKey({...controls,'usb-receiver':'sdrplay'},rsp)).controls['station-area'],'all');
    const next = new StationProfiles(normalizePreferences({stationProfiles:p.value,receiverProfiles:usb}).stationProfiles);
    assert.equal(next.select(rtlA).controls['station-band'],'adsb');
    assert.equal(next.select(rtlB).controls['station-search'],'BBC');
});

test('Neuer Kiwi uebernimmt letzten Kiwi auch nach USB, Neustart und Sicherungsimport',()=>{
    const p=new StationProfiles(normalizePreferences({}).stationProfiles);
    p.select(north);
    p.remember(view);
    p.select('demo');
    p.remember({controls:{'station-search':'Testsignal'}});
    const snapshot=createBackup({preferences:{kiwiReceivers,stationProfiles:p.value}});
    const restored=parseBackup(JSON.stringify(snapshot),{}).preferences;
    const next=new StationProfiles(restored.stationProfiles);
    const copy=next.select(south);
    assert.equal(copy.controls['station-time'],'14:33:21');
    assert.equal(copy.controls['band-search'],'40m');
    assert.equal(copy.controls['station-spectrum'],true);
    assert.equal(copy.controls['station-radius'],false);
    assert.equal(copy.controls['station-now'],true);
    assert.equal(copy.scrollTop,386);
    assert.deepEqual(copy.sort,view.sort);
    copy.controls['station-band']='ham-20';
    copy.sort.direction=1;
    next.remember(copy);
    assert.equal(next.select(north).controls['station-band'],'ham-40');
    assert.deepEqual(next.select(north).sort,view.sort);
    next.remember(next.select(north));
    assert.equal(next.select(west).controls['station-band'],'ham-40');
    assert.equal(next.select(south).controls['station-band'],'ham-20');
});

test('Alle Katalogbereiche, UTC-Automatik und nur bekannte Profile werden uebernommen',()=>{
    for (const area of ['sat','fax','drm','dx','air','ham','broadcast','personal','bos','marine','pirate','utility','sw','frequency']) {
        const profile={controls:{'station-area':area,'station-time':'13:00'},sort:{key:'invalid',direction:9}};
        const normalized=normalizePreferences({kiwiReceivers,controls:profile.controls,
            stationProfiles:{devices:{[north]:profile,'kiwi:invalid':profile}}},new Date('2026-12-29T04:30:01Z'));
        const devices=normalized.stationProfiles.devices;
        assert.deepEqual(Object.keys(devices),[north]);
        assert.equal(devices[north].controls['station-area'],area);
        assert.equal(normalized.controls['station-area'],area);
        assert.equal(devices[north].controls['station-time'],'04:30');
        assert.deepEqual(devices[north].sort,{key:'frequency',direction:1});
    }
});

test('Empfaengerwechsel behaelt Suche, Sortierung, Scrollposition und Auswahl fuer Esc trotz abweichender Geraeteprofile',()=>{
    const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
    const section=(start,end)=>main.slice(main.indexOf(start),main.indexOf(end,main.indexOf(start)));
    const fields={}, $=id=>fields[id]??={checked:false,value:''};
    const headers=['frequency','name','mode','country'].map(sort=>({dataset:{sort},parentElement:{
        setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];}
    }}));
    $('station-columns').querySelectorAll=()=>headers;
    const state={}, stationProfiles=new StationProfiles(normalizePreferences({}).stationProfiles);
    const methods=section('function currentReceiverControls()', 'function currentPreferences()')+
        section('function rememberStationView(', 'function restorePreferences()')+
        section('function syncStationClock(', 'function selectedDate()')+
        section('function setStationBands(', 'function applyStationBand(')+
        section('function updateStationSchedule()', 'async function tuneStationSearch(')+
        section('function stationSortHeaders()', 'const stationList =');
    const app=runInNewContext(methods+'({switchStationReceiver,searchStations})',{
        $, state, controlDefaults:{...stationDefaults,source:'usb','usb-receiver':'rtl'},
        stationReceiverKey,stationProfiles,receiverProfiles:{value:usb},
        stationSelection:{},stationSort:{},stationResults:[],stationAreas:new Set(['ham','air']),
        stationBands:new Map([['ham-40',{group:'ham'}]]), radioDial:{refresh(){}},
        updateStationBands(){},displayStationBand(){},renderStations(){},isCatalog:()=>false
    });
    $('source').value=north;
    $('usb-receiver').value='rtl';
    stationProfiles.value.devices[south]={controls:{'station-search':'BBC'}};
    stationProfiles.value.devices[rtlA]={controls:{'station-area':'marine','station-band':'marine-navtex'}};
    app.switchStationReceiver(view);
    assert.equal(headers[2].parentElement['aria-sort'],'descending');
    $('station-search').value='SSTV';
    app.searchStations();
    assert.equal($('station-spectrum').checked,false);
    $('station-spectrum').checked=true;
    for (const [source,key] of [[south,south],['demo','demo'],['usb',rtlA],[west,west]]) {
        $('source').value=source;
        app.switchStationReceiver();
        assert.equal(stationProfiles.active,key);
        assert.equal($('station-search').value,'SSTV');
        assert.equal($('station-area').value,'all');
        assert.ok(!$('station-spectrum').disabled);
        assert.equal($('station-spectrum').checked,true);
        assert.equal(stationProfiles.value.devices[key].controls['station-spectrum'],true);
        assert.equal(headers[2].parentElement['aria-sort'],'descending');
        const saved = stationProfiles.value.devices[key];
        assert.equal(saved.scrollTop,386);
        assert.equal(saved.before.band,'ham-40');
        assert.equal(saved.controls['station-time'],'14:33:21');
        assert.deepEqual(saved.sort,view.sort);
    }
    $('station-search').value='';
    app.searchStations();
    assert.equal($('station-area').value,'ham');
    assert.equal($('station-spectrum').checked,true);
    assert.equal($('station-radius').checked,false);
    assert.ok(!$('station-spectrum').disabled);
    $('source').value=north;
    app.switchStationReceiver();
    assert.equal($('station-search').value,'');
    assert.equal($('station-area').value,'ham');
    assert.equal($('station-spectrum').checked,true);
    assert.equal(stationProfiles.value.devices[north].controls['station-band'],'ham-40');
});

test('Teilsicherung aktualisiert Listenfilter und nur eine ADS-B-Sortierung',()=>{
    const adsbSort={flights:{key:'speed',direction:-1},companies:{key:'name',direction:1}};
    const preferences={adsbSort,receiverProfiles:usb,stationProfiles:{devices:{[rtlA]:view}}};
    const partial={preferences:{controls:{'station-search':'BBC'},adsbSort:{companies:{key:'country',direction:-1}}}};
    const result=parseBackup(JSON.stringify(partial),{preferences}).preferences;
    assert.equal(result.stationProfiles.devices[rtlA].controls['station-search'],'BBC');
    assert.deepEqual(result.stationProfiles.devices[rtlA].sort,view.sort);
    assert.deepEqual(result.adsbSort.flights,adsbSort.flights);
    assert.deepEqual(result.adsbSort.companies,partial.preferences.adsbSort.companies);
});

test('Gespeicherte Sprachsortierung wird zur Betriebsartsortierung',()=>{
    assert.deepEqual(stationProfile({sort:{key:'language',direction:-1}}).sort,{key:'mode',direction:-1});
});
