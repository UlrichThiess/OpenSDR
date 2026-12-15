import test from 'node:test';
import assert from 'node:assert/strict';
import { initSourceMenu, kiwiShortName, kiwiSourceName } from '../src/source-menu.js';
class Element {
    constructor(doc, tag = 'div') { this.ownerDocument = doc; this.tag = tag; this.children = []; this.attributes = {}; this.dataset = {}; this.listeners = {}; }
    append(...items) { for (const item of items) { item.parentElement = this; this.children.push(item); } }
    replaceChildren(...items) { this.children = []; this.append(...items); }
    setAttribute(key, value) { this.attributes[key] = value; }
    addEventListener(key, callback) { (this.listeners[key] ??= []).push(callback); }
    fire(key, event = {}) { for (const fn of this.listeners[key] || []) fn({ preventDefault() {}, stopPropagation() {}, ...event }); }
    focus() { this.ownerDocument.activeElement = this; }
    contains(target) { return this === target || this.children.some(child => child.contains(target)); }
    querySelectorAll(selector) { return this.children.flatMap(child => [...(selector === 'button' && child.tag === 'button' ? [child] : []), ...child.querySelectorAll(selector)]); }
}
function fixture() {
    const doc = new Element(); doc.createElement = tag => new Element(doc, tag);
    const root = new Element(doc), button = doc.createElement('button'), choices = new Element(doc), list = new Element(doc);
    choices.hidden = true; root.append(button, choices); root.querySelector = query => query === 'button' ? button : choices;
    let source = 'usb', saved = [{ name: 'First', url: 'http://one.example/' }, { name: '<img onerror=alert(1)>', url: 'http://two.example/' }];
    const selected = [], removed = [], renamed = []; let opened = 0;
    const menu = initSourceMenu({ root, list, source: () => source, saved: () => saved, onSelect: (...args) => selected.push(args), onRemove: url => removed.push(url), onRename: url => renamed.push(url), onBrowse: () => opened++ });
    return { doc, root, button, choices, list, saved, selected, removed, renamed, menu, opened: () => opened, source: value => { source = value; menu.render(); } };
}
test('Quellenmenue hat genau USB/KiwiSDR/Testsignal; Kiwi-Auswahl kann wiederholt geoeffnet werden', () => {
    const f = fixture(); assert.deepEqual(f.choices.children.map(child => child.textContent), ['USB', 'KiwiSDR...', 'Testsignal']);
    for (let i = 0; i < 2; i++) { f.button.fire('click'); assert.equal(f.choices.hidden, false); f.choices.children[1].fire('click'); assert.equal(f.choices.hidden, true); }
    assert.equal(f.opened(), 2); assert.equal(f.list.children.length, 2);
    f.choices.children[2].fire('click'); assert.deepEqual(f.selected, [['demo']]);
});
test('Gespeicherte KiwiSDR stehen auch nach Hinzufuegen und Umbenennen in natuerlicher Namensreihenfolge', () => {
    const f = fixture();
    const names = () => f.list.children.map(row => row.children[0].textContent);
    f.saved.splice(0, f.saved.length,
        { name: 'DE Berlin 10', url: 'http://ten.example/' },
        { name: 'at Wien', url: 'http://vienna.example/' },
        { name: 'DE Berlin 2', url: 'http://two.example/' },
        { name: 'DE Aachen', url: 'http://aachen.example/' });
    f.source('kiwi:http://ten.example/');
    assert.deepEqual(names(), ['at Wien', 'DE Aachen', 'DE Berlin 2', 'DE Berlin 10']);
    assert.equal(f.saved[0].name, 'DE Berlin 10');
    assert.equal(f.list.children[3].children[0].attributes['aria-pressed'], 'true');
    f.saved[0].name = 'CH Basel';
    f.saved.push({ name: 'DE Berlin', url: 'http://one.example/' });
    f.menu.render();
    assert.deepEqual(names(), ['at Wien', 'CH Basel', 'DE Aachen', 'DE Berlin', 'DE Berlin 2']);
    const [active, remove] = f.list.children[1].children;
    assert.equal(active.attributes['aria-pressed'], 'true');
    active.fire('contextmenu'); remove.fire('click');
    assert.deepEqual(f.renamed, ['http://ten.example/']);
    assert.deepEqual(f.removed, ['http://ten.example/']);
});
test('Jede gespeicherte Zeile startet ihre eigene Quelle und entfernt nur ihre URL; Namen bleiben Text', () => {
    const f = fixture(); f.source('kiwi:http://one.example/');
    const first = f.list.children.find(row => row.children[0].textContent === 'First');
    assert.equal(first.children[0].attributes['aria-pressed'], 'true');
    const [select, remove] = f.list.children.find(row => row !== first).children;
    assert.equal(select.textContent, '<img onerror=alert(1'); assert.equal(select.children.length, 0);
    assert.equal(select.title, undefined);
    assert.ok(select.dataset.help.startsWith('<img onerror=alert(1)>\nhttp://two.example/'));
    select.fire('click'); remove.fire('click');
    assert.deepEqual(f.selected, [['kiwi:http://two.example/', { start: true }]]); assert.deepEqual(f.removed, ['http://two.example/']);
    f.menu.setBusy(true); select.fire('click'); remove.fire('click'); assert.equal(f.selected.length, 1); assert.equal(f.removed.length, 1);
    assert.equal(f.button.disabled, true); assert.equal(remove.disabled, true);
});

test('Gespeicherte Anzeigenamen haben hoechstens zwanzig Zeichen ohne zerteilte Umlaute oder Emojis', () => {
    assert.equal(kiwiShortName('   Freiburg  '), 'Freiburg');
    assert.equal(kiwiShortName('DL1ABC KiwiSDR'), 'DL1ABC KiwiSDR');
    assert.equal(kiwiShortName(' 🇩🇪ÄÖÜ-1234567'), '🇩🇪ÄÖÜ-1234567');
    assert.equal(kiwiShortName('ABC'), 'ABC');
    assert.equal(kiwiShortName('123456789012345678901'), '12345678901234567890');
    assert.equal(kiwiShortName('🇩🇪' + 'a'.repeat(20)), '🇩🇪' + 'a'.repeat(19));
});
test('Namensvorschlag nutzt ISO-Land und bereinigten Ort; Duplikate erhalten eine Nummer innerhalb von zwanzig Zeichen', () => {
    const receiver = { gps: [52.5, 13.4], loc: 'Berlin Deutschland', url: 'http://example.com/' };
    assert.equal(kiwiSourceName(receiver), 'DE Berlin');
    assert.equal(kiwiSourceName(receiver, [{ name: 'de berlin' }, { name: 'DE Berlin 2' }]), 'DE Berlin 3');
    const long = { ...receiver, loc: 'Bad Soden-Salmünster Germany' };
    const first = kiwiSourceName(long), second = kiwiSourceName(long, [{ name: first }]);
    assert.equal(first.length, 20); assert.equal(second.length, 20); assert.match(second, / 2$/);
    assert.equal(kiwiSourceName({ ...receiver, loc: 'Germany' }), 'DE example.com');
    assert.equal(kiwiSourceName({ ...receiver, gps: null, loc: '' }), '?? example.com');
});
test('Loeschen verlagert den Fokus vor dem Umbau auf den stabilen Einstellungsbutton', () => {
    const f = fixture(), settings = f.doc.createElement('button');
    f.doc.getElementById = id => id === 'settings-button' ? settings : null;
    const remove = f.list.children[0].children[1]; remove.focus(); remove.fire('click');
    assert.equal(f.doc.activeElement, settings);
    f.menu.setBusy(true); f.menu.render(); assert.equal(f.doc.activeElement, settings);
});
test('Tastatur oeffnet, navigiert und schliesst Quellenmenue; Fokus bleibt erhalten', () => {
    const f = fixture(); f.root.fire('keydown', { key: 'ArrowDown' }); assert.equal(f.doc.activeElement, f.choices.children[0]);
    f.root.fire('keydown', { key: 'End' }); assert.equal(f.doc.activeElement, f.choices.children[2]);
    f.root.fire('keydown', { key: 'Escape' }); assert.equal(f.choices.hidden, true); assert.equal(f.doc.activeElement, f.button);
});


test('Jede Quelle hat eine eigene Erklaerung; Rechtsklick und F2 benennen ohne Empfangswechsel um', () => {
    const f = fixture();
    assert.equal(new Set(f.choices.children.map(row => row.dataset.help)).size, 3);
    const button = f.list.children.find(row => row.children[0].textContent === 'First').children[0];
    assert.ok(button.dataset.help.includes('http://one.example/'));
    button.fire('contextmenu'); button.fire('keydown', { key: 'F2' });
    assert.deepEqual(f.renamed, ['http://one.example/', 'http://one.example/']); assert.deepEqual(f.selected, []);
    f.menu.setBusy(true); button.fire('contextmenu'); assert.equal(f.renamed.length, 2);
});
