import test from 'node:test';
import assert from 'node:assert/strict';
import { initAudioFilterView } from '../src/audio-filter-view.js';
import { filterBandEdges, audioFilterSections, filterResponseDb, AudioFilterProcessor } from '../src/audio-filter.js';
import { fixedAudioFilterFavorites } from '../src/audio-filter-presets.js';
import { audioFrequencyTicks } from '../src/audio-frequency.js';
import { normalizePreferences, preferencesKey } from '../src/preferences.js';
import { createLocalSettings } from '../src/settings-storage.js';

function fixture(run, initial, save = () => {}) {
    let active;
    const listeners = {}, docListeners = {}, lines = [];
    let path = [];
    const context = new Proxy({
        setTransform() { lines.length = 0; }, beginPath() { path = []; },
        moveTo(x, y) { path.push([x, y]); }, lineTo(x, y) { path.push([x, y]); },
        stroke() { if (path.length === 2) lines.push(path); }
    }, { get: (target, key) => target[key] ?? (() => {}) });
    const eventFor = (name, value = {}) => ({ button: 0, buttons: ['pointerup', 'mouseup'].includes(name) ? 0 : 1,
        pointerId: 7, pointerType: 'mouse', clientX: 300, clientY: 150, preventDefault() {}, ...value });
    const win = { innerWidth: 1000, innerHeight: 800, devicePixelRatio: 2,
        addEventListener(name, callback) { (listeners[name] ??= []).push(callback); },
        fire(name, value) { for (const callback of listeners[name] ?? []) callback(eventFor(name, value)); } };
    class Element {
        constructor(tag = 'div') { this.tag = tag; this.listeners = {}; this.children = []; this.attributes = {}; this.style = {}; this.dataset = {}; this.value = ''; this.classList = { add() {}, remove() {} }; this.offsetWidth = 290; this.offsetHeight = 460; }
        addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
        setAttribute(name, value) { this.attributes[name] = value; }
        append(...children) { for (const child of children) { this.children.push(child); child.parent = this; } }
        replaceChildren(...children) { this.children = []; this.append(...children); }
        remove() { this.parent.children = this.parent.children.filter(child => child !== this); }
        contains(node) { return node === this || this.children.some(child => child.contains(node)); }
        closest(selector) { return selector === 'label' ? (this.label ??= new Element('label')) : this.dataset.filterKey ? this : this.parent?.closest(selector); }
        getBoundingClientRect() { return this.rect ?? { left: 100, top: 100, width: 400, height: 120, bottom: 220 }; }
        getContext() { return context; }
        focus() { active = this; }
        setPointerCapture(id) { this.pointer = id; }
        hasPointerCapture(id) { return this.pointer === id; }
        releasePointerCapture() { this.pointer = null; this.fire('lostpointercapture'); }
        fire(name, value = {}) {
            const event = eventFor(name, { target: this, ...value }); win.fire(name, event);
            for (const callback of this.listeners[name] ?? []) callback(event);
            for (const callback of docListeners[name] ?? []) callback(event);
        }
    }
    const elements = Object.fromEntries(['ticks', 'output', 'output-value', 'output-gain', 'graph', 'canvas', 'handles', 'menu', 'selection', 'frequency', 'bandwidth', 'gain', 'slope', 'enabled', 'toggle', 'add', 'remove', 'reset', 'limit', 'close'].map(key => [key, new Element()]));
    elements.graph.append(elements.canvas, elements.handles); elements.menu.hidden = true;
    for (const key of ['toggle', 'output-gain', 'selection', 'frequency', 'bandwidth', 'gain', 'slope', 'enabled', 'add', 'remove', 'reset', 'limit', 'close']) elements.menu.append(elements[key]);
    const globals = { window: win, document: { getElementById: id => elements[id.replace('audio-filter-', '')], createElement: tag => new Element(tag), addEventListener(name, callback) { (docListeners[name] ??= []).push(callback); } } };
    const before = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    try {
        let bounds = { min: 100, max: 10000 }; const writes = [];
        const view = initAudioFilterView({ initial, getBounds: () => bounds, onChange: value => { writes.push(value); save(value); } });
        const handle = (key, part = 'center') => elements.handles.children.find(node => node.dataset.filterKey === key && node.dataset.filterPart === part);
        run({ ...elements, win, view, writes, handle, lines, active: () => active, zoom: value => { bounds = value; view.paint(); },
            setPower: value => { elements.toggle.checked = value; elements.toggle.fire('change'); },
            change: (key, value) => { elements[key].value = String(value); elements[key].fire('change'); } });
    } finally { for (const [key, descriptor] of Object.entries(before)) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; } }
}
const initial = { bypass: true, bands: [{ id: 1, type: 'filter', frequency: 1000, bandwidth: 100, gain: -12 }, { id: 2, type: 'filter', frequency: 3000, bandwidth: 500, gain: 6 }] };

test('Pegel und Flankenpositionen werden lokal gespeichert und nach einem Neustart wiederhergestellt', () => {
    const data = new Map(), storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
    const settings = createLocalSettings(); let expected;
    const positions = ui => ['highpass', 'lowpass'].flatMap(key => ['center', 'slope'].map(part => ui.handle(key, part).style.top));
    fixture(ui => {
        for (const key of ['highpass', 'lowpass']) {
            ui.graph.fire('contextmenu', { target: ui.handle(key) }); ui.change('gain', key === 'highpass' ? -24 : 12);
            ui.graph.fire('pointerdown', { target: ui.handle(key, 'slope') }); ui.win.fire('mouseup', { clientY: key === 'highpass' ? 500 : 170 });
        }
        const saved = settings.readLocal(preferencesKey, null, storage);
        assert.deepEqual(saved.audioFilter, ui.view.snapshot()); expected = positions(ui);
    }, initial, audioFilter => assert.equal(settings.writeLocal(preferencesKey, normalizePreferences({ audioFilter }), storage), true));
    const saved = normalizePreferences(createLocalSettings().readLocal(preferencesKey, null, storage));
    fixture(ui => { assert.deepEqual(positions(ui), expected); assert.equal(ui.view.snapshot().highpass.slope, 'vertical'); }, saved.audioFilter);
});

test('Beide dauerhaften Flankengriffe bleiben bei engem Zoom getrennt erreichbar', () => fixture(ui => {
    ui.graph.rect = { left: 100, top: 100, width: 80, height: 120 };
    for (const bounds of [{ min: 20, max: 20000 }, { min: 1000, max: 2000 }, { min: 20000, max: 24000 }]) {
        ui.zoom(bounds);
        const low = ui.handle('highpass', 'slope'), high = ui.handle('lowpass', 'slope');
        assert.ok(Math.abs(parseFloat(low.style.left) - parseFloat(high.style.left)) >= 16);
        for (const node of [low, high]) assert.ok(parseFloat(node.style.left) >= 7 && parseFloat(node.style.left) <= 73);
    }
}, initial));

test('T erreicht den linken und H den rechten Frequenzrand unabhaengig vom Griffpunkt im Button', () => {
    for (const key of ['highpass', 'lowpass']) for (const width of [160, 400]) for (const offset of [1, 12, 24]) fixture(ui => {
        ui.graph.rect = { left: 100, top: 100, width, height: 120 };
        for (const bounds of [{ min: 50, max: 20000 }, { min: 250, max: 3500 }, { min: 20, max: 20000 }]) {
            ui.zoom(bounds); ui.graph.fire('contextmenu', { target: ui.handle(key) });
            ui.change('frequency', 1000); ui.change('gain', -12);
            const node = ui.handle(key), before = ui.view.snapshot()[key];
            assert.match(node.className, /edge-handle/);
            const grip = key === 'highpass' ? offset : -offset;
            const start = 100 + parseFloat(node.style.left) + grip;
            const edge = key === 'highpass' ? 0 : width, end = 100 + edge + grip;
            ui.graph.fire('pointerdown', { target: node, clientX: start }); ui.win.fire('pointerup', { clientX: end });
            assert.equal(ui.view.snapshot()[key].frequency, key === 'highpass' ? bounds.min : bounds.max);
            assert.equal(parseFloat(node.style.left), edge);
            assert.equal(ui.view.snapshot()[key].attenuation, before.attenuation); assert.equal(ui.view.snapshot()[key].slope, before.slope);
            ui.graph.fire('contextmenu', { target: node }); assert.equal(Number(ui.frequency.value), key === 'highpass' ? bounds.min : bounds.max);
            const frequency = key === 'highpass' ? bounds.min + 1 : bounds.max - 1;
            ui.graph.fire('keydown', { target: node, key: key === 'highpass' ? 'ArrowRight' : 'ArrowLeft' });
            assert.equal(ui.view.snapshot()[key].frequency, frequency);
        }
    }, initial);
});

test('Flankengriffe nutzen die Mitte und erreichen Senkrecht vor der X-Achse', () => {
    for (const key of ['highpass', 'lowpass']) for (const height of [80, 120, 400]) for (const grip of [-10, 0, 10]) fixture(ui => {
        ui.graph.rect = { left: 100, top: 100, width: 400, height }; ui.view.paint();
        ui.graph.fire('contextmenu', { target: ui.handle(key) }); ui.change('slope', 24); ui.change('gain', -12);
        const node = ui.handle(key, 'slope'), before = ui.view.snapshot()[key];
        const start = 100 + parseFloat(node.style.top) + grip, axisTop = 100 + height - 20;
        ui.graph.fire('pointerdown', { target: node, clientY: start }); ui.win.fire('pointerup', { clientY: axisTop - 10.5 + grip });
        assert.equal(ui.view.snapshot()[key].slope, 'vertical'); assert.equal(parseFloat(node.style.top), height - 30.5);
        assert.equal(ui.view.snapshot()[key].frequency, before.frequency); assert.equal(ui.view.snapshot()[key].attenuation, before.attenuation);
        assert.ok(parseFloat(node.style.top) - 10.5 >= 0);
        ui.graph.fire('contextmenu', { target: node }); ui.change('slope', 0);
        assert.ok(parseFloat(node.style.top) >= 10.5); assert.ok(parseFloat(node.style.top) + 10.5 <= height - 20);
    }, initial);
});

test('Beide T/H-Flankengriffe bleiben sichtbar, auch bei Auswahl der F-Filter und ausgeschalteten Filtern', () => fixture(ui => {
    const original = [ui.handle('highpass', 'slope'), ui.handle('lowpass', 'slope')];
    assert.ok(original.every(Boolean));
    for (const key of ['lowpass', '1', 'highpass', '2']) {
        ui.graph.fire('pointerdown', { target: ui.handle(key) }); ui.win.fire('pointerup');
        const slope = ui.handles.children.filter(node => node.dataset.filterPart === 'slope');
        const width = ui.handles.children.filter(node => ['lower', 'upper'].includes(node.dataset.filterPart));
        if (['highpass', 'lowpass'].includes(key)) {
            assert.equal(slope.length, 2); assert.equal(width.length, 0);
            assert.equal(slope[0].textContent, '↕'); assert.match(slope[0].className, /slope-handle/);
            assert.match(slope[0].dataset.help, /Flanke.*unten: steiler.*oben: flacher.*ganz unten: senkrecht/);
            assert.equal(slope[0].attributes['aria-label'], slope[0].dataset.help);
        } else { assert.equal(slope.length, 2); assert.equal(width.length, 2); }
        assert.deepEqual(slope, original);
        ui.setPower(false); assert.ok(original.every(node => ui.handles.children.includes(node)));
        ui.setPower(true);
    }
}, initial));

test('T/H-Flankenzuege aendern nur die Steilheit in Ganzzahlen, auch bei Mouseup nach Capture-Verlust', () => {
    for (const key of ['highpass', 'lowpass']) for (const release of ['pointerup', 'mouseup']) fixture(ui => {
        ui.graph.fire('contextmenu', { target: ui.handle(key) }); ui.change('slope', 24); ui.change('gain', key === 'highpass' ? -12 : 12);
        const before = ui.view.snapshot(), node = ui.handle(key, 'slope'), center = ui.handle(key);
        const centerPosition = [center.style.left, center.style.top];
        const y = 100 + parseFloat(node.style.top);
        ui.graph.fire('pointerdown', { target: node, clientY: y });
        ui.win.fire('pointermove', { clientX: 350, clientY: y + 10 });
        assert.equal(ui.view.snapshot()[key].slope, 37);
        ui.graph.fire('lostpointercapture'); ui.win.fire(release, { clientX: 450, clientY: y + 20 });
        const after = ui.view.snapshot(); assert.equal(after[key].slope, 50);
        assert.deepEqual(after, { ...before, [key]: { ...before[key], slope: 50 } });
        assert.deepEqual([center.style.left, center.style.top], centerPosition);
        ui.win.fire('pointercancel'); ui.win.fire('pointermove', { clientY: 500 }); assert.deepEqual(ui.view.snapshot(), after);
        ui.graph.fire('pointerdown', { target: node }); ui.win.fire(release, { clientY: 140 });
        assert.equal(ui.view.snapshot()[key].slope, 37);
        ui.graph.fire('contextmenu', { target: node }); assert.equal(ui.slope.value, '37'); assert.equal(ui.active(), ui.slope);
    }, initial);
});

test('T/H-Flankengriffe erreichen oben null und unten Senkrecht bei jeder Diagrammhoehe', () => {
    for (const key of ['highpass', 'lowpass']) for (const height of [80, 120, 400]) fixture(ui => {
        ui.graph.rect = { left: 100, top: 100, width: 400, height }; ui.view.paint();
        ui.graph.fire('contextmenu', { target: ui.handle(key) }); ui.change('slope', 24); ui.change('gain', -12);
        const before = ui.view.snapshot(), node = ui.handle(key, 'slope');
        const startY = 100 + parseFloat(node.style.top), bottom = 100 + height - 30.5;
        ui.graph.fire('pointerdown', { target: node, clientY: startY }); ui.win.fire('pointerup', { clientY: bottom });
        assert.equal(ui.view.snapshot()[key].slope, 'vertical'); assert.equal(parseFloat(node.style.top), height - 30.5);
        assert.equal(ui.view.snapshot()[key].frequency, before[key].frequency); assert.equal(ui.view.snapshot()[key].attenuation, 12);
        assert.match(node.dataset.help, /Senkrecht/);
        const saved = ui.view.snapshot(); ui.view.restore(JSON.parse(JSON.stringify(saved)));
        ui.graph.fire('contextmenu', { target: ui.handle(key) }); assert.equal(ui.slope.value, 'Senkrecht');
        const restored = ui.handle(key, 'slope');
        ui.graph.fire('pointerdown', { target: restored, clientY: bottom }); ui.win.fire('pointermove', { clientY: bottom - 2 });
        assert.ok(Number.isInteger(ui.view.snapshot()[key].slope)); assert.ok(ui.view.snapshot()[key].slope > 96);
        ui.win.fire('pointerup', { clientY: 100 }); assert.equal(ui.view.snapshot()[key].slope, 0);
        assert.equal(ui.view.snapshot()[key].attenuation, 12);
    }, initial);
});

test('Abbruch und Zurueckziehen der T/H-Flanke erhalten Pegel, Aktivierung und alle anderen Filter', () => {
    for (const key of ['highpass', 'lowpass']) fixture(ui => {
        ui.graph.fire('contextmenu', { target: ui.handle(key) }); ui.change('slope', 24); ui.change('gain', 12);
        ui.enabled.checked = false; ui.enabled.fire('change'); ui.setPower(false);
        const before = ui.view.snapshot(), node = ui.handle(key, 'slope');
        for (const cancel of ['Escape', 'pointercancel', 'blur']) {
            ui.graph.fire('pointerdown', { target: node }); ui.win.fire('pointermove', { clientX: 450, clientY: 180 });
            assert.notEqual(ui.view.snapshot()[key].slope, 24); assert.equal(ui.view.snapshot()[key].enabled, true);
            if (cancel === 'Escape') ui.graph.fire('keydown', { key: 'Escape' }); else ui.win.fire(cancel);
            assert.deepEqual(ui.view.snapshot(), before);
        }
        ui.graph.fire('pointerdown', { target: node }); ui.win.fire('pointermove', { clientY: 0 });
        assert.equal(ui.view.snapshot()[key].slope, 0);
        ui.win.fire('pointerup', { clientY: 160 });
        assert.equal(ui.view.snapshot()[key].slope, 37); assert.equal(ui.view.snapshot()[key].attenuation, -12);
        const moved = ui.view.snapshot();
        ui.graph.fire('pointerdown', { target: node }); ui.win.fire('pointerup', { clientX: 500 });
        assert.deepEqual(ui.view.snapshot(), moved);
    }, initial);
});

test('T/H-Flankengriffe bleiben bei Zoom und kleinen Breiten seitlich erreichbar und aendern keine Frequenz', () => {
    for (const key of ['highpass', 'lowpass']) fixture(ui => {
        ui.graph.fire('contextmenu', { target: ui.handle(key) }); ui.change('frequency', key === 'highpass' ? 1000 : 3000); ui.change('gain', -12);
        const frequency = ui.view.snapshot()[key].frequency;
        for (const width of [80, 160, 400]) for (const bounds of [{ min: 20, max: 500 }, { min: 5000, max: 10000 }, { min: 500, max: 5000 }]) {
            ui.graph.rect = { left: 100, top: 100, width, height: 120 }; ui.zoom(bounds);
            const node = ui.handle(key, 'slope'), x = parseFloat(node.style.left), center = parseFloat(ui.handle(key).style.left) + (key === 'highpass' ? 12.5 : -12.5);
            assert.ok(x >= 7 && x <= width - 7); assert.ok(Math.abs(center - x) >= 19);
            ui.graph.fire('pointerdown', { target: node }); ui.win.fire('pointerup', { clientX: 20, clientY: 160 });
            assert.equal(ui.view.snapshot()[key].frequency, frequency);
        }
    }, initial);
});

test('Flankengriff-Tastatur steuert nur die Flanke; Rechtsklick und Enter fokussieren das Menuefeld', () => {
    for (const key of ['highpass', 'lowpass']) fixture(ui => {
        ui.graph.fire('contextmenu', { target: ui.handle(key) }); ui.change('slope', 24); ui.change('gain', 12);
        const before = ui.view.snapshot(), node = ui.handle(key, 'slope');
        ui.graph.fire('keydown', { target: node, key: 'ArrowDown' }); assert.equal(ui.view.snapshot()[key].slope, 25);
        ui.graph.fire('keydown', { target: node, key: 'ArrowUp' }); assert.deepEqual(ui.view.snapshot(), before);
        for (const direction of ['ArrowLeft', 'ArrowRight']) ui.graph.fire('keydown', { target: node, key: direction });
        assert.deepEqual(ui.view.snapshot(), before);
        ui.graph.fire('keydown', { target: node, key: 'End' }); assert.equal(ui.view.snapshot()[key].slope, 'vertical');
        ui.graph.fire('keydown', { target: node, key: 'ArrowUp' }); assert.equal(ui.view.snapshot()[key].slope, 767);
        ui.graph.fire('keydown', { target: node, key: 'ArrowDown' }); assert.equal(ui.view.snapshot()[key].slope, 768);
        ui.graph.fire('keydown', { target: node, key: 'ArrowDown' }); assert.equal(ui.view.snapshot()[key].slope, 'vertical');
        ui.graph.fire('keydown', { target: node, key: 'Home' }); assert.equal(ui.view.snapshot()[key].slope, 0);
        assert.equal(ui.view.snapshot()[key].frequency, before[key].frequency); assert.equal(ui.view.snapshot()[key].attenuation, -12);
        ui.graph.fire('keydown', { target: node, key: 'Enter' }); assert.equal(ui.menu.hidden, false); assert.equal(ui.active(), ui.slope);
        ui.close.fire('click'); ui.graph.fire('contextmenu', { target: node }); assert.equal(ui.active(), ui.slope);
    }, initial);
});

test('RTTY-Filter fuer DDH47 behalten halbe Hertz beim Laden und bei Pegelaenderungen', () => fixture(ui => {
    const { filter } = fixedAudioFilterFavorites({shiftHz:85}).find(row=>row.name==='RTTY 85 Hz (2 × 50 Hz)');
    ui.view.restore(filter);
    assert.deepEqual(ui.view.snapshot().bands.map(b=>b.frequency),[557.5,642.5]);
    ui.graph.fire('keydown',{target:ui.handle('1'),key:'ArrowDown'});
    assert.deepEqual(ui.view.snapshot().bands.map(b=>b.frequency),[557.5,642.5]);
}));

test('Geladene Dezimalwerte und alle Ziehbewegungen ergeben ganze Filterwerte', () => fixture(ui => {
    const check = () => {
        const filter = ui.view.snapshot(); assert.ok(Number.isInteger(filter.gain));
        for (const row of [filter.highpass, filter.lowpass, ...filter.bands]) {
            for (const key of ['frequency', 'bandwidth', 'gain', 'attenuation', 'slope']) {
                if (typeof row[key] === 'number') assert.ok(Number.isInteger(row[key]), `${key}: ${row[key]}`);
            }
        }
    };
    check();
    const filter = ui.view.snapshot();
    assert.equal(filter.gain + filter.bands[0].gain, 1);
    assert.equal(filter.gain - filter.highpass.attenuation, 1);
    for (const key of ['highpass', 'lowpass', '1']) {
        ui.graph.fire('pointerdown', { target: ui.handle(key) });
        ui.win.fire('pointermove', { clientX: 314.27, clientY: 153.18 }); check();
        ui.win.fire('pointerup', { clientX: 321.76, clientY: 149.41 }); check();
    }
    ui.graph.fire('pointerdown', { target: ui.handle('1', 'lower') });
    ui.win.fire('pointerup', { clientX: 291.83, clientY: 156.29 }); check();
    ui.graph.fire('contextmenu', { target: ui.handle('1') });
    for (const [key, value] of [['frequency', 2125.67], ['bandwidth', .02], ['gain', 5.73], ['slope', 17.26], ['output-gain', -18.4]]) {
        ui.change(key, value); check(); assert.ok(Number.isInteger(Number(ui[key].value)));
    }
    assert.equal(ui.view.snapshot().bands[0].bandwidth, 1);
    const saved = ui.view.snapshot(); ui.view.restore(JSON.parse(JSON.stringify(saved))); assert.deepEqual(ui.view.snapshot(), saved);
}, { bypass: false, gain: .4, highpass: { frequency: 250.25, slope: 24.36, attenuation: -.4 },
    lowpass: { frequency: 4000.75, slope: 'vertical', attenuation: 48.12 },
    bands: [{ id: 1, type: 'filter', frequency: 2125.25, bandwidth: 50.75, slope: 48.25, gain: .4 }] }));

test('T/H behalten ihren absoluten Pegel bis -96 dB Grundpegel und hoechstens +18 dB Anhebung', () => {
    for (const key of ['highpass', 'lowpass']) fixture(ui => {
        ui.graph.fire('contextmenu', { target: ui.handle(key) }); ui.change('gain', 12);
        const top = ui.handle(key).style.top;
        for (const gain of [-96, 18, 0]) {
            ui.change('output-gain', gain);
            const filter = ui.view.snapshot();
            assert.equal(filter.gain - filter[key].attenuation, 12);
            assert.equal(ui.handle(key).style.top, top);
            const saved = JSON.parse(JSON.stringify(filter)); ui.view.restore(saved); assert.deepEqual(ui.view.snapshot(), saved);
            ui.graph.fire('contextmenu', { target: ui.handle(key) }); assert.equal(Number(ui.gain.value), 12);
        }
        ui.change('output-gain', -96); ui.change('gain', 100);
        assert.equal(ui.view.snapshot()[key].attenuation, -114); assert.equal(Number(ui.gain.value), 18);
        ui.graph.fire('keydown', { target: ui.handle(key), key: 'ArrowUp' }); assert.equal(ui.view.snapshot()[key].attenuation, -114);
    }, initial);
});

test('Rechtsklick fuegt mehrere Filter an der Frequenz hinzu; genaue Werte, Aktivierung und Ausschalten bleiben bedienbar', () => fixture(ui => {
    assert.equal(ui.handles.children.length, 4);
    assert.equal(ui.toggle.checked, false);
    ui.setPower(true); assert.equal(ui.view.snapshot().bypass, false);
    assert.equal(ui.menu.hidden, true); ui.setPower(false); assert.equal(ui.menu.hidden, true);
    ui.graph.fire('contextmenu', { clientX: 300 }); ui.add.fire('click'); ui.add.fire('click'); ui.add.fire('click');
    assert.equal(ui.toggle.checked, true);
    assert.equal(ui.view.snapshot().bands.length, 3); assert.ok(ui.view.snapshot().bands.every(row => row.frequency === 1000));
    ui.change('selection', 2); ui.change('gain', 99); ui.change('bandwidth', 321); ui.change('frequency', 3456);
    assert.equal(ui.view.snapshot().bands[1].gain, 18); assert.equal(ui.view.snapshot().bands[1].bandwidth, 321); assert.equal(ui.view.snapshot().bands[1].frequency, 3456);
    ui.enabled.checked = false; ui.enabled.fire('change'); assert.equal(ui.view.snapshot().bands[1].enabled, false);
    ui.setPower(!ui.toggle.checked); const bypass = ui.view.snapshot(); assert.equal(bypass.bypass, true); assert.equal(bypass.bands.length, 3);
    assert.equal(ui.toggle.checked, false);
    ui.setPower(!ui.toggle.checked); assert.equal(ui.view.snapshot().bypass, false); assert.deepEqual(ui.view.snapshot().bands, bypass.bands);
    ui.change('frequency', ''); assert.equal(ui.view.snapshot().bands[1].frequency, 3456);
    ui.remove.fire('click'); assert.equal(ui.view.snapshot().bands.length, 2);
    assert.equal(ui.selection.value, '1'); assert.equal(Number(ui.frequency.value), 1000);
    assert.equal(ui.remove.disabled, false); assert.equal(ui.active(), ui.selection);
    ui.close.fire('click'); assert.equal(ui.menu.hidden, true);
    ui.graph.fire('keydown', { key: 'Enter' }); assert.equal(ui.menu.hidden, false);
    assert.equal(ui.graph.attributes['aria-expanded'], 'true');
    ui.toggle.fire('pointerdown'); ui.toggle.fire('focusin'); assert.equal(ui.menu.hidden, false);
    ui.canvas.fire('focusin'); assert.equal(ui.menu.hidden, true);
    assert.equal(ui.graph.attributes['aria-expanded'], 'false');
}));

test('Sofortiges Loslassen und Mouseup uebernehmen auch nach Capture-Verlust; spaete Ereignisse setzen nichts zurueck', () => {
    for (const release of ['pointerup', 'mouseup']) fixture(ui => {
        const node = ui.handle('1'); ui.graph.fire('pointerdown', { target: node });
        assert.equal(ui.view.snapshot().bypass, true); assert.equal(ui.writes.length, 0);
        ui.graph.fire('lostpointercapture'); ui.win.fire(release, { clientX: 400 });
        assert.equal(ui.view.snapshot().bands[0].frequency, 3162); assert.equal(ui.view.snapshot().bypass, false);
        ui.graph.fire('lostpointercapture'); ui.win.fire('pointercancel'); ui.win.fire('pointermove', { clientX: 100 });
        assert.equal(ui.view.snapshot().bands[0].frequency, 3162); assert.strictEqual(ui.handle('1'), node);
    }, initial);
});

test('Abbruch stellt alle Werte einschliesslich Bypass wieder her; Peakbewegung regelt Frequenz und Anhebung', () => fixture(ui => {
    const before = ui.view.snapshot();
    for (const cancel of ['pointercancel', 'blur', 'Escape']) {
        ui.graph.fire('pointerdown', { target: ui.handle('2') }); ui.win.fire('pointermove', { clientX: 320, clientY: 140 });
        assert.ok(ui.view.snapshot().bands[1].gain > 6); assert.ok(ui.view.snapshot().bands[1].frequency > 3000);
        if (cancel === 'Escape') ui.graph.fire('keydown', { key: 'Escape' }); else ui.win.fire(cancel);
        assert.deepEqual(ui.view.snapshot(), before);
    }
}, initial));

test('Breitengriffe veraendern nur die Bandbreite; die Darstellung folgt der gemeinsamen Audioachse', () => fixture(ui => {
    ui.graph.fire('pointerdown', { target: ui.handle('1') }); ui.win.fire('pointerup');
    const lower = ui.handle('1', 'lower'); assert.ok(lower);
    const x = hz => 100 + Math.log(hz / 100) / Math.log(100) * 400;
    ui.graph.fire('pointerdown', { target: lower, clientX: x(filterBandEdges(1000, 100).min) });
    ui.win.fire('pointerup', { clientX: x(800) });
    const value = ui.view.snapshot().bands[0]; assert.equal(value.frequency, 1000); assert.ok(value.bandwidth > 400);
    const old = ui.handle('1').style.left; ui.zoom({ min: 500, max: 10000 });
    assert.notEqual(ui.handle('1').style.left, old); assert.equal(ui.view.snapshot().bands[0].frequency, 1000);
}, initial));

test('Bandgrenzen koennen nicht kreuzen; Steigungen getrennt, Tastatur fein, Menue innerhalb des Fensters', () => fixture(ui => {
    ui.graph.fire('contextmenu', { clientX: 999, clientY: 799, target: ui.handle('highpass') });
    ui.change('frequency', 25000); assert.equal(ui.view.snapshot().highpass.frequency, 19999); ui.change('slope', 48);
    ui.change('selection', 'lowpass'); ui.change('frequency', 1); ui.change('slope', 12);
    assert.equal(ui.view.snapshot().lowpass.frequency, 20000); assert.equal(ui.view.snapshot().highpass.slope, 48); assert.equal(ui.view.snapshot().lowpass.slope, 12);
    assert.ok(parseInt(ui.menu.style.left) <= 702); assert.ok(parseInt(ui.menu.style.top) <= 332);
    ui.close.fire('click'); ui.graph.fire('keydown', { target: ui.handle('1'), key: 'ArrowRight', shiftKey: true });
    assert.equal(ui.view.snapshot().bands[0].frequency, 1001);
    ui.graph.fire('keydown', { target: ui.handle('2'), key: 'ArrowUp' }); assert.equal(ui.view.snapshot().bands[1].gain, 7);
    ui.graph.fire('keydown', { target: ui.handle('2'), key: 'Delete' }); assert.equal(ui.view.snapshot().bands.length, 1);
    assert.equal(ui.active(), ui.handle('1'));
}, initial));

test('T/H steuern positive und negative Pegel in ganzen dB bei unveraenderter Flanke', () => {
    for (const key of ['highpass', 'lowpass']) fixture(ui => {
        const before = ui.view.snapshot();
        assert.equal(ui.handle(key).textContent, key === 'highpass' ? 'T' : 'H');
        assert.equal(before[key].slope, 0);
        ui.graph.fire('pointerdown', { target: ui.handle(key) });
        ui.win.fire('pointerup', { clientX: key === 'highpass' ? 350 : 250 });
        const horizontal = ui.view.snapshot();
        assert.equal(horizontal[key].slope, 0); assert.equal(horizontal.bypass, true);
        assert.notEqual(horizontal[key].frequency, before[key].frequency);
        ui.graph.fire('pointerdown', { target: ui.handle(key) });
        ui.win.fire('pointermove', { clientY: 160 });
        assert.equal(ui.view.snapshot()[key].attenuation, 11);
        assert.equal(ui.view.snapshot()[key].slope, 12);
        ui.graph.fire('lostpointercapture'); ui.win.fire('mouseup', { clientY: 165 });
        assert.equal(ui.view.snapshot()[key].attenuation, 17);
        assert.equal(ui.view.snapshot()[key].frequency, horizontal[key].frequency);
        ui.graph.fire('pointerdown', { target: ui.handle(key) }); ui.win.fire('pointerup', { clientY: 120 });
        assert.equal(ui.view.snapshot()[key].attenuation, -17);
        assert.equal(ui.view.snapshot()[key].slope, 12);
        ui.graph.fire('pointerdown', { target: ui.handle(key) }); ui.win.fire('pointerup', { clientY: -500 });
        assert.equal(ui.view.snapshot()[key].attenuation, -18);
        ui.graph.fire('pointerdown', { target: ui.handle(key) }); ui.win.fire('pointerup', { clientY: 500 });
        assert.equal(ui.view.snapshot()[key].attenuation, 96);
        assert.equal(ui.view.snapshot()[key].slope, 12);
        ui.graph.fire('contextmenu', { target: ui.handle(key) });
        assert.equal(Number(ui.gain.value), -96); assert.equal(ui.gain.closest('label').hidden, false);
        assert.deepEqual(ui.selection.children.slice(0, 2).map(row => row.textContent), ['Tief', 'Hoch']);
    }, initial);
});

test('T/H-Menue und Pfeiltasten verwenden Ganzzahlen; absolute Pegel und Reset bleiben erhalten', () => fixture(ui => {
    ui.graph.fire('contextmenu', { target: ui.handle('lowpass') }); ui.change('slope', 17.5);
    assert.equal(ui.view.snapshot().lowpass.slope, 18);
    assert.equal(ui.view.snapshot().lowpass.attenuation, 0);
    ui.change('gain', 5.3); assert.equal(ui.view.snapshot().lowpass.attenuation, -5);
    ui.graph.fire('keydown', { target: ui.handle('lowpass'), key: 'ArrowDown' }); assert.equal(ui.view.snapshot().lowpass.attenuation, -4);
    ui.graph.fire('keydown', { target: ui.handle('lowpass'), key: 'ArrowUp' }); assert.equal(ui.view.snapshot().lowpass.attenuation, -5);
    ui.change('slope', ''); assert.equal(ui.view.snapshot().lowpass.slope, 18);
    ui.change('slope', 150); assert.equal(ui.view.snapshot().lowpass.slope, 150);
    ui.change('slope', -5); assert.equal(ui.view.snapshot().lowpass.slope, 0);
    ui.change('slope', 34.567); assert.equal(ui.view.snapshot().lowpass.slope, 35);
    assert.equal(ui.view.snapshot().lowpass.attenuation, 0); ui.change('gain', 5);
    const position = ui.handle('lowpass').style.top;
    ui.change('output-gain', -48); assert.equal(ui.handle('lowpass').style.top, position);
    assert.equal(Number(ui.gain.value), 5); assert.equal(ui.view.snapshot().lowpass.attenuation, -53);
    ui.reset.fire('click'); const reset = ui.view.snapshot();
    assert.equal(reset.bypass, true); assert.equal(reset.bands.length, 0);
    assert.equal(reset.highpass.frequency, 20); assert.equal(reset.lowpass.frequency, 20000);
    assert.equal(reset.lowpass.slope, 0); assert.equal(reset.highpass.slope, 0);
}, initial));

test('Abbruch stellt HP/TP zurueck; horizontales Ziehen erhaelt die freie Steilheit', () => {
    for (const key of ['highpass', 'lowpass']) fixture(ui => {
        const before = ui.view.snapshot();
        for (const cancel of ['pointercancel', 'blur', 'Escape']) {
            ui.graph.fire('pointerdown', { target: ui.handle(key) }); ui.win.fire('pointermove', { clientY: 170 });
            assert.ok(ui.view.snapshot()[key].slope > 0);
            if (cancel === 'Escape') ui.graph.fire('keydown', { key: 'Escape' }); else ui.win.fire(cancel);
            assert.deepEqual(ui.view.snapshot(), before);
        }
        ui.graph.fire('contextmenu', { target: ui.handle(key) }); ui.change('slope', 17.5);
        ui.graph.fire('pointerdown', { target: ui.handle(key) });
        ui.win.fire('pointerup', { clientX: key === 'highpass' ? 350 : 250 });
        assert.equal(ui.view.snapshot()[key].slope, 18);
    }, initial);
});

test('Y-Achse beschriftet jede Rasterlinie und bleibt auch bei grossen Peaks fest', () => fixture(ui => {
    const check = () => {
        const ticks = new Map(ui.ticks.children.map(tick => [Number(tick.dataset.db), parseFloat(tick.style.top)]));
        for (const db of [0, -24, -48, -72, -96]) assert.ok(ticks.has(db));
        for (const [[x1, y1], [x2, y2]] of ui.lines.filter(line => line[0][1] === line[1][1] && line[0][0] === 0 && line[1][0] === 400)) {
            assert.ok([...ticks.values()].some(y => Math.abs(y - Math.max(5, y1)) < .001), `Linie ${y1} ohne Beschriftung`);
        }
    };
    check(); assert.deepEqual(ui.ticks.children.map(tick => tick.textContent), ['+18', '0', '−24', '−48', '−72', '−96']);
    ui.graph.rect = { left: 100, top: 100, width: 400, height: 200, bottom: 300 }; ui.view.paint(); check();
    ui.graph.fire('contextmenu', { target: ui.handle('2') }); ui.change('gain', 60); check();
    assert.equal(ui.ticks.children[0].textContent, '+18');
    assert.equal(parseFloat(ui.handle('2').style.top), 11);
    ui.graph.rect.height = 80; ui.view.paint();
    const positions = ui.ticks.children.map(tick => parseFloat(tick.style.top));
    for (let i = 1; i < positions.length; i++) assert.ok(positions[i] - positions[i - 1] >= 9);
    const horizontal = ui.lines.filter(line => line[0][1] === line[1][1] && line[0][0] === 0 && line[1][0] === 400);
    for (const line of horizontal) assert.ok(positions.some(y => Math.abs(y - Math.max(5, line[0][1])) < .001));
}, initial));

test('Absolute Filterpegel sind auf 18 dB begrenzt, auch bei abgesenktem Grundpegel', () => fixture(ui => {
    const level = () => ui.view.snapshot().gain + ui.view.snapshot().bands[1].gain;
    ui.graph.fire('contextmenu', { target: ui.handle('2') }); ui.change('output-gain', -60); ui.change('gain', 18);
    assert.equal(level(), 18);
    ui.graph.fire('pointerdown', { target: ui.handle('2') }); ui.win.fire('pointermove', { clientY: 120 });
    const moved = level(); assert.equal(moved, 18);
    ui.graph.fire('lostpointercapture'); ui.win.fire('mouseup', { clientY: 100 });
    const released = level(); assert.equal(released, moved); assert.equal(ui.view.snapshot().gain, -60);
    ui.win.fire('pointercancel'); assert.equal(level(), released);
    ui.graph.fire('keydown', { target: ui.handle('2'), key: 'ArrowUp' }); assert.equal(level(), 18);
    ui.graph.fire('contextmenu', { target: ui.handle('2') }); ui.change('gain', 120); assert.equal(level(), 18);
    ui.change('gain', -5.23); assert.ok(Math.abs(level() + 5) < 1e-8); assert.equal(Number(ui.gain.value), -5);
}, initial));

test('Grundpegel bleibt in seinen Grenzen; absolute Filterpegel bleiben bei Maus, Menue und Neustart erhalten', () => fixture(ui => {
    const levels = () => ui.view.snapshot().bands.map(band => band.gain + ui.view.snapshot().gain);
    const before = ui.view.snapshot(), expected = levels(), top = ui.handle('2').style.top;
    ui.output.fire('pointerdown'); ui.output.fire('lostpointercapture'); ui.win.fire('mouseup', { clientY: 170 });
    assert.equal(ui.view.snapshot().gain, -23); assert.deepEqual(levels(), expected); assert.equal(ui.handle('2').style.top, top);
    assert.deepEqual(ui.view.snapshot().highpass, before.highpass); assert.deepEqual(ui.view.snapshot().lowpass, before.lowpass);
    assert.equal(ui.output.attributes['aria-valuenow'], '-23');
    for (const gain of [-144, 48, -18, 0]) {
        ui.output.fire('contextmenu'); ui.change('output-gain', gain);
        assert.equal(ui.view.snapshot().gain, Math.max(-96, Math.min(18, gain))); assert.deepEqual(levels(), expected);
        const saved = ui.view.snapshot(); ui.view.restore(JSON.parse(JSON.stringify(saved))); assert.deepEqual(ui.view.snapshot(), saved);
    }
    ui.graph.fire('contextmenu', { target: ui.handle('2') }); ui.change('gain', 2.34);
    ui.change('output-gain', -120); assert.ok(Math.abs(levels()[1] - 2) < 1e-8);
    ui.graph.fire('contextmenu', { target: ui.handle('2') }); assert.equal(Number(ui.gain.value), 2);
    ui.reset.fire('click'); assert.equal(ui.view.snapshot().gain, 0); assert.equal(ui.view.snapshot().bypass, true);
}, initial));

test('Gesamtpegel unterstuetzt Abbruch, Tastatur und Doppelklick ohne Filterverluste', () => fixture(ui => {
    const before = ui.view.snapshot();
    for (const cancel of ['pointercancel', 'blur', 'Escape']) {
        ui.output.fire('pointerdown'); ui.win.fire('pointermove', { clientY: 180 });
        if (cancel === 'Escape') ui.output.fire('keydown', { key: 'Escape' }); else ui.win.fire(cancel);
        assert.deepEqual(ui.view.snapshot(), before);
    }
    ui.output.fire('keydown', { key: 'ArrowDown' }); assert.equal(ui.view.snapshot().gain, -1);
    ui.output.fire('keydown', { key: 'PageDown' }); assert.equal(ui.view.snapshot().gain, -6);
    ui.output.fire('dblclick'); assert.equal(ui.view.snapshot().gain, 0); assert.deepEqual(ui.view.snapshot().bands, before.bands);
}, initial));

test('Beide Breitengriffe steuern Notch-/Peak-Flanken vertikal ohne Frequenz- oder Breitenaenderung', () => {
    for (const key of ['1', '2']) for (const part of ['lower', 'upper']) fixture(ui => {
        ui.graph.fire('contextmenu', { target: ui.handle(key) });
        assert.equal(ui.slope.closest('label').hidden, false); ui.change('slope', 17.5);
        const before = ui.view.snapshot(), value = before.bands.find(row => String(row.id) === key);
        const handle = ui.handle(key, part), top = parseFloat(handle.style.top);
        // Auch beim Greifen am Rand des Buttons darf sich die Breite nicht verschieben.
        ui.graph.fire('pointerdown', { target: handle, clientX: 303 });
        ui.win.fire('pointermove', { clientX: 303, clientY: 160 });
        ui.graph.fire('lostpointercapture'); ui.win.fire('mouseup', { clientX: 303, clientY: 170 });
        const after = ui.view.snapshot().bands.find(row => String(row.id) === key);
        assert.ok(Math.abs(after.slope - 41) < 1e-10);
        assert.equal(after.bandwidth, value.bandwidth); assert.equal(after.frequency, value.frequency); assert.equal(after.gain, value.gain);
        assert.ok(Math.abs(parseFloat(ui.handle(key, part).style.top) - top - 23 / 1.14) < 1e-10);
        assert.equal(ui.handle(key, 'lower').style.top, ui.handle(key, 'upper').style.top);
        ui.win.fire('pointercancel'); assert.deepEqual(ui.view.snapshot().bands.find(row => String(row.id) === key), after);
        ui.graph.fire('keydown', { target: ui.handle(key, part), key: 'ArrowDown', shiftKey: true });
        assert.ok(Math.abs(ui.view.snapshot().bands.find(row => String(row.id) === key).slope - 42) < 1e-10);
        const width = ui.view.snapshot().bands.find(row => String(row.id) === key).bandwidth;
        ui.graph.fire('keydown', { target: ui.handle(key, part), key: 'ArrowRight' });
        assert.ok(ui.view.snapshot().bands.find(row => String(row.id) === key).bandwidth > width);
        assert.ok(Math.abs(ui.view.snapshot().bands.find(row => String(row.id) === key).slope - 42) < 1e-10);
    }, initial);
});

test('Breiten-/Flankenzuege brechen vollstaendig ab; Minus entfernt nur Notch/Peak', () => fixture(ui => {
    ui.graph.fire('contextmenu', { target: ui.handle('1') });
    const before = ui.view.snapshot(); assert.equal(ui.remove.disabled, false);
    for (const cancel of ['Escape', 'pointercancel', 'blur']) {
        ui.graph.fire('pointerdown', { target: ui.handle('1', 'lower') });
        ui.win.fire('pointermove', { clientX: 280, clientY: 175 });
        assert.notEqual(ui.view.snapshot().bands[0].slope, before.bands[0].slope);
        assert.notEqual(ui.view.snapshot().bands[0].bandwidth, before.bands[0].bandwidth);
        if (cancel === 'Escape') ui.graph.fire('keydown', { key: 'Escape' }); else ui.win.fire(cancel);
        assert.deepEqual(ui.view.snapshot(), before);
    }
    ui.graph.fire('contextmenu', { target: ui.handle('1') }); ui.remove.fire('click');
    assert.equal(ui.view.snapshot().bands.length, 1); assert.equal(ui.view.snapshot().bands[0].id, 2);
    assert.equal(ui.selection.value, 'lowpass');
    assert.equal(ui.remove.disabled, true); ui.remove.fire('click'); assert.equal(ui.view.snapshot().bands.length, 1);
    ui.change('selection', '2'); assert.equal(ui.remove.disabled, false); ui.remove.fire('click');
    assert.equal(ui.view.snapshot().bands.length, 0); assert.equal(ui.remove.disabled, true);
    assert.equal(ui.selection.value, 'lowpass');
}, initial));

test('Filterzentrum wechselt sofort ueber die Nulllinie zwischen Daempfung und Anhebung', () => {
    for (const release of ['pointerup', 'mouseup']) fixture(ui => {
        const node = ui.handle('1'), before = ui.view.snapshot().bands[0];
        assert.equal(node.textContent, 'F1'); assert.equal(ui.handle('2').textContent, 'F2');
        ui.graph.fire('pointerdown', { target: node }); ui.graph.fire('lostpointercapture');
        ui.win.fire(release, { clientY: 130 });
        assert.equal(ui.view.snapshot().bands[0].gain, 11); assert.strictEqual(ui.handle('1'), node);
        ui.graph.fire('pointerdown', { target: node }); ui.win.fire(release, { clientY: 180 });
        const cut = ui.view.snapshot().bands[0]; assert.equal(cut.gain, -23);
        assert.equal(cut.type, 'filter'); assert.equal(cut.frequency, before.frequency); assert.equal(cut.bandwidth, before.bandwidth);
        assert.equal(node.textContent, 'F1'); assert.ok(node.className.includes('cut'));
        ui.win.fire('pointercancel'); assert.deepEqual(ui.view.snapshot().bands[0], cut);
        ui.graph.fire('contextmenu', { target: node });
        assert.deepEqual(ui.selection.children.map(row => row.textContent), ['Tief', 'Hoch', 'Filter 1', 'Filter 2']);
        assert.equal(ui.gain.closest('label').hidden, false);
        ui.change('gain', 0); ui.graph.fire('keydown', { target: node, key: 'ArrowDown' });
        assert.equal(ui.view.snapshot().bands[0].gain, -1);
        ui.graph.fire('keydown', { target: node, key: 'ArrowUp' }); assert.equal(ui.view.snapshot().bands[0].gain, 0);
        ui.graph.fire('keydown', { target: node, key: 'ArrowUp' }); assert.equal(ui.view.snapshot().bands[0].gain, 1);
    }, initial);
});

test('Tiefe Daempfung laesst den unteren Rand bei -96 dB; Abbruch stellt die Filterwerte wieder her', () => fixture(ui => {
    ui.graph.fire('contextmenu', { target: ui.handle('1') }); ui.change('gain', -90);
    const before = ui.view.snapshot(), ticks = ui.ticks.children.map(tick => tick.dataset.db);
    ui.graph.fire('pointerdown', { target: ui.handle('1') }); ui.win.fire('pointermove', { clientY: 200 });
    assert.equal(ui.view.snapshot().bands[0].gain, -147);
    assert.deepEqual(ui.ticks.children.map(tick => tick.dataset.db), ticks);
    ui.win.fire('mouseup', { clientY: 200 });
    assert.deepEqual(ui.ticks.children.map(tick => tick.dataset.db), ticks);
    assert.equal(ui.ticks.children.at(-1).dataset.db, '-96');
    assert.ok(parseFloat(ui.handle('1').style.top) <= 90);
    ui.graph.fire('contextmenu', { target: ui.handle('1') }); ui.change('gain', -90);
    for (const cancel of ['pointercancel', 'blur', 'Escape']) {
        ui.graph.fire('pointerdown', { target: ui.handle('1') }); ui.win.fire('pointermove', { clientY: 20, clientX: 310 });
        assert.ok(ui.view.snapshot().bands[0].gain > 0);
        if (cancel === 'Escape') ui.graph.fire('keydown', { key: 'Escape' }); else ui.win.fire(cancel);
        assert.deepEqual(ui.view.snapshot(), before);
    }
}, initial));

test('T/H behalten senkrechte Flanken beim Ziehen und Laden; Menue schaltet in ganzen Schritten', () => {
    for (const key of ['highpass', 'lowpass']) fixture(ui => {
        ui.graph.fire('contextmenu', { target: ui.handle(key) }); ui.change('slope', '∞'); ui.change('gain', -24);
        const saved = ui.view.snapshot();
        ui.graph.fire('pointerdown', { target: ui.handle(key) });
        ui.win.fire('mouseup', { clientX: key === 'highpass' ? 350 : 250, clientY: 120 });
        assert.equal(ui.view.snapshot()[key].slope, 'vertical'); assert.ok(ui.view.snapshot()[key].attenuation < 0);
        assert.match(ui.handle(key).dataset.help, /Senkrecht/);
        ui.reset.fire('click'); ui.view.restore(saved); assert.deepEqual(ui.view.snapshot(), saved);
        ui.graph.fire('contextmenu', { target: ui.handle(key) }); assert.equal(ui.slope.value, 'Senkrecht');
        ui.change('slope', '117,5'); assert.equal(ui.view.snapshot()[key].slope, 118);
        ui.change('slope', '∞'); ui.slope.fire('keydown', { key: 'ArrowDown' });
        assert.equal(ui.view.snapshot()[key].slope, 767);
        ui.slope.fire('keydown', { key: 'ArrowUp' }); assert.equal(ui.view.snapshot()[key].slope, 768);
        ui.slope.fire('keydown', { key: 'ArrowUp' }); assert.equal(ui.view.snapshot()[key].slope, 'vertical');
        ui.graph.fire('keydown', { target: ui.handle(key), key: 'End' }); assert.equal(ui.view.snapshot()[key].attenuation, 96);
        ui.graph.fire('keydown', { target: ui.handle(key), key: 'Home' }); assert.equal(ui.view.snapshot()[key].attenuation, 0);
    }, initial);
});

test('Filter rastet leicht auf der sichtbaren Nulllinie ein; Alt und horizontale Bewegung bleiben exakt', () => fixture(ui => {
    const node = ui.handle('1');
    ui.graph.fire('contextmenu', { target: node }); ui.change('gain', 5);
    ui.graph.fire('pointerdown', { target: node }); ui.win.fire('pointermove', { clientY: 153 });
    assert.equal(ui.view.snapshot().bands[0].gain, 0);
    ui.graph.fire('lostpointercapture'); ui.win.fire('mouseup', { clientY: 153 }); assert.equal(ui.view.snapshot().bands[0].gain, 0);
    ui.graph.fire('pointerdown', { target: node }); ui.win.fire('mouseup', { clientY: 153 }); assert.equal(ui.view.snapshot().bands[0].gain, -3);
    ui.graph.fire('contextmenu', { target: node }); ui.change('gain', 5);
    ui.graph.fire('pointerdown', { target: node }); ui.win.fire('mouseup', { clientY: 153, altKey: true }); assert.equal(ui.view.snapshot().bands[0].gain, 2);
    ui.graph.fire('pointerdown', { target: node }); ui.win.fire('mouseup', { clientX: 310 }); assert.equal(ui.view.snapshot().bands[0].gain, 2);
    ui.graph.fire('contextmenu', { target: node }); ui.change('gain', -3); ui.change('output-gain', -18);
    ui.graph.fire('pointerdown', { target: node }); ui.win.fire('mouseup', { clientY: 148 }); assert.equal(ui.view.snapshot().bands[0].gain, 18);
    ui.graph.fire('contextmenu', { target: node }); ui.change('gain', .2); assert.ok(Math.abs(ui.view.snapshot().bands[0].gain + ui.view.snapshot().gain) < 1e-8);
}, initial));

test('Bandbreite bleibt sichtbar, ist nur fuer einzelne Filter bedienbar und verliert keine Werte', () => fixture(ui => {
    for (const key of ['highpass', 'lowpass', '1', 'highpass', '2']) {
        ui.graph.fire('contextmenu', { target: ui.handle(key) });
        const edge = ['highpass', 'lowpass'].includes(key);
        assert.equal(ui.bandwidth.closest('label').hidden, false); assert.equal(ui.bandwidth.disabled, edge);
        if (edge) {
            const before = ui.view.snapshot(); ui.change('bandwidth', 999); assert.deepEqual(ui.view.snapshot(), before);
        } else assert.equal(Number(ui.bandwidth.value), key === '1' ? 100 : 500);
    }
}, initial));

test('Staerkerer Snap gilt fuer Einzel- und Gesamtpegel, aus beiden Richtungen und beim sofortigen Loslassen', () => {
    for (const release of ['pointerup', 'mouseup']) for (const sign of [-1, 1]) fixture(ui => {
        const node = ui.handle('1'); ui.graph.fire('contextmenu', { target: node }); ui.change('gain', sign * 5.3);
        ui.graph.fire('pointerdown', { target: node }); ui.win.fire(release, { clientY: 150 + sign * 3 });
        assert.equal(ui.view.snapshot().bands[0].gain, 0); // 1.88 dB: ausserhalb der bisherigen 1.5 dB.
        ui.change('output-gain', sign * 5.3);
        ui.output.fire('pointerdown'); ui.output.fire('lostpointercapture'); ui.win.fire(release, { clientY: 150 + sign * 3 });
        assert.equal(ui.view.snapshot().gain, 0);
        ui.change('output-gain', sign * 5.3);
        ui.output.fire('pointerdown'); ui.win.fire(release, { clientY: 150 + sign * 3, altKey: true });
        assert.equal(ui.view.snapshot().gain, sign * 2);
        ui.output.fire('pointerdown'); ui.win.fire(release, { clientX: 310 }); assert.equal(ui.view.snapshot().gain, sign * 2);
        ui.change('output-gain', .25); assert.equal(ui.view.snapshot().gain, 0);
    }, initial);
});

test('Filterraster zeichnet auch unbeschriftete Frequenzlinien in allen Zoomstufen', () => fixture(ui => {
    for (const width of [400, 300.375, 619.75]) for (const bounds of [{ min: 50, max: 20000 }, { min: 150, max: 3000 }, { min: 2100, max: 2400 }]) {
        ui.graph.rect = { left: 100, top: 100, width, height: 120 };
        ui.zoom(bounds);
        assert.deepEqual(ui.lines.filter(([a, b]) => a[0] === b[0] && a[1] === 0 && b[1] === 100).map(([a]) => a[0]),
            audioFrequencyTicks(bounds, width).map(tick => tick.position * width));
    }
}));


test('Absolute Filterpegel bleiben auch in der Audiokurve stehen; Ganzzahlen gelten fuer Maus, Menue und Tastatur', () => fixture(ui => {
    for (const base of [-144, -96, -18, 30]) {
        ui.output.fire('contextmenu'); ui.change('output-gain', base);
        assert.ok(Math.abs(filterResponseDb(audioFilterSections(ui.view.snapshot()), 2000) + 12) < .02);
    }
    ui.graph.fire('contextmenu', { target: ui.handle('1') });
    ui.change('frequency', 2000.23); assert.equal(Number(ui.frequency.value), 2000);
    ui.change('gain', -12.34); ui.graph.fire('keydown', { target: ui.handle('1'), key: 'ArrowUp' });
    assert.ok(Math.abs(ui.view.snapshot().gain + ui.view.snapshot().bands[0].gain + 11) < 1e-8);
    ui.graph.fire('contextmenu', { target: ui.handle('highpass') }); ui.change('slope', 17.25);
    ui.slope.fire('keydown', { key: 'ArrowUp' }); assert.equal(ui.view.snapshot().highpass.slope, 18);
    ui.slope.fire('keydown', { key: 'ArrowDown' }); assert.equal(ui.view.snapshot().highpass.slope, 17);
    ui.change('output-gain', .25); ui.output.fire('pointerdown'); ui.win.fire('mouseup', { clientX: 310 }); assert.equal(ui.view.snapshot().gain, 0);
}, { bypass: false, bands: [{ id: 1, type: 'filter', frequency: 2000, bandwidth: 100, slope: 24, gain: -12 }] }));

test('Unterer Filterrand bleibt bei -96 dB, auch bei Grundpegel, tiefen Filtern, Laden und Hoehenaenderungen', () => fixture(ui => {
    const check = () => {
        const bottom = ui.ticks.children.at(-1);
        assert.equal(bottom.dataset.db, '-96');
        assert.equal(parseFloat(bottom.style.top), ui.graph.getBoundingClientRect().height - 20);
        assert.ok(ui.ticks.children.every(tick => Number(tick.dataset.db) >= -96));
    };
    check();
    for (const base of [-500, -120, 0, 60]) {
        ui.output.fire('contextmenu'); ui.change('output-gain', base);
        ui.graph.fire('contextmenu', { target: ui.handle('1') }); ui.change('gain', -300);
        check();
        ui.view.restore(JSON.parse(JSON.stringify(ui.view.snapshot()))); check();
        for (const height of [80, 120, 500]) {
            ui.graph.rect = { left: 100, top: 100, width: 400, height };
            ui.view.paint(); check();
        }
    }
}, initial));

test('RTTY-Favorit und Ziehen an der Y-Achse erhalten die Nutztoene auch waehrend der Bewegung', () => {
    const { filter } = fixedAudioFilterFavorites().filter(row => row.name.startsWith('RTTY')).at(-1), processor = new AudioFilterProcessor(48000);
    let sample = 0;
    const play = length => {
        const signal = Float32Array.from({ length }, (_, i) => .05 * (Math.sin(2 * Math.PI * 2125 * (sample + i) / 48000)
            + Math.sin(2 * Math.PI * 2295 * (sample + i) / 48000)));
        sample += length;
        return processor.process(signal, new Float32Array(length));
    };
    fixture(ui => {
        ui.view.restore(filter); play(48000);
        ui.output.fire('pointerdown', { clientY: 150 });
        for (const gain of [-19, -24, -48, -96, -66, -30, 18, -96, 0, filter.gain]) {
            ui.win.fire('pointermove', { clientY: 150 + (filter.gain - gain) * 100 / 114 });
            const [left, right] = play(960);
            assert.equal(ui.view.snapshot().gain, gain);
            assert.deepEqual(ui.view.snapshot().bands.map(band => band.gain + gain), [0, 0]);
            assert.ok(left.every(value => Number.isFinite(value) && Math.abs(value) < .15));
            assert.ok(right.every(value => value === 0));
        }
        ui.win.fire('mouseup', { clientY: 150 });
    }, undefined, value => processor.set(value));
});

test('RTTY-Grundpegel stoppt bei -96 und +18 dB mit Maus, Tastatur, Eingabe und Laden', () => {
    for (const { filter } of fixedAudioFilterFavorites().filter(row => row.name.startsWith('RTTY'))) fixture(ui => {
        const levels = () => ui.view.snapshot().bands.map(band => band.gain + ui.view.snapshot().gain);
        const before = ui.view.snapshot();
        ui.output.fire('pointerdown'); ui.win.fire('pointermove', { clientY: 1000 });
        assert.equal(ui.view.snapshot().gain, -96); assert.deepEqual(levels(), [0, 0]);
        ui.win.fire('pointermove', { clientY: 2000 });
        assert.equal(ui.view.snapshot().gain, -96); assert.deepEqual(levels(), [0, 0]);
        ui.win.fire('mouseup', { clientY: 2000 });
        ui.output.fire('keydown', { key: 'ArrowDown' }); ui.output.fire('keydown', { key: 'PageDown' });
        assert.equal(ui.view.snapshot().gain, -96); assert.deepEqual(levels(), [0, 0]);
        ui.output.fire('keydown', { key: 'ArrowUp' }); assert.equal(ui.view.snapshot().gain, -95);
        ui.output.fire('contextmenu'); ui.change('output-gain', -150);
        assert.equal(ui.view.snapshot().gain, -96); assert.equal(Number(ui['output-gain'].value), -96);
        ui.output.fire('pointerdown'); ui.win.fire('pointermove', { clientY: -1000 });
        assert.equal(ui.view.snapshot().gain, 18); assert.deepEqual(levels(), [0, 0]);
        ui.win.fire('mouseup', { clientY: -1000 });
        for (const key of ['ArrowUp', 'PageUp']) ui.output.fire('keydown', { key });
        assert.equal(ui.view.snapshot().gain, 18); assert.deepEqual(levels(), [0, 0]);
        ui.output.fire('contextmenu'); ui.change('output-gain', 500);
        assert.equal(ui.view.snapshot().gain, 18); assert.equal(Number(ui['output-gain'].value), 18);
        assert.equal(ui.output.attributes['aria-valuemin'], '-96'); assert.equal(ui.output.attributes['aria-valuemax'], '18');
        for (const gain of [-150, 100]) {
            ui.view.restore({ ...before, gain, bands: before.bands.map(band => ({ ...band, gain: -gain })) });
            assert.equal(ui.view.snapshot().gain, gain < 0 ? -96 : 18); assert.deepEqual(levels(), [0, 0]);
        }
        ui.output.fire('pointerdown'); ui.win.fire('pointermove', { clientY: 1000 });
        ui.output.fire('keydown', { key: 'Escape' }); assert.equal(ui.view.snapshot().gain, 18);
    }, filter);
});

test('HP/TP folgen nach dem Zoomen ihrer sichtbaren X-Position; vertikale Zuege und Abbruch erhalten Frequenzen', () => {
    for (const key of ['highpass', 'lowpass']) for (const release of ['mouseup', 'pointerup']) fixture(ui => {
        const bounds = { min: 1500, max: 3000 };
        ui.zoom(bounds); const before = ui.view.snapshot(), node = ui.handle(key);
        const startX = 100 + parseFloat(node.style.left), direction = key === 'highpass' ? 1 : -1;
        const dx = direction * 80, targetX = startX + dx;
        const expected = Math.round(bounds.min * (bounds.max / bounds.min) ** ((targetX - 100) / 400));
        ui.graph.fire('pointerdown', { target: node, clientX: startX });
        ui.win.fire(release, { clientX: startX, clientY: 170 });
        assert.equal(ui.view.snapshot()[key].frequency, before[key].frequency);
        const slope = ui.view.snapshot()[key].slope;
        ui.graph.fire('pointerdown', { target: node, clientX: startX });
        ui.win.fire('pointermove', { clientX: targetX });
        assert.equal(ui.view.snapshot()[key].frequency, expected);
        assert.ok(Math.abs(parseFloat(node.style.left) + 100 - targetX) < .25);
        ui.graph.fire('lostpointercapture'); ui.win.fire(release, { clientX: targetX });
        assert.equal(ui.view.snapshot()[key].frequency, expected); assert.equal(ui.view.snapshot()[key].slope, slope);
        ui.view.restore(before);
        ui.graph.fire('pointerdown', { target: node, clientX: startX }); ui.win.fire('pointermove', { clientX: targetX });
        ui.graph.fire('keydown', { key: 'Escape' }); assert.deepEqual(ui.view.snapshot(), before);
        const displayed = bounds.min * (bounds.max / bounds.min) ** ((startX - 100) / 400);
        ui.graph.fire('keydown', { target: node, key: direction > 0 ? 'ArrowRight' : 'ArrowLeft' });
        assert.equal(ui.view.snapshot()[key].frequency, Math.round(displayed + direction));
    }, initial);
});
