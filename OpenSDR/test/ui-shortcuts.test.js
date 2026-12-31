import test from 'node:test';
import assert from 'node:assert/strict';
import { wireStationTyping, wireSearchEscape, wireRepeaterShortcut, wireMuteShortcut, wireMapShortcut, wirePanelTitle, wireModeShortcuts } from '../src/ui-shortcuts.js';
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
    const modes = ['WBFM', 'USB', 'LSB', 'AM', 'NBFM', 'DMR', 'DRM', 'CW', 'RTTY', 'SSTV', 'WFAX', 'NAVTEX', 'STANAG', 'DCF77', 'DGNSS', 'ADS-B', 'AIS', 'APRS', 'HFDL', 'FT4/FT8', 'DAB', 'DVB'];
    const buttons = modes.map(mode => ({ dataset: { mode }, setAttribute(k,v) { this[k] = v; },
        getAttribute(k) { return this[k]; }, click: () => clicks.push(mode) }));
    const panels = [];
    wireModeShortcuts(buttons, { showPanel: id => panels.push(id) }, f.document);
    assert.equal(buttons.map(b => b['aria-keyshortcuts']).join(''), 'Shift+WULANShift+DShift+RCRSFShift+NShift+STGBIPH4 8DV');
    const expected = modes.flatMap(mode => mode === 'FT4/FT8' ? [mode, mode] : [mode]);
    for (const key of 'WuLanDRCrsfNStgbiph48dv') {
        assert.ok(f.document.fire('keydown', { key, shiftKey: key === 'W' || key === 'N' || key === 'S' || key === 'D' || key === 'R' }).defaultPrevented);
        assert.equal(panels.pop(), 'mode');
    }
    assert.deepEqual(clicks, expected);
    for (const extra of [{ repeat: true }, { ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true },
        { defaultPrevented: true }, { target: { isContentEditable: true } },
        ...['text','number','select-one'].map(type => ({ target: { closest: () => ({ type }) } }))]) {
        f.document.fire('keydown', { key: 'a', ...extra });
    }
    buttons[modes.indexOf('DAB')].disabled = true;
    buttons[0]['aria-pressed'] = 'true';
    for (const key of 'dwx') f.document.fire('keydown', { key });
    f.modal(true); f.document.fire('keydown', { key: 'l' });
    assert.deepEqual(panels, []);
    assert.deepEqual(clicks, expected);
});

test('W oeffnet die Weltkarte, Umschalt+W waehlt nur WFM und Texteingaben bleiben frei', () => {
    const f = fixture(), actions = [];
    wireModeShortcuts([{dataset:{mode:'WBFM'}, setAttribute(){}, getAttribute(){}, click:()=>actions.push('WFM')}],
        {showPanel(){}}, f.document);
    wireMapShortcut(()=>actions.push('map'), f.document);
    const press = extra => f.document.fire('keydown', {key:'w', ...extra});
    assert.ok(press({}).defaultPrevented);
    press({key:'W'});
    press({key:'W', shiftKey:true});
    assert.deepEqual(actions, ['map','map','WFM']);
    for (const extra of [{repeat:true}, {ctrlKey:true}, {altKey:true}, {metaKey:true}, {isComposing:true},
        {defaultPrevented:true}, {target:{isContentEditable:true}},
        ...['text','search','select-one'].map(type=>({target:{closest:()=>({type})}}))]) press(extra);
    f.modal(true);
    press({});
    assert.equal(actions.length,3);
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

test('Escape leert genau die aktive Suche wie das X und respektiert Menues und Eingaben', () => {
    const f = fixture();
    const field = value => {
        const panel = { matches:()=>panel.hover, contains:el=>el===panel.item, item:{} };
        const input = Object.assign(new EventTarget(),{value, panel, type:'search', inputs:0,
            closest:()=>panel, getClientRects:()=>[{}], focus(){this.focused=true;}});
        input.addEventListener('input',event=>{assert.equal(event.bubbles,true);input.inputs++;});
        return input;
    };
    const ft = field('DL1ABC'), stations = field('BBC');
    wireSearchEscape([ft,stations],f.document);
    const esc = target => f.document.fire('keydown',{key:'Escape',target});
    ft.panel.hover = true;
    assert.ok(esc(stations).defaultPrevented);
    assert.equal(stations.value,'');
    assert.equal(stations.inputs,1);
    assert.equal(ft.value,'DL1ABC');
    stations.value = 'RTTY';
    f.modal(true);
    esc(ft);
    f.modal(false);
    esc({closest:()=>({type:'text'})});
    assert.equal(ft.value,'DL1ABC');
    assert.ok(esc({}).defaultPrevented);
    assert.equal(ft.value,'');
    assert.equal(ft.inputs,1);
    assert.equal(ft.focused,true);
    ft.panel.hover = false;
    assert.ok(esc(stations.panel.item).defaultPrevented);
    assert.equal(stations.inputs,2);
    esc(stations);
    assert.equal(stations.inputs,2);
});

test('Senderliste unter der Maus bekommt Zeichen auch nach einem Senderklick und im eigenen Fenster', () => {
    const f = fixture(), other = fixture(), panel = new Target();
    let inputs = 0, visible = true;
    const field = Object.assign(new EventTarget(),{ownerDocument:f.document, value:'', selectionStart:0, selectionEnd:0,
        closest:()=>panel, getClientRects:()=>visible ? [{}] : [],
        focus(){this.ownerDocument.activeElement=this;}, blur(){this.ownerDocument.activeElement=null;},
        setRangeText(value,start,end) {
            this.value = this.value.slice(0,start)+value+this.value.slice(end);
            this.selectionStart = this.selectionEnd = start+value.length;
        }});
    field.addEventListener('input',()=>inputs++);
    wireStationTyping(field,f.window);
    const press = (key,extra={})=>f.window.fire('keydown',{key,stopImmediatePropagation(){this.stopped=true;},...extra});
    for (const doc of [f.document,other.document]) {
        field.ownerDocument = doc;
        panel.fire('pointerenter',{pointerType:'touch'});
        assert.ok(!press('w').stopped);
        panel.fire('pointerenter',{pointerType:'mouse'});
        assert.equal(doc.activeElement,field);
        assert.ok(!press('w',{target:field}).stopped);
        assert.ok(!press('w',{target:{id:'station-map'}}).stopped,'W nach Esc geht zur allgemeinen Karte');
        doc.activeElement = panel;
        panel.fire('click',{target:{closest:selector=>selector==='.station-row'}});
        assert.equal(doc.activeElement,field);
        doc.activeElement = panel;
        for (const key of ['W',' ','4','8','Backspace']) assert.ok(press(key).stopped);
        assert.equal(field.value,'W 4');
        for (const extra of [{ctrlKey:true},{metaKey:true},{isComposing:true}]) assert.ok(!press('d',extra).stopped);
        visible = false;
        assert.ok(!press('a').stopped);
        visible = true;
        panel.fire(doc === f.document ? 'pointerleave' : 'paneldockend');
        assert.equal(doc.activeElement,null);
        assert.ok(!press('m').stopped);
        field.setRangeText('',0,field.value.length);
    }
    assert.equal(inputs,10);
    other.modal(true);
    panel.fire('pointerenter',{pointerType:'mouse'});
    assert.ok(!press('w').stopped);
    assert.equal(other.document.activeElement,null);
});
