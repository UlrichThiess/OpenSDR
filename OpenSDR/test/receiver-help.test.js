import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { receiverHelp, settingsHelp, interfaceHelp, modeHelp } from '../src/receiver-help-text.js';
import { initReceiverHelp, explanationText } from '../src/receiver-help.js';

import { receiverBandwidths } from '../src/receiver-profiles.js';

const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
for (const [name, entries, start, end] of [
    ['Empfaenger', receiverHelp, '<aside class="controls-card"', '</aside>'],
    ['Einstellungsmenue', settingsHelp, '<div id="settings-menu"', '<input id="settings-file"']
]) test(name + ': jedes Bedienelement hat eine Erklaerung in allen vier Sprachen', () => {
    const controls = html.slice(html.indexOf(start), html.indexOf(end, html.indexOf(start)));
    const ids = [...controls.matchAll(/<(?:input|select|button)\b[^>]*>/g)].filter(([tag]) => !tag.includes('type="hidden"')).map(([tag]) => /id="([^"]+)"/.exec(tag)[1]);
    assert.deepEqual(entries.map(row => row.id).sort(), ids.sort());
    for (const row of entries) for (const language of ['de', 'en', 'fr', 'it']) assert.ok(row.text[language]?.length > 30, row.id + ':' + language);
});

class Element {
    constructor() { this.listeners = {}; this.attributes = {}; this.children = []; this.style = {}; this.dataset = {}; this.offsetWidth = 300; this.offsetHeight = 120; }
    addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
    setAttribute(name, value) { this.attributes[name] = value; }
    getAttribute(name) { return this.attributes[name] ?? null; }
    removeAttribute(name) { delete this.attributes[name]; }
    contains(target) { return target === this || this.children.includes(target); }
    append(...children) { this.children.push(...children); }
    getClientRects() { return this.hidden ? [] : [this.getBoundingClientRect()]; }
    getBoundingClientRect() { return { left: 10, top: 20, right: 28, bottom: 38 }; }
    fire(name, data = {}) {
        const event = { preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...data };
        for (const listener of this.listeners[name] || []) listener(event);
        return event;
    }
}

function fixture(enabled = true) {
    const window = new Element(); window.innerWidth = 800; window.innerHeight = 500;
    let now = 0, id = 0; const timers = new Map();
    window.setTimeout = (fn, delay) => { timers.set(++id, { fn, time: now + delay }); return id; };
    window.clearTimeout = id => timers.delete(id);
    const tick = ms => { now += ms; for (const [id, timer] of timers) if (timer.time <= now) { timers.delete(id); timer.fn(); } };
    const document = new Element(); document.defaultView = window; document.body = new Element(); document.querySelector = () => null; document.createElement = () => new Element();
    const setting = new Element(), control = new Element(); control.value = '7'; control.disabled = true; control.closest = () => setting;
    control.setAttribute('aria-describedby', 'existing-description');
    const menuItem = new Element(); menuItem.closest = () => null;
    const root = { ownerDocument: document, querySelector: selector => selector === '#ppm' ? control : null };
    const menu = { querySelector: selector => selector === '#ad-mute' ? menuItem : null };
    const help = initReceiverHelp(root, menu, { enabled });
    const popup = document.body.children[0];
    const hover = (target = setting, name = 'pointerenter', data = {}) => {
        const event = { target, clientX: 760, clientY: 480, pointerType: 'mouse', buttons: 0, ...data };
        target.fire(name, event);
        if (name === 'pointermove') window.fire(name, event);
    };
    return { window, document, setting, control, menuItem, popup, tick, hover, help };
}

test('Ruhender Zeiger oeffnet ohne Icon, Klick oder Ueberschrift, auch bei deaktiviertem Feld', () => {
    const { setting, control, popup, tick, hover } = fixture();
    hover(); tick(399); assert.equal(popup.hidden, true);
    tick(1); assert.equal(popup.hidden, false);
    assert.equal(popup.textContent, receiverHelp.find(row => row.id === 'ppm').text.de);
    assert.equal(setting.children.length, 0); assert.equal(control.value, '7');
    assert.equal(control.attributes['aria-describedby'], 'existing-description ' + popup.id);
    assert.equal(popup.style.left, '492px'); assert.equal(popup.style.top, '372px');
});

test('Geoeffnete Hilfe folgt innerhalb des Feldes; nur Verlassen oder Scrollen schliesst', () => {
    const { window, setting, control, popup, tick, hover } = fixture();
    hover(); tick(300); hover(setting, 'pointermove', { clientX: 400, clientY: 200 }); tick(100);
    assert.equal(popup.hidden, true);
    tick(300); assert.equal(popup.hidden, false);
    const text = popup.textContent;
    hover(setting, 'pointermove', { clientX: 410, clientY: 220 });
    assert.equal(popup.hidden, false); assert.equal(popup.textContent, text);
    assert.equal(popup.style.left, '424px'); assert.equal(popup.style.top, '236px');
    assert.equal(control.attributes['aria-describedby'], 'existing-description ' + popup.id);
    const child = new Element(); setting.append(child);
    hover(setting, 'pointermove', { target: child, clientX: 415, clientY: 222 });
    assert.equal(popup.hidden, false); assert.equal(popup.style.left, '429px');
    setting.fire('pointerleave'); tick(1000); assert.equal(popup.hidden, true);
    assert.equal(control.attributes['aria-describedby'], 'existing-description');
    hover(); window.fire('scroll'); tick(1000); assert.equal(popup.hidden, true);
    hover(); tick(400); window.fire('pointermove', { target: null, clientX: 1, clientY: 2 }); assert.equal(popup.hidden, true);
});

test('Ausschalten schliesst sofort und verhindert Maus-, Tastatur- und ausstehende Hilfe', () => {
    const { document, setting, popup, tick, hover, help } = fixture(false);
    hover(); tick(500); assert.equal(popup.hidden, true);
    document.fire('keydown', { key: 'Tab' }); setting.fire('focusin'); assert.equal(popup.hidden, true);
    help.setEnabled(true); hover(); tick(400); assert.equal(popup.hidden, false);
    help.setEnabled(false); assert.equal(popup.hidden, true);
    help.setEnabled(true); hover(); help.setEnabled(false); tick(500); assert.equal(popup.hidden, true);
    help.setEnabled(true); hover(); tick(400); assert.equal(popup.hidden, false);
});

test('Keine Hilfe beim Ziehen, Beruehren oder Klicken; verborgene Menuepunkte erscheinen nicht verspaetet', () => {
    const { document, setting, menuItem, popup, tick, hover } = fixture();
    hover(setting, 'pointerenter', { buttons: 1 }); tick(500); assert.equal(popup.hidden, true);
    hover(setting, 'pointerenter', { pointerType: 'touch' }); tick(500); assert.equal(popup.hidden, true);
    hover(); document.fire('pointerdown'); setting.fire('focusin'); tick(500); assert.equal(popup.hidden, true);
    hover(menuItem); menuItem.hidden = true; tick(500); assert.equal(popup.hidden, true);
});

test('Einstellungsmenue verwendet dasselbe Fenster und erhaelt den aktuellen Stummschaltzeitpunkt', () => {
    const { setting, control, menuItem, popup, tick, hover } = fixture();
    hover(); tick(400); setting.fire('pointerleave');
    menuItem.dataset.helpDetail = 'Werbung stumm bis 11:30';
    hover(menuItem); tick(400);
    assert.equal(popup.textContent, settingsHelp.find(row => row.id === 'ad-mute').text.de + '\n\nWerbung stumm bis 11:30');
    assert.equal(control.attributes['aria-describedby'], 'existing-description');
    assert.equal(menuItem.attributes['aria-describedby'], popup.id);
});

test('Tastaturfokus zeigt ebenfalls Hilfe; Escape und Fokusverlust schliessen', () => {
    const { document, setting, popup, tick, hover } = fixture();
    document.fire('keydown', { key: 'Tab' }); setting.fire('focusin');
    assert.equal(popup.hidden, false); assert.equal(popup.style.left, '42px');
    document.fire('keydown', { key: 'Escape' }); assert.equal(popup.hidden, true);
    hover(); document.fire('keydown', { key: 'Escape' }); tick(1000); assert.equal(popup.hidden, true);
    setting.fire('focusin'); setting.fire('focusout'); assert.equal(popup.hidden, true);
});

test('Betriebsarten erklaeren die tatsaechlich angebotenen Filterbandbreiten', () => {
    assert.deepEqual(modeHelp.map(entry => entry.mode).sort(), Object.keys(receiverBandwidths).sort());
    const expected = { WBFM: '150 kHz', NBFM: '3–25 kHz', AM: '3–25 kHz', USB: '0,5–6 kHz', LSB: '0,5–6 kHz', CW: '50–1.000 Hz', DAB: '1,536 MHz' };
    for (const entry of modeHelp) {
        assert.ok(html.includes('data-mode="' + entry.mode + '"'));
        assert.ok(explanationText(entry).includes(expected[entry.mode]), entry.mode);
        assert.ok(!explanationText(entry).includes('{bandwidth}'));
        for (const language of ['de', 'en', 'fr', 'it']) assert.ok(entry.text[language].includes('{bandwidth}'));
    }
});

test('Bandwahl, TMC-Region und Kopfbuttons haben mehrsprachige Erklaerungen', () => {
    assert.deepEqual(interfaceHelp.map(entry => entry.id).sort(), ['traffic-region', 'itu-region', 'band-country', 'band-group', 'band-search', 'audio-mute', 'settings-button'].sort());
    for (const entry of interfaceHelp) {
        assert.ok(html.includes('id="' + entry.id + '"'));
        for (const language of ['de', 'en', 'fr', 'it']) assert.ok(entry.text[language]?.length > 30, entry.id + ':' + language);
    }
});
