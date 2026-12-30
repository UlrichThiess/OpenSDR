import test from 'node:test';
import { workspaceOn } from '../src/workspace.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { initDigits, MIN_HZ, MAX_HZ, frequencyWarning } from '../src/frequency.js';

function fixture(t, bands) {
    const oldDocument = globalThis.document;
    t.after(() => { globalThis.document = oldDocument; });
    class Element {
        constructor(tag = 'div') { this.tagName = tag; this.children = []; this.listeners = {}; this.dataset = {}; this.attributes = {}; this.classes = new Set(); this.hidden = false; }
        get classList() { return { contains: name => this.classes.has(name), toggle: (name, value) => value ? this.classes.add(name) : this.classes.delete(name) }; }
        append(child) { child.parentElement = this; this.children.push(child); }
        setAttribute(name, value) { this.attributes[name] = String(value); }
        removeAttribute(name) { delete this.attributes[name]; }
        hasAttribute(name) { return name in this.attributes; }
        addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
        fire(name, values = {}) {
            const event = { target: this, preventDefault() { this.defaultPrevented = true; }, ...values };
            for (let node = this; node; node = node.parentElement) for (const callback of node.listeners[name] ?? []) callback(event);
            return event;
        }
        click() { this.fire('click'); }
        focus() { document.activeElement = this; }
        select() { this.selectionStart = 0; this.selectionEnd = this.value.length; }
        closest(selector) {
            for (let node = this; node; node = node.parentElement) {
                if (selector === '.dock-panel' ? node === panel : ['input', 'textarea'].includes(node.tagName) || node.attributes.role === 'textbox') return node;
            }
            return null;
        }
        querySelector(selector) {
            if (selector === '.digit-value') return this.display ??= {};
            if (selector === '.panel-toggle') return toggle;
            if (selector === '.selected') return buttons.find(button => button.classes.has('selected'));
            if (selector === 'dialog[open]') return this.modal ? {} : null;
            return null;
        }
    }
    const document = new Element('document'), panel = new Element('section'), toggle = new Element('button');
    const digits = new Element(), editor = new Element(), input = new Element('input'); input.type = 'text'; editor.hidden = true;
    document.append(panel); panel.append(digits); panel.append(editor); editor.append(input);
    toggle.addEventListener('click', () => panel.classes.delete('is-collapsed'));
    document.createElement = tag => new Element(tag);
    globalThis.document = document;
    const state = { hz: 99500123, step: 10000 }; let tunings = 0, message = '';
    const tune = hz => { state.hz = hz; tunings++; render(); };
    const render = initDigits(digits, () => state.hz, tune, step => { state.step = step; }, state.step, () => bands);
    const buttons = digits.children.filter(child => child.tagName === 'button');
    const elements = { 'frequency-digits': digits, 'frequency-editor': editor, frequency: input };
    const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    const code = main.slice(main.indexOf('function wireFrequencyEditor('), main.indexOf('\nfunction updateUsbDeviceLabel('));
    runInNewContext(code + '\nwireFrequencyEditor();', { workspaceOn, MIN_HZ, activeMaxHz:()=>MAX_HZ, frequencyWarning, $: id => elements[id], document, state, tune,
        formatMHz: hz => String(hz / 1e6).replace('.', ','), showMessage: text => { message = text; }, t: text => text });
    return { document, panel, digits, editor, input, buttons, state, Element, render, tune,
        get tunings() { return tunings; }, get message() { return message; } };
}

test('Zifferntasten ersetzen die fokussierte Stelle und wechseln nach rechts bis zur letzten Stelle', t => {
    const f = fixture(t);
    f.buttons[5].focus();
    assert.equal(f.buttons[5].fire('keydown', { key: '7', code: 'Digit7' }).defaultPrevented, true);
    assert.equal(f.state.hz, 99570123); assert.equal(f.document.activeElement, f.buttons[6]); assert.equal(f.state.step, 1000);
    f.document.activeElement.fire('keydown', { key: '8', code: 'Numpad8' });
    assert.equal(f.state.hz, 99578123); assert.equal(f.document.activeElement, f.buttons[7]);
    f.buttons[9].focus(); f.buttons[9].fire('keydown', { key: '0' });
    assert.equal(f.state.hz, 99578120); assert.equal(f.document.activeElement, f.buttons[9]); assert.equal(f.state.step, 1);
    f.buttons[9].fire('keydown', { key: 'ArrowLeft' });
    assert.equal(f.document.activeElement, f.buttons[8]);
    f.buttons[8].fire('keydown', { key: 'ArrowUp' }); assert.equal(f.state.hz, 99578130);
});

test('Zifferneingabe wahrt Frequenzgrenzen und ignoriert Tastenkombinationen und Texteingabekomposition', t => {
    const f = fixture(t);
    const origin = new f.Element('button'); f.document.append(origin); origin.focus();
    for (const extra of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true }, { defaultPrevented: true }]) {
        f.buttons[5].fire('keydown', { key: '2', ...extra });
        assert.equal(f.state.hz, 99500123);
    }
    f.tune(MIN_HZ); f.buttons[4].fire('keydown', { key: '0' }); assert.equal(f.state.hz, MIN_HZ);
    f.tune(MAX_HZ); f.buttons[0].fire('keydown', { key: '9' }); assert.equal(f.state.hz, MAX_HZ);
});

test('F fokussiert die zuletzt markierte Ziffer global, Pfeiltasten stimmen ab und wechseln die Stelle', t => {
    const f = fixture(t);
    f.buttons[5].fire('keydown', { key: 'ArrowLeft' });
    const selected = f.buttons[4];
    for (const [tag, type] of [['button', 'button'], ['canvas', ''], ['select', 'select-one'], ['input', 'range'], ['input', 'checkbox'], ['div', '']]) {
        const origin = new f.Element(tag); origin.type = type; f.document.append(origin); origin.focus();
        f.panel.classes.add('is-collapsed');
        assert.equal(origin.fire('keydown', { key: 'F', shiftKey: true }).defaultPrevented, true);
        assert.equal(f.panel.classes.has('is-collapsed'), false);
        assert.equal(f.document.activeElement, selected); assert.equal(f.digits.hidden, false); assert.equal(f.editor.hidden, true);
        assert.equal(f.state.hz, 99500000); assert.equal(f.tunings, 1); assert.equal(f.state.step, 100000);
    }
    f.document.fire('keydown', { key: 'f' }); assert.equal(f.document.activeElement, selected);
    selected.fire('keydown', { key: 'ArrowUp' }); assert.equal(f.state.hz, 99600000);
    selected.fire('keydown', { key: 'ArrowDown' }); assert.equal(f.state.hz, 99500000);
    selected.fire('keydown', { key: 'ArrowRight' }); assert.equal(f.document.activeElement, f.buttons[5]);
    f.document.activeElement.fire('keydown', { key: '2' }); assert.equal(f.state.hz, 99520000);
});

test('Leertaste an der Frequenz oeffnet freie MHz-Eingabe ohne Button-Abstimmung; Enter uebernimmt, Escape verwirft', t => {
    const f = fixture(t);
    f.document.fire('keydown', { key: 'f' });
    assert.equal(f.document.activeElement.fire('keydown', { key: ' ', code: 'Space' }).defaultPrevented, true);
    assert.equal(f.document.activeElement, f.input); assert.equal(f.digits.hidden, true); assert.equal(f.editor.hidden, false);
    assert.equal(f.state.hz, 99500123); assert.equal(f.tunings, 0);
    assert.equal(f.input.selectionStart, 0); assert.equal(f.input.selectionEnd, f.input.value.length);
    f.input.value = '7,1'; f.input.fire('keydown', { key: 'Enter' });
    assert.equal(f.state.hz, 7100000); assert.equal(f.editor.hidden, true); assert.equal(f.digits.hidden, false);
    assert.equal(f.document.activeElement, f.buttons[5]);
    f.document.activeElement.fire('keydown', { key: ' ' }); f.input.value = '14.2'; f.input.fire('keydown', { key: 'Enter' });
    assert.equal(f.state.hz, 14200000);
    f.document.activeElement.fire('keydown', { key: ' ' }); f.input.value = '99.9'; f.input.fire('keydown', { key: 'Escape' });
    assert.equal(f.state.hz, 14200000); assert.equal(f.editor.hidden, true); assert.equal(f.document.activeElement, f.buttons[5]);
    const elsewhere = new f.Element('button'); f.document.append(elsewhere);
    assert.equal(elsewhere.fire('keydown', { key: ' ' }).defaultPrevented, undefined); assert.equal(f.editor.hidden, true);
});

test('F respektiert Texteingaben, modale Dialoge und Browser-Kuerzel; F2 und Validierung bleiben erhalten', t => {
    const f = fixture(t);
    const origin = new f.Element('button'); f.document.append(origin); origin.focus();
    for (const extra of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true }, { repeat: true }, { defaultPrevented: true }]) {
        origin.fire('keydown', { key: 'f', ...extra }); assert.equal(f.editor.hidden, true); assert.equal(f.document.activeElement, origin);
    }
    for (const [tag, type, editable, role] of [['input', 'search'], ['textarea', 'textarea'], ['div', '', true], ['div', '', false, 'textbox']]) {
        const field = new f.Element(tag); field.type = type; field.isContentEditable = editable; field.attributes.role = role; f.document.append(field);
        field.focus(); assert.equal(field.fire('keydown', { key: 'f' }).defaultPrevented, undefined); assert.equal(f.editor.hidden, true); assert.equal(f.document.activeElement, field);
    }
    f.document.modal = true; f.document.fire('keydown', { key: 'f' }); assert.equal(f.editor.hidden, true); f.document.modal = false;
    f.buttons[5].fire('keydown', { key: 'F2' }); assert.equal(f.editor.hidden, false);
    f.input.value = '2000,000001'; f.input.fire('keydown', { key: 'Enter' });
    assert.equal(f.state.hz, 99500123); assert.equal(f.input.hasAttribute('aria-invalid'), true); assert.equal(f.editor.hidden, false);
    f.input.fire('keydown', { key: 'Escape' }); assert.equal(f.message, ''); assert.equal(f.editor.hidden, true);
    f.digits.fire('contextmenu'); assert.equal(f.editor.hidden, false);
    f.input.value = '100.5'; f.input.fire('blur'); assert.equal(f.state.hz, 100500000); assert.equal(f.editor.hidden, true);
});

test('MHz-Eingabe und Zifferntasten reichen bis 1 kHz und weisen 999 Hz ab', t => {
    const f = fixture(t);
    for (const [value,hz] of [['2000',2000000000], ['0,0775',77500], ['0.0172',17200], ['0,001',1000]]) {
        f.digits.fire('contextmenu');
        f.input.value = value;
        f.input.fire('keydown', { key:'Enter' });
        assert.equal(f.state.hz, hz);
        assert.equal(f.editor.hidden, true);
    }
    f.buttons[9].fire('keydown', { key:'ArrowDown' });
    assert.equal(f.state.hz, 1000);
    f.buttons[9].fire('keydown', { key:'ArrowUp' });
    assert.equal(f.state.hz, 1001);
    f.digits.fire('contextmenu');
    f.input.value = '0,000999';
    f.input.fire('keydown', { key:'Enter' });
    assert.equal(f.state.hz, 1001);
    assert.equal(f.input.hasAttribute('aria-invalid'), true);
    assert.match(f.message, /1 kHz/);
});

test('RC-28 rundet nur bei groesserer Schrittweite und respektiert die Grenzen', t => {
    const f = fixture(t);
    f.render.moveStep(-1);
    assert.equal(f.state.step, 1000);
    assert.ok(f.buttons[6].classes.has('selected'));
    for (let i = 0; i < 12; i++) f.render.moveStep(1);
    assert.equal(f.state.step, 1e9);
    for (let i = 0; i < 12; i++) f.render.moveStep(-1);
    assert.equal(f.state.step, 1);
    assert.ok(f.buttons[9].classes.has('selected'));
    assert.equal(f.state.hz, 1000000000);
    assert.equal(f.tunings, 3);
});

test('RC-28, Pfeil links und Mausklick runden ab der Haelfte auf, auch mit Uebertrag', t => {
    const f = fixture(t);
    for (const [initial, target] of [[5209123,5209120], [5209124,5209120], [5209125,5209130], [5999999,6000000]]) {
        if (f.state.step !== 1) f.buttons[9].fire('click');
        f.tune(initial);
        f.render.moveStep(1);
        assert.equal(f.state.step,10);
        assert.equal(f.state.hz,target);
        f.render.moveStep(-1);
        assert.equal(f.state.hz,target);
        f.tune(initial);
        f.buttons[9].fire('keydown',{key:'ArrowLeft'});
        assert.equal(f.state.hz,target);
    }
    f.tune(157888888);
    f.buttons[3].fire('click');
    assert.equal(f.state.hz,158000000);
    f.buttons[2].fire('click');
    assert.equal(f.state.hz,160000000);
    f.buttons[1].fire('click');
    assert.equal(f.state.hz,200000000);
});

test('Keine erreichbare Rasterfrequenz am KiwiSDR behaelt die letzte Frequenz bei', t => {
    const f = fixture(t,[0,30000000]);
    f.tune(7100123);
    f.buttons[1].fire('click');
    assert.equal(f.state.step,100000000);
    assert.equal(f.state.hz,7100123);
    assert.equal(f.tunings,1);
});
