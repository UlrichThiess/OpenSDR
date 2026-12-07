import test from 'node:test';
import assert from 'node:assert/strict';
import { initPlotMenu, plotMenuFields } from '../src/plot-menu.js';
import { initAudioFrequencyPlots } from '../src/audio-frequency.js';
import { createRfZoom } from '../src/plot-zoom.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

function fixture(run) {
    const savedGlobals = { document: globalThis.document, window: globalThis.window, Option: globalThis.Option };
    class Element {
        constructor() { this.listeners = {}; this.children = []; this.attributes = {}; this.style = {}; this.tabIndex = -1; this.dataset = {}; }
        addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
        append(...nodes) { for (const node of nodes) { node.parentElement = this; this.children.push(node); } }
        replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
        setAttribute(name, value) { this.attributes[name] = value; }
        contains(node) { return node === this || this.children.some(child => child.contains(node)); }
        getBoundingClientRect() { return { left: 30, top: 50, width: 600 }; }
        focus() { document.activeElement = this; document.fire('focusin', { target: this }); }
        fire(name, values = {}) {
            const event = { target: this, clientX: 0, clientY: 0, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...values };
            for (let node = this; node; node = node.parentElement) {
                for (const callback of node.listeners[name] || []) callback(event);
                if (event.stopped) break;
            }
            return event;
        }
    }
    const document = new Element(), window = new Element();
    window.innerWidth = 640; window.innerHeight = 480;
    const fields = Object.values(plotMenuFields).flat();
    const inputs = ['audio-frequency-min', 'audio-frequency-max'];
    const elements = Object.fromEntries(['plot-menu', 'plot-zoom', 'plot-menu-title', 'plot-menu-close', ...fields, ...inputs,
        'spectrum', 'waterfall', 'audio-spectrum', 'audio-waterfall', 'audio-spectrum-frequency', 'audio-waterfall-frequency'].map(id => [id, new Element()]));
    const menu = elements['plot-menu']; menu.hidden = true; menu.offsetWidth = 290; menu.offsetHeight = 260;
    document.getElementById = id => elements[id]; document.createElement = () => new Element();
    document.append(menu);
    menu.append(elements['plot-zoom'], elements['plot-menu-title'], elements['plot-menu-close']);
    for (const id of fields) { const label = new Element(); label.append(elements[id]); menu.append(label); }
    for (const id of inputs) elements[id].value = id.endsWith('min') ? '50' : '20000';
    for (const id of ['spectrum', 'waterfall', 'audio-spectrum', 'audio-waterfall']) {
        const area = new Element(); area.append(elements[id]); document.append(area);
    }
    Object.assign(globalThis, { document, window, Option: class extends Element { constructor(text, value) { super(); this.textContent = text; this.value = value; } } });
    const state = { zoom: 4, waterfallZoom: 2 };
    let writes = 0;
    for (const id of fields) elements[id].value = id.endsWith('averaging') ? '0.3' : id.endsWith('speed') ? 'normal' : 'off';
    const snapshot = () => createBackup({ preferences: { controls: {
        zoom: Math.log2(state.zoom), 'waterfall-zoom': Math.log2(state.waterfallZoom),
        ...Object.fromEntries(inputs.map(id => [id, Number(elements[id].value)])),
        ...Object.fromEntries(fields.map(id => [id, elements[id].value]))
    } } });
    let stored;
    const save = () => { stored = snapshot(); writes++; };
    document.addEventListener('change', save);
    try {
        const audio = initAudioFrequencyPlots(save);
        initPlotMenu({ ...createRfZoom(state, save), 'audio-spectrum': audio.spectrum, 'audio-waterfall': audio.waterfall });
        const open = (id, values = {}) => elements[id].parentElement.fire('contextmenu', { target: elements[id], clientX: 630, clientY: 470, ...values });
        run({ elements, menu, document, window, open, snapshot, stored: () => stored, writes: () => writes, setAudioRange: bounds => { elements['audio-frequency-min'].value = bounds.min; elements['audio-frequency-max'].value = bounds.max; } });
    } finally { Object.assign(globalThis, savedGlobals); }
}

test('Alle vier Diagramme oeffnen aktuelle Einstellungen innerhalb des Fensters ohne Empfangswerte zu aendern', () => {
    fixture(({ elements, menu, open, snapshot, writes }) => {
        const before = snapshot().preferences;
        for (const id of ['spectrum', 'waterfall', 'audio-spectrum', 'audio-waterfall']) {
            const event = open(id);
            assert.equal(event.prevented, true); assert.equal(event.stopped, true); assert.equal(menu.hidden, false);
            assert.equal(menu.style.left, '342px'); assert.equal(menu.style.top, '212px');
            assert.equal(elements['plot-zoom'].value, id.startsWith('audio') ? '0' : id === 'spectrum' ? '2' : '1');
            assert.equal(elements['plot-menu-title'].textContent, { spectrum: 'Spektrum', waterfall: 'Wasserfall', 'audio-spectrum': 'Spektrum', 'audio-waterfall': 'Wasserfall' }[id]);
            for (const field of Object.values(plotMenuFields).flat()) assert.equal(elements[field].parentElement.hidden, !plotMenuFields[id].includes(field), `${id}: ${field}`);
            assert.equal(elements[id].attributes['aria-haspopup'], 'dialog');
            assert.deepEqual(snapshot().preferences, before); assert.equal(writes(), 0);
        }
    });
});

test('HF-Zoom und Einzelparameter bleiben getrennt; Audio-Zoom und Achsen sind gekoppelt und bleiben in JSON erhalten', () => {
    fixture(({ elements, open, snapshot, stored }) => {
        for (const [id, key] of [['spectrum', 'zoom'], ['waterfall', 'waterfall-zoom']]) {
            open(id);
            const before = snapshot().preferences.controls;
            elements['plot-zoom'].value = '3'; elements['plot-zoom'].fire('change');
            assert.deepEqual(stored().preferences.controls, { ...before, [key]: 3 });
        }
        for (const id of ['audio-spectrum', 'audio-waterfall']) {
            open(id);
            const before = snapshot().preferences.controls;
            const prefix = 'audio';
            elements['plot-zoom'].value = '1.5'; elements['plot-zoom'].fire('change');
            const after = stored().preferences.controls;
            assert.ok(after[prefix + '-frequency-min'] > 50);
            assert.deepEqual(after, { ...before, [prefix + '-frequency-min']: after[prefix + '-frequency-min'], [prefix + '-frequency-max']: after[prefix + '-frequency-max'] });
        }
        for (const [id, fields] of Object.entries(plotMenuFields)) {
            open(id);
            for (const field of fields) {
                const before = snapshot().preferences.controls;
                const value = field.endsWith('speed') ? 'slow' : field.endsWith('averaging') ? '2.5' : 'Infinity';
                elements[field].value = value; elements[field].fire('change');
                assert.deepEqual(stored().preferences.controls, { ...before, [field]: value });
            }
        }
        const restored = parseBackup(JSON.stringify(stored()), createBackup({}));
        assert.deepEqual(restored.preferences, snapshot().preferences);
        open('audio-spectrum');
        elements['plot-zoom'].value = '0'; elements['plot-zoom'].fire('change');
        assert.equal(stored().preferences.controls['audio-frequency-min'], 50);
        open('audio-waterfall'); assert.equal(elements['plot-zoom'].value, '0');
        elements['audio-waterfall-frequency'].fire('keydown', { key: 'ArrowRight', target: elements['audio-waterfall-frequency'].children[0] });
        assert.ok(stored().preferences.controls['audio-frequency-min'] > 50);
        assert.equal(elements['audio-spectrum-frequency'].children[0].attributes['aria-valuenow'], elements['audio-waterfall-frequency'].children[0].attributes['aria-valuenow']);
        open('audio-spectrum'); const sharedZoom = elements['plot-zoom'].value;
        open('audio-waterfall'); assert.equal(elements['plot-zoom'].value, sharedZoom);
    });
});

test('Tastatur, Fokus und Schliessen funktionieren ohne Diagrammgesten auszuloesen', () => {
    fixture(({ elements, menu, document, window, open }) => {
        const canvas = elements['audio-waterfall'], area = canvas.parentElement;
        for (const values of [{ key: 'F10', shiftKey: true }, { key: 'ContextMenu' }]) {
            const event = area.fire('keydown', { target: canvas, ...values });
            assert.equal(event.prevented, true); assert.equal(menu.hidden, false);
            assert.equal(menu.style.left, '42px'); assert.equal(menu.style.top, '62px');
            assert.equal(document.activeElement, elements['plot-zoom']);
            menu.fire('keydown', { key: 'Escape' }); assert.equal(menu.hidden, true);
            assert.equal(document.activeElement, canvas);
        }
        area.fire('keydown', { key: 'F10' }); assert.equal(menu.hidden, true);
        open('spectrum');
        document.fire('pointerdown', { target: elements.averaging }); assert.equal(menu.hidden, false);
        document.fire('scroll', { target: menu }); assert.equal(menu.hidden, false);
        document.fire('pointerdown'); assert.equal(menu.hidden, true);
        open('spectrum'); document.fire('focusin', { target: canvas }); assert.equal(menu.hidden, true);
        open('spectrum'); document.fire('scroll'); assert.equal(menu.hidden, true);
        open('spectrum'); window.fire('resize'); assert.equal(menu.hidden, true);
        for (const id of ['spectrum', 'waterfall', 'audio-spectrum', 'audio-waterfall']) {
            open(id); const before = elements['plot-zoom'].value;
            elements['plot-menu-close'].fire('click');
            assert.equal(menu.hidden, true); assert.equal(document.activeElement, elements[id]);
            open(id); assert.equal(elements['plot-zoom'].value, before);
        }
    });
});

test('Audiomenue zeigt einen manuell veraenderten Frequenzausschnitt und bewahrt ihn beim Oeffnen', () => {
    fixture(({ elements, open, setAudioRange }) => {
        setAudioRange({ min: 123, max: 7654 });
        open('audio-spectrum');
        assert.equal(elements['plot-zoom'].value, 'custom');
        open('audio-waterfall'); assert.equal(elements['plot-zoom'].value, 'custom');
        open('audio-spectrum'); assert.equal(elements['plot-zoom'].value, 'custom');
    });
});
