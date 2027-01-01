import test from 'node:test';
import assert from 'node:assert/strict';
import { contourField, stationField, contourSource, fof2Source, fof2Levels, mufSource, mufBandState, mufObservations, fetchMuf, cachedMuf, mufFeed } from '../src/muf.js';
import { mufReading, mufStatus, mufTime } from '../src/muf-text.js';
import { mapView, trafficOverview, zoomAt, stationGrid, drawRoute, solarPosition, drawDayNight, mufRenderer } from '../src/muf-map.js';
import { locatorCenter, greatCircleRoute, distanceKm } from '../src/locator.js';
import { initBandMuf, wheelZoomFactor, drawMufPaths } from '../src/muf-ui.js';
import { wireBandPicker } from '../src/band-picker.js';
import { matchingBands } from '../src/bands.js';
import { aircraftMarkers } from '../src/adsb/map.js';
import { stationHelp } from '../src/station-view.js';
import { stationPositions } from '../src/muf-stations.js';

const now = Date.parse('2026-12-20T13:30:00Z');
const line = (level, coordinates) => ({
    type:'Feature', properties:{'level-value':level}, geometry:{type:'LineString',coordinates}
});
const contours = { type:'FeatureCollection', features:[
    line(14,[[180,65],[0,65],[-180,65]]),
    line(18,[[180,55],[0,55],[-180,55]]),
    line(21,[[-10,-10],[10,-10],[10,10],[-10,10],[-10,-10]]),
    line(21,[[175,8],[175,-8],[180,-8]]),
    line(21,[[-180,-8],[-175,-8],[-175,8],[-180,8]]),
    line(21,[[180,8],[175,8]]),
    line(18,[[-180,-60],[0,-60],[180,-60]])
]};
const field = contourField(contours, now);
const station = (lat, lon, mufd, minutes, cs=95) => ({
    time:new Date(now - minutes * 60000).toISOString().slice(0,19), mufd, cs, fof2:6.5,
    station:{latitude:String(lat),longitude:String(lon),code:'ABC'}
});
const rows = [station(50,9,22,10),station(38,262,14,20,-1),station(-20,110,8,35)];
const plan = matchingBands('all','','1','DE');
const band = id => plan.find(b => b.id === id);

test('MUF-Konturen trennen geschlossene Flaechen, offene Linien und die Datumsgrenze', () => {
    assert.equal(mufReading(field.sample(60,0)), '14–18 MHz');
    assert.equal(mufReading(field.sample(48,7)), '18–21 MHz');
    assert.equal(mufReading(field.sample(0,0)), '21–24,8 MHz');
    assert.equal(field.sample(-70,0).low,14);
    for (const lon of [178,-178,180,-180,540]) assert.equal(field.sample(0,lon).low,21);
    assert.equal(field.sample(0,165).high,21);
    assert.equal(field.sample(0,10).low,18);
    assert.equal(contourField({features:[]},now),null);
    const polar = contourField({type:'FeatureCollection',features:[line(28,[[-180,85],[180,85]])]},now);
    assert.equal(mufReading(polar.sample(89,0)),'≥ 28 MHz');
    assert.equal(mufReading(polar.sample(82,0)),'24,8–28 MHz');
});

test('Farben vergleichen die Bandgrenzen, UKW und fehlende Werte bleiben neutral', () => {
    const value = field.sample(48,7);
    assert.equal(mufBandState(band('ham-20'),value),'below');
    assert.equal(mufBandState(band('ham-17'),value),'partial');
    assert.equal(mufBandState(band('ham-15'),value),'above');
    assert.equal(mufBandState(band('cb'),value),'above');
    assert.equal(mufBandState(band('fm'),value),'neutral');
    assert.equal(mufBandState(band('ham-15'),null),'unknown');
    assert.equal(mufBandState(null,value),'neutral');
});

test('Ionosonden liefern UTC, Laengen bis 360 Grad und den letzten zusammenhaengenden Messstand', () => {
    const points = mufObservations([...rows,station(50,9,17,11),station(61,1,18,61),station(62,2,16,-10),
        station(1,1,17,1,0),station(91,1,14,2),station(1,12,null,1),null],now);
    assert.deepEqual(points.map(p => p.lon),[9,-98,110]);
    const measured = stationField(rows,now);
    assert.equal(mufReading(measured.sample(50,9)),'22 MHz · foF2 6,5 MHz');
    assert.deepEqual(measured.sample(20,-180),measured.sample(20,180));
    assert.equal(measured.time,now-600000);
    const old = stationField([...rows,station(61,1,18,720),station(2,2,12,-70)],now+80*60000);
    assert.equal(old.time,measured.time);
    assert.deepEqual(old.points,measured.points);
    assert.equal(stationField([rows[0],rows[1],station(5,2,11,190)],now+3600000),null);
    const grid = stationGrid(measured);
    assert.ok(grid.lines.length>10);
    assert.ok(grid.lines.every(l=>l.path.length===2 && l.path.flat().every(Number.isFinite)));
    assert.equal(grid.values[40][189].mhz,22);
});

test('Nur globale HTTPS-Daten ohne Locator, bei gesperrter oder alter Karte Ersatz aus frischen Sonden', async () => {
    const response = (data,stamp=now) => ({ok:true,headers:{get:()=> new Date(stamp).toUTCString()},json:async()=>data});
    const result = await fetchMuf(async (url,options) => {
        assert.equal(url,contourSource);
        assert.equal(options.credentials,'omit');
        assert.equal(options.referrerPolicy,'no-referrer');
        return response(contours);
    },()=>now);
    assert.equal(result.time,now);
    assert.equal(result.lines.length,contours.features.length);
    for (const bad of [null,response(contours,now-3700000),response([])]) {
        const urls = [];
        const fallback = await fetchMuf(async url=>{
            urls.push(url);
            if (url === mufSource) return response(rows);
            if (!bad) throw new TypeError('CORS');
            return bad;
        },()=>now);
        assert.deepEqual(urls,[contourSource,mufSource]);
        assert.equal(fallback.points.length,3);
    }
});

test('Alte Konturen bleiben bei fehlenden oder aelteren Sonden verfuegbar, neuere Sonden gewinnen', async () => {
    const response = (data,stamp) => ({ok:true,headers:{get:()=> new Date(stamp).toUTCString()},json:async()=>data});
    const stamp = now-120*60000;
    for (const backup of [null, [], rows.map(row=>({...row,time:new Date(now-240*60000).toISOString()}))]) {
        const result = await fetchMuf(async url=>{
            if (url === contourSource) return response(contours,stamp);
            if (!backup) throw Error('offline');
            return response(backup,now);
        },()=>now);
        assert.equal(result.time,stamp);
        assert.equal(result.lines.length,contours.features.length);
    }
    const recent = await fetchMuf(async url=>url === contourSource ? response(contours,stamp)
        : response(rows,now),()=>now+70*60000);
    assert.equal(recent.time,now-10*60000);
    assert.equal(recent.points.length,3);
    const invalid = await fetchMuf(async url=>url === contourSource ? response(contours,now+121000)
        : response([],now),()=>now);
    assert.equal(invalid,null);
});

test('foF2 nutzt eigene Konturen und bei Ausfall nur die kritischen Frequenzen der Ionosonden', async () => {
    const field = await fetchMuf(async url=>{
        assert.equal(url,fof2Source);
        return {ok:true,headers:{get:()=>new Date(now).toUTCString()},json:async()=>({
            type:'FeatureCollection', features:[line(4,[[180,65],[-180,65]]),line(6,[[180,55],[-180,55]])]
        })};
    },()=>now,'fof2');
    assert.deepEqual(field.levels,[4,6]);
    assert.equal(mufReading(field.sample(60,0)), '4–6 MHz');
    const sounding = rows.map((r,i)=>({...r,mufd:null,fof2:4.5+i}));
    const backup = await fetchMuf(async url=>{
        if (url === fof2Source) throw Error('CORS');
        assert.equal(url,mufSource);
        return {ok:true,headers:{get:()=>null},json:async()=>sounding};
    },()=>now,'fof2');
    assert.equal(backup.levels,fof2Levels);
    assert.equal(mufReading(backup.sample(50,9)),'4,5 MHz');
    assert.equal(mufStatus({field:backup}),'');
    assert.equal(stationField(sounding,now),null);
    assert.equal(stationField(rows.map(r=>({...r,fof2:null})),now,'fof2'),null);
    assert.ok(stationGrid(backup).lines.every(line=>fof2Levels.includes(line.level)));
});

test('Grosskreis folgt dem kurzen Weg und der Anfangspeilung auch an Polen und Kartennaht', () => {
    const start = {lat:48,lon:8}, end = {lat:40.7,lon:-74};
    const path = greatCircleRoute(start,end);
    assert.ok(path.bearing > 290 && path.bearing < 300);
    assert.ok(path.km > 6000 && path.km < 6500);
    assert.ok(Math.max(...path.points.map(p=>p.lat)) > 51);
    for (const p of path.points) {
        assert.ok(Math.abs(distanceKm(start,p.lat,p.lon) + distanceKm(p,end.lat,end.lon) - path.km) < 1e-5);
    }
    assert.equal(greatCircleRoute(start,start).bearing,null);
    assert.equal(greatCircleRoute(start,{lat:-48,lon:-172}).bearing,null);
    for (const lon of [0,70]) {
        const view = mapView(960,480,{lat:0,lon});
        const track = greatCircleRoute({lat:0,lon:lon ? lon-181 : 179},{lat:0,lon:lon-179});
        assert.equal(track.bearing,90);
        assert.ok(Math.abs(track.km - 222.39) < .1);
        let x, moves = 0;
        drawRoute({save(){},restore(){},beginPath(){},stroke(){},moveTo(next){moves++;x=next;},
            lineTo(next){assert.ok(Math.abs(next-x)<3);x=next;}},view,track.points);
        assert.equal(moves,2);
    }
    const polar = greatCircleRoute({lat:70,lon:0},{lat:70,lon:180});
    assert.ok(polar.points.every(p=>Number.isFinite(p.lon) && Math.abs(p.lat)<=90));
    assert.ok(Math.max(...polar.points.map(p=>p.lat))>89);
});

test('Short Path und Long Path ergaenzen sich zum gesamten Grosskreis', () => {
    const home = locatorCenter('JN37TV');
    for (const target of [{lat:36.17222,lon:139.825}, {lat:40.7,lon:-74}, {lat:66,lon:home.lon}]) {
        const short = greatCircleRoute(home,target);
        const long = greatCircleRoute(home,target,{longPath:true});
        assert.equal(long.bearing,(short.bearing+180)%360);
        assert.ok(Math.abs(short.km + long.km - 2*Math.PI*6371.0088) < 1e-8);
        assert.deepEqual(long.points[0],home);
        assert.deepEqual(long.points.at(-1),target);
        let travelled = 0;
        for (let i=1; i<long.points.length; i++) {
            const point = long.points[i];
            const step = distanceKm(long.points[i-1],point.lat,point.lon);
            assert.ok(step > 0 && step <= 65.001);
            travelled += step;
        }
        assert.ok(Math.abs(travelled-long.km) < 1e-6);
    }
    const viaPole = greatCircleRoute(home,{lat:66,lon:home.lon},{longPath:true});
    assert.ok(Math.min(...viaPole.points.map(p=>p.lat)) < -89);
    assert.ok(Math.max(...viaPole.points.map(p=>p.lat)) > 89);
});

test('MUF zeigt nur SP und LP, strichelt nur den langen Weg und trennt ihn am Kartenrand', () => {
    const view = mapView(960,480,{lat:0,lon:0});
    const home = {lat:0,lon:0}, cursor = {x:720,y:240};
    let dash = [], x, moves, clears = 0;
    const strokes = [], stack = [];
    const ctx = {
        clearRect() { clears++; },
        save() { stack.push(dash); }, restore() { dash = stack.pop(); },
        setLineDash(value) { dash = value; }, beginPath() { moves = 0; },
        moveTo(next) { moves++; x=next; },
        lineTo(next) { assert.ok(Math.abs(next-x)<3); x=next; },
        stroke() { strokes.push({dashed:dash.length>0,moves}); }
    };
    assert.equal(drawMufPaths(ctx,view,home,cursor),'SP: 090° · 10.008 km\nLP: 270° · 30.023 km');
    // Kontur und Linie muessen dasselbe Strichmuster haben.
    assert.deepEqual(strokes,[{dashed:true,moves:2},{dashed:true,moves:2},{dashed:false,moves:1},{dashed:false,moves:1}]);
    assert.deepEqual(dash,[]);
    // Waehrend FT-Kontaktlinien sichtbar sind, bleiben die Peilwerte erhalten.
    assert.equal(drawMufPaths(ctx,view,home,cursor,false,false),'SP: 090° · 10.008 km\nLP: 270° · 30.023 km');
    assert.equal(drawMufPaths(ctx,view,home,null),'');
    assert.equal(drawMufPaths(ctx,view,null,cursor),'');
    assert.equal(drawMufPaths(ctx,view,home,{x:-1,y:240}),'');
    assert.equal(drawMufPaths(ctx,view,home,{x:480,y:240}),'SP: — · 0 km\nLP: — · 40.030 km');
    assert.equal(drawMufPaths(ctx,view,home,{x:0,y:240}),'SP: — · 20.015 km\nLP: — · 20.015 km');
    assert.equal(clears,7);
    assert.equal(strokes.length,4);
});

test('Abrufe nur bei Bedarf, kein Doppelabruf und letzte Karte bleibt bei Fehlern erhalten', async () => {
    let count = 0, current, time = now;
    const source = mufFeed(data => { current = data; },async () => {
        if (++count === 1) return field;
        throw Error('offline');
    },()=>time);
    try {
        assert.equal(count,0);
        await Promise.all([source.setActive(true),source.refresh(true)]);
        assert.equal(count,1);
        assert.equal(current.field,field);
        assert.equal(current.canRefresh,false);
        await source.refresh(true);
        assert.equal(count,1);
        time += 15 * 60000;
        await source.refresh(true);
        assert.equal(count,2);
        assert.equal(current.canRefresh,true);
        assert.equal(current.field,field);
        assert.match(mufStatus(current),/fehlgeschlagen/);
        source.setActive(false);
        time += 3600001;
        await source.setActive(true);
        assert.equal(current.field,field);
        assert.equal(current.stale,true);
        assert.equal(current.canRefresh,true);
        assert.match(mufStatus(current),/fehlgeschlagen/);
    } finally { source.setActive(false); }
});

test('Uhrzeit erst nach mehr als einer Stunde rot, auch ohne Abruf, bei neuen Daten wieder normal', async t => {
    t.mock.timers.enable({ apis:['setTimeout','Date'], now: now + 59 * 60000 });
    let calls = 0, current;
    const source = mufFeed(data => { current = data; }, async () => {
        if (++calls === 1) return field;
        return contourField(contours,calls === 2 ? now-60000 : Date.now());
    });
    try {
        await source.setActive(true);
        assert.equal(current.stale,false);
        t.mock.timers.tick(60000);
        assert.equal(current.stale,false);
        t.mock.timers.tick(1);
        assert.equal(current.stale,true);
        assert.equal(current.canRefresh,true);
        assert.equal(calls,1);
        await source.refresh(true);
        assert.equal(current.field,field,'Aeltere Antwort ersetzt keine neuere Karte');
        assert.equal(current.stale,true);
        assert.equal(mufStatus(current),'');
        t.mock.timers.tick(120000);
        await Promise.resolve();
        assert.equal(calls,3);
        assert.equal(current.stale,false);
        assert.equal(current.field.time,Date.now());
        assert.equal(current.canRefresh,false);
    } finally { source.setActive(false); }
});

test('MUF und foF2 verwenden nach einem Neustart getrennte letzte Staende mit Originalzeit', async () => {
    const entries = new Map();
    const storage = () => ({ getItem:key=>entries.get(key), setItem:(key,value)=>entries.set(key,value) });
    const stamps = {muf:now-7200000,fof2:now-8400000};
    const request = async url=>{
        if (url === mufSource) throw Error('offline');
        const stamp = url === contourSource ? stamps.muf : stamps.fof2;
        return {ok:true,headers:{get:()=>new Date(stamp).toUTCString()},json:async()=>contours};
    };
    const offline = async ()=>{ throw Error('offline'); };
    for (const fetcher of [request,offline]) {
        for (const mode of ['muf','fof2']) {
            let current;
            const source = mufFeed(data=>{ current = data; },cachedMuf(mode,()=>now,fetcher,storage),()=>now);
            try {
                await source.setActive(true);
                assert.equal(current.field.time,stamps[mode]);
                assert.equal(current.stale,true);
                assert.equal(current.failed,fetcher === offline);
            } finally { source.setActive(false); }
        }
        assert.equal(entries.size,2);
    }
    const blocked = cachedMuf('muf',()=>now,request,()=>{ throw Error('Speicher gesperrt'); });
    assert.equal((await blocked(()=>{})).time,stamps.muf);
});

test('MUF-Abruf nach 15 Minuten, bei Fehler nach zwei Minuten und nur bei sichtbarer Anzeige', async () => {
    let calls = 0, time = now;
    const source = mufFeed(() => {}, async () => ++calls === 2 ? null : field, () => time);
    try {
        await source.setActive(true);
        for (const [minutes, expected] of [[14,1],[15,2],[16,2],[17,3]]) {
            time = now + minutes * 60000;
            await source.refresh();
            assert.equal(calls,expected);
        }
        source.setActive(false);
        time += 16 * 60000;
        await source.refresh();
        assert.equal(calls,3);
        await source.setActive(true);
        assert.equal(calls,4);
    } finally { source.setActive(false); }
});

test('Manuelle Aktualisierung folgt dem Kartenzeitstempel, ohne vorzeitig Daten zu laden', async t => {
    t.mock.timers.enable({ apis:['setTimeout','Date'], now: now + 10 * 60000 });
    let calls = 0, current;
    const source = mufFeed(data => { current = data; }, async () =>
        ++calls === 1 ? field : contourField(contours, Date.now()));
    try {
        await source.setActive(true);
        assert.equal(mufTime(current.field),'13:30 UTC');
        t.mock.timers.tick(5 * 60000 - 1);
        assert.equal(current.canRefresh,false);
        t.mock.timers.tick(1);
        assert.equal(current.canRefresh,true);
        assert.equal(calls,1);
        await source.refresh(true);
        assert.equal(calls,2);
        assert.equal(mufTime(current.field),'13:45 UTC');
        assert.equal(current.canRefresh,false);
        assert.equal(mufTime(contourField(contours,now,true)),'Abruf 13:30 UTC');
        assert.equal(mufTime(null),'');
    } finally { source.setActive(false); }
});

test('MUF-Zoom dosiert kleine Trackpadbewegungen und begrenzt grosse Mausradschritte', () => {
    for (const [deltaMode,deltaY] of [[0,100],[0,500],[1,3],[2,1]]) {
        assert.equal(wheelZoomFactor({deltaMode,deltaY}),1/1.1);
        assert.equal(wheelZoomFactor({deltaMode,deltaY:-deltaY}),1.1);
    }
    const fine = wheelZoomFactor({deltaMode:0,deltaY:-1});
    assert.ok(fine > 1 && fine < 1.001);
    assert.ok(Math.abs(fine ** 100 - 1.1) < 1e-12);
    assert.equal(wheelZoomFactor({deltaMode:0,deltaY:0}),1);
});

test('Locator als Mittelmeridian, Zoom am Mauszeiger und Verschieben ueber 180 Grad', () => {
    const home = locatorCenter('JN37SV');
    const view = mapView(1060,500,home);
    assert.equal(view.project(home.lat,home.lon)[0],530);
    const anchor = view.location(714,196), zoomed = zoomAt(view,714,196,2);
    const [x,y] = zoomed.project(anchor.lat,anchor.lon);
    assert.ok(Math.abs(x-714)<1e-6 && Math.abs(y-196)<1e-6);
    assert.equal(mapView(800,400,{lat:88,lon:181},2).lat,45);
    assert.equal(mapView(800,400,{lat:0,lon:181},2).lon,-179);
    assert.equal(zoomAt(view,200,120,100).zoom,100);
    assert.equal(zoomAt(view,200,120,.5).zoom,1);
});

test('Sonnenstand folgt UTC, Jahreszeit und Zeitgleichung', () => {
    const summer = solarPosition(Date.UTC(2026,5,21,12));
    const winter = solarPosition(Date.UTC(2026,11,21,12));
    const midnight = solarPosition(Date.UTC(2026,5,21));
    assert.ok(Math.abs(summer.lat - 23.44) < .02 && Math.abs(summer.lon - .46) < .04);
    assert.ok(Math.abs(winter.lat + 23.44) < .02 && Math.abs(winter.lon + .48) < .04);
    assert.ok(Math.abs(midnight.lon + 179.57) < .04);
    assert.ok(Math.abs(solarPosition(Date.UTC(2026,2,20,14,46)).lat) < .01);
});

test('Tag-Nacht-Linie bleibt beim Zoomen und am Kartenrand auf dem Sonnenhorizont', () => {
    const rad = Math.PI / 180;
    for (const zoom of [1, 3, 6]) for (const lat of [-23.44, 0, 23.44]) {
        const view = mapView(720,360,{ lat:46, lon:179 },zoom);
        const sun = { lat, lon:-103 };
        const points = [], fills = [];
        const ctx = {
            beginPath() {}, moveTo(x,y) { points.push([x,y]); }, lineTo(x,y) { points.push([x,y]); },
            stroke() { assert.equal(points.length,view.width+1); },
            closePath() {}, rect() {}, fill(rule) { fills.push(rule); }
        };
        drawDayNight(ctx,view,sun);
        const edge = lat < 0 ? 0 : view.height;
        assert.deepEqual(points.splice(-2),[[view.width,edge],[0,edge]]);
        assert.deepEqual(fills,[undefined,'evenodd']);
        for (const [x,y] of points) {
            const p = view.location(x,y);
            const altitude = Math.sin(p.lat*rad)*Math.sin(lat*rad)
                + Math.cos(p.lat*rad)*Math.cos(lat*rad)*Math.cos((p.lon-sun.lon)*rad);
            assert.ok(Math.abs(altitude) < 1e-10);
        }
        if (zoom === 1) assert.ok(Math.abs(points[0][1] - points.at(-1)[1]) < 1e-8);
    }
});

test('Tag/Nacht blendet beide Flaechen und die Grenze gemeinsam ein und aus', () => {
    const base = { scale() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {} };
    const draw = mufRenderer(() => ({ getContext() { base.canvas = this; return base; } }));
    const view = mapView(360,180,{ lat:0, lon:0 });
    const layers = [];
    const ctx = {
        ...base, save() {}, restore() {}, rect() {},
        clearRect(x,y,w,h) {
            assert.deepEqual([x,y,w,h],[0,0,view.width,view.height]);
            layers.length = 0;
        },
        drawImage() { layers.push('Karte'); }, stroke() { layers.push('Linie'); }, fill() { layers.push('Flaeche'); }
    };
    for (const time of [null, now, null]) {
        draw(ctx,view,null,null,.45,time);
        assert.deepEqual(layers,time == null ? ['Karte'] : ['Karte','Linie','Flaeche','Flaeche']);
    }
});

function mapTestDocument() {
    const doc = new EventTarget();
    class Element extends EventTarget {
        ownerDocument = doc; style = {}; dataset = {}; children = []; nodes = {}; value = '';
        setAttribute(k,v) { this[k] = v; }
        append(...items) { this.children.push(...items); }
        replaceChildren() { this.children = []; }
        get childElementCount() { return this.children.length; }
        querySelector(key) { return this.nodes[key] ??= new Element(); }
        focus() { doc.activeElement = this; }
        select() {}
        scrollIntoView() {}
        click() { this.dispatchEvent(new Event('click')); }
        showModal() { this.open = true; }
        close() { this.open = false; this.dispatchEvent(new Event('close')); }
        getBoundingClientRect() { return {top:50,left:0,bottom:84,height:100,width:330}; }
    }
    doc.createElement = () => new Element();
    doc.body = new Element();
    return { doc, Element };
}

test('Weltkarte ohne Ionosphaere laesst keine MUF-Meldungen stehen und behaelt die Auswahl ausserhalb von See- und Flugfunk', async ()=>{
    const {doc,Element}=mapTestDocument();
    doc.defaultView=Object.assign(new EventTarget(),{
        focus(){}, requestAnimationFrame:()=>1,
        IntersectionObserver:class {observe(){}}, ResizeObserver:class {observe(){}}
    });
    const dot=new Element(),locator=new Element();
    locator.value='JN37SV';
    let requests=0, finish;
    const map=initBandMuf({dot,locator,clock:()=>now,
        load:()=>{ requests++; return new Promise(resolve=>{finish=resolve;}); },
        loadFoF2:async()=>stationField(rows,now,'fof2')});
    const dialog=doc.body.children[0], $=key=>dialog.querySelector(key);
    const layer=$('.muf-layer'), opacity=$('input[type=range]');
    const choose=value=>{layer.value=value; layer.dispatchEvent(new Event('change'));};
    function checkOff() {
        assert.equal(layer.value,'off');
        assert.ok(opacity.disabled && $('.muf-refresh').hidden && $('.muf-refresh').disabled);
        assert.ok($('.muf-time').hidden && $('.muf-model').hidden && $('.muf-status').hidden);
        assert.equal($('.muf-status').textContent,'');
    }
    try {
        assert.match(dialog.innerHTML,/<option value="off">Aus<\/option>/);
        map.setBand(null,'marine');
        map.open();
        checkOff();
        $('.muf-refresh').click();
        assert.equal(requests,0);
        map.setBand(band('ham-20'));
        assert.equal(layer.value,'muf');
        assert.equal(requests,1);
        choose('off');
        finish({...field,model:true});
        await Promise.resolve();
        checkOff();
        dialog.close();
        map.open();
        checkOff();
        choose('fof2');
        await Promise.resolve();
        assert.ok(!opacity.disabled && !$('.muf-refresh').hidden && !$('.muf-time').hidden);
        for (const id of ['marine-navtex','marine-vhf','air-vhf','air-hfdl']) {
            map.setBand(band(id));
            checkOff();
            map.setBand(band('ham-20'));
            assert.equal(layer.value,'fof2');
        }
        map.openShips();
        checkOff();
        map.openAircraft();
        checkOff();
        map.updateAircraft([],true);
        map.updateAircraft([],false);
        checkOff();
        dialog.close();
        assert.equal(layer.value,'fof2');
        map.openAircraft();
        checkOff();
        choose('muf');
        map.openAircraft({id:'TST001',lat:48,lon:7});
        assert.equal(layer.value,'muf');
        assert.ok(!$('.muf-model').hidden);
        map.openShips();
        checkOff();
        choose('muf');
        map.openAircraft();
        checkOff();
        dialog.close();
        assert.equal(layer.value,'fof2');
        map.openAprs();
        assert.equal(layer.value,'fof2');
        choose('off');
        map.updateShips([],true);
        map.updateShips([],false);
        checkOff();
    } finally { dialog.close(); }
});

for (const id of ['air-hfdl','adsb','marine-ais']) {
    test(band(id).mode+'-Globus startet bei jedem Klick ohne MUF und stellt die Auswahl erst beim Schliessen wieder her',()=>{
        const {doc,Element}=mapTestDocument();
        doc.hidden=true;
        doc.defaultView=Object.assign(new EventTarget(),{
            focus(){}, requestAnimationFrame:()=>1,
            IntersectionObserver:class {observe(){}}, ResizeObserver:class {observe(){}}
        });
        const adsbButton=new Element(), aisButton=new Element();
        const map=initBandMuf({dot:new Element(),locator:new Element(),adsbButton,aisButton});
        const dialog=doc.body.children[0], layer=dialog.querySelector('.muf-layer');
        const choose=value=>{layer.value=value; layer.dispatchEvent(new Event('change'));};
        const vessel=id==='marine-ais';
        const show=vessel ? map.openShips : map.openAircraft;
        const receive=vessel ? map.updateShips : map.updateAircraft;
        const other=vessel ? map.updateAircraft : map.updateShips;
        for (const prior of ['muf','fof2','off']) {
            map.open();
            choose(prior);
            dialog.close();
            map.setBand(band(id));
            receive([],true);
            show();
            assert.equal(layer.value,'off');
            choose('fof2');
            const row={id:'TST001',lat:48,lon:7};
            receive([row],true);
            show(row);
            assert.equal(layer.value,'fof2','Zeilenauswahl ist kein erneuter Klick auf den Globus');
            show();
            assert.equal(layer.value,'off');
            choose(prior==='muf' ? 'fof2' : 'muf');
            dialog.close();
            assert.equal(doc.activeElement,vessel ? aisButton : adsbButton);
            assert.equal(layer.value,prior,'Auch bei laufendem Empfang wiederherstellen');
            map.open();
            assert.equal(layer.value,prior);
            dialog.close();
            show();
            assert.equal(layer.value,'off');
            other([],true);
            receive([],false);
            other([],false);
            map.setBand(band('ham-20'));
            assert.equal(layer.value,'off','Kein vorzeitiges Wiederherstellen bei Band- oder Ebenenwechsel');
            choose(prior==='fof2' ? 'muf' : 'fof2');
            dialog.close();
            assert.equal(layer.value,prior);
        }
    });
}

function mapCanvasFixture(options={}) {
    const {doc,Element}=mapTestDocument();
    let frame;
    doc.hidden=true; // Nur die lokale Karte zeichnen, keine MUF-Abfragen.
    doc.defaultView=Object.assign(new EventTarget(),{
        focus(){}, requestAnimationFrame:fn=>{ frame=fn; return 1; },
        IntersectionObserver:class {observe(){}}, ResizeObserver:class {observe(){}}
    });
    Element.prototype.toggleAttribute=()=>{};
    Element.prototype.getContext=function() {
        return this.ctx ??= new Proxy({canvas:this,measureText:()=>({width:8})},
            {get:(target,key)=>target[key] ?? (()=>{})});
    };
    const dot=new Element(),locator=new Element();
    locator.value='JN37SV';
    const stationButton=new Element();
    const map=initBandMuf({dot,locator,stationButton,...options});
    const dialog=doc.body.children[0], $=key=>dialog.querySelector(key);
    const canvas=$('canvas');
    canvas.clientWidth=960;
    canvas.clientHeight=480;
    return {map,dialog,canvas,stationButton,$,frame:()=>frame()};
}

test('Fluguebersicht zeigt die kuerzeste Laengenspanne und laesst Platz am Rand',()=>{
    const aircraftOverview=rows=>trafficOverview(rows,64);
    assert.equal(aircraftOverview([]),null);
    assert.equal(aircraftOverview([{lat:null,lon:7},{lat:22},{lat:NaN,lon:0},{lat:92,lon:23}]),null);
    assert.deepEqual(aircraftOverview([{lat:0,lon:0}]),{lat:0,lon:0,zoom:64});
    for (const coords of [
        [[47,7],[49,8],[48,7]], [[49,170],[52,-170],[52,178]],
        [[-70,170],[73,-130],[-40,95],[15,-70],[0,20]], [[82,22],[88,23]]
    ]) {
        const rows=coords.map(([lat,lon],id)=>({lat,lon,id}));
        const center=aircraftOverview([...rows,{lat:12,lon:null}]);
        const view=mapView(1000,500,center,center.zoom);
        const points=aircraftMarkers(rows,view);
        assert.equal(points.length,rows.length);
        // Die Kartenmitte darf nahe am Pol nicht ueber die Erdgrenze hinaus.
        assert.ok(points.every(p=>p.x>=99 && p.x<=901 && p.y>=45 && p.y<=455));
        if (coords[0][1]===170 && coords.length===3) {
            assert.equal(Math.abs(center.lon),180);
            assert.equal(center.zoom,14.4);
        }
    }
});

for (const [service,layer,update,show,zoom] of [
    ['Flugfunk','.muf-adsb','updateAircraft','openAircraft',64],
    ['AIS','.muf-ships','updateShips','openShips',1024],
    ['APRS','.muf-aprs','updateAprs','openAprs',256]
]) {
    test(service+' passt beim Oeffnen alle Positionen ein, Zeilenklick zentriert einzeln, ohne Position ganze Erde',()=>{
        const {map,dialog,canvas,$,frame}=mapCanvasFixture();
        const traffic=$(layer).getContext('2d'), points=[];
        traffic.clearRect=()=>{points.length=0;};
        traffic.translate=(x,y)=>points.push([Math.round(x),Math.round(y)]);
        const rows=[{id:'A',lat:50,lon:170},{id:'B',lat:50,lon:-170},{id:'C'}];
        if (service==='Flugfunk') map.setBand(band('air-hfdl'));
        map[update](rows,true);
        map[show]();
        frame();
        assert.deepEqual(points,[[864,240],[96,240]]);
        if (service==='APRS') assert.equal($('.muf-layer').value,'muf');
        map[show](rows[0]);
        frame();
        assert.deepEqual(points,[[480,240]]);
        map[update](rows,true);
        assert.deepEqual(points,[[480,240]]);
        dialog.close();
        map.open();
        frame();
        assert.deepEqual(points,[[864,240],[96,240]]);
        if (service==='AIS') assert.ok($('#muf-water').checked);
        map[update]([rows[0]],true);
        map[show]();
        frame();
        assert.deepEqual(points,[[480,240]]);
        map[update]([rows[0],{id:'D',lat:50,lon:170+90/zoom}],true);
        assert.deepEqual(points,[[720,240],[480,240]],'Empfang laesst Einzelzoom bestehen');
        const widths=[];
        canvas.getContext('2d').drawImage=(_image,_x,_y,width)=>widths.push(width);
        map[update]([{id:'C'}],true);
        map[show]();
        frame();
        assert.ok($(layer).hidden);
        assert.ok(widths.includes(canvas.clientWidth));
        dialog.close();
    });
}

test('Gewässer schaltet Flüsse und Seen, getrennt für Schiffsfunk und andere Bereiche',()=>{
    const {map,dialog,canvas,$,frame}=mapCanvasFixture();
    const ctx=canvas.getContext('2d'), labels=[];
    ctx.fillText=name=>labels.push(name);
    ctx.clearRect=()=>{labels.length=0;};
    // Testlinie am Kartenzentrum von 0 bis 0,25 Grad Ost.
    const shape=[0,0,2500,0,'river',1,'Testfluss',['??g{C?']];
    canvas.ownerDocument.defaultView.OpenSDRWaterways={shapes:[shape],ports:[]};
    map.openAircraft({id:'TST001',lat:0,lon:0});
    frame();
    assert.ok(!labels.includes('Testfluss'));
    map.setBand(band('marine-vhf'));
    frame();
    assert.ok(labels.includes('Testfluss'));
    map.setBand(band('air-hfdl'));
    frame();
    assert.ok(!labels.includes('Testfluss'));
    map.updateShips([],true);
    frame();
    assert.ok(labels.includes('Testfluss'));
    const ais=$('#muf-ais');
    ais.checked=false;
    ais.dispatchEvent(new Event('change'));
    frame();
    assert.ok(!labels.includes('Testfluss'));
    shape[4]='lake';
    shape[6]='Testsee';
    const water=$('#muf-water');
    assert.equal(water.checked,false);
    water.checked=true;
    water.dispatchEvent(new Event('change'));
    frame();
    assert.ok(labels.includes('Testsee'));
    map.setBand(band('marine-vhf'));
    water.checked=false;
    water.dispatchEvent(new Event('change'));
    map.updateShips([],true);
    map.setBand(band('marine-ais'));
    frame();
    assert.ok(!labels.includes('Testsee'));
    map.updateShips([],false);
    map.setBand(band('ham-20'));
    frame();
    assert.ok(labels.includes('Testsee'));
    map.setBand(band('marine-vhf'));
    frame();
    assert.equal(water.checked,false);
    assert.ok(!labels.includes('Testsee'));
    dialog.close();
});

test('Städte und Regionen sind unabhaengig schaltbar und laden ihre Daten nur einmal bei Bedarf',()=>{
    const {map,dialog,canvas,$,frame}=mapCanvasFixture();
    const doc=canvas.ownerDocument,ctx=canvas.getContext('2d'),scripts=[],texts=[];
    doc.head={append:script=>scripts.push(script)};
    ctx.fillText=name=>texts.push(name);
    ctx.clearRect=()=>{texts.length=0;};
    function change(key,checked) {
        const input=$('#muf-'+key);
        input.checked=checked;
        input.dispatchEvent(new Event('change'));
        frame();
    }
    map.openAircraft({id:'XX',lat:48,lon:7});
    frame();
    assert.equal(scripts.length,0);
    assert.equal($('.muf-cities-label').textContent,'Städte');
    change('cities',true);
    change('cities',true);
    assert.equal(scripts.length,1);
    assert.match(scripts[0].src,/assets\/cities\.js\?v=/);
    doc.defaultView.OpenSDRCities=[[7,48,'Stadt',1,200000]];
    scripts[0].remove=()=>{};
    scripts[0].onload();
    frame();
    assert.ok(texts.includes('Stadt'));
    change('regions',true);
    assert.equal(scripts.length,2);
    assert.match(scripts[1].src,/assets\/regions\.js\?v=/);
    doc.defaultView.OpenSDRRegions={lines:[],provinces:[],districts:[],labels:[[7,47,'Region',0],[8,48,'Bezirk',1]]};
    scripts[1].remove=()=>{};
    scripts[1].onload();
    frame();
    assert.ok(['Stadt','Region','Bezirk'].every(name=>texts.includes(name)));
    change('cities',false);
    assert.ok(texts.includes('Region') && !texts.includes('Stadt'));
    change('regions',false);
    assert.ok(!texts.includes('Region') && !texts.includes('Bezirk'));
    dialog.close();
});

test('Pfad schaltet SP und LP gemeinsam und kehrt nach ADS-B zur vorherigen Wahl zurueck',()=>{
    const {map,dialog,canvas,$,frame}=mapCanvasFixture();
    const position=$('.muf-position'), path=$('#muf-path'), air=$('#muf-adsb');
    const route=$('.muf-route').getContext('2d');
    let strokes=0;
    route.clearRect=()=>{strokes=0;};
    route.stroke=()=>{strokes++;};
    function change(input,enabled) {
        input.checked=enabled;
        input.dispatchEvent(new Event('change'));
    }
    assert.equal(dialog.innerHTML.match(/<input id="([^"]+)" class="settings-switch"/)[1],'muf-path');
    assert.equal($('.muf-path-label').textContent,'Pfad');
    path.checked=/id="muf-path"[^>]*checked/.test(dialog.innerHTML);
    air.checked=/id="muf-adsb"[^>]*checked/.test(dialog.innerHTML);
    assert.equal(path.checked,true);
    assert.equal(air.checked,false);
    map.open();
    frame();
    canvas.dispatchEvent(Object.assign(new Event('pointermove'),{pointerId:1,offsetX:680,offsetY:240}));
    assert.match(position.textContent,/^SP: .*\nLP: /);
    assert.equal(strokes,4);
    change(path,false);
    assert.equal(position.textContent,'');
    assert.equal(strokes,0);
    change($('#muf-locators'),true);
    frame();
    assert.match(position.textContent,/^[A-Za-z0-9]+$/);
    change(path,true);
    assert.match(position.textContent,/\nSP: .*\nLP: /);
    assert.equal(strokes,4);
    change(air,true);
    assert.equal($('.muf-layer').value,'off');
    assert.ok(!path.disabled);
    assert.equal(path.checked,false);
    assert.equal(strokes,0);
    assert.match(position.textContent,/^[A-Za-z0-9]+$/);
    change(path,true);
    assert.ok(air.checked);
    assert.match(position.textContent,/\nSP: .*\nLP: /);
    assert.equal(strokes,4);
    change(path,false);
    assert.ok(air.checked);
    assert.match(position.textContent,/^[A-Za-z0-9]+$/);
    assert.equal(strokes,0);
    change(air,false);
    assert.equal($('.muf-layer').value,'muf');
    assert.equal(path.checked,true);
    assert.ok(!path.disabled);
    assert.equal(strokes,4);
    const aprs=$('#muf-aprs');
    const station={id:'TEST1-9',source:'TEST1-9',dest:'APRS',lat:47,lon:7,track:90,at:0,quality:80};
    map.updateAprs([station],true);
    assert.ok(aprs.checked);
    assert.equal(path.checked,false);
    map.openAprs(station);
    frame();
    assert.equal($('.muf-aprs').hidden,false);
    change(aprs,false);
    map.updateAprs([station],true);
    assert.equal(aprs.checked,false);
    assert.ok($('.muf-aprs').hidden);
    assert.ok(path.checked);
    map.updateAprs([],false);
    const ships=$('#muf-ais');
    map.updateShips([],true);
    assert.equal(ships.checked,true);
    assert.equal($('.muf-layer').value,'off');
    assert.equal(path.checked,false);
    change(air,true);
    change(ships,false);
    assert.equal($('.muf-layer').value,'off');
    assert.equal(path.checked,false,'ADS-B bleibt aktiv');
    map.updateShips([],true);
    assert.equal(ships.checked,false,'Neue Schiffsdaten erhalten die manuelle Wahl');
    change(air,false);
    assert.equal(path.checked,true);
    map.openShips();
    assert.equal(ships.checked,true);
    assert.equal(path.checked,false);
    map.updateShips([],false);
    assert.equal(path.checked,true);
    for (const prior of [true,false]) {
        change(path,prior);
        map.updateAircraft([],true);
        assert.equal(air.checked,true);
        assert.equal(path.checked,false);
        change(air,false);
        map.updateAircraft([],true);
        assert.equal(air.checked,false,'Laufende Aktualisierung laesst manuelle Wahl bestehen');
        assert.equal(path.checked,prior);
        map.openAircraft();
        assert.equal(path.checked,false);
        assert.ok(!path.disabled);
        change(path,true);
        map.updateAircraft([],true);
        assert.equal(path.checked,true);
        map.openAircraft();
        assert.equal(path.checked,true,'Flugzeugwechsel erhaelt den manuell eingeblendeten Pfad');
        map.updateAircraft([],false);
        assert.equal(path.checked,prior);
        assert.equal(air.checked,false);
        map.updateAircraft([],true);
        assert.equal(path.checked,false);
        change(path,!prior);
        dialog.close();
        assert.equal(path.checked,prior);
        assert.ok(!path.disabled);
        map.open();
        map.updateAircraft([],true);
        assert.equal(path.checked,prior);
        assert.equal(air.checked,false);
        map.updateAircraft([],false);
    }
    dialog.close();
});

test('Punkte in Feld und Bandmenue oeffnen nur die Karte, auch per Tastatur und nach Locatorwechsel', async t => {
    t.mock.timers.enable({ apis:['setInterval'] });
    let observe, chosen, frame, draws = 0;
    const { doc, Element } = mapTestDocument();
    doc.defaultView = Object.assign(new EventTarget(), {
        innerWidth:920, innerHeight:720, requestAnimationFrame:fn=>{ frame = fn; return ++draws; },
        IntersectionObserver:class {constructor(fn){observe=fn;} observe(){}}, ResizeObserver:class {observe(){}}
    });
    const button = new Element(), dot = new Element(), locator = new Element(), popup = new Element();
    locator.value = 'JN37SV';
    button.value = 'ham-20';
    let requests = 0, time = now, map = field;
    const ftButton = new Element(), ftSearch = new Element();
    const muf = initBandMuf({dot,locator,ftButton,ftSearch,load:async()=>map,clock:()=>time,
        selectFtCall:call=>{ftSearch.value=call; return call || undefined;},
        loadFoF2:async()=>{ requests++; return stationField(rows,now,'fof2'); } });
    const dialog = doc.body.children[0];
    const daylight = dialog.querySelector('#muf-daylight');
    daylight.checked = /id="muf-daylight"[^>]*checked/.test(dialog.innerHTML);
    const open = wireBandPicker(button, popup, ()=>[band('ham-20'),band('ham-15'),band('fm')], b => {chosen=b;},muf);
    const list = popup.querySelector('#band-options');
    const key = (el,key) => {
        const event = Object.assign(new Event('keydown'),{key});
        Object.defineProperty(event,'target',{value:el});
        popup.dispatchEvent(event);
    };
    try {
        muf.setBand(band('fm'));
        assert.equal(dot.disabled,true);
        dot.click();
        assert.ok(!dialog.open);
        muf.setBand(band('ham-20'));
        assert.equal(dot.disabled,false);
        open();
        observe([{isIntersecting:true}]);
        await Promise.resolve();
        const [mark,item] = list.children[1].children;
        const [inactive,fm] = list.children[2].children;
        assert.equal(inactive.disabled,true);
        inactive.click();
        assert.ok(!dialog.open);
        key(mark,'ArrowDown');
        assert.equal(doc.activeElement,fm);
        assert.equal(dot.dataset.muf,'below');
        assert.equal(mark.dataset.muf,'above');
        assert.equal(dot.dataset.help,undefined);
        assert.equal(mark.dataset.help,undefined);
        assert.equal(item.dataset.help,undefined);
        assert.match(list.children[1].dataset.help,/15 m Amateurfunk/);
        assert.doesNotMatch(list.children[1].dataset.help,/MUF/);
        assert.doesNotMatch(dialog.innerHTML,/muf-(plus|minus|reset|footer|forecast|hours|now)|kc2g/);
        assert.match(dialog.innerHTML,/type="range".*value="45"/);
        assert.match(dialog.innerHTML,/id="muf-daylight"[^>]*role="switch"/);
        assert.equal(dialog.querySelector('.muf-opacity-label').textContent,'Deckkraft');
        assert.equal(dialog.querySelector('.muf-daylight-label').textContent,'Tag/Nacht');
        assert.equal(daylight.checked,true);
        const ft = dialog.querySelector('#muf-ft');
        assert.match(ft.dataset.help,/Rufzeichens.*Kontakte.*Locator/);
        assert.match(dialog.innerHTML,/id="muf-ft" class="settings-switch" type="checkbox" role="switch">/);
        assert.doesNotMatch(dialog.innerHTML,/id="muf-ft[48]"/);
        assert.match(dialog.innerHTML,/class="muf-toolbar">[^]*id="muf-ft"[^]*<output class="muf-position"><\/output>\s*<\/div>/);
        const dx = dialog.querySelector('#muf-dx');
        assert.match(dialog.innerHTML,/id="muf-dx" class="settings-switch" type="checkbox" role="switch">/);
        dx.checked = false;
        assert.equal(muf.wantsDx(),false);
        const locators = dialog.querySelector('#muf-locators');
        const toggle = dialog.innerHTML.match(/<input id="muf-locators"[^>]+>/)[0];
        assert.match(toggle,/class="settings-switch" type="checkbox" role="switch"/);
        assert.doesNotMatch(toggle,/checked/);
        assert.equal(dialog.querySelector('.muf-locators-label').textContent,'Locator');
        key(item,'ArrowLeft');
        assert.equal(doc.activeElement,mark);
        key(mark,'ArrowUp');
        assert.equal(doc.activeElement,list.children[0].children[0]);
        mark.click();
        assert.equal(dialog.open,true);
        assert.doesNotMatch(dialog.innerHTML,/muf-info|muf-legend|MUF\(1000\)/);
        assert.match(dialog.innerHTML,/MUF\(3000\)<\/option>\s*<option value="fof2">foF2/);
        assert.equal(dialog.querySelector('#muf-title').textContent,'Weltkarte');
        assert.doesNotMatch(dialog.innerHTML,/muf-dx-credit|spottedham|≈/i);
        assert.match(dialog.innerHTML,/<div class="muf-toolbar">\s*<select class="muf-layer"/);
        assert.match(dialog.innerHTML,/class="muf-time"><\/time>\s*<button [^>]*class="muf-refresh"/);
        assert.equal(dialog.querySelector('.muf-time').textContent,'13:30 UTC');
        assert.equal(dialog.querySelector('.muf-refresh').disabled,true);
        assert.equal(dialog.querySelector('.muf-status').hidden,true);
        const layer = dialog.querySelector('.muf-layer');
        assert.equal(requests,0);
        for (const value of ['fof2','muf','fof2','muf']) {
            layer.value = value;
            layer.dispatchEvent(new Event('change'));
            await Promise.resolve();
            assert.equal(dialog.querySelector('.muf-status').hidden,true);
            assert.equal(dialog.querySelector('.muf-time').textContent,value === 'fof2' ? '13:20 UTC' : '13:30 UTC');
            assert.equal(dot.dataset.muf,'below');
        }
        assert.equal(requests,1);
        layer.value='off';
        layer.dispatchEvent(new Event('change'));
        assert.equal(dot.dataset.muf,'below');
        assert.equal(dialog.querySelector('.muf-time').hidden,true);
        layer.value='muf';
        layer.dispatchEvent(new Event('change'));
        frame();
        dx.checked = true;
        dx.dispatchEvent(new Event('change'));
        assert.equal(muf.wantsDx(),true);
        const beforeDx = draws;
        muf.updateDx([],false,now);
        assert.equal(draws,beforeDx);
        dx.checked = false;
        dx.dispatchEvent(new Event('change'));
        assert.equal(muf.wantsDx(),false);
        for (const enabled of [true,false]) {
            ft.checked = enabled;
            ft.dispatchEvent(new Event('change'));
            assert.equal(dialog.querySelector('.muf-ft').hidden,!enabled);
        }
        const beforeGrid = draws;
        locators.checked = true;
        locators.dispatchEvent(new Event('change'));
        assert.equal(draws,beforeGrid+1);
        assert.equal(daylight.checked,true);
        assert.equal(requests,1);
        frame();
        const initial = draws;
        daylight.checked = false;
        daylight.dispatchEvent(new Event('change'));
        assert.equal(draws,initial+1);
        frame();
        t.mock.timers.tick(60000);
        assert.equal(draws,initial+1);
        dialog.querySelector('input[type=range]').dispatchEvent(new Event('input'));
        assert.equal(draws,initial+2);
        frame();
        dialog.close();
        muf.open();
        assert.equal(daylight.checked,false);
        assert.equal(locators.checked,true);
        frame();
        t.mock.timers.tick(60000);
        assert.equal(draws,initial+3);
        daylight.checked = true;
        daylight.dispatchEvent(new Event('change'));
        assert.equal(draws,initial+4);
        frame();
        const before = draws;
        t.mock.timers.tick(60000);
        assert.equal(draws,before+1);
        assert.equal(requests,1);
        frame();
        doc.hidden = true;
        doc.dispatchEvent(new Event('visibilitychange'));
        t.mock.timers.tick(60000);
        assert.equal(draws,before+1);
        doc.hidden = false;
        doc.dispatchEvent(new Event('visibilitychange'));
        assert.equal(draws,before+2);
        frame();
        assert.equal(popup.hidden,true);
        assert.equal(chosen,undefined);
        assert.equal(button.value,'ham-20');
        const timestamp = dialog.querySelector('.muf-time');
        assert.equal(timestamp.dataset.stale,'false');
        time += 3600001;
        dialog.querySelector('.muf-refresh').click();
        await Promise.resolve();
        assert.equal(timestamp.hidden,false);
        assert.equal(timestamp.textContent,'13:30 UTC');
        assert.equal(timestamp.dataset.stale,'true');
        assert.equal(dot.dataset.muf,'unknown');
        map = contourField(contours,time);
        dialog.querySelector('.muf-refresh').click();
        await Promise.resolve();
        assert.equal(timestamp.dataset.stale,'false');
        assert.equal(timestamp.textContent,'14:30 UTC');
        assert.equal(dot.dataset.muf,'below');
        frame();
        const beforeClose = draws;
        dialog.close();
        t.mock.timers.tick(60000);
        assert.equal(draws,beforeClose);
        assert.equal(doc.activeElement,dot);
        locator.value = '';
        locator.dispatchEvent(new Event('input'));
        assert.equal(dot.dataset.muf,'unknown');
        assert.equal(dot.dataset.help,undefined);
        const settings = new Element();
        muf.open(settings);
        assert.ok(dialog.open);
        dialog.close();
        assert.equal(doc.activeElement,settings);
        dot.click();
        assert.ok(dialog.open);
        dialog.close();
        assert.equal(doc.activeElement,dot);
        assert.equal(ft.checked,false);
        assert.equal(ftButton['aria-label'],'Weltkarte · FT4 / FT8');
        ftSearch.value = '  dl1abc  ';
        for (const enabled of [false,true]) {
            ft.checked = enabled;
            ftButton.click();
            assert.ok(dialog.open);
            assert.equal(ft.checked,true);
            assert.equal(ftSearch.value,'  dl1abc  ');
            assert.equal(locators.checked,true);
            assert.equal(dx.checked,false);
            dialog.close();
            assert.equal(doc.activeElement,ftButton);
        }
        ftButton.click();
        const size = dialog.querySelector('.muf-size');
        assert.match(dialog.innerHTML,/class="muf-size"[^]*?<\/button>\s*<button type="submit" class="muf-close"/);
        assert.equal(size['aria-label'],'Maximieren');
        size.click();
        assert.equal(dialog.dataset.maximized,'true');
        assert.equal(size['aria-label'],'Wiederherstellen');
        assert.equal(ft.checked,true);
        assert.equal(ftSearch.value,'  dl1abc  ');
        size.click();
        assert.equal(dialog.dataset.maximized,'false');
        assert.equal(size['aria-label'],'Maximieren');
        const escape = (repeat = false) => dialog.dispatchEvent(Object.assign(
            new Event('keydown',{cancelable:true}),{key:'Escape',repeat}));
        assert.equal(escape(),false);
        assert.equal(ftSearch.value,'');
        assert.equal(dialog.open,true);
        assert.equal(escape(true),false);
        assert.equal(escape(),true);
        dialog.close();
        open();
        list.children[0].children[1].click();
        assert.equal(chosen.id,'ham-20');
    } finally { observe([{isIntersecting:false}]); dialog.close(); }
});

test('Senderstandorte bevorzugen echte Koordinaten aller Quellen und unterscheiden ITU, ISO und Locator',()=>{
    const site = {lat:47.9,lon:7.6};
    const merged = {station:'Test',country:'USA',sources:[{country:'DE'}, {sites:[site,site,{lat:48,lon:8}]}]};
    const rows = [merged,{station:'Radio',country:'D'},{country:'DE'},{country:'USA'},{country:'US,DE'},
        {country:'G',sites:[{lat:NaN,lon:11}]},{country:'GB'},{country:'XUU'}, {target:'DE'},
        {grid:'JN37SV'},{band:'dx',operator:'Germany',dxGrid:'JN37SV'}];
    const points = stationPositions(rows);
    assert.equal(points.length,6);
    assert.deepEqual(points[0],{...site,country:false,rows:[merged]});
    assert.deepEqual(points[1].rows,[merged]);
    const [de,us,gb,locator]=points.slice(2);
    assert.ok(de.country && us.country && gb.country && !locator.country);
    assert.deepEqual(de.rows,[rows[1],rows[2],rows[4]]);
    assert.ok(de.lat>47 && de.lat<55 && de.lon>6 && de.lon<15);
    assert.deepEqual(us.rows,[rows[3],rows[4]]);
    assert.deepEqual(gb.rows,[rows[5],rows[6]]);
    assert.deepEqual(locator,{...locatorCenter('JN37SV'),country:false,rows:rows.slice(-2)});
    assert.equal(rows[1].sites,undefined);
});

test('Listenglobus verwendet nur Sender und Tag/Nacht, Esc und W stellen die allgemeine Karte wieder her',()=>{
    const ftSearch={value:'DL1ABC'};
    const {map,dialog,stationButton,$,frame}=mapCanvasFixture({ftSearch});
    const key=key=>dialog.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key}));
    const layer=$('.muf-layer'), opacity=$('input[type=range]');
    const switches=['path','daylight','locators','water','cities','regions','stations','dx','wspr','ft','ais','aprs','adsb'];
    const set=ids=>switches.forEach(id=>$('#muf-'+id).checked=ids.includes(id));
    const active=()=>switches.filter(id=>$('#muf-'+id).checked);
    const previous=['path','locators','cities','dx','ft'];
    set(previous);
    layer.value='fof2';
    opacity.value='71';
    map.updateStations([{country:'G',station:'BBC',khz:639}]);
    for (const k of ['Escape','w']) {
        stationButton.click();
        frame();
        assert.equal(layer.value,'off');
        assert.equal(map.wantsStations(),true);
        assert.deepEqual(active(),['daylight','stations']);
        assert.equal($('.muf-stations').hidden,false);
        set(['regions','water']);
        opacity.value='35';
        layer.value='muf';
        layer.dispatchEvent(new Event('change'));
        key(k);
        assert.equal(dialog.open,k==='w');
        assert.equal(ftSearch.value,'DL1ABC');
        if (k==='Escape') map.open(undefined,true);
        frame();
        assert.deepEqual(active(),previous);
        assert.equal(layer.value,'fof2');
        assert.equal(opacity.value,'71');
        assert.equal($('.muf-stations').hidden,true);
        dialog.close();
    }
});

test('Senderliste passt Filtertreffer an der Datumsgrenze ein und uebernimmt Namen und Erklaerungen',()=>{
    const {map,dialog,canvas,stationButton,$,frame}=mapCanvasFixture({hfdlActivity:{label:()=> 'Aktiv gemeldet'}});
    const ctx=$('.muf-stations').getContext('2d'), points=[], names=[];
    ctx.clearRect=()=>{points.length=names.length=0;};
    ctx.arc=(x,y)=>points.push([Math.round(x),Math.round(y)]);
    ctx.fillText=name=>names.push(name);
    const rows=[{station:'A (10 kW)',displayName:'A',khz:12000,sites:[{lat:50,lon:170}],country:'US'},
        {station:'B',khz:13400,sites:[{lat:50,lon:-170}],country:'JP',hfdl:1,mode:'HFDL'}];
    const tip=$('.station-info');
    canvas.setPointerCapture=()=>{};
    const pointer=(type,x,shiftKey=false)=>canvas.dispatchEvent(Object.assign(new Event(type),{
        pointerId:1,button:0,offsetX:x,offsetY:240,clientX:x,clientY:240,shiftKey
    }));
    map.updateStations(rows);
    stationButton.click();
    frame();
    assert.deepEqual(points,[[96,240],[864,240]]);
    assert.deepEqual(names,['A (10 kW)','B']);
    pointer('pointermove',96);
    assert.equal(tip.textContent,stationHelp(rows[0],locatorCenter('JN37SV')));
    pointer('pointermove',864);
    assert.equal(tip.textContent,stationHelp(rows[1],locatorCenter('JN37SV'))+'\nAktiv gemeldet');
    map.updateStations([rows[1],{...rows[1],station:'C'}]);
    frame();
    assert.deepEqual(points,[[480,240]]);
    assert.deepEqual(names,['B']);
    assert.ok(tip.hidden);
    pointer('pointerdown',480);
    assert.equal(tip.dataset.count,'1 / 2');
    pointer('pointerup',480,true);
    frame();
    assert.deepEqual(names,['C']);
    assert.equal(tip.dataset.count,'2 / 2');
    map.updateStations([]);
    frame();
    assert.ok(tip.hidden && $('.muf-stations').hidden);
    assert.equal($('.muf-status').hidden,false);
    map.updateStations([rows[0]]);
    frame();
    assert.equal($('.muf-status').hidden,true);
    assert.deepEqual(names,['A (10 kW)']);
    $('#muf-stations').checked=false;
    $('#muf-stations').dispatchEvent(new Event('change'));
    frame();
    assert.equal(map.wantsStations(),false);
    assert.ok($('.muf-stations').hidden);
    dialog.close();
});

test('Weltkarte stimmt per Punkt oder Name ab, Umschalt wechselt am Standort und Ziehen stimmt nie ab',()=>{
    const picked=[];
    const {map,dialog,canvas,stationButton,$,frame}=mapCanvasFixture({
        selectStation(row) { picked.push(row); return !row.locked; }
    });
    const rows=['AM','HFDL'].map((mode,i)=>({station:mode,khz:6000+i*10,mode,sites:[{lat:48,lon:7}]}));
    const pointer=(type,x=480,shiftKey=false)=>canvas.dispatchEvent(Object.assign(new Event(type),{
        pointerId:1,button:0,offsetX:x,offsetY:240,clientX:x,clientY:240,shiftKey
    }));
    canvas.setPointerCapture=()=>{};
    map.updateStations(rows);
    stationButton.click();
    frame();
    pointer('pointerdown'); pointer('pointercancel');
    pointer('pointerdown'); pointer('pointermove',500); pointer('pointermove'); pointer('pointerup');
    frame();
    assert.ok(dialog.open);
    assert.deepEqual(picked,[]);
    pointer('pointerdown'); pointer('pointerup',480,true);
    frame();
    assert.ok(dialog.open);
    assert.equal($('.station-info').dataset.count,'2 / 2');
    pointer('pointerdown',497); pointer('pointerup',497);
    assert.deepEqual(picked,[rows[1]]);
    assert.ok(!dialog.open);
    assert.ok(!$('#muf-stations').checked);
    map.updateStations([rows[0]]);
    $('#muf-stations').checked=true;
    map.open();
    frame();
    pointer('pointerdown'); pointer('pointerup');
    assert.deepEqual(picked,[rows[1],rows[0]]);
    assert.ok(!dialog.open);
    const blocked={...rows[0],locked:true};
    map.updateStations([blocked]);
    stationButton.click(); frame();
    pointer('pointerdown'); pointer('pointerup');
    assert.equal(picked.at(-1),blocked);
    assert.ok(dialog.open);
    dialog.close();
});

test('Lange Sendernamen am Kartenrand weichen bei belegter Seite nach innen aus',()=>{
    const {map,stationButton,dialog,$,frame}=mapCanvasFixture();
    const ctx=$('.muf-stations').getContext('2d'), labels=[];
    ctx.measureText=()=>({width:210});
    ctx.fillText=(label,x,y)=>labels.push({label,x,y});
    map.updateStations([0,8,10].map((lon,i)=>({station:'NAVTEX '+i,sites:[{lat:48,lon}]})));
    stationButton.click();
    frame();
    assert.equal(labels.length,3);
    assert.ok(labels.every(({x,y})=>x>=0 && x+210<=960 && y>=9 && y<=471));
    assert.ok(labels[2].y!==labels[1].y);
    dialog.close();
});
