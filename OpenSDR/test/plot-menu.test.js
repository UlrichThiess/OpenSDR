import test from 'node:test';
import assert from 'node:assert/strict';
import { initPlotMenu } from '../src/plot-menu.js';
import { audioZoomLevel, zoomAudioFrequency } from '../src/audio-frequency.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

function fixture(run) {
    const savedGlobals = { document: globalThis.document, window: globalThis.window, Option: globalThis.Option };
    class Element {
        constructor() { this.listeners = {}; this.children = []; this.attributes = {}; this.style = {}; this.tabIndex = -1; }
        addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
        append(...nodes) { for (const node of nodes) { node.parentElement = this; this.children.push(node); } }
        replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
        setAttribute(name, value) { this.attributes[name] = value; }
        contains(node) { return node === this || this.children.some(child => child.contains(node)); }
        getBoundingClientRect() { return { left: 30, top: 50 }; }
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
    const elements = Object.fromEntries(['plot-menu', 'plot-zoom', 'plot-zoom-label', 'averaging', 'peak-hold', 'waterfall-speed', 'spectrum', 'waterfall', 'audio-spectrum', 'audio-waterfall'].map(id => [id, new Element()]));
    const menu = elements['plot-menu']; menu.hidden = true; menu.offsetWidth = 290; menu.offsetHeight = 260;
    document.getElementById = id => elements[id];
    document.append(menu);
    menu.append(...['plot-zoom', 'plot-zoom-label', 'averaging', 'peak-hold', 'waterfall-speed'].map(id => elements[id]));
    for (const id of ['spectrum', 'waterfall', 'audio-spectrum', 'audio-waterfall']) {
        const area = new Element(); area.append(elements[id]); document.append(area);
    }
    Object.assign(globalThis, { document, window, Option: class extends Element { constructor(text, value) { super(); this.textContent = text; this.value = value; } } });
    let radioZoom = 2, audioRange = { min: 50, max: 20000 }, writes = 0;
    elements.averaging.value = '0.3'; elements['waterfall-speed'].value = 'normal'; elements['peak-hold'].value = 'off';
    const snapshot = () => createBackup({ preferences: { controls: {
        zoom: radioZoom, 'audio-frequency-min': audioRange.min, 'audio-frequency-max': audioRange.max,
        averaging: elements.averaging.value, 'waterfall-speed': elements['waterfall-speed'].value, 'peak-hold': elements['peak-hold'].value
    } } });
    let stored;
    document.addEventListener('change', () => { stored = snapshot(); writes++; });
    try {
        initPlotMenu({
            radio: { getZoom: () => radioZoom, setZoom: value => { radioZoom = value; } },
            audio: { getZoom: () => audioZoomLevel(audioRange), setZoom: value => { audioRange = zoomAudioFrequency(audioRange, value); } }
        });
        const open = (id, values = {}) => elements[id].parentElement.fire('contextmenu', { target: elements[id], clientX: 630, clientY: 470, ...values });
        run({ elements, menu, document, window, open, snapshot, stored: () => stored, writes: () => writes, setAudioRange: bounds => { audioRange = bounds; } });
    } finally { Object.assign(globalThis, savedGlobals); }
}

test('Alle vier Diagramme oeffnen aktuelle Einstellungen innerhalb des Fensters ohne Empfangswerte zu aendern', () => {
    fixture(({ elements, menu, open, snapshot, writes }) => {
        const before = snapshot().preferences;
        for (const id of ['spectrum', 'waterfall', 'audio-spectrum', 'audio-waterfall']) {
            const event = open(id);
            assert.equal(event.prevented, true); assert.equal(event.stopped, true); assert.equal(menu.hidden, false);
            assert.equal(menu.style.left, '342px'); assert.equal(menu.style.top, '212px');
            assert.equal(elements['plot-zoom'].value, id.startsWith('audio') ? '0' : '2');
            assert.equal(elements['plot-zoom-label'].textContent, id.startsWith('audio') ? 'Audio-Zoom' : 'HF-Zoom');
            assert.equal(elements[id].attributes['aria-haspopup'], 'dialog');
            assert.deepEqual(snapshot().preferences, before); assert.equal(writes(), 0);
        }
    });
});

test('Menue aendert den passenden Zoom und gemeinsame Werte; JSON-Sicherung stellt sie wieder her', () => {
    fixture(({ elements, open, snapshot, stored }) => {
        open('waterfall');
        elements['plot-zoom'].value = '3'; elements['plot-zoom'].fire('change');
        assert.equal(stored().preferences.controls.zoom, 3);
        assert.equal(stored().preferences.controls['audio-frequency-min'], 50);
        open('audio-spectrum');
        elements['plot-zoom'].value = '1.5'; elements['plot-zoom'].fire('change');
        assert.equal(stored().preferences.controls.zoom, 3);
        assert.ok(stored().preferences.controls['audio-frequency-min'] > 50);
        for (const [id, value] of [['waterfall-speed', 'slow'], ['averaging', '2.5'], ['peak-hold', 'Infinity']]) {
            elements[id].value = value; elements[id].fire('change');
        }
        const restored = parseBackup(JSON.stringify(stored()), createBackup({}));
        assert.deepEqual(restored.preferences, snapshot().preferences);
        open('spectrum'); assert.equal(elements['plot-zoom'].value, '3');
        open('audio-waterfall'); assert.equal(elements['plot-zoom'].value, '1.5');
        assert.equal(elements['peak-hold'].value, 'Infinity');
        elements['plot-zoom'].value = '0'; elements['plot-zoom'].fire('change');
        assert.equal(stored().preferences.controls.zoom, 3);
        assert.equal(stored().preferences.controls['audio-frequency-min'], 50);
        assert.equal(stored().preferences.controls['audio-frequency-max'], 20000);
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
    });
});

test('Audiomenue zeigt einen manuell veraenderten Frequenzausschnitt und bewahrt ihn beim Oeffnen', () => {
    fixture(({ elements, open, setAudioRange }) => {
        setAudioRange({ min: 123, max: 7654 });
        open('audio-spectrum');
        assert.equal(elements['plot-zoom'].value, 'custom');
        open('audio-waterfall'); assert.equal(elements['plot-zoom'].value, 'custom');
    });
});
