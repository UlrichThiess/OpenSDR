import test from 'node:test';
import assert from 'node:assert/strict';
import { createAircraftLookup } from '../src/adsb/metadata.js';
import { mapAircraft } from '../src/adsb/map.js';

const id='3C4B26';
const plane={mode_s:id,registration:'D-ABYF',manufacturer:'Boeing',type:'747 830',icao_type:'B748'};
const success=aircraft=>({ok:true,status:200,json:async()=>({response:{aircraft}})});

test('Nur eine gezielte Abfrage je ICAO-Adresse, ohne Standort, Kennung oder Cookies',async()=>{
    let now=0;
    const calls=[];
    const data=createAircraftLookup({now:()=>now,request:async(url,options)=>{
        calls.push([url,options]);
        return success({...plane,manufacturer:' Boeing\n',registered_owner:'ignored'});
    }});
    for (const invalid of ['~3C4B26','000000','FFFFFF','DLH123','3C4B2','3C4B26/']) assert.equal(await data.lookup(invalid),undefined);
    assert.equal(data.peek(id),undefined);
    assert.equal(calls.length,0);
    const first=data.lookup(id);
    assert.equal(data.lookup(id),first);
    assert.deepEqual(await first,{registration:'D-ABYF',manufacturer:'Boeing',type:'747 830',code:'B748'});
    assert.equal(await data.lookup(id),data.peek(id));
    assert.equal(calls.length,1);
    const [[url,options]]=calls;
    assert.equal(url,'https://api.adsbdb.com/v0/aircraft/3C4B26');
    assert.equal(options.credentials,'omit');
    assert.equal(options.referrerPolicy,'no-referrer');
    now+=24*3600000;
    assert.equal(data.peek(id),undefined);
    await data.lookup(id);
    assert.equal(calls.length,2);
});

test('Unbekannte oder verwechselte Adressen und Verbindungsfehler liefern keine Flugdaten',async()=>{
    let now=0, calls=0;
    const cache=createAircraftLookup({now:()=>now,request:async()=>{
        calls++;
        if (calls===1) return {status:404};
        if (calls===2) return success({...plane,mode_s:'123456'});
        if (calls===3) throw new Error('offline');
        return success(plane);
    }});
    for (const delay of [1800000,60000,60000]) {
        assert.equal(await cache.lookup(id),undefined);
        now+=delay-1;
        assert.equal(await cache.lookup(id),undefined);
        now++;
    }
    assert.equal((await cache.lookup(id)).registration,plane.registration);
    assert.equal(calls,4);
});

test('Bei einer Abfragebegrenzung gilt die Pause auch fuer andere Flugzeuge',async()=>{
    let now=0,calls=0;
    const cache=createAircraftLookup({now:()=>now,request:async()=>++calls===1 ?
        {status:429,headers:new Headers({'Retry-After':'120'})} : success(plane)});
    await cache.lookup('123456');
    now=119999;
    await cache.lookup(id);
    assert.equal(calls,1);
    now++;
    await cache.lookup(id);
    assert.equal(calls,2);
});

test('Zeitueberschreitung beendet eine haengende Einzelabfrage',async t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const cache=createAircraftLookup({request:(_,options)=>new Promise((resolve,reject)=>{
        options.signal.addEventListener('abort',()=>reject(options.signal.reason));
    })});
    const result=cache.lookup(id);
    t.mock.timers.tick(5000);
    assert.equal(await result,undefined);
});

test('Kartenueberflug startet keine Abfrage, Verweilen genau eine trotz Neuzeichnen',t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const calls=[],ctx=new Proxy({measureText:()=>({width:45})},{get:(target,key)=>target[key]||(()=>{})});
    const tip={style:{}}, map=mapAircraft({getContext:()=>ctx},tip,key=>calls.push(key));
    const view={project:()=>[150,75],width:300,height:150};
    const row={lat:48,lon:8,id};
    const draw=()=>map.draw(view,1,[row],true);
    const point={x:150,y:75};
    draw();
    map.inspect(point);
    t.mock.timers.tick(200);
    map.inspect(null);
    t.mock.timers.tick(500);
    assert.deepEqual(calls,[]);
    map.inspect(point);
    t.mock.timers.tick(200);
    draw();
    map.inspect(point);
    t.mock.timers.tick(50);
    assert.deepEqual(calls,[id]);
    row.details={registration:'D-ABYF'};
    draw();
    map.inspect(point);
    t.mock.timers.tick(500);
    assert.deepEqual(calls,[id]);
    assert.match(tip.textContent,/^3C4B26 · D-ABYF\n/);
    assert.doesNotMatch(tip.textContent,/Kennzeichen|ICAO/);
});
