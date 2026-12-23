import test from 'node:test';
import assert from 'node:assert/strict';
import { cachedMuf, contourSource, mufFeed, mufLevels } from '../src/muf.js';
import { ipeStamp, readIpe, readMufPlot, modelField } from '../src/muf-ipe.js';
import { currentFrame, noaaCurrent } from '../src/muf-noaa.js';

const hour = 3600000, now = Date.parse('2026-12-23T10:20:00Z'), run = Date.parse('2026-12-23T09:00:00Z');
const values = Array(90*91).fill(2100);

function row(time) {
    return { time_tag:new Date(time).toISOString(),
        url:'/images/animations/wam-ipe/wrs_ionosphere/WRS_IPE05_GLOBAL_TEC-MUF-TEC-MUF_'+ipeStamp(run)+'_'+ipeStamp(time)+'.png' };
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
    attrs({model:'ipe',run_type:'wrs',cadence:'05',init_date:'20261223_090000',fcst_date:'20261223_102000'});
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
    const bytes = ipeFile(), frame = {run,time:now};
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

test('Nur aktuelle NOAA-Istwerte mit gueltiger URL und passendem Zeitstempel akzeptieren',()=>{
    const single = row(now);
    const invalid = [null, {url:1}, {...single,url:'https://example.com/'+single.url},
        {...single,time_tag:new Date(now-hour).toISOString()},row(now+600000),row(now-hour-600000)];
    assert.equal(currentFrame(invalid,now),null);
    assert.deepEqual(currentFrame([single,...invalid,row(now-600000)],now),{run,time:now,url:single.url});
});

test('NOAA ruft nur das Echtzeitmodell ab, bei fehlenden Rohdaten die zugehoerige Karte',async()=>{
    const urls = [];
    const current = noaaCurrent({ clock:()=>now, local:true, decodePlot:async()=>values, request:async(url,options)=>{
        urls.push(url);
        assert.equal(options.credentials,'omit');
        assert.equal(options.referrerPolicy,'no-referrer');
        if (url.startsWith('/api/')) return {ok:false,status:404};
        if (url.endsWith('.png')) return {ok:true,blob:async()=>({})};
        return {ok:true,json:async()=>[row(now),row(now+600000)]};
    }});
    const model = await current();
    assert.equal(model.plot,true);
    assert.equal(model.time,now);
    assert.equal(await current(),model);
    assert.deepEqual(urls,[
        'https://services.swpc.noaa.gov/products/animations/wam-ipe/wrs_ionosphere.json',
        '/api/wam-ipe/wrs/2026122309/202612231020.nc',
        'https://services.swpc.noaa.gov'+row(now).url
    ]);
});

test('Ohne aktuelle Istwerte endet die Abfrage nach dem WRS-Verzeichnis',async()=>{
    const urls = [];
    const current = noaaCurrent({ clock:()=>now, request:async url=>{
        urls.push(url);
        return {ok:true,json:async()=>[row(now+600000)]};
    }});
    assert.equal(await current(),null);
    assert.deepEqual(urls,['https://services.swpc.noaa.gov/products/animations/wam-ipe/wrs_ionosphere.json']);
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
