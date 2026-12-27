import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dxRows } from '../src/dx-cluster.js';
import { dxPosition, dxMarkers, dxMarkerText, mapSpots } from '../src/muf-dx.js';
import { mapView, zoomAt } from '../src/muf-map.js';
import { locatorCenter } from '../src/locator.js';
import areas from '../src/dx-areas.js';

const at = Date.parse('2026-12-22T09:00:00Z');
const sample = {source:'cluster',id:1,callsign:'F1ABC',qth:'FRANCE',frequency_mhz:14.251,mode:'SSB',spotted_utc:new Date(at).toISOString()};
const view = mapView(900,450,{lat:0,lon:0});
const spot = (options = {}) => dxRows([{...sample,...options}],at)[0];

test('Kartenposition trennt Locator, ungefaehres Funkgebiet und unbekanntes QTH', () => {
    for (const [lat,lon] of Object.values(areas)) assert.ok(Math.abs(lat)<=90 && Math.abs(lon)<=180);
    const de = dxPosition(spot({qth:'Fed. Rep. of Germany'}));
    assert.ok(de.lat>47 && de.lat<55 && de.lon>6 && de.lon<15 && de.approximate);
    assert.ok(dxPosition(spot({qth:'CANARY ISLANDS'})).lat < 30);
    assert.ok(dxPosition(spot({qth:'EUROPEAN RUSSIA'})).lon < dxPosition(spot({qth:'ASIATIC RUSSIA'})).lon);
    assert.equal(dxPosition(spot({qth:'Réunion'})).label,'Réunion');
    const grid = dxPosition(spot({dx_grid:'jn37sv'}));
    assert.deepEqual(grid,{...locatorCenter('JN37SV'),label:'JN37SV',approximate:false});
    assert.equal(dxPosition(spot({qth:'JO60TP'})).label,'JO60TP');
    for (const qth of ['','MARITIME MOBILE','__proto__','unbekannt']) {
        assert.equal(dxPosition(spot({qth,comment:'JO41TH(TR)JO51EU 419'})),null);
    }
});

test('DXCC-Namen und Regionen erscheinen lokalisiert, unabhaengig vom englischen Kartenschluessel', () => {
    for (const [qth, name] of [
        ['FED. REP. OF GERMANY','Deutschland'], ['SWITZERLAND','Schweiz'], ['FRANCE','Frankreich'],
        ['UNITED STATES','Vereinigte Staaten'], ['SLOVAK REPUBLIC','Slowakei'], ['CZECH REPUBLIC','Tschechien'],
        ['CANARY ISLANDS','Kanarische Inseln'], ['SCOTLAND','Schottland'], ['NORTHERN IRELAND','Nordirland'],
        ['ASIATIC TURKEY','Asiatische Türkei'], ['EUROPEAN RUSSIA','Europäisches Russland'],
        ['REUNION ISLAND','Réunion'], ['SOV MIL ORDER OF MALTA','Souveräner Malteserorden']
    ]) {
        const row = spot({qth});
        assert.equal(row.countryName,name);
        assert.equal(dxPosition(row).label,name);
        assert.equal(row.operator,qth);
    }
    assert.equal(spot({qth:'Port Louis'}).countryName,'Port Louis');
    assert.equal(spot({qth:'jn37sv'}).countryName,'JN37SV');
});

test('DX-Gruppen trennen sich beim Zoomen und am Kartenrand bleiben nur sichtbare Marker', () => {
    const rows = [spot(),spot({callsign:'F2ABC',spotted_utc:'2026-12-22T08:55:00Z'}),spot({qth:'BELGIUM',callsign:'ON4ABC'}),spot({qth:''})];
    const full = dxMarkers(rows,view);
    assert.equal(full.located,3);
    assert.equal(full.markers.length,1);
    assert.equal(full.markers[0].spots[2].row.station,'F2ABC');
    const info = dxMarkerText(full.markers[0]);
    assert.match(info,/F1ABC · 14,251 MHz · SSB · 09:00 UTC · Frankreich/);
    assert.doesNotMatch(info,/≈|genauer Standort|SpottedHam/);
    assert.match(info,/ON4ABC/);
    const {x,y} = full.markers[0];
    const detail = zoomAt(view,x,y,8);
    assert.equal(dxMarkers(rows,detail).markers.length,2);
    const local = mapView(900,450,{lat:-33,lon:151},25);
    assert.equal(dxMarkers(rows,local).markers.length,0);
    const seam = mapView(900,450,{lat:0,lon:179.9},3);
    const near = dxMarkers([spot({qth:'AJ00AA'})],seam);
    assert.equal(near.markers.length,1);
    assert.ok(Math.abs(near.markers[0].x-450)<2);
});

test('Umschalten, neue Meldungen, Fehler und Ablauf aktualisieren nur die DX-Ebene', () => {
    const label = {dataset:{}}, tip = {style:{}}, dialog={open:true};
    const drawn = [];
    const noop = () => {};
    const ctx = { clearRect(){drawn.length=0;}, save:noop,restore:noop,setTransform:noop,
        beginPath:noop,arc:noop,fill:noop,stroke:noop,fillRect:noop,
        measureText:text=>({width:text.length*7}),fillText:text=>drawn.push(text) };
    const canvas = { getContext:()=>ctx };
    const layer = mapSpots(dialog,label,tip,canvas);
    layer.draw(view,2,false,null);
    assert.equal(canvas.hidden,true);
    assert.equal(label.hidden,true);
    layer.draw(view,2,true,null);
    assert.match(label.textContent,/geladen/);
    layer.update([spot(),spot({qth:''})],false,at);
    layer.draw(view,2,true,null);
    assert.equal(canvas.width,1800);
    assert.deepEqual(drawn,['F1ABC']);
    assert.equal(label.hidden,true);
    assert.equal(label.textContent,'');
    const point = dxMarkers([spot()],view).markers[0];
    layer.inspect(point);
    assert.equal(tip.hidden,false);
    assert.match(tip.textContent,/F1ABC/);
    layer.update([spot(),spot({callsign:'F2ABC'})],true,at);
    layer.draw(view,2,true,point);
    assert.equal(label.hidden,false);
    assert.match(label.textContent,/nicht erreichbar/);
    assert.deepEqual(drawn,['2']);
    assert.match(tip.textContent,/F2ABC/);
    layer.update([],false,at+900000);
    layer.draw(view,2,true,point);
    assert.equal(tip.hidden,true);
    assert.deepEqual(drawn,[]);
    layer.draw(view,2,false,point);
    assert.equal(canvas.hidden,true);
});

test('MUF-Karte aktiviert denselben DX-Abruf auch ohne Radioskala oder offene Senderliste', () => {
    const main = readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
    assert.match(main,/bandMuf\?\.updateDx\(rows,error,last\)/);
    assert.match(main,/workspaceVisible\(\) && \(bandMuf\?\.wantsDx\(\) \|\|/);
    assert.equal(main.match(/createDxFeed\(/g).length,1);
});
