import test from 'node:test';
import assert from 'node:assert/strict';
import { wireRepeaterShortcut, wireMuteShortcut, wirePanelTitle, wireModeShortcuts } from '../src/ui-shortcuts.js';
class Target {
    constructor() { this.listeners = {}; }
    addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
    fire(name, event = {}) {
        const e = { target: { closest: () => null }, preventDefault() { this.defaultPrevented = true; }, ...event };
        for (const listener of this.listeners[name] || []) listener(e);
        return e;
    }
}
function fixture() {
    const document = new Target(), window = new Target(); let modal = false;
    document.querySelector = () => modal ? {} : null;
    return { document, window, modal: value => { modal = value; } };
}
test('M schaltet genau einmal, auch am Lautstaerkeregler, und respektiert Eingaben und Dialoge', () => {
    const f = fixture(); let clicks = 0;
    wireMuteShortcut({ click: () => clicks++ }, f.document);
    f.document.fire('keydown', { key: 'm' }); f.document.fire('keydown', { key: 'M' });
    f.document.fire('keydown', { key: 'm', target: { closest: () => ({ type: 'range' }) } });
    assert.equal(clicks, 3);
    for (const extra of [{ repeat: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true },
        { target: { isContentEditable: true } }, ...['text', 'number', 'textarea', 'select-one'].map(type => ({ target: { closest: () => ({ type }) } }))]) {
        f.document.fire('keydown', { key: 'm', ...extra });
    }
    f.modal(true); f.document.fire('keydown', { key: 'm' }); assert.equal(clicks, 3);
});
test('Leertaste folgt dem ueberfahrenen Fenstertitel, ohne Wiederholung oder Aktion waehrend Ziehen', () => {
    const f = fixture(), a = new Target(), b = new Target(); let ca = 0, cb = 0, drag = false;
    wirePanelTitle(a, () => ca++, () => drag, f.document, f.window);
    wirePanelTitle(b, () => cb++, () => drag, f.document, f.window);
    f.document.fire('keydown', { key: ' ' }); assert.equal(ca, 0);
    a.fire('pointerenter', { pointerType: 'mouse' });
    assert.equal(f.document.fire('keydown', { key: ' ' }).defaultPrevented, true);
    f.document.fire('keydown', { key: ' ', repeat: true }); assert.equal(ca, 1);
    a.fire('pointerleave'); b.fire('pointerenter', { pointerType: 'mouse' });
    f.document.fire('keydown', { key: ' ' }); assert.equal(cb, 1);
    drag = true; f.document.fire('keydown', { key: ' ' }); assert.equal(cb, 1);
    drag = false; f.window.fire('blur'); f.document.fire('keydown', { key: ' ' }); assert.equal(cb, 1);
    b.fire('pointerenter', { pointerType: 'touch' }); f.document.fire('keydown', { key: ' ' }); assert.equal(cb, 1);
    a.fire('pointerenter', { pointerType: 'mouse' }); f.modal(true);
    f.document.fire('keydown', { key: ' ' }); assert.equal(ca, 1);
});

test('Betriebsarten per Buchstabe beachten Dialoge, Eingaben, Modifikatoren und gesperrte Modi', () => {
    const f = fixture(), clicks = [];
    const modes = ['WBFM', 'USB', 'LSB', 'AM', 'NBFM', 'CW', 'RTTY', 'FT4', 'FT8', 'DAB', 'DVB'];
    const buttons = modes.map(mode => ({ dataset: { mode }, setAttribute(k,v) { this[k] = v; },
        getAttribute(k) { return this[k]; }, click: () => clicks.push(mode) }));
    const panels = [];
    wireModeShortcuts(buttons, { showPanel: id => panels.push(id) }, f.document);
    assert.equal(buttons.map(b => b['aria-keyshortcuts']).join(''), 'WULANCR48DV');
    for (const key of 'wuLaNCR48dv') {
        assert.ok(f.document.fire('keydown', { key }).defaultPrevented);
        assert.equal(panels.pop(), 'mode');
    }
    assert.deepEqual(clicks, modes);
    for (const extra of [{ repeat: true }, { ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true },
        { defaultPrevented: true }, { target: { isContentEditable: true } },
        ...['text','number','select-one'].map(type => ({ target: { closest: () => ({ type }) } }))]) {
        f.document.fire('keydown', { key: 'a', ...extra });
    }
    buttons[modes.indexOf('DAB')].disabled = true;
    buttons[0]['aria-pressed'] = 'true';
    for (const key of 'dwf') f.document.fire('keydown', { key });
    f.modal(true); f.document.fire('keydown', { key: 'l' });
    assert.deepEqual(panels, []);
    assert.deepEqual(clicks, modes);
});

test('Nur Ziffernblock-Plus schaltet das Relais einmal pro Druck ausserhalb von Eingabefeldern', () => {
    const f=fixture();
    let toggles=0;
    wireRepeaterShortcut(()=>++toggles,f.document);
    const press = extra => f.document.fire('keydown',{key:'+',code:'NumpadAdd',...extra});
    assert.ok(press().defaultPrevented);
    for(const extra of [{code:'BracketRight'},{repeat:true},{shiftKey:true},{metaKey:true},{ctrlKey:true},
        {altKey:true},{isComposing:true},{target:{isContentEditable:true}},
        ...['search','number','textarea','select-one'].map(type=>({target:{closest:()=>({type})}}))]){
        assert.ok(!press(extra).defaultPrevented);
    }
    f.modal(true);
    assert.ok(!press().defaultPrevented);
    assert.equal(toggles,1);
});
