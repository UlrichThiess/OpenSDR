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
    for (const address of ['http://127.0.0.1:4173/OpenSDR/desktop.html','https://opensdr.io/OpenSDR/desktop.html','http://localhost:4173/desktop.html']) {
        assert.equal(scope.isOpenSdrUrl(address,true),true);
        assert.equal(scope.isOpenSdrUrl(address),false);
    }
    assert.equal(scope.isOpenSdrUrl('https://other.invalid/OpenSDR/desktop.html',true),false);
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
function fixture({url=app,popup=false,receiver=true,view='panel',opener=true,frame=false,pip=false,platform='Linux',chromeActive=true,bridge=false,connected=true,readyState='loading'}={}) {
    const id = 'test-extension', events = {}, calls = [], timers = new Map(), titles = [];
    const tab = {active:true,id:31,windowId:27};
    const address = bridge ? new URL('focus.html',app).href : pip ? blank : popup ? new URL('desktop.html',app).href : url;
    const sender = {id,frameId:bridge ? 1 : 0,url:address,tab};
    const target = {type:popup && !pip?'popup':'normal',state:'normal',tabs:[{...tab}],alwaysOnTop:pip};
    let now = 0, timerId = 0, worker, connect, result, afterCheck;
    const background = {
        URL, setTimeout(fn,delay) { timers.set(++timerId,{fn,at:now+delay}); return timerId; },
        clearTimeout(key) { timers.delete(key); },
        chrome:{
            runtime:{id,getManifest:()=>manifest,onMessage:{addListener:fn=>worker=fn},onConnect:{addListener:fn=>connect=fn}},
            action:{async setTitle({title}) { titles.push(title); }},
            tabs:{
                async get(tabId) {
                    assert.equal(tabId,31);
                    await Promise.resolve();
                    afterCheck?.();
                    return target.tabs.find(tab=>tab.id===tabId);
                }
            },
            windows:{
                async getLastFocused() { return {focused:chromeActive}; },
                async get(windowId,options) {
                    assert.equal(windowId,27);
                    assert.equal(options,undefined);
                    return target;
                },
                async update(windowId,options) {
                    calls.push([windowId,{...options}]);
                    doc.focused = true;
                    events.focus();
                    return {focused:true};
                }
            }
        }
    };
    background.importScripts = path=>runInNewContext(read(path),background);
    runInNewContext(read(manifest.background.service_worker),background);
    function ports({name}) {
        const endpoints = [{},{}];
        return endpoints.map((end,i)=>({
            name,sender,
            onMessage:{addListener:fn=>end.receive=fn},
            onDisconnect:{addListener:fn=>end.close=fn},
            postMessage(message) { const pending=endpoints[1-i].receive(message); if (pending) result=pending; },
            disconnect() { endpoints[1-i].close?.(); }
        }));
    }
    const attached = [];
    const main = {location:{href:url},document:{
        dispatchEvent(event) { assert.equal(event.type,'opensdr-focus-check'); return !connected; },
        createElement(tag) { return {tag}; },
        getElementById() { return null; },
        body:{append:node=>attached.push(node)},
        querySelector(selector) {
            return receiver && ['.app-shell > header.topbar #connect','main .dock-panel[data-panel]'].includes(selector);
        }
    }};
    main.top = main;
    const win = popup ? {location:{href:bridge ? new URL('desktop.html',app).href : address},opener:opener ? main : null,document:{
        querySelector(selector) {
            return view==='panel' ? selector.includes('body.desktop-host > .dock-panel[data-panel]') :
                view==='map' && selector.includes('body.desktop-host > dialog#muf-dialog[open]');
        }
    }} : main;
    const doc = win.document;
    win.top = frame ? {} : win;
    win.innerWidth = 2370;
    win.innerHeight = 1237;
    win.addEventListener = doc.addEventListener = (name,listener)=>{events[name]=listener;};
    doc.documentElement = {dataset:{},matches:selector=>selector===':hover' && !doc.outside};
    doc.readyState = readyState;
    doc.hasFocus = ()=>Boolean(doc.focused);
    let mounted;
    const context = {
        MutationObserver: class {
            constructor(listener) { this.listener=listener; }
            observe(node,options) {
                assert.equal(node,doc.body);
                assert.equal(options.childList,true);
                mounted=this.listener;
            }
            disconnect() { mounted=null; }
        },
        window:bridge ? {top:win,parent:win,frameElement:{id:'opensdr-focus-frame'}} : win,
        document:doc, location:bridge ? {href:address} : win.location, URL, Event,
        performance:{now:()=>now},navigator:{userAgentData:{platform}},
        chrome:{runtime:{id,
            sendMessage(message) { return new Promise(resolve=>worker(message,sender,resolve)); },
            connect(options) {
                const [client,server] = ports(options);
                result=connect(server);
                return client;
            }
        }}
    };
    const inject = ()=>{ for (const file of manifest.content_scripts[bridge ? 1 : 0].js) runInNewContext(read(file),context); };
    inject();
    function fire(name='pointerover',data={}) {
        events[name]?.({type:name,isTrusted:true,pointerType:'mouse',buttons:0,...data});
    }
    async function tick(ms) {
        now += ms;
        for (const [key,item] of timers) if (now>=item.at) {
            timers.delete(key);
            await item.fn();
        }
        return result;
    }
    return {fire,tick,win,doc,main,target,sender,calls,titles,ports,connect,worker,attached,inject,timers,
        mount:()=>{view='panel';mounted?.();},observing:()=>Boolean(mounted),afterCheck:fn=>{afterCheck=fn;}};
}

test('Hauptfenster, Popup und Weltkarte aktivieren das eigene Fenster ohne Timer oder Rueckfrage',async()=>{
    for (const options of [{},{popup:true},{popup:true,view:'map'},{popup:true,pip:true}]) {
        const {fire,tick,doc,calls,timers,titles} = fixture(options);
        fire('pointermove');
        fire('pointerout',{relatedTarget:{}});
        fire();
        assert.equal(doc.documentElement.dataset.opensdrFocus,'extension');
        assert.equal(timers.size,0);
        await tick(0);
        assert.deepEqual(calls,[[27,{focused:true}]]);
        assert.match(titles.at(-1),/Fenster aktiviert · 0 ms/);
        for (let i=0;i<100;i++) fire('pointermove');
        await tick(500);
        assert.equal(calls.length,1);
    }
});

test('Nachtraegliche Registrierung schon geladener Fenster erfolgt genau einmal',()=>{
    for (const readyState of ['complete','interactive']) for (const popup of [true,false]) {
        const f=fixture({popup,readyState});
        assert.equal(f.doc.documentElement.dataset.opensdrFocus,'extension');
        assert.equal(f.doc.documentElement.dataset.opensdrFocusCheck,'1');
        f.inject();
        f.fire('pageshow');
        assert.equal(f.titles.length,1);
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
    fire('DOMContentLoaded'); main.closed = true; fire();
    await tick(200);
    assert.equal(calls.length,0);
});

test('Abbruch vor dem Browseraufruf sowie Klick, Ziehen, Touch und kuenstliche Ereignisse',async()=>{
    for (const data of [{buttons:1},{pointerType:'touch'},{pointerType:'pen'},{sourceCapabilities:{firesTouchEvents:true}},{isTrusted:false}]) {
        const {fire,tick,calls} = fixture();
        fire('pointermove',data); await tick(200);
        assert.equal(calls.length,0);
    }
    for (const event of ['pointerout','pointerdown','pointercancel','dragstart','pagehide','focus','visibilitychange']) {
        const {fire,tick,calls} = fixture();
        fire(); fire(event); await tick(0);
        assert.equal(calls.length,0,event);
        fire(); await tick(50);
        assert.equal(calls.length,1,event);
    }
});

test('Kein Wechsel bei Fokus, Minimierung, Dokumentwechsel oder inzwischen aktivem Fremdtab',async()=>{
    for (const mutate of [
        f=>f.doc.focused=true, f=>f.doc.hidden=true, f=>f.target.focused=true,
        f=>f.win.location.href='https://example.net/', f=>f.target.tabs[0].windowId=55,
        f=>f.target.state='minimized', f=>f.target.tabs[0].active=false,
        f=>f.afterCheck(()=>f.fire('pointerout')),
        f=>f.afterCheck(()=>f.target.tabs=[{id:31,active:false},{id:32,active:true}])
    ]) {
        const f = fixture();
        f.fire('DOMContentLoaded'); mutate(f); f.fire();
        await f.tick(50);
        assert.equal(f.calls.length,0,String(mutate));
    }
});

test('Auch ohne CSS-Hover und ohne Pointer-Event wirkt eine echte Mausbewegung',async()=>{
    const f = fixture();
    f.doc.outside=true;
    f.fire('DOMContentLoaded');
    assert.equal(f.doc.documentElement.dataset.opensdrFocus,'extension');
    assert.ok(f.titles[0].includes(manifest.version+' · Verbunden'));
    f.fire('mousemove',{pointerType:undefined});
    await f.tick(50);
    assert.deepEqual(f.calls,[[27,{focused:true}]]);
    assert.match(f.titles.at(-1),/aktiviert/);
});

test('Nur ein gueltiger Port des aktiven OpenSDR-Dokuments darf ein eigenes Fenster aktivieren',async()=>{
    for (const patch of [{id:'wrong'},{frameId:1},{tab:null},{url:'http://example.org/desktop.html'}]) {
        const f = fixture();
        Object.assign(f.sender,patch);
        f.fire(); await f.tick(200);
        assert.equal(f.calls.length,0);
    }
    const f = fixture();
    f.fire(); f.fire('pointerout'); f.fire();
    await f.tick(0);
    assert.deepEqual(f.calls,[[27,{focused:true}]]);
});

test('Nachtraeglich eingesetzte Desktop-Ansicht wird vor dem ersten Mausbesuch registriert',()=>{
    const f = fixture({popup:true,view:'empty'});
    f.doc.body={dataset:{opensdrWindow:'popup'}};
    f.fire('DOMContentLoaded');
    assert.equal(f.observing(),true);
    assert.equal(f.titles.length,0);
    f.mount();
    assert.equal(f.observing(),false);
    assert.equal(f.doc.documentElement.dataset.opensdrFocus,'extension');
    assert.match(f.titles[0],/Verbunden/);
});

test('Hauptfenster meldet sich beim Aufbau des Layouts auch ohne Mausbewegung an',()=>{
    const f = fixture({receiver:false});
    const main = f.doc.body;
    f.doc.querySelector = selector=>selector === '.app-shell > main' ? main : selector.includes('#connect');
    f.fire('DOMContentLoaded');
    assert.equal(f.observing(),true);
    f.doc.querySelector = ()=>true;
    f.mount();
    assert.equal(f.observing(),false);
    assert.ok(f.titles[0].includes('Verbunden'));
});

// Messung in Chrome auf macOS. PointerEvent behaelt Nachkommastellen,
// MouseEvent liefert ganze Pixel. Beide melden denselben Zeitpunkt.
function macPass(f,exit={}) {
    const point = {timeStamp:29475,clientX:1880.726,clientY:792.669};
    const mouse = {...point,pointerType:undefined,clientX:1880,clientY:792};
    f.fire('pointerover',point);
    f.fire('mouseover',mouse);
    f.fire('pointermove',point);
    f.fire('mousemove',mouse);
    f.fire('pointerout',{...point,...exit});
    f.fire('mouseout',{...mouse,...exit});
}

test('Chrome/macOS: gleichzeitiger Eintritt und Austritt im Fenster verhindert die Aktivierung nicht',async()=>{
    for (const popup of [true,false]) {
        const f = fixture({platform:'macOS',popup});
        macPass(f);
        await f.tick(0);
        assert.deepEqual(f.calls,[[27,{focused:true}]]);
    }
});

// Zwei echte Wechsel vom Hauptfenster in die 544 Pixel breite Testliste.
// Chrome stellt das aeltere Leave erst nach der neueren Bewegung zu.
function macPopupPass(f,move,exit) {
    const mouse = point=>({...point,pointerType:undefined,clientX:Math.floor(point.clientX),clientY:Math.floor(point.clientY)});
    f.win.innerWidth = 544;
    f.win.innerHeight = 1503;
    f.fire('pointerover',move);
    f.fire('mouseover',mouse(move));
    f.fire('pointermove',move);
    f.fire('mousemove',mouse(move));
    f.fire('pointerout',exit);
    f.fire('mouseout',mouse(exit));
}

test('Verspaetetes macOS-Leave im Popup verwirft die neuere Mausbewegung nicht',async()=>{
    for (const [move,exit] of [
        [{timeStamp:46233.1,clientX:2,clientY:901},{timeStamp:46209.5,clientX:45.8,clientY:902.7}],
        [{timeStamp:48978.6,clientX:40,clientY:860},{timeStamp:48943.1,clientX:40,clientY:860}]
    ]) {
        const f = fixture({platform:'macOS',popup:true});
        macPopupPass(f,move,exit);
        await f.tick(0);
        assert.deepEqual(f.calls,[[27,{focused:true}]]);
    }
});

test('Verspaeteter Austritt hebt echten Austritt, Klick und App-Wechsel nicht auf',async()=>{
    for (const [options,exit,stop] of [
        [{platform:'Windows'},{}],[{chromeActive:false},{}],[{},{clientX:544}],
        [{},{clientY:-1}],[{},{timeStamp:46235}],[{},{buttons:1}],
        [{},{},'pointerout'],[{},{},'pointerdown'],[{},{},'visibilitychange']
    ]) {
        const f = fixture({platform:'macOS',popup:true,...options});
        macPopupPass(f,{timeStamp:46233.1,clientX:2,clientY:901},{timeStamp:46209.5,clientX:45,clientY:902,...exit});
        if (stop) f.fire(stop,{timeStamp:46353.1,clientX:545,clientY:895});
        await f.tick(30);
        assert.deepEqual(f.calls,[]);
    }
});

test('Ein echter Austritt beendet den Wechsel auch auf macOS',async()=>{
    for (const [options,exit] of [
        [{platform:'Windows'},{}],[{chromeActive:false},{}],
        [{},{clientX:2370}],[{},{clientX:-1}],[{},{clientY:1237}],
        [{},{clientY:800}],[{},{timeStamp:29476}],[{},{buttons:1}]
    ]) {
        const f = fixture({platform:'macOS',...options});
        macPass(f,exit);
        await f.tick(200);
        assert.equal(f.calls.length,0);
    }
});

test('Schnelle Rueckkehr in ein anderes OpenSDR-Fenster verwirft den ausstehenden Mac-Wechsel',async()=>{
    for (const id of ['test-extension','other']) {
        const f = fixture({platform:'macOS'});
        macPass(f);
        f.worker('opensdr-return',{...f.sender,id,tab:{id:62,windowId:28}},()=>{});
        await f.tick(20);
        assert.equal(f.calls.length,id==='test-extension'?0:1);
    }
});

test('Das zuletzt betretene Fenster verdraengt eine laufende Fokusanforderung',async()=>{
    const f = fixture({platform:'macOS'});
    macPass(f);
    const [client,port] = f.ports({name:'opensdr-hover'});
    client.onDisconnect.addListener(()=>{});
    const pending = f.connect(port);
    client.disconnect();
    await pending;
    await f.tick(0);
    assert.deepEqual(f.calls,[]);
});

test('Nur die OpenSDR-Hilfsseite darf das Hauptfenster nach einem Update wieder anmelden',async()=>{
    const [normal,helper] = manifest.content_scripts;
    assert.equal(normal.all_frames,false);
    assert.equal(helper.all_frames,true);
    assert.ok(helper.matches.every(pattern=>pattern.endsWith('/focus.html')));
    assert.deepEqual(helper.js,normal.js);
    for (const options of [{popup:true},{popup:true,opener:false},{popup:true,receiver:false,connected:false}]) {
        const f = fixture(options);
        f.fire('DOMContentLoaded');
        assert.equal(f.attached.length,0);
    }
    const popup = fixture({popup:true,connected:false});
    popup.fire('DOMContentLoaded');
    assert.deepEqual(popup.attached,[{tag:'iframe',id:'opensdr-focus-frame',hidden:true,
        src:'http://127.0.0.1:4173/OpenSDR/focus.html'}]);
    const f = fixture({bridge:true});
    assert.equal(f.doc.documentElement.dataset.opensdrFocus,'extension');
    f.fire('pointerover');
    await f.tick(50);
    assert.deepEqual(f.calls,[[27,{focused:true}]]);
    for (const options of [{receiver:false},{url:'http://127.0.0.1:4173/admin/'},
        {url:'http://localhost:5173/OpenSDR/index.html'},{url:'https://example.net/OpenSDR/index.html'}]) {
        const other = fixture({...options,bridge:true});
        other.fire('pointerover');
        await other.tick(150);
        assert.equal(other.calls.length,0);
    }
});

test('Selbst ein bereits ausgekoppeltes Fenster kann die Verbindung ueber focus.html wieder aufbauen',async()=>{
    for (const [options,ok] of [[{},true],[{view:'map'},true],[{opener:false},false],[{view:'empty'},false],[{receiver:false},false]]) {
        const f=fixture({popup:true,bridge:true,...options});
        let answer=false;
        f.fire('opensdr-focus-check',{preventDefault() { answer=true; }});
        assert.equal(answer,ok);
        f.fire();
        await f.tick(0);
        assert.equal(f.calls.length,ok?1:0);
    }
});

test('Nur ein aktiver Empfaenger bestaetigt die Fokusverbindung',()=>{
    for (const receiver of [false,true]) {
        const f = fixture({receiver});
        let answer = false;
        f.fire('opensdr-focus-check',{preventDefault() { answer=true; }});
        assert.equal(answer,receiver);
    }
});
