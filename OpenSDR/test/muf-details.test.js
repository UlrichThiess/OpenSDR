import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mapDetails } from '../src/map-details.js';
import { mapView } from '../src/muf-map.js';
import { unpackLine } from '../src/waterways.js';

const load = name => JSON.parse(readFileSync(new URL('../public/'+name+'.json',import.meta.url)));
const cities=load('metropolises'), regions=load('regions');

test('Metropolen enthalten kleine Hauptstaedte und nur weitere Staedte ueber einer Million',()=>{
    assert.ok(cities.length>600);
    assert.ok(cities.some(([, ,name,capital,pop])=>name==='Bern' && capital && pop<1000000));
    assert.ok(cities.some(([, ,name,capital])=>name==='Köln' && !capital));
    assert.ok(cities.some(([, ,name,capital])=>name==='Prag' && capital));
    for (const [lon,lat,name,capital,pop] of cities) {
        assert.ok(name && Math.abs(lon)<=180 && Math.abs(lat)<=90);
        assert.ok(capital || pop>1000000,name);
    }
});

test('Grenzen haben gueltige Ausschnitte und keine Spruenge ueber die Datumsgrenze',()=>{
    assert.ok(regions.lines.length>5000);
    assert.ok(regions.districts.length>300);
    for (const [west,south,east,north,encoded] of [...regions.lines,...regions.districts]) {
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
    const draw=mapDetails({defaultView:{OpenSDRRegions:regions,OpenSDRMetropolises:cities}});
    const strokes=[], labels=[];
    const ctx=new Proxy({
        measureText:s=>({width:6*s.length}), fillText:s=>labels.push(s),
        setLineDash:pattern=>strokes.push(pattern)
    },{get:(target,key)=>target[key] ?? (()=>{})});
    const options={regions:true,cities:true};
    const center={lat:47.94,lon:7.5};
    draw(ctx,mapView(960,480,center,16),options);
    assert.ok(labels.includes('Baden-Württemberg'));
    assert.ok(!labels.includes('Colmar-Ribeauvillé'));
    assert.equal(strokes.length,1);
    strokes.length=labels.length=0;
    draw(ctx,mapView(960,480,center,64),options);
    assert.ok(labels.includes('Colmar-Ribeauvillé'));
    assert.ok(labels.includes('Département Haut-Rhin'));
    assert.ok(labels.includes('Bern'));
    assert.equal(strokes.length,2);
});
