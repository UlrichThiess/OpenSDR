import test from 'node:test';
import assert from 'node:assert/strict';
import { initKiwiPicker } from '../src/kiwi-picker.js';
class Element {
    constructor() { this.children = []; this.nodes = {}; this.listeners = {}; this.value = ''; this.checked = false; this.attributes = {}; }
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children = items; }
    get firstChild() { return this.children[0]; }
    setAttribute(key, value) { this.attributes[key] = value; }
    querySelector(selector) { return this.nodes[selector] ??= new Element(); }
    querySelectorAll(selector) { return selector === 'th' ? Array.from({ length: 5 }, (_, i) => this.querySelector('th' + i)) : []; }
    addEventListener(key, callback) { (this.listeners[key] ??= []).push(callback); }
    fire(key) { for (const fn of this.listeners[key] || []) fn({ preventDefault() {} }); }
    focus() {}
    showModal() { this.open = true; }
    close() { this.open = false; this.fire('close'); }
}
const json = data => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
const rows = [{ url: 'http://receiver.example', name: 'Test receiver', bands: [0, 30000000] }];
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };
function setup(t, request) {
    const original = { document: globalThis.document, fetch: globalThis.fetch };
    const document = { body: new Element(), baseURI: 'https://app.example/', createElement: () => new Element() };
    globalThis.document = document; globalThis.fetch = request;
    t.after(() => { globalThis.document = original.document; globalThis.fetch = original.fetch; });
    const added = [];
    const picker = initKiwiPicker({ saved: () => [], onAdd: row => added.push(row), report: () => {} });
    return { picker, added, dialog: document.body.children[0] };
}
test('Oeffnen laedt direktes Verzeichnis ohne Relay; Liste bleibt sichtbar und Plus gesperrt', async t => {
    let loads = 0;
    const f = setup(t, async url => {
        if (String(url).startsWith('https://cdn.aethersdr.com/')) { loads++; return json({ schema: 1, receivers: rows }); }
        return new Response('Not found', { status: 404 });
    });
    f.picker.open(); await settle();
    const first = f.dialog.querySelector('tbody').children[0];
    assert.equal(first.children[0].textContent, 'Test receiver');
    assert.equal(first.children[4].children[0].disabled, true);
    assert.match(first.children[3].textContent, /Prüfung nicht möglich/);
    f.picker.close(); f.picker.open(); await settle(); assert.equal(loads, 2);
    f.dialog.querySelector('.kiwi-refresh').fire('click'); await settle(); assert.equal(loads, 3);
    f.picker.close();
});
test('Plus erst nach erfolgreicher Statuspruefung; Hinzufuegen schliesst Auswahl und uebergibt Empfaenger', async t => {
    const f = setup(t, async url => String(url).includes('/status?') ? json({ status: 'active', users: 0, users_max: 4, ext_api: 2 }) : json({ schema: 1, receivers: rows }));
    f.picker.open(); await settle();
    const plus = f.dialog.querySelector('tbody').children[0].children[4].children[0];
    assert.equal(plus.disabled, false); plus.fire('click');
    assert.equal(f.dialog.open, false); assert.equal(f.added[0].url, 'http://receiver.example/');
});
test('Schliessen waehrend Verzeichnisabruf verhindert spaete UI- und Statusanfragen', async t => {
    let resolve, statuses = 0;
    const deferred = new Promise(r => { resolve = r; });
    const f = setup(t, async url => { if (String(url).includes('/status?')) statuses++; return deferred.then(() => json({ schema: 1, receivers: rows })); });
    f.picker.open(); f.picker.close(); resolve(); await settle();
    assert.equal(f.dialog.open, false); assert.ok(statuses <= 3, 'Nur die vor dem Schliessen gestarteten Pruefungen'); assert.equal(f.picker.checking, false);
});
