import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mapDetails } from '../src/map-details.js';
import { mapView } from '../src/muf-map.js';
import { unpackLine } from '../src/waterways.js';

const load = name => JSON.parse(readFileSync(new URL('../public/'+name+'.json',import.meta.url)));
const cities=load('cities'), regions=load('regions');

test('Städte umfassen kleine Hauptstaedte und weitere Orte ab 250.000 Einwohnern',()=>{
    assert.ok(cities.length>2400);
    assert.ok(cities.some(([, ,name,capital,pop])=>name==='Bern' && capital && pop<1000000));
    assert.ok(cities.some(([, ,name,capital])=>name==='Köln' && !capital));
    assert.ok(cities.some(([, ,name,capital])=>name==='Prag' && capital));
    for (const [lon,lat,name,capital,pop] of cities) {
        assert.ok(name && Math.abs(lon)<=180 && Math.abs(lat)<=90);
        assert.ok(capital || pop>=250000,name);
    }
});

test('Grenzen haben gueltige Ausschnitte und keine Spruenge ueber die Datumsgrenze',()=>{
    assert.ok(regions.lines.length>5000);
    assert.ok(regions.provinces.length>1000);
    assert.ok(regions.districts.length>2000);
    for (const [west,south,east,north,encoded] of [...regions.lines,...regions.provinces,...regions.districts]) {
        const path=unpackLine(encoded);
        assert.ok(path.length>=4);
        for (let i=0;i<path.length;i+=2) {
            assert.ok(path[i]>=west/10000 && path[i]<=east/10000);
            assert.ok(path[i+1]>=south/10000 && path[i+1]<=north/10000);
            if (i) assert.ok(Math.abs(path[i]-path[i-2])<180);
        }
    }
});

test('Am Oberrhein erst beim Hineinzoomen Arrondissements und ihre Grenzen darstellen',()=>{
    const draw=mapDetails({defaultView:{OpenSDRRegions:regions,OpenSDRCities:cities}});
    const strokes=[], labels=[];
    const ctx=new Proxy({
        measureText:s=>({width:6*s.length}), fillText:s=>labels.push(s),
        setLineDash:pattern=>strokes.push(pattern)
    },{get:(target,key)=>target[key] ?? (()=>{})});
    const options={regions:true,cities:true};
    const center={lat:47.94,lon:7.5};
    draw(ctx,mapView(960,480,center,16),options);
    assert.ok(labels.includes('Baden-Württemberg'));
    assert.ok(labels.includes('Grand Est'));
    assert.ok(!labels.includes('Département Haut-Rhin'));
    assert.ok(!labels.includes('Colmar-Ribeauvillé'));
    assert.equal(strokes.length,1);
    strokes.length=labels.length=0;
    draw(ctx,mapView(960,480,center,32),options);
    assert.ok(labels.includes('Département Haut-Rhin'));
    assert.ok(!labels.includes('Colmar-Ribeauvillé'));
    assert.ok(!labels.includes('Lörrach'));
    assert.equal(strokes.length,2);
    strokes.length=labels.length=0;
    draw(ctx,mapView(960,480,center,64),options);
    assert.ok(labels.includes('Colmar-Ribeauvillé'));
    assert.ok(labels.includes('Département Haut-Rhin'));
    assert.ok(labels.includes('Bern'));
    assert.ok(labels.includes('Lörrach'));
    assert.equal(strokes.length,3);
});

test('Städte nach Zoom und Einwohnerzahl einschliesslich beider Grenzwerte und goldener Hauptstaedte',()=>{
    const draw=mapDetails({defaultView:{OpenSDRCities:[
        [0,0,'Hauptstadt',1,8700], [1,1,'Grossstadt',0,1000000],
        [-1,-1,'Mittel',0,500000], [2,0,'Klein',0,250000], [-2,1,'Zu klein',0,249999]
    ]}});
    const ctx=new Proxy({
        measureText:()=>({width:8}),beginPath(){},arc(){this.symbol='Kreis';},
        rect(){this.symbol='Quadrat';},closePath(){this.symbol='Raute';},
        fill(){symbols.push(this.symbol+this.fillStyle);}
    },{get:(target,key)=>target[key] ?? (()=>{})});
    const symbols=[];
    for (const [zoom,expected] of [
        [1,[]], [3.99,[]], [4,['Quadrat','Raute']], [23.9,['Quadrat','Raute']],
        [24,['Kreis','Quadrat','Raute']], [1,[]]
    ]) {
        symbols.length=0;
        draw(ctx,mapView(960,480,{lat:0,lon:0},zoom),{cities:true});
        assert.deepEqual(symbols,[...expected.map(type=>type+'#f2f6ff'),'Kreis#ffdd91']);
    }
});

test('Regionen unterscheiden Bundeslaender, Kantone und Staaten von feineren Verwaltungsebenen',()=>{
    const names=level=>new Set(regions.labels.filter(row=>row[3]===level).map(row=>row[2]));
    const states=names(0), provinces=names(1), districts=names(2);
    for (const name of ['Baden-Württemberg','Tirol','Kanton Bern','Grand Est','Florida','Schottland','Katalonien']) {
        assert.ok(states.has(name),name);
    }
    assert.ok(provinces.has('Département Haut-Rhin'));
    for (const name of ['Breisgau-Hochschwarzwald','Dornbirn','Pfäffikon','Colmar-Ribeauvillé']) {
        assert.ok(districts.has(name) && !states.has(name),name);
    }
});
