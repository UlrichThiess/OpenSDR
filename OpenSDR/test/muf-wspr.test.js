import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mapView } from '../src/muf-map.js';
import { wsprPaths, wsprFeed, wsprSegments, fetchWspr, mapWspr } from '../src/muf-wspr.js';

const now = Date.parse('2026-12-22T11:00:00Z');
const sample = [now/1000-60,'TX1','JN37sv','RX2','FN31pr','14097123',-17];
const flush = () => new Promise(resolve=>setImmediate(resolve));

test('WSPR unabhaengig von DX, bei Start aus, ohne Standort im Abruf', async t=>{
    const ui = readFileSync(new URL('../src/muf-ui.js',import.meta.url),'utf8');
    assert.match(ui, /id="muf-wspr" class="settings-switch" type="checkbox" role="switch">/);
    let query;
    t.mock.method(globalThis,'fetch',async(url,options)=>{
        query = new URL(url).searchParams.get('query');
        assert.equal(options.credentials,'omit');
        return {ok:true,json:async()=>({data:[sample]})};
    });
    assert.equal((await fetchWspr())[0],sample);
    assert.match(query,/15 MINUTE.*band IN.*LIMIT 120/);
    assert.doesNotMatch(query,/JN37|FN31/);
});

test('Nur frische WSPR-Wege mit zwei gueltigen Locatorfeldern, ohne Duplikate',()=>{
    const paths = wsprPaths([sample,sample,null,[0,...sample.slice(1)],
        [now/1000,'AB','AA00','CD','XX99',1,-10],[...sample.slice(0,5),0,1]],now);
    assert.equal(paths.length,1);
    assert.ok(paths[0].km>5000 && paths[0].km<7500);
    assert.equal(paths[0].frequency,14097123);
    const segments = wsprSegments(mapView(720,360,{lat:0,lon:0}),[{lat:30,lon:179},{lat:30,lon:-179}]);
    assert.equal(segments.length,2);
    assert.ok(segments.every(([x,,a])=>Math.abs(x-a)<6));
});

test('WSPR laden, zwischenspeichern, nach 5 Minuten erneuern und beim Schliessen abbrechen', async t=>{
    t.mock.timers.enable({apis:['setTimeout','Date'],now});
    const states = [], requests = [];
    const active = wsprFeed((rows,error,loading)=>states.push([rows.length,error,loading]),signal=>{
        requests.push(signal);
        if (requests.length===1) return Promise.resolve([sample]);
        return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new Error('aborted'))));
    });
    assert.equal(requests.length,0);
    active(true); active(true); await flush();
    assert.deepEqual(states.at(-1),[1,false,false]);
    active(false);active(true); await flush();
    assert.equal(requests.length,1);
    t.mock.timers.tick(300000);
    assert.equal(requests.length,2);
    active(false);
    assert.equal(requests[1].aborted,true);
    await flush();
    t.mock.timers.tick(1800000);
    assert.equal(requests.length,2);
});

test('Linie und Empfangspunkt, Bedienhilfe am Funkweg und Abschalten', async ()=>{
    let strokes = 0, dots = 0;
    const ctx = {setTransform(){},beginPath(){},moveTo(){},lineTo(){},stroke(){strokes++;},arc(){dots++;},fill(){}};
    const canvas = {getContext:()=>ctx}, status = {}, tip={style:{}};
    const layer = mapWspr(canvas,status,tip,()=>now,async()=>[sample]);
    const view = mapView(840,420,{lat:0,lon:0});
    layer.setActive(true);
    try {
        layer.draw(view,1);
        await flush();
        assert.equal(strokes,1);
        assert.equal(dots,1);
        const point = wsprPaths([sample],now)[0].points[0];
        const [x,y] = view.project(point.lat,point.lon);
        layer.inspect({x,y});
        assert.match(tip.textContent,/TX1.*→ RX2.*\n.*-17 dB/);
        assert.ok(status.hidden);
    } finally { layer.setActive(false); }
    assert.ok(canvas.hidden && tip.hidden);
});
