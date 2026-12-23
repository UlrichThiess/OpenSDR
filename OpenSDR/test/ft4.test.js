import test from 'node:test';
import assert from 'node:assert/strict';
import { ftWindows, ftWindowEnd } from '../src/ft8/modes.js';
import { ftFilter } from '../src/ft8/view.js';
import { messageFields } from '../src/ft8/message.js';
import { ftMarkers, mapFt } from '../src/muf-ft.js';
import { localStationRows } from '../src/radio-dial-data.js';
import { stationMode, stationWidth } from '../src/stations.js';
import { normalizePreferences } from '../src/preferences.js';
import { normalizeFavorites } from '../src/favorites.js';

test('FT4 und FT8 haben eindeutige Abstimmziele, auch auf gemeinsam genutzten Frequenzen', () => {
    const rows = localStationRows({region:'1',country:'DE',data:[]});
    const digital = rows.filter(r=>['FT4','FT8'].includes(r.mode));
    const key = (mode,hz) => mode+'/'+hz;
    const keys = digital.map(row=>key(stationMode(row),Math.round(row.khz*1000)));
    assert.equal(new Set(keys).size,keys.length);
    assert.deepEqual(keys.sort(),ftWindows.filter(w=>w.hz!==222174000).map(w=>key(w.mode,w.hz)).sort());
    assert.deepEqual(digital.filter(r=>r.khz===5357).map(stationMode).sort(),['FT4','FT8']);
    assert.deepEqual(digital.filter(r=>r.mode==='FT4' && r.khz>=144000 && r.khz<=146000).map(r=>r.khz),
        [144150,144170]);
    assert.equal(ftWindowEnd(3573000),3575000);
    const station = digital.find(row=>row.khz===7047.5);
    assert.equal(stationMode(station),'FT4');
    assert.equal(stationWidth(station),3000);
    assert.equal(normalizePreferences({mode:'FT4',controls:{bandwidth:3000}}).mode,'FT4');
    const favorite = normalizeFavorites([{name:'40 m',hz:7047500,mode:'FT4'}])[0];
    assert.equal(favorite.mode,'FT4');
    assert.equal(favorite.hz,7047500);
});

test('FT-Suche verlangt alle Woerter in beliebiger Reihenfolge und ignoriert leere Teile', () => {
    const line = '15:20:00 UTC  1100 Hz  CQ DX W1AW FN31';
    assert.ok(ftFilter('  fn31    CQ  w1  ')(line));
    assert.ok(ftFilter('   ')(line));
    assert.equal(ftFilter('cq dk')(line),false);
});

test('Nur das sendende Rufzeichen erhaelt den Locator, kein Standort aus RR73 oder Freitext', () => {
    const bits = new Uint8Array(77);
    bits[76] = 1;
    assert.deepEqual(messageFields('DL3AG YO6LM KN25',bits),{calls:['DL3AG','YO6LM'],sender:'YO6LM',grid:'KN25'});
    assert.deepEqual(messageFields('CQ DX G1ABC/P IO91',bits),{calls:['G1ABC/P'],sender:'G1ABC/P',grid:'IO91'});
    assert.deepEqual(messageFields('K1ABC <G1ABC/P> RR73',bits),{calls:['K1ABC','G1ABC/P']});
    assert.deepEqual(messageFields('K1ABC <...> JO11',bits),{calls:['K1ABC']});
    assert.deepEqual(messageFields('CQ 123 DL1ABC JN38',bits).calls,['DL1ABC']);
    bits[76] = 0;
    assert.deepEqual(messageFields('CQ DL1ABC JN38',bits),{calls:[]});
});

test('Weltkarte buendelt Rufzeichen im selben Locator und laesst unbekannte Standorte aus', () => {
    const view = {width:360,height:180,project:(lat,lon)=>[180+lon,90-lat]};
    const stations = [{sender:'DL1ABC',grid:'JN38',mode:'FT4'},{sender:'F1ABC',grid:'JN38',mode:'FT8'}];
    const points = ftMarkers([...stations,{sender:'<...>',grid:'IO91'},{sender:'N0CALL',grid:'RR73'},
        {sender:'N1ABC',grid:'ZZ99'},{sender:'K1ABC'}],view);
    assert.deepEqual(points,[{x:187,y:41.5,stations}]);
});

test('Ein Schalter zeigt und verbirgt beide FT-Betriebsarten mit ihren eigenen Meldungen', () => {
    const view = {width:360,height:180,project:(lat,lon)=>[180+lon,90-lat]};
    const labels = [];
    const ctx = {
        setTransform(){}, clearRect(){}, beginPath(){}, arc(){}, fill(){}, stroke(){}, fillRect(){},
        measureText(){return {width:40};}, fillText(call){labels.push(call);}
    };
    const canvas = {getContext:()=>ctx}, tip = {style:{}};
    const layer = mapFt(canvas,tip);
    layer.update('FT4',[{sender:'DL1ABC',grid:'JN38',mode:'FT4',hz:7048500,utc:'18:10:01'}]);
    layer.update('FT8',[{sender:'F1ABC',grid:'JN38',mode:'FT8',hz:7075000,utc:'18:11:01'}]);
    const cursor = {x:187,y:41.5};
    layer.draw(view,1,true);
    assert.deepEqual(labels.sort(),['DL1ABC','F1ABC']);
    assert.ok(layer.inspect(cursor));
    assert.match(tip.textContent,/DL1ABC · JN38 · FT4/);
    assert.match(tip.textContent,/F1ABC · JN38 · FT8/);
    layer.draw(view,1,false);
    assert.equal(canvas.hidden,true);
    assert.equal(tip.hidden,true);
    assert.equal(layer.inspect(cursor),false);
    layer.update('FT8',[]);
    layer.draw(view,1,true);
    assert.ok(layer.inspect(cursor));
    assert.doesNotMatch(tip.textContent,/FT8/);
    assert.match(tip.textContent,/FT4/);
});
