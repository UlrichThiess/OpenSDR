import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { receiverHelp } from '../src/receiver-help-text.js';
import { initReceiverHelp } from '../src/receiver-help.js';

test('Jede sichtbare Empfaengereinstellung hat eine Erklaerung in allen vier Sprachen', () => {
    const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
    const controls = html.slice(html.indexOf('<aside class="controls-card"'), html.indexOf('</aside>', html.indexOf('<aside class="controls-card"')));
    const ids = [...controls.matchAll(/<(?:input|select|button)\b[^>]*>/g)].filter(([tag]) => !tag.includes('type="hidden"')).map(([tag]) => /id="([^"]+)"/.exec(tag)[1]);
    assert.deepEqual(receiverHelp.map(row => row.id).sort(), ids.sort());
    for (const row of receiverHelp) for (const language of ['de', 'en', 'fr', 'it']) assert.ok(row.text[language]?.length > 30, row.id + ':' + language);
});

class Element {
    constructor() { this.listeners = {}; this.attributes = {}; this.children = []; this.style = {}; this.dataset = {}; this.offsetWidth = 300; this.offsetHeight = 120; }
    addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
    setAttribute(name, value) { this.attributes[name] = value; }
    removeAttribute(name) { delete this.attributes[name]; }
    append(...children) { this.children.push(...children); }
    replaceWith(row) { this.wrapper = row; }
    getBoundingClientRect() { return { left: 10, top: 20, right: 28, bottom: 38 }; }
    fire(name, data = {}) {
        const event = { preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...data };
        for (const listener of this.listeners[name] || []) listener(event);
        return event;
    }
}

test('Info-Klick oeffnet neben dem Zeiger ohne Wertwechsel; Bewegung, Scrollen und Escape schliessen', () => {
    const window = new Element(); window.innerWidth = 800; window.innerHeight = 500;
    const document = new Element(); document.defaultView = window; document.body = new Element(); document.createElement = () => new Element();
    const setting = new Element(), control = new Element(); control.value = '7'; control.disabled = true; control.closest = () => setting;
    const root = { ownerDocument: document, querySelector: selector => selector === '#ppm' ? control : null };
    initReceiverHelp(root);
    const button = setting.wrapper.children[1], popup = document.body.children[0];
    const click = () => button.fire('click', { detail: 1, clientX: 760, clientY: 480 });
    assert.equal(popup.hidden, true);
    const event = click(); assert.equal(event.prevented, true); assert.equal(event.stopped, true);
    assert.equal(popup.hidden, false); assert.match(popup.textContent, /Frequenzfehler/); assert.equal(control.value, '7');
    assert.equal(button.attributes['aria-describedby'], popup.id);
    assert.equal(popup.style.left, '492px'); assert.equal(popup.style.top, '372px');
    window.fire('pointermove', { clientX: 760, clientY: 480 }); assert.equal(popup.hidden, false);
    window.fire('pointermove', { clientX: 761, clientY: 480 }); assert.equal(popup.hidden, true);
    assert.equal(button.attributes['aria-describedby'], undefined);
    click(); window.fire('scroll'); assert.equal(popup.hidden, true);
    click(); document.fire('keydown', { key: 'Escape' }); assert.equal(popup.hidden, true);
    button.fire('click', { detail: 0 }); assert.equal(popup.hidden, false);
    button.fire('blur'); assert.equal(popup.hidden, true);
});
