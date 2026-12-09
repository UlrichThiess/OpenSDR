import test from 'node:test';
import assert from 'node:assert/strict';
import { initAudioSplit } from '../src/audio-layout.js';
import { initAudioFilterSplit } from '../src/audio-filter-layout.js';
import { withAxisDom } from './helpers/axis-dom.js';
import { normalizePreferences, preferencesKey } from '../src/preferences.js';
import { createLocalSettings } from '../src/settings-storage.js';

function fixture(height, percentage, run) {
    withAxisDom(({ Element, window }) => {
        const area = new Element(), splitter = new Element(), input = new Element();
        area.style = {}; splitter.classList.remove = () => {};
        area.clientHeight = height; input.value = percentage;
        let panelHeight = height + 311;
        const panel = { getBoundingClientRect: () => ({ height: panelHeight }) }; area.closest = () => panel;
        const oldObserver = globalThis.ResizeObserver; let resize, writes = 0;
        document.getElementById = id => ({ 'audio-plots': area, 'audio-splitter': splitter, 'audio-split': input })[id];
        globalThis.ResizeObserver = class { constructor(callback) { resize = callback; } observe() {} };
        try {
            initAudioSplit(() => writes++);
            run({ area, splitter, input, window, resize: next => { area.clientHeight = next; panelHeight = next + 311; resize(); },
                setPanelHeight: next => { panelHeight = next; resize(); }, writes: () => writes });
        } finally { if (oldObserver) globalThis.ResizeObserver = oldObserver; else delete globalThis.ResizeObserver; }
    });
}

test('Audio-Trenner sperrt bei Mindesthoehe alle Eingaben und behaelt die gespeicherte Aufteilung', () => {
    for (const height of [0, 227, 236]) fixture(height, 70, ({ area, splitter, input, resize, writes }) => {
        assert.equal(splitter.attributes['aria-disabled'], 'true'); assert.equal(splitter.tabIndex, -1);
        splitter.fire('pointerdown', { clientY: 100 }); splitter.fire('pointermove', { clientY: 300 }); splitter.fire('pointerup', { clientY: 300 });
        for (const key of ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home']) splitter.fire('keydown', { key });
        splitter.fire('dblclick');
        assert.equal(input.value, 70); assert.equal(writes(), 0); assert.equal(splitter.pointer, undefined);
        resize(834);
        assert.equal(splitter.attributes['aria-disabled'], 'false'); assert.equal(splitter.tabIndex, 0);
        assert.equal(area.style.gridTemplateRows, '560px 34px 240px');
        splitter.fire('keydown', { key: 'ArrowDown' }); assert.equal(input.value, 72);
        splitter.fire('dblclick'); assert.equal(input.value, 50);
    });
});

test('Audio-Trenner bricht beim Verkleinern einen laufenden Zug ab und verhindert Aenderungen durch blossen Klick', () => {
    fixture(834, 70, ({ splitter, input, resize, writes }) => {
        splitter.fire('pointerdown', { clientY: 100 }); splitter.fire('pointerup', { clientY: 100 });
        assert.equal(writes(), 0);
        splitter.fire('pointerdown', { clientY: 100 }); splitter.fire('pointermove', { clientY: 180 });
        assert.equal(input.value, 80);
        resize(227); assert.equal(input.value, 70); assert.equal(splitter.pointer, null);
        splitter.fire('pointerup', { clientY: 200 }); assert.equal(input.value, 70);
        resize(834); assert.equal(splitter.attributes['aria-valuenow'], '70');
    });
});


test('Audio-Trenner wird beim Vergroessern sofort aktiv und behaelt Zuege trotz Capture-Verlust', () => {
    for (const release of ['pointerup', 'mouseup', 'pointermove']) fixture(834, 50, ({ area, splitter, input, window, setPanelHeight }) => {
        setPanelHeight(547); assert.equal(splitter.attributes['aria-disabled'], 'true');
        setPanelHeight(548); assert.equal(splitter.attributes['aria-disabled'], 'false');
        splitter.fire('pointerdown', { clientY: 100 }); splitter.releasePointerCapture(1);
        window.fire(release, { clientY: 180, buttons: 0 });
        assert.equal(input.value, 60); assert.equal(area.style.gridTemplateRows, '480px 34px 320px');
        window.fire('pointercancel'); assert.equal(input.value, 60);
        splitter.fire('pointerdown', { clientY: 100 }); window.fire('pointermove', { clientY: 180 });
        window.fire('blur'); assert.equal(input.value, 60);
        splitter.fire('pointerdown', { clientY: 100 }); window.fire('pointermove', { clientY: 180 });
        setPanelHeight(547); assert.equal(input.value, 60);
    });
});

function coupledFixture(height, preferred, percentage, run, save = () => {}) {
    withAxisDom(({ Element, window }) => {
        const ids = ['audio-plots', 'audio-splitter', 'audio-split', 'audio-views', 'audio-filter-splitter', 'audio-filter-height'];
        const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
        const views = elements['audio-views'], plots = elements['audio-plots'];
        for (const element of Object.values(elements)) { element.style = {}; element.classList.remove = () => {}; }
        views.clientHeight = height; elements['audio-filter-height'].value = String(preferred); elements['audio-split'].value = percentage;
        let panelHeight = height + 184;
        const panel = { getBoundingClientRect: () => ({ height: panelHeight }) };
        views.closest = plots.closest = () => panel;
        Object.defineProperty(plots, 'clientHeight', { get: () => parseFloat(views.style.gridTemplateRows) || 0 });
        document.getElementById = id => elements[id];
        const old = globalThis.ResizeObserver, callbacks = []; let writes = 0;
        globalThis.ResizeObserver = class { constructor(fn) { callbacks.push(fn); } observe() {} };
        try {
            const persist = () => {
                writes++; save({ 'audio-filter-height': Number(elements['audio-filter-height'].value), 'audio-split': Number(elements['audio-split'].value) });
            };
            const filters = initAudioFilterSplit(persist);
            initAudioSplit(persist, filters);
            const resize = next => { views.clientHeight = next; panelHeight = next + 184; callbacks.forEach(fn => fn()); };
            run({ views, plots, filterSplitter: elements['audio-filter-splitter'], splitter: elements['audio-splitter'], input: elements['audio-split'], filterInput: elements['audio-filter-height'],
                window, resize, notify: () => callbacks.forEach(fn => fn()), writes: () => writes });
        } finally { if (old) globalThis.ResizeObserver = old; else delete globalThis.ResizeObserver; }
    });
}

test('Beide Audio-Hoehenregler speichern nach dem Loslassen und stellen die Positionen beim Neustart wieder her', () => {
    const data = new Map(), storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
    const settings = createLocalSettings(); let expected;
    coupledFixture(800, 353, 50, ui => {
        ui.splitter.fire('pointerdown', { clientY: 100 }); ui.window.fire('mouseup', { clientY: 180 });
        ui.filterSplitter.fire('pointerdown', { clientY: 300 }); ui.window.fire('mouseup', { clientY: 270 });
        const saved = settings.readLocal(preferencesKey, null, storage);
        assert.equal(saved.controls['audio-filter-height'], Number(ui.filterInput.value));
        assert.equal(saved.controls['audio-split'], Number(ui.input.value));
        expected = [ui.views.style.gridTemplateRows, ui.plots.style.gridTemplateRows];
    }, controls => assert.equal(settings.writeLocal(preferencesKey, normalizePreferences({ controls }), storage), true));
    const saved = normalizePreferences(createLocalSettings().readLocal(preferencesKey, null, storage));
    coupledFixture(800, saved.controls['audio-filter-height'], saved.controls['audio-split'], ui => {
        assert.deepEqual([ui.views.style.gridTemplateRows, ui.plots.style.gridTemplateRows], expected);
        assert.equal(ui.writes(), 0);
    });
});

test('Schon ein Pixel ueber Mindesthoehe erlaubt Spektrumvergroesserung auf Kosten des Filters', () => coupledFixture(363, 153, 50, ui => {
    assert.equal(ui.splitter.attributes['aria-disabled'], 'true'); ui.resize(364);
    assert.equal(ui.plots.clientHeight, 234); assert.equal(ui.splitter.attributes['aria-disabled'], 'false');
    ui.splitter.fire('pointerdown', { clientY: 100 }); ui.window.fire('mouseup', { clientY: 101 });
    assert.equal(Number(ui.filterInput.value), 120); assert.equal(ui.plots.clientHeight, 235);
    const [spectrum, , waterfall] = ui.plots.style.gridTemplateRows.split(' ').map(parseFloat);
    assert.ok(Math.abs(spectrum - 101) < .01); assert.ok(waterfall >= 100); assert.ok(ui.writes() > 0);
}));

test('Spektrum tauscht sofort nur mit dem Filter Hoehe und stoppt an dessen Minimum', () => {
    for (const release of ['pointerup', 'mouseup']) coupledFixture(800, 353, 50, ui => {
        const heights = () => ui.plots.style.gridTemplateRows.split(' ').map(parseFloat);
        const before = heights();
        ui.splitter.fire('pointerdown', { clientY: 100 }); ui.window.fire('pointermove', { clientY: 200 }); ui.notify();
        assert.equal(Number(ui.filterInput.value), 253);
        assert.ok(Math.abs(heights()[0] - before[0] - 100) < .001); assert.ok(Math.abs(heights()[2] - before[2]) < .001);
        ui.splitter.releasePointerCapture(1); ui.window.fire(release, { clientY: 245 });
        assert.equal(Number(ui.filterInput.value), 208);
        assert.ok(Math.abs(heights()[0] - before[0] - 145) < .001); assert.ok(Math.abs(heights()[2] - before[2]) < .001);
        ui.window.fire('pointercancel'); assert.equal(Number(ui.filterInput.value), 208);
        ui.splitter.fire('pointerdown', { clientY: 100 }); ui.window.fire('mouseup', { clientY: 500 });
        assert.equal(Number(ui.filterInput.value), 120);
        assert.ok(Math.abs(heights()[2] - before[2]) < .001);
        ui.splitter.fire('pointerdown', { clientY: 100 }); ui.window.fire('mouseup', { clientY: -500 });
        assert.ok(Math.abs(heights()[0] - 100) < .001); assert.ok(Math.abs(heights()[2] - before[2]) < .001);
    });
});

test('Zurueckziehen und Abbruch stellen auch die mitbewegte Filterhoehe wieder her', () => {
    for (const cancel of ['Escape', 'pointercancel', 'blur']) coupledFixture(800, 353, 50, ui => {
        const before = ui.plots.style.gridTemplateRows;
        ui.splitter.fire('pointerdown', { clientY: 100 }); ui.window.fire('pointermove', { clientY: 240 });
        assert.equal(Number(ui.filterInput.value), 213);
        ui.window.fire('pointermove', { clientY: 100 }); assert.equal(Number(ui.filterInput.value), 353);
        ui.window.fire('pointermove', { clientY: 240 });
        if (cancel === 'Escape') ui.splitter.fire('keydown', { key: 'Escape' }); else ui.window.fire(cancel);
        assert.equal(Number(ui.filterInput.value), 353); assert.equal(Number(ui.input.value), 50);
        assert.equal(ui.plots.style.gridTemplateRows, before);
        ui.window.fire('mouseup', { clientY: 240 }); assert.equal(Number(ui.input.value), 50);
    });
});

test('Unterer Trenner verkleinert erst den Wasserfall, danach das Spektrum bis zu beiden Mindesthoehen', () => {
    for (const release of ['pointerup', 'mouseup']) coupledFixture(600, 153, 50, ui => {
        const heights = () => ui.plots.style.gridTemplateRows.split(' ').map(parseFloat);
        const before = heights();
        ui.filterSplitter.fire('pointerdown', { clientY: 100 }); ui.filterSplitter.releasePointerCapture(1);
        ui.window.fire(release, { clientY: 130 }); ui.notify();
        assert.equal(Number(ui.filterInput.value), 123); assert.equal(heights()[0], before[0]);
        assert.ok(Math.abs(heights()[2] - before[2] - 30) < .001);
        ui.window.fire('pointercancel'); assert.equal(heights()[0], before[0]);
        ui.filterSplitter.fire('pointerdown', { clientY: 100 }); ui.window.fire('mouseup', { clientY: -500 });
        assert.equal(heights()[0], 100); assert.ok(Math.abs(heights()[2] - 100) < .001);
        assert.equal(Number(ui.filterInput.value), 357);
        ui.filterSplitter.fire('dblclick'); assert.ok(Math.abs(heights()[0] - 100) < .001); assert.equal(Number(ui.filterInput.value), 120);
    });
});

test('Unterer Trenner folgt beim Uebergang und Zurueckziehen der Maus ohne Sprung oder Hoehenverlust', () => {
    for (const release of ['pointerup', 'mouseup', 'pointermove']) coupledFixture(600, 153, 50, ui => {
        const heights = () => ui.plots.style.gridTemplateRows.split(' ').map(parseFloat);
        const check = (filter, spectrum, waterfall) => {
            assert.equal(Number(ui.filterInput.value), filter);
            assert.ok(Math.abs(heights()[0] - spectrum) < .001); assert.ok(Math.abs(heights()[2] - waterfall) < .001);
        };
        ui.filterSplitter.fire('pointerdown', { clientY: 100 });
        for (const [y, filter, spectrum, waterfall] of [[50, 203, 202, 152], [-2, 255, 202, 100], [-32, 285, 172, 100],
            [-500, 357, 100, 100], [-32, 285, 172, 100], [-2, 255, 202, 100], [50, 203, 202, 152], [100, 153, 202, 202]]) {
            ui.window.fire('pointermove', { clientY: y }); ui.notify(); check(filter, spectrum, waterfall);
        }
        ui.filterSplitter.releasePointerCapture(1);
        ui.window.fire(release, { clientY: -32, buttons: 0 }); check(285, 172, 100);
        ui.window.fire('pointercancel'); check(285, 172, 100);
    });
});

test('Abbruch am unteren Trenner stellt beide gespeicherten Hoehen und die Spektrumaufteilung wieder her', () => {
    for (const cancel of ['Escape', 'pointercancel', 'blur']) coupledFixture(600, 153, 35, ui => {
        const before = ui.plots.style.gridTemplateRows;
        ui.filterSplitter.fire('pointerdown', { clientY: 100 }); ui.window.fire('pointermove', { clientY: -100 }); ui.notify();
        assert.equal(Number(ui.filterInput.value), 353); assert.notEqual(Number(ui.input.value), 35);
        if (cancel === 'Escape') ui.filterSplitter.fire('keydown', { key: 'Escape' }); else ui.window.fire(cancel);
        assert.equal(Number(ui.filterInput.value), 153); assert.equal(Number(ui.input.value), 35); assert.equal(ui.plots.style.gridTemplateRows, before);
        ui.window.fire('mouseup', { clientY: 130 }); assert.equal(Number(ui.filterInput.value), 153);
    });
});

test('Fensterhoehe geht vollstaendig an den Filter; beide Diagramme bleiben auch nach Bedienung gleich hoch', () => {
    coupledFixture(600, 153, 35, ui => {
        const heights = () => ui.plots.style.gridTemplateRows.split(' ').map(parseFloat);
        const check = (before, extra, filter) => {
            ui.resize(extra); ui.notify();
            assert.ok(Math.abs(heights()[0] - before[0]) < .001);
            assert.ok(Math.abs(heights()[2] - before[2]) < .001);
            assert.equal(Number(ui.filterInput.value), filter);
        };
        check(heights(), 850, 403);
        ui.splitter.fire('pointerdown', { clientY: 100 }); ui.window.fire('mouseup', { clientY: 180 });
        assert.equal(Number(ui.filterInput.value), 323);
        check(heights(), 1000, 473);
        ui.filterSplitter.fire('pointerdown', { clientY: 100 }); ui.window.fire('mouseup', { clientY: 150 });
        assert.equal(Number(ui.filterInput.value), 423);
        check(heights(), 750, 173);
        ui.resize(363); assert.equal(Number(ui.filterInput.value), 120);
        assert.equal(heights()[0], 100); assert.equal(heights()[2], 100);
        check(heights(), 600, 357);
    });
});

test('Tastatur und Zuruecksetzen lassen den jeweils anderen Anzeigebereich stehen', () => {
    coupledFixture(800, 353, 35, ui => {
        const heights = () => ui.plots.style.gridTemplateRows.split(' ').map(parseFloat);
        const waterfall = heights()[2];
        for (const key of ['ArrowDown', 'PageDown', 'ArrowUp', 'PageUp', 'Home']) {
            ui.splitter.fire('keydown', { key }); ui.notify();
            assert.ok(Math.abs(heights()[2] - waterfall) < .001);
        }
        ui.splitter.fire('dblclick'); assert.ok(Math.abs(heights()[2] - waterfall) < .001);
        const spectrum = heights()[0];
        for (const key of ['ArrowDown', 'PageDown', 'ArrowUp', 'PageUp', 'Home']) {
            ui.filterSplitter.fire('keydown', { key }); ui.notify();
            assert.ok(Math.abs(heights()[0] - spectrum) < .001);
        }
    });
});

test('Fenstergroesse waehrend eines Zugs bricht ab und weist die Mehrhoehe trotzdem nur dem Filter zu', () => {
    for (const control of ['splitter', 'filterSplitter']) coupledFixture(800, 353, 35, ui => {
        const before = ui.plots.style.gridTemplateRows;
        ui[control].fire('pointerdown', { clientY: 100 }); ui.window.fire('pointermove', { clientY: 130 });
        ui.resize(900); ui.notify();
        assert.equal(ui[control].pointer, null);
        assert.equal(Number(ui.filterInput.value), 453);
        assert.equal(ui.plots.style.gridTemplateRows, before);
        ui.window.fire('mouseup', { clientY: 150 }); assert.equal(ui.plots.style.gridTemplateRows, before);
    });
});

test('Einklappen und Aufklappen behalten alle Audiohoehen', () => coupledFixture(800, 353, 35, ui => {
    const before = ui.plots.style.gridTemplateRows;
    ui.resize(0); ui.notify(); ui.resize(800); ui.notify();
    assert.equal(Number(ui.filterInput.value), 353); assert.equal(ui.plots.style.gridTemplateRows, before);
}));
