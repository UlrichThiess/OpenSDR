import test from 'node:test';
import assert from 'node:assert/strict';
import { locatorCenter } from '../src/locator.js';
import { mapView } from '../src/muf-map.js';
import { mapFt } from '../src/muf-ft.js';
import { messageFields } from '../src/ft8/message.js';

test('Bei einer DXpedition nennen beide Kontakte die Expedition, niemals den anderen Adressaten', () => {
    const bits = new Uint8Array(77);
    bits[73] = 1;
    const dx = messageFields('DL1ABC RR73; F1ABC <ZL7ABC> -07', bits);
    assert.deepEqual(dx.calls, ['DL1ABC','F1ABC','ZL7ABC']);
    assert.deepEqual(dx.contacts, [['DL1ABC','ZL7ABC'],['F1ABC','ZL7ABC']]);
    assert.deepEqual(messageFields('DL1ABC RR73; F1ABC <...> -07', bits).contacts, []);
});

function map() {
    let path, clears = 0;
    const labels = new Map(), paths = [];
    const ctx = {
        setTransform(){}, save(){}, restore(){}, fill(){}, fillRect(){}, arc(){},
        clearRect() { clears++; labels.clear(); paths.length = 0; },
        measureText(text) { return {width: text.length * 8}; },
        fillText(text,x,y) { labels.set(text,{x,y}); },
        beginPath() { path = []; },
        moveTo(x,y) { path.push([[x,y]]); },
        lineTo(x,y) { path.at(-1).push([x,y]); },
        stroke() { if (path.length && paths.at(-1) !== path) paths.push(path); }
    };
    const tip = {style:{}}, canvas = {getContext:() => ctx};
    return {ft:mapFt(canvas,tip), tip, labels, paths, get clears(){return clears;}};
}
const station = (sender, grid, contacts = [], mode = 'FT8') => ({
    sender, grid, contacts, mode, hz:7075000, utc:'07:10:00'
});
const world = mapView(1080,540,{lat:0,lon:0});
function xy(grid, view = world) {
    const {lat,lon} = locatorCenter(grid);
    return view.project(lat,lon);
}

test('Ohne Rufzeichenfilter steuert die Zeile unter der Maus die Grosskreise, ohne erneutes Zeichnen innerhalb der Zeile', () => {
    const m = map();
    const {ft, tip, labels, paths} = m;
    ft.update('FT8',[
        station('DL1ABC','JN38',['W1ABC','W1XYZ','JA1ABC','DL2ABC','N0CALL']),
        station('DL2ABC','JN38',['G1ABC']), station('W1ABC','FN31',['DL1ABC']),
        station('W1XYZ','FN31'), station('G1ABC','IO91'), station('N0CALL','RR73')
    ]);
    ft.update('FT4',[station('JA1ABC','PM95',['DL1ABC'],'FT4')]);
    ft.draw(world,2,true);
    assert.equal(ft.hasPaths,false);
    assert.equal(ft.inspect(labels.get('DL1ABC')),true);
    assert.match(tip.textContent,/DL1ABC/);
    assert.doesNotMatch(tip.textContent,/DL2ABC/);
    assert.equal(ft.hasPaths,true);
    assert.equal(paths.length,2);
    const [west,east] = paths;
    assert.deepEqual(west[0][0],xy('JN38'));
    assert.deepEqual(west[0].at(-1),xy('FN31'));
    assert.deepEqual(east[0].at(-1),xy('PM95'));
    assert.ok(west[0].some(([,y]) => y < xy('JN38')[1] - 5));
    const {x,y} = labels.get('DL1ABC');
    const before = m.clears;
    ft.inspect({x:x+2,y});
    assert.equal(m.clears,before);
    ft.inspect(labels.get('DL2ABC'));
    assert.equal(paths.length,1);
    assert.deepEqual(paths[0][0].at(-1),xy('IO91'));
    ft.inspect(labels.get('JA1ABC'));
    assert.deepEqual(paths[0][0].at(-1),xy('JN38'));
    assert.match(tip.textContent,/FT4/);
    assert.equal(ft.inspect(null),false);
    assert.equal(paths.length,0);
    assert.equal(tip.hidden,true);
    ft.inspect(labels.get('W1ABC'));
    assert.equal(ft.hasPaths,true);
    ft.draw(world,1,false);
    assert.equal(ft.hasPaths,false);
    assert.equal(tip.hidden,true);
    assert.equal(ft.inspect({x,y}),false);
});

test('Klickziel ist die einzelne FT-Zeile oder ein eindeutiger Punkt, auch bei aktivem Filter', () => {
    const {ft, labels} = map();
    ft.update('FT8',[station('DL1ABC','JN38'),station('K1ABC','FN31')]);
    ft.update('FT4',[station('F1ABC','JN38',[],'FT4')]);
    ft.draw(world,1,true,null,'DL1ABC');
    assert.equal(ft.hoveredCall,undefined);
    for (const call of ['F1ABC','DL1ABC']) {
        ft.inspect(labels.get(call));
        assert.equal(ft.hoveredCall,call);
    }
    const point = grid => {
        const [x,y] = xy(grid);
        ft.inspect({x,y});
        return ft.hoveredCall;
    };
    assert.equal(point('JN38'),undefined);
    assert.equal(point('FN31'),'K1ABC');
    ft.draw(world,1,false);
    assert.equal(point('FN31'),undefined);
});

test('Vollstaendiges Rufzeichen zeigt sofort nur die eigenen Kontakte und bleibt nach dem Verlassen einer anderen Zeile aktiv', () => {
    const m = map();
    const {ft, tip, paths, labels} = m;
    ft.update('FT8',[
        station('DL1ABC','JN38',['W1ABC','JA1ABC']),
        station('DL1ABC/P','JN38',['G1ABC']),
        station('W1ABC','FN31',['DL1ABC']), station('G1ABC','IO91',['DL1ABC/P'])
    ]);
    ft.update('FT4',[station('JA1ABC','PM95',['DL1ABC'],'FT4')]);
    ft.draw(world,1,true,null,'DL1ABC');
    assert.equal(ft.hasPaths,true);
    assert.equal(tip.hidden,true);
    assert.deepEqual(paths.map(p => p[0].at(-1)),[xy('FN31'),xy('PM95')]);
    const before = m.clears;
    assert.equal(ft.inspect({x:1,y:1}),false);
    assert.equal(m.clears,before);
    ft.inspect(labels.get('DL1ABC/P'));
    assert.deepEqual(paths.map(p => p[0].at(-1)),[xy('IO91')]);
    assert.equal(tip.hidden,false);
    ft.inspect(null);
    assert.equal(tip.hidden,true);
    assert.deepEqual(paths.map(p => p[0].at(-1)),[xy('FN31'),xy('PM95')]);
    ft.draw(world,1,true,null,'DL1ABC/P');
    assert.deepEqual(paths.map(p => p[0].at(-1)),[xy('IO91')]);
    for (const filter of ['DL1','DL1ABC/P FT8','CQ','',undefined]) {
        ft.draw(world,1,true,null,filter);
        assert.equal(ft.hasPaths,false);
        assert.equal(paths.length,0);
    }
});

test('FT-Filter zeichnet spaeter bekannte Standorte nach, auch beim Zoomen und Umschalten', () => {
    const {ft, paths, tip} = map();
    const source = station('F1ABC','JN38',['W1ABC'],'FT4');
    const target = station('W1ABC','FN31',['F1ABC']);
    ft.update('FT4',[source]);
    ft.draw(world,1,true,null,source.sender);
    assert.equal(ft.hasPaths,false);
    ft.update('FT8',[target]);
    ft.draw(world,1,true,null,source.sender);
    assert.equal(paths.length,1);
    ft.draw(world,1,false,null,source.sender);
    assert.equal(ft.hasPaths,false);
    const zoom = mapView(1080,540,locatorCenter(target.grid),8);
    ft.draw(zoom,2,true,null,source.sender);
    assert.deepEqual(paths[0][0].at(-1),xy(target.grid,zoom));
    assert.equal(tip.hidden,true);
    ft.update('FT4',[]);
    ft.draw(world,1,true,null,source.sender);
    assert.equal(paths.length,0);
});

test('FT-Pfade brechen am Kartenrand um und reichen beim Zoomen zu Zielen ausserhalb des Ausschnitts', () => {
    const {ft, labels, paths} = map();
    const a = station('ZL1ABC','RF73',['KH6ABC']);
    const b = station('KH6ABC','BL11',['ZL1ABC']);
    ft.update('FT8',[a]);
    ft.draw(world,1,true);
    const cursor = labels.get(a.sender);
    ft.inspect(cursor);
    assert.equal(paths.length,0);
    ft.update('FT8',[a,b]);
    ft.draw(world,1,true,cursor);
    assert.equal(paths.length,1);
    assert.equal(paths[0].length,2);
    for (const line of paths[0]) {
        for (let i=1; i<line.length; i++) assert.ok(Math.abs(line[i][0]-line[i-1][0]) < 5);
    }
    const zoom = mapView(1080,540,locatorCenter(a.grid),12);
    ft.draw(zoom,1,true);
    assert.equal(labels.has(b.sender),false);
    ft.inspect(labels.get(a.sender));
    assert.deepEqual(paths[0][0][0],xy(a.grid,zoom));
    assert.deepEqual(paths[0][0].at(-1),xy(b.grid,zoom));
});
