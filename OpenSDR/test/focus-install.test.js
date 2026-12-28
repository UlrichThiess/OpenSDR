import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { supportsFocus,initFocusInstall } from '../src/focus-extension.js';

const chrome = {userAgent:'Mozilla/5.0 (Macintosh) Chrome/158.0.0.0 Safari/537.36'};
const url = new URL('http://127.0.0.1:4173/OpenSDR/index.html');

test('Fensterfokus wird nur im unterstuetzten Desktopbrowser und auf passenden App-Adressen angeboten',()=>{
    for (const address of [url,'https://opensdr.io/OpenSDR/','https://www.opensdr.io/OpenSDR/index.html',
        'http://localhost:5173/','file:///Users/example/OpenSDR/index.html']) {
        assert.ok(supportsFocus(chrome,new URL(address)));
    }
    for (const address of ['https://other.invalid/OpenSDR/index.html','http://localhost:8888/','http://localhost:4173/admin/']) {
        assert.equal(supportsFocus(chrome,new URL(address)),false);
    }
    for (const userAgent of ['Safari/605','Firefox/145','Android Chrome/159 Mobile','Chrome/159 Edg/159']) {
        assert.equal(supportsFocus({userAgent},url),false);
    }
});

test('Nur eine aktive Erweiterung unterdrueckt die Empfehlung, ein Download allein genuegt nicht',t=>{
    const original = {};
    let connected = false, downloaded = 0, closed = 0, mutation;
    class Item extends EventTarget {
        children = [];
        append(...nodes) { this.children.push(...nodes); }
        showModal() { this.open = true; }
        close() { this.open = false; }
        click() { this.dispatchEvent(new Event('click')); }
    }
    const button = new Item(), dialog = new Item();
    const nodes = {a:new Item(),button:new Item(),p:new Item(),ol:new Item()};
    nodes.a.addEventListener('click',()=>downloaded++);
    dialog.querySelector=key=>nodes[key];
    const doc = Object.assign(new EventTarget(),{documentElement:{dataset:{opensdrFocus:'extension'}},
        getElementById:id=>({'focus-install':button,'focus-instructions':dialog})[id],
        createElement:()=>new Item(),body:new Item()});
    const win=Object.assign(new EventTarget(),{document:doc,location:url});
    doc.addEventListener('opensdr-focus-check',e=>{ if (connected) e.preventDefault(); });
    const globals={navigator:chrome,window:win,document:doc,MutationObserver:class{
        constructor(fn) { mutation=fn; }
        observe(target,settings) { assert.equal(target,doc.documentElement);assert.deepEqual(settings.attributeFilter,['data-opensdr-focus']); }
    }};
    for (const [k,v] of Object.entries(globals)) {
        original[k]=Object.getOwnPropertyDescriptor(globalThis,k);
        Object.defineProperty(globalThis,k,{value:v,configurable:true});
    }
    t.after(()=>{ for (const [k,desc] of Object.entries(original)) {
        if (desc) Object.defineProperty(globalThis,k,desc); else delete globalThis[k];
    }});
    const check=initFocusInstall(()=>closed++);
    assert.equal(check(),false);
    assert.equal(button.hidden,false);
    button.click();
    assert.equal(closed,1);
    assert.equal(downloaded,1);
    assert.equal(dialog.open,true);
    assert.equal(nodes.ol.children[1].children.at(-1).textContent,'chrome://extensions');
    assert.equal(check(),false);
    win.dispatchEvent(new Event('focus'));
    assert.equal(doc.body.children[0].src,'http://127.0.0.1:4173/OpenSDR/focus.html');
    connected=true;
    mutation();
    assert.equal(button.hidden,true);
    assert.equal(dialog.open,false);
    connected=false;
    assert.equal(check(),false);
    assert.equal(downloaded,1);
});

test('Download ist das vollstaendige installierbare Paket mit Originaldateien',()=>{
    const read=path=>readFileSync(new URL(path,import.meta.url));
    const zip=read('../assets/OpenSDR-Fensterfokus.zip');
    const found=[];
    let i=0;
    while (zip.readUInt32LE(i)===0x04034b50) {
        const nameLength=zip.readUInt16LE(i+26), length=zip.readUInt32LE(i+18);
        const path=zip.toString('utf8',i+30,i+30+nameLength);
        assert.match(path,/^OpenSDR-Fensterfokus\/[a-z0-9]+\.(js|json|png)$/);
        const file=path.split('/')[1];
        i+=30+nameLength;
        assert.deepEqual(zip.subarray(i,i+length),read('../../chrome-extension/'+file));
        found.push(file);
        i+=length;
    }
    assert.equal(zip.readUInt32LE(i),0x02014b50);
    assert.deepEqual(found.sort(),['hover.js','icon128.png','icon16.png','icon48.png','manifest.json','scope.js','worker.js']);
    const html=read('../src/index.html').toString();
    assert.match(html,/id="settings-menu"[^>]*>\s*<button[^>]*id="focus-install"/);
    assert.match(html,/href="\.\/assets\/OpenSDR-Fensterfokus\.zip[^"]*" download="OpenSDR-Fensterfokus.zip"/);
});
