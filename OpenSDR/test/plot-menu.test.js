import test from 'node:test';
import assert from 'node:assert/strict';
import { initPlotMenu, plotMenuFields } from '../src/plot-menu.js';
import { initAudioFrequencyPlots } from '../src/audio-frequency.js';
import { createRfZoom } from '../src/plot-zoom.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

function fixture(run, maxFactor) {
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
    const elements = Object.fromEntries(['plot-menu', 'plot-zoom-current', 'plot-zoom', 'plot-menu-title', 'plot-menu-close', ...fields, ...inputs,
        'spectrum', 'waterfall', 'audio-spectrum', 'audio-waterfall', 'audio-frequency'].map(id => [id, new Element()]));
    const menu = elements['plot-menu']; menu.hidden = true; menu.offsetWidth = 290; menu.offsetHeight = 260;
    document.getElementById = id => elements[id]; document.createElement = () => new Element();
    document.append(menu);
    const zoomLabel = new Element(); zoomLabel.append(elements['plot-zoom']);
    menu.append(zoomLabel, elements['plot-menu-title'], elements['plot-menu-close']);
    for (const id of fields) { const label = new Element(); label.append(elements[id]); menu.append(label); }
    for (const id of inputs) elements[id].value = id.endsWith('min') ? '50' : '20000';
    for (const id of ['spectrum', 'waterfall', 'audio-spectrum', 'audio-waterfall']) {
        const area = new Element(); area.append(elements[id]); document.append(area);
    }
    Object.assign(globalThis, { document, window, Option: class extends Element { constructor(text, value) { super(); this.textContent = text; this.value = value; } } });
    const state = { zoom: 4 };
    let writes = 0;
    for (const id of fields) elements[id].value = id.endsWith('averaging') ? '0.3' : id.endsWith('speed') ? 'normal' : id.endsWith('palette') ? 'classic' : id.endsWith('resolution') ? '4096' : id.endsWith('view') ? '2d' : id.endsWith('angle') ? '0' : 'off';
    const snapshot = () => createBackup({ preferences: { controls: {
        zoom: Math.log2(state.zoom),
        ...Object.fromEntries(inputs.map(id => [id, Number(elements[id].value)])),
        ...Object.fromEntries(fields.map(id => [id === 'plot-hardware-bandwidth' ? 'hardware-bandwidth' : id, id === 'bandwidth' || id.endsWith('angle') ? Number(elements[id].value) : elements[id].value]))
    } } });
    let stored;
    const save = () => { stored = snapshot(); writes++; };
    document.addEventListener('change', save);
    try {
        const audio = initAudioFrequencyPlots(save);
        const rf = createRfZoom(state, save, maxFactor);
        const controls = initPlotMenu({ ...rf, 'audio-spectrum': audio.spectrum, 'audio-waterfall': audio.waterfall });
        const open = (id, values = {}) => elements[id].parentElement.fire('contextmenu', { target: elements[id], clientX: 630, clientY: 470, ...values });
        run({ elements, menu, document, window, open, snapshot, plot: rf.spectrum, refresh: controls.refresh, stored: () => stored, writes: () => writes, setAudioRange: bounds => { elements['audio-frequency-min'].value = bounds.min; elements['audio-frequency-max'].value = bounds.max; } });
    } finally { Object.assign(globalThis, savedGlobals); }
}

test('Alle vier Diagramme oeffnen aktuelle Einstellungen innerhalb des Fensters ohne Empfangswerte zu aendern', t => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 19, 12) });
    fixture(({ elements, menu, open, snapshot, writes }) => {
        const before = snapshot().preferences;
        for (const id of ['spectrum', 'waterfall', 'audio-spectrum', 'audio-waterfall']) {
            const event = open(id);
            assert.equal(event.prevented, true); assert.equal(event.stopped, true); assert.equal(menu.hidden, false);
            assert.equal(menu.style.left, '342px'); assert.equal(menu.style.top, '212px');
            assert.equal(elements['plot-zoom'].parentElement.hidden, id.startsWith('audio'));
            if (!id.startsWith('audio')) assert.equal(elements['plot-zoom'].value, '2');
            assert.equal(elements['plot-menu-title'].textContent, { spectrum: 'Spektrum', waterfall: 'Wasserfall', 'audio-spectrum': 'Spektrum', 'audio-waterfall': 'Wasserfall' }[id]);
            for (const field of Object.values(plotMenuFields).flat()) assert.equal(elements[field].parentElement.hidden, !plotMenuFields[id].includes(field), `${id}: ${field}`);
            assert.equal(elements[id].attributes['aria-haspopup'], 'dialog');
            assert.deepEqual(snapshot().preferences, before); assert.equal(writes(), 0);
        }
    });
});

test('HF-Zoom gilt in beiden Fenstern; Audiomenues enthalten keinen Zoom und gemeinsame Audioachsen bleiben gespeichert', t => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 19, 12) });
    fixture(({ elements, open, snapshot, stored, plot }) => {
        for (const [id, level] of [['spectrum', '3'], ['waterfall', '1']]) {
            open(id);
            assert.equal(elements['spectrum-resolution'].parentElement.hidden, false);
            assert.equal(elements.bandwidth.parentElement.hidden,false);
            assert.equal(elements['plot-hardware-bandwidth'].parentElement.hidden,false);
            const before = snapshot().preferences.controls;
            elements['plot-zoom'].value = level; elements['plot-zoom'].fire('change');
            for (let time = 0; time < 800; time += 16) plot.advance(time);
            assert.deepEqual(stored().preferences.controls, { ...before, zoom: Number(level) });
            open(id === 'spectrum' ? 'waterfall' : 'spectrum');
            assert.equal(elements['plot-zoom'].value, level);
        }
        for (const id of ['audio-spectrum', 'audio-waterfall']) {
            open(id);
            const before = snapshot().preferences.controls;
            assert.equal(elements['plot-zoom'].parentElement.hidden, true);
            elements['plot-zoom'].value = '1.5'; elements['plot-zoom'].fire('change');
            assert.deepEqual(snapshot().preferences.controls, before);
        }
        for (const [id, fields] of Object.entries(plotMenuFields)) {
            open(id);
            for (const field of fields) {
                const before = snapshot().preferences.controls;
                const value = field === 'bandwidth' ? '120000' : field === 'plot-hardware-bandwidth' ? '600000' : field.endsWith('speed') ? 'slow' : field.endsWith('averaging') ? '2.5' : field.endsWith('palette') ? 'fire' : field.endsWith('resolution') ? '16384' : field.endsWith('view') ? '3d' : field.endsWith('angle') ? '25' : 'Infinity';
                elements[field].value = value; elements[field].fire('change');
                assert.deepEqual(stored().preferences.controls, { ...before, [field === 'plot-hardware-bandwidth' ? 'hardware-bandwidth' : field]: field === 'bandwidth' || field.endsWith('angle') ? Number(value) : value });
            }
        }
        const restored = parseBackup(JSON.stringify(stored()), createBackup({}));
        assert.deepEqual(restored.preferences, snapshot().preferences);
        elements['audio-frequency'].fire('keydown', { key: 'ArrowRight', target: elements['audio-frequency'].children[0] });
        assert.ok(stored().preferences.controls['audio-frequency-min'] > 50);
        assert.equal(Number(elements['audio-frequency'].children[0].attributes['aria-valuenow']), stored().preferences.controls['audio-frequency-min']);
        open('audio-spectrum'); assert.equal(elements['plot-zoom'].parentElement.hidden, true);
        open('audio-waterfall'); assert.equal(elements['plot-zoom'].parentElement.hidden, true);
    });
});

test('Tastatur, Fokus und Schliessen funktionieren ohne Diagrammgesten auszuloesen', () => {
    fixture(({ elements, menu, document, window, open }) => {
        const canvas = elements['audio-waterfall'], area = canvas.parentElement;
        for (const values of [{ key: 'F10', shiftKey: true }, { key: 'ContextMenu' }]) {
            const event = area.fire('keydown', { target: canvas, ...values });
            assert.equal(event.prevented, true); assert.equal(menu.hidden, false);
            assert.equal(menu.style.left, '42px'); assert.equal(menu.style.top, '62px');
            assert.equal(document.activeElement, elements['audio-waterfall-speed']);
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

test('Audiomenue bewahrt manuell veraenderte Frequenzachsen ohne eine Zoomauswahl einzublenden', () => {
    fixture(({ elements, open, setAudioRange, snapshot }) => {
        setAudioRange({ min: 123, max: 7654 });
        open('audio-spectrum');
        assert.equal(elements['plot-zoom'].parentElement.hidden, true);
        open('audio-waterfall'); assert.equal(elements['plot-zoom'].parentElement.hidden, true);
        assert.equal(snapshot().preferences.controls['audio-frequency-min'], 123);
        assert.equal(snapshot().preferences.controls['audio-frequency-max'], 7654);
    });
});

test('Sechs Zoomvorgaben und aktueller freier Faktor in beiden HF-Menues', () => {
    fixture(({ elements, open, plot, refresh }) => {
        plot.setZoom(Math.log2(3.125));
        for (const id of ['spectrum', 'waterfall']) {
            open(id);
            const select = elements['plot-zoom'], current = elements['plot-zoom-current'];
            assert.deepEqual(select.children.map(o => o.textContent), ['1×','2×','4×','8×','16×','32×']);
            assert.equal(select.value, '');
            assert.equal(current.textContent, '3,125×');
            assert.equal(current.hidden, false);
        }
        plot.setZoom(5); refresh();
        assert.equal(elements['plot-zoom'].value, '5');
        assert.equal(elements['plot-zoom-current'].hidden, true);
    });
});

test('Auch die letzte Zoomstufe zwischen zwei Zweierpotenzen ist im Kontextmenue erreichbar', () => {
    let factor = 8000;
    fixture(({ elements, open, plot, refresh }) => {
        open('spectrum');
        const select = elements['plot-zoom'];
        for (factor of [8000, 6000, 10000, 1024]) {
            refresh();
            const last = select.children.at(-1);
            assert.equal(last.value, String(Math.log2(factor)));
            select.value = last.value;
            select.fire('change');
            for (let frame = 0; frame < 250 && plot.moving; frame++) plot.advance(frame * 16);
            assert.ok(Math.abs(plot.getFactor() - factor) < 1e-8);
        }
    }, () => factor);
});
