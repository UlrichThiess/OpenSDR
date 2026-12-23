import test from 'node:test';
import assert from 'node:assert/strict';
import { cachedMuf, contourSource, mufFeed, mufLevels } from '../src/muf.js';
import { ipeStamp, readIpe, readMufPlot, modelField } from '../src/muf-ipe.js';
import { forecastHours, noaaFrames, noaaMaps } from '../src/muf-noaa.js';
import { initForecast } from '../src/muf-forecast.js';

const hour = 3600000, now = Date.parse('2026-12-23T10:20:00Z'), run = Date.parse('2026-12-23T06:00:00Z');
const current = 'wrs_ionosphere', early = 'wfs_ionosphere_old', latest = 'wfs_ionosphere_new';
const values = Array(90*91).fill(2100);
const flush = () => new Promise(resolve=>setImmediate(resolve));

function row(series, start, time) {
    const kind = series.slice(0,3).toUpperCase();
    return { time_tag:new Date(time).toISOString(),
        url:'/images/animations/wam-ipe/'+series+'/'+kind+'_IPE05_GLOBAL_TEC-MUF-TEC-MUF_'+ipeStamp(start)+'_'+ipeStamp(time)+'.png' };
}

// NetCDF-Testdaten mit geaenderter Variablenreihenfolge und bekanntem MUF-Wert.
function ipeFile() {
    const buffer = new ArrayBuffer(70000), data = new DataView(buffer);
    let at = 0;
    function write(n) { data.setUint32(at,n); at += 4; }
    function text(s) { write(s.length); new Uint8Array(buffer,at,s.length).set(new TextEncoder().encode(s)); at += (s.length+3)&~3; }
    function attrs(pairs) {
        write(12); write(Object.keys(pairs).length);
        for (const [k,v] of Object.entries(pairs)) { text(k); write(2); text(v); }
    }
    write(0x43444602); write(0); write(10); write(2);
    text('x'); write(90); text('y'); write(91);
    attrs({model:'ipe',run_type:'wfs',cadence:'05',init_date:'20261223_060000',fcst_date:'20261223_102000'});
    write(11); write(4);
    let offset = 2048;
    function variable(name, dims, units, length, value) {
        text(name); write(dims.length); dims.forEach(write); attrs({units});
        write(5); write(4*length); write(0); write(offset);
        for (let i=0;i<length;i++) { data.setFloat32(offset,value(i)); offset+=4; }
    }
    variable('lat',[1],'degrees_north',91,j=>2*j-90);
    variable('lon',[0],'degrees_east',90,i=>4*i);
    variable('HmF2',[1,0],'km',8190,()=>300);
    variable('NmF2',[1,0],'m-3',8190,()=>1e12);
    return buffer;
}

test('IPE05 nach Einheiten, Zeit, Umlauf und Achsen pruefen, MUF in MHz interpolieren',()=>{
    const bytes = ipeFile(), frame = {kind:'wfs',run,time:now};
    const grid = readIpe(bytes,frame);
    assert.equal(grid.length,8190);
    assert.equal(grid[0],Math.round(100*8.98*1490/476));
    grid[89] = 1000;
    const field = modelField({ ...frame,values:grid },mufLevels);
    assert.equal(field.sample(-90,-2).mhz,(grid[0]+1000)/200);
    assert.equal(field.sample(-90,358).mhz,field.sample(-90,-2).mhz);
    assert.equal(field.sample(90,180).index,8);
    assert.equal(field.sample(12,-180).mhz,field.sample(12,180).mhz);
    assert.throws(()=>readIpe(bytes,{...frame,time:now+hour}));
    assert.throws(()=>readIpe(bytes.slice(0,2000),frame));
    assert.throws(()=>readIpe(new ArrayBuffer(2048),frame));
    assert.throws(()=>readMufPlot(new Uint8Array(4),1,1));
    assert.equal(modelField({...frame,values:[0]},mufLevels),null);
});

test('Nur echte NOAA-Termine, keine falschen URLs oder Vorhersagen jenseits des Modelllaufs',()=>{
    const single = row(latest,run,now+hour);
    const entries = noaaFrames([single, {...single,url:'https://example.com/'+single.url},
        {...single,time_tag:new Date(now).toISOString()},row(latest,run,run+49*hour)],latest,now);
    assert.equal(entries.length,1);
    assert.equal(entries[0].time,now+hour);
    const available = new Map(Array.from({length:50},(_,i)=>[now+(i+1)*hour, {time:now+(i+1)*hour}]));
    assert.equal(forecastHours(available,now+60000).length,49);
    available.delete(now+38*hour);
    assert.equal(forecastHours(available,now).at(-1).time,now+37*hour);
});

test('Vorhersage kombiniert beide Laeufe, laedt nur die Auswahl und speichert sie getrennt vom Istwert',async()=>{
    const urls = [];
    const data = {
        [early]:[row(early,run-6*hour,now+hour),row(early,run-6*hour,now+2*hour)],
        [latest]:[row(latest,run,now+hour)],
        [current]:[row(current,run+3*hour,now-600000),row(current,run+3*hour,now+600000)]
    };
    const source = noaaMaps({ clock:()=>now, local:true, decodePlot:async()=>values, request:async(url,options)=>{
        urls.push(url);
        assert.equal(options.credentials,'omit');
        assert.equal(options.referrerPolicy,'no-referrer');
        if (url.startsWith('/api/')) return {ok:false,status:404};
        if (url.endsWith('.png')) return {ok:true,blob:async()=>({})};
        return {ok:true,json:async()=>data[url.split('/').pop().split('.')[0]]};
    }});
    const frames = forecastHours(await source.forecast(),now);
    assert.equal(frames[1].run,run);
    assert.equal(frames[2].run,run-6*hour);
    assert.equal(urls.length,2);
    const model = await source.load(frames[1]);
    assert.equal(model.plot,true);
    assert.equal(await source.load(frames[1]),model);
    assert.equal(urls[2],'/api/wam-ipe/wfs/2026122306/202612231120.nc');
    assert.equal(urls.length,4);
    assert.equal((await source.current()).time,now-600000);
    assert.ok(urls.includes('/api/wam-ipe/wrs/2026122309/202612231010.nc'));
});

test('KC2G vor NOAA vor Speicher, aktuelle Messungen loesen das Modell auch mit aelterem Zeitstempel ab',async()=>{
    let time = now, stamp = now-2*hour, modelCalls = 0, saved, state;
    const store = () => ({ getItem:()=>saved, setItem:(_,s)=>{saved=s;} });
    const data = {type:'FeatureCollection',features:[{properties:{'level-value':14},
        geometry:{type:'LineString',coordinates:[[-180,30],[180,30]]}}]};
    const request = async url=>{
        if (url!==contourSource || !stamp) throw Error('offline');
        return {ok:true,headers:{get:()=>new Date(stamp).toUTCString()},json:async()=>data};
    };
    const model = async()=>{ modelCalls++; return {model:true,time:now,run,values}; };
    const feed = backup=>mufFeed(change=>{state=change;},cachedMuf('muf',()=>time,request,store,backup),()=>time);
    const source = feed(model);
    try {
        await source.setActive(true);
        assert.equal(state.field.model,true);
        assert.equal(state.stale,false);
        assert.equal(modelCalls,1);
        stamp = now-600000;
        time += 120000;
        await source.refresh();
        assert.equal(state.field.time,stamp);
        assert.ok(!state.field.model);
        assert.equal(modelCalls,1);
    } finally {source.setActive(false);}
    const expected = stamp;
    stamp = null;
    time += 2*hour;
    const offline = feed(async()=>{throw Error('offline');});
    try {
        await offline.setActive(true);
        assert.equal(state.field.time,expected);
        assert.equal(state.stale,true);
    } finally {offline.setActive(false);}
});

test('Zeitregler verwirft ueberholte Antworten und Jetzt stellt den Live-Modus sofort wieder her',async t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const nodes = {}, calls = [];
    const find = id=>nodes[id] ??= Object.assign(new EventTarget(),{dataset:{},style:{},setAttribute(){}});
    const noaa = {forecast:async()=>new Map([1,2,3].map(h=>[now+h*hour,{time:now+h*hour}])),
        load:(frame,signal)=>new Promise(resolve=>calls.push({frame,signal,resolve}))};
    const timeline = initForecast(find,noaa,()=>now,()=>{});
    const slide = n=>{find('#muf-hours').value=String(n);find('#muf-hours').dispatchEvent(new Event('input'));};
    timeline.sync(true,true);
    await flush();
    assert.equal(find('#muf-hours').max,'3');
    slide(1); slide(2);
    t.mock.timers.tick(180);
    assert.equal(calls.length,1);
    assert.equal(calls[0].frame.time,now+2*hour);
    slide(3);
    assert.ok(calls[0].signal.aborted);
    t.mock.timers.tick(180);
    calls[1].resolve({time:now+3*hour,run,values});
    await flush();
    calls[0].resolve({time:now+2*hour,run,values});
    await flush();
    assert.equal(timeline.state.field.time,now+3*hour);
    find('.muf-now').dispatchEvent(new Event('click'));
    assert.equal(timeline.selected,0);
    assert.equal(timeline.time,undefined);
    timeline.sync(false,false);
    assert.equal(find('.muf-forecast').hidden,true);
});
