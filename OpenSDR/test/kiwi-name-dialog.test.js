import test from 'node:test';
import assert from 'node:assert/strict';
import { initKiwiNameDialog } from '../src/kiwi-name-dialog.js';

class Element {
    constructor() { this.nodes = {}; this.listeners = {}; this.value = ''; }
    append() {}
    setAttribute() {}
    querySelector(selector) { return this.nodes[selector] ??= new Element(); }
    addEventListener(key, callback) { this.listeners[key] = callback; }
    fire(key, event = {}) { this.listeners[key]?.({ preventDefault() {}, ...event }); }
    setCustomValidity(value) { this.validity = value; }
    reportValidity() {}
    focus() {}
    select() {}
    showModal() { this.open = true; }
    close() { this.open = false; this.fire('close'); }
}
test('Namensdialog: Vorbelegung, Zwanzig-Zeichen-Grenze, Umbenennen und Abbruch', async t => {
    const dialog = new Element();
    const previous = globalThis.document;
    globalThis.document = { body: new Element(), createElement: () => dialog };
    t.after(() => { if (previous === undefined) delete globalThis.document; else globalThis.document = previous; });
    const view = initKiwiNameDialog(), name = dialog.querySelector('input'), form = dialog.querySelector('form');
    const pending = view.open('Testempfaenger'); assert.equal(name.value, 'Testempfaenger');
    name.value = '123456789012345678901'; form.fire('submit', { submitter: { value: 'save' } });
    assert.equal(dialog.open, true); assert.match(name.validity, /20 Zeichen/);
    name.value = '   '; form.fire('submit', { submitter: { value: 'save' } }); assert.match(name.validity, /erforderlich/);
    name.value = '🇩🇪Test'; form.fire('submit', { submitter: { value: 'save' } }); assert.equal(await pending, '🇩🇪Test');
    const renamed = view.open('🇩🇪Test', true); assert.equal(dialog.querySelector('h2').textContent, 'KiwiSDR umbenennen');
    name.value = 'Freiburg'; form.fire('submit', { submitter: { value: 'save' } }); assert.equal(await renamed, 'Freiburg');
    const cancelled = view.open('Freiburg'); form.fire('submit', { submitter: { value: 'cancel' } }); assert.equal(await cancelled, null);
    const escaped = view.open('Freiburg'); dialog.close(); assert.equal(await escaped, null);
});
