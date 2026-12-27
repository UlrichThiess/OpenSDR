// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../../chrome-extension/'+file,import.meta.url),'utf8');
const manifest = JSON.parse(read('manifest.json'));
const app = 'http://127.0.0.1:4173/OpenSDR/index.html';
const blank = 'about:blank';

test('Manifest V3 beschraenkt sich auf die App-Adressen und Fenster des Oeffners',()=>{
    assert.equal(manifest.manifest_version,3);
    assert.ok(!manifest.permissions && !manifest.host_permissions && !manifest.externally_connectable);
    const [entry] = manifest.content_scripts;
    assert.equal(entry.match_about_blank,true);
    assert.equal(entry.all_frames,false);
    assert.equal(entry.run_at,'document_start');
    assert.ok(entry.matches.includes('https://opensdr.io/OpenSDR/*'));
    assert.ok(entry.matches.includes('http://127.0.0.1/OpenSDR/*'));
    assert.ok(entry.matches.includes('http://localhost/'));
    for (const match of entry.matches) {
        assert.match(match,/^(https:\/\/(www\.)?opensdr\.io\/OpenSDR\/|http:\/\/(localhost|127\.0\.0\.1)\/|file:\/\/\/\*\/OpenSDR\/index\.html)/);
    }
    for (const [size,name] of Object.entries(manifest.icons)) {
        const png = readFileSync(new URL('../../chrome-extension/'+name,import.meta.url));
        assert.equal(png.readUInt32BE(16),Number(size));
        assert.equal(png.readUInt32BE(20),Number(size));
    }
});

test('Nur die Startadressen der Anwendung sind freigegeben',()=>{
    const scope = {URL};
    runInNewContext(read('scope.js'),scope);
    for (const address of [app,app+'#kiwisdr','http://localhost:4173/','http://127.0.0.1:5173/index.html',
        'https://opensdr.io/OpenSDR/','https://www.opensdr.io/OpenSDR/index.html?lang=de',
        'file:///Users/Test/My%20Files/OpenSDR/index.html']) assert.ok(scope.isOpenSdrUrl(address),address);
    for (const address of ['https://opensdr.io/','https://opensdr.io/OpenSDR/licenses.html',
        'http://localhost:8888/','http://localhost:4173/admin/','https://opensdr.io.invalid/OpenSDR/index.html',
        'https://other.invalid/OpenSDR/index.html','file:///Users/Test/index.html',blank,'']) {
        assert.equal(scope.isOpenSdrUrl(address),false,address);
    }
});

// Isolierte Kontexte wie in Chrome. Echte Skripte und Nachrichten in beide
// Richtungen, simulierte Uhr, Browserfenster und Mausereignisse.
function fixture({url=app,popup=false,receiver=true,view='panel',opener=true,frame=false}={}) {
    const id = 'test-extension', events = {}, calls = [], timers = new Map();
    const tab = {active:true,id:31,windowId:27};
    const sender = {id,frameId:0,documentId:'document-1',url:popup ? blank : url,tab};
    const target = {type:popup?'popup':'normal',state:'normal',tabs:[{...tab}]};
    let now = 0, timerId = 0, worker, content, result, afterCheck;
    const listen = listener => ({onMessage:{addListener:listener},id});
    const background = {URL,chrome:{
        runtime:listen(fn=>worker=fn),
        tabs:{async sendMessage(tabId,message,options) {
            assert.equal(tabId,31);
            assert.equal(options.documentId,'document-1');
            let answer;
            content(message,{id},value=>answer=value);
            afterCheck?.();
            return answer;
        }},
        windows:{
            async get(windowId,options) {
                assert.equal(windowId,27);
                assert.equal(options.populate,true);
                return target;
            },
            async update(windowId,options) { calls.push([windowId,{...options}]); }
        }
    }};
    background.importScripts = path=>runInNewContext(read(path),background);
    runInNewContext(read(manifest.background.service_worker),background);
    const send = message=>new Promise(resolve=>{
        if (!worker(message,sender,resolve)) resolve(false);
    });
    const main = {location:{href:url},document:{
        querySelector(selector) {
            return receiver && ['.app-shell > header.topbar #connect','main .dock-panel[data-panel]'].includes(selector);
        }
    }};
    main.top = main;
    const win = popup ? {location:{href:blank},opener:opener ? main : null,document:{
        querySelector(selector) {
            return view==='panel' ? selector.includes('body.desktop-host > .dock-panel[data-panel]') :
                view==='map' && selector.includes('body.desktop-host > dialog#muf-dialog[open]');
        }
    }} : main;
    const doc = win.document;
    win.top = frame ? {} : win;
    win.addEventListener = doc.addEventListener = (name,listener)=>{events[name]=listener;};
    doc.documentElement = {dataset:{},matches:selector=>selector===':hover' && !doc.outside};
    doc.hasFocus = ()=>Boolean(doc.focused);
    const context = {
        window:win, document:doc, location:win.location, URL,
        chrome:{runtime:{...listen(fn=>content=fn),sendMessage:message=>result=send(message)}},
        setTimeout(fn,delay) { timers.set(++timerId,{fn,at:now+delay}); return timerId; },
        clearTimeout(key) { timers.delete(key); }
    };
    for (const file of manifest.content_scripts[0].js) runInNewContext(read(file),context);
    function fire(name='pointerover',data={}) {
        events[name]?.({isTrusted:true,pointerType:'mouse',buttons:0,...data});
    }
    async function tick(ms) {
        now += ms;
        for (const [key,item] of timers) if (now>=item.at) {
            timers.delete(key);
            await item.fn();
        }
        return result;
    }
    return {fire,tick,win,doc,main,target,sender,calls,send,afterCheck:fn=>{afterCheck=fn;}};
}

test('Hauptfenster, ausgelagerte Ansicht und Weltkarte aktivieren nur das eigene Fenster nach 150 ms',async()=>{
    for (const options of [{},{popup:true},{popup:true,view:'map'}]) {
        const {fire,tick,doc,calls} = fixture(options);
        fire('pointermove');
        await tick(99);
        fire('pointerout',{relatedTarget:{}});
        fire();
        await tick(50);
        assert.equal(doc.documentElement.dataset.opensdrFocus,'extension');
        assert.equal(calls.length,0);
        await tick(1);
        for (let i=0;i<100;i++) fire('pointermove');
        await tick(500);
        assert.deepEqual(calls,[[27,{focused:true}]]);
    }
});

test('Keine Aktivierung fuer fremde Seiten, Frames, fremde Popups oder geschlossene Oeffner',async()=>{
    for (const options of [{url:'http://localhost:4173/admin'},{receiver:false},{frame:true},
        {popup:true,opener:false},{popup:true,receiver:false},{popup:true,view:'empty'},
        {popup:true,url:'https://other.invalid/OpenSDR/index.html'}]) {
        const {fire,tick,calls,doc} = fixture(options);
        fire(); await tick(200);
        assert.equal(calls.length,0);
        assert.equal(doc.documentElement.dataset.opensdrFocus,undefined);
    }
    const {fire,tick,main,calls} = fixture({popup:true});
    fire(); main.closed = true;
    await tick(200);
    assert.equal(calls.length,0);
});

test('Schnelles Ueberfahren, Klick, Ziehen, Touch und kuenstliche Ereignisse bleiben wirkungslos',async()=>{
    for (const data of [{buttons:1},{pointerType:'touch'},{pointerType:'pen'},{isTrusted:false}]) {
        const {fire,tick,calls} = fixture();
        fire('pointermove',data); await tick(200);
        assert.equal(calls.length,0);
    }
    for (const event of ['pointerout','pointerdown','pointercancel','dragstart','pagehide','blur','visibilitychange']) {
        const {fire,tick,calls} = fixture();
        fire(); await tick(149); fire(event); await tick(1);
        assert.equal(calls.length,0,event);
        fire(); await tick(150);
        assert.equal(calls.length,1,event);
    }
});

test('Kein Wechsel bei Fokus, Minimierung, Dokumentwechsel oder inzwischen aktivem Fremdtab',async()=>{
    for (const mutate of [
        f=>f.doc.focused=true, f=>f.doc.hidden=true, f=>f.doc.outside=true,
        f=>f.win.location.href='https://example.net/', f=>f.target.focused=true,
        f=>f.target.state='minimized', f=>f.sender.tab.active=false,
        f=>f.sender.documentId=null, f=>f.sender.frameId=1, f=>f.sender.id='wrong',
        f=>f.afterCheck(()=>f.target.tabs=[{id:31,active:false},{id:32,active:true}])
    ]) {
        const f = fixture();
        f.fire(); mutate(f);
        await f.tick(150);
        assert.equal(f.calls.length,0,String(mutate));
    }
});

test('Verspaetete Anfragen und fremde Fenster-IDs koennen kein anderes Fenster ansprechen',async()=>{
    const {fire,tick,calls,send} = fixture();
    fire(); fire('pointerout'); fire();
    const request = {type:'opensdr-hover',ticket:1,windowId:99};
    assert.equal(await send(request),false);
    await tick(150);
    assert.deepEqual(calls,[[27,{focused:true}]]);
    fire('pointerout');
    assert.equal(await send({...request,ticket:2}),false);
});
