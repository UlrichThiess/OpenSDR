import test from 'node:test';
import assert from 'node:assert/strict';
import { initAudioFilterSplit } from '../src/audio-filter-layout.js';
import { initRfSplit } from '../src/rf-layout.js';
import { fitStack, moveStackSplit, stackSplitterEnabled } from '../src/stack-layout.js';
import { withAxisDom } from './helpers/axis-dom.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';
import { normalizePreferences } from '../src/preferences.js';

function audioOrRfAfterShrink(initial, kind) {
    return kind === 'audio' ? [...initial.slice(0, -1), 150] : [110, 170, 180];
}

function fixture(kind, run, saved) {
    withAxisDom(({ Element, window }) => {
        const audio = kind === 'audio', prefix = audio ? 'audio' : 'rf';
        const ids = [`${prefix}-views`, `${prefix}-plots`, `${prefix}-split`, `${prefix}-splitter`, `${prefix}-meter-height`, `${prefix}-meter-splitter`,
            ...(audio ? ['audio-stack', 'audio-filter-height', 'audio-filter-splitter'] : [])];
        const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
        for (const element of Object.values(elements)) { element.style = {}; element.classList.remove = () => {}; }
        const area = elements[audio ? 'audio-stack' : 'rf-views'], panel = new Element(); area.clientHeight = audio ? 762 : 553;
        area.closest = () => panel;
        elements[`${prefix}-split`].value = 50; elements[`${prefix}-meter-height`].value = 110;
        if (audio) elements['audio-filter-height'].value = 200;
        if (saved) for (const [id, value] of Object.entries(saved)) if (elements[id]) elements[id].value = value;
        document.getElementById = id => elements[id];
        const before = globalThis.ResizeObserver; let observer, writes = 0;
        globalThis.ResizeObserver = class { constructor(fn) { observer = fn; } observe() {} };
        try {
            const controller = (audio ? initAudioFilterSplit : initRfSplit)(() => writes++);
            run({ controller, window, area, elements, panel, writes: () => writes,
                splitters: [elements[`${prefix}-meter-splitter`], elements[`${prefix}-splitter`], ...(audio ? [elements['audio-filter-splitter']] : [])],
                resize(height) { area.clientHeight = height; observer(); },
                controls() { return Object.fromEntries(Object.entries(elements).filter(([, value]) => value.value !== undefined).map(([id, value]) => [id, Number(value.value)])); }
            });
        } finally { globalThis.ResizeObserver = before; }
    });
}

for (const kind of ['audio', 'rf']) {
    const minima = kind === 'audio' ? [72, 100, 100, 120] : [72, 120, 180];
    const gaps = kind === 'audio' ? 52 : 43, initial = minima.map((_, i) => i === 0 ? 110 : 200), total = initial.reduce((a, b) => a + b), height = total + gaps;
    test(`${kind}: Fenster schrumpft vom letzten Bereich bis zum Pegel, Wachstum nur unten`, () => fixture(kind, ui => {
        assert.deepEqual(ui.controller.rows(), initial);
        let remaining = total;
        const expected = [...initial];
        for (let i = initial.length - 1; i >= 0; i--) {
            remaining -= expected[i] - minima[i]; expected[i] = minima[i];
            ui.resize(remaining + gaps); assert.deepEqual(ui.controller.rows(), expected);
        }
        for (const splitter of ui.splitters) assert.equal(splitter.attributes['aria-disabled'], 'true');
        ui.resize(height); assert.deepEqual(ui.controller.rows(), [...minima.slice(0, -1), total - minima.slice(0, -1).reduce((a, b) => a + b)]);
        for (const splitter of ui.splitters) assert.equal(splitter.attributes['aria-disabled'], 'false');
        for (const [index, splitter] of ui.splitters.entries()) {
            const previous = ui.controller.rows(); splitter.fire('keydown', { key: 'ArrowDown' });
            assert.equal(ui.controller.rows()[index], previous[index] + 5);
            assert.equal(ui.controller.rows().at(-1), previous.at(-1) - 5);
        }
        const before = ui.controller.rows(); ui.resize(0); assert.deepEqual(ui.controller.rows(), before); ui.resize(height);
    }));
    for (let index = 0; index < minima.length - 1; index++) for (const release of ['pointerup', 'mouseup', 'pointermove']) {
        test(`${kind}: Trenner ${index} uebernimmt ${release} trotz Capture-Verlust`, () => fixture(kind, ui => {
            const splitter = ui.splitters[index], expected = [...initial]; expected[index] += 20; expected[index + 1] -= 20;
            splitter.fire('pointerdown', { clientY: 100 }); splitter.releasePointerCapture(1);
            ui.window.fire(release, { clientY: 120, buttons: 0 });
            assert.deepEqual(ui.controller.rows(), expected); assert.equal(ui.area.clientHeight, height);
            ui.window.fire('pointercancel'); assert.deepEqual(ui.controller.rows(), expected);
        }));
    }
    for (const cancel of ['Escape', 'pointercancel', 'blur']) test(`${kind}: ${cancel} stellt alle Bereiche wieder her`, () => fixture(kind, ui => {
        const splitter = ui.splitters.at(-1);
        splitter.fire('pointerdown', { clientY: 100 }); ui.window.fire('pointermove', { clientY: -1000 });
        assert.deepEqual(ui.controller.rows().slice(0, -1), minima.slice(0, -1));
        ui.window.fire('pointermove', { clientY: 100 }); assert.deepEqual(ui.controller.rows(), initial);
        ui.window.fire('pointermove', { clientY: -1000 });
        if (cancel === 'Escape') splitter.fire('keydown', { key: cancel }); else ui.window.fire(cancel);
        assert.deepEqual(ui.controller.rows(), initial);
        ui.window.fire('pointerup', { clientY: -1000 }); assert.deepEqual(ui.controller.rows(), initial);
    }));
    test(`${kind}: Pegelhoehe bleibt bei Maus, Tastatur und Fensterwachstum auf 165 begrenzt`, () => fixture(kind, ui => {
        const upper = ui.splitters[0];
        upper.fire('pointerdown', { clientY: 100 }); ui.window.fire('pointerup', { clientY: 100 }); assert.equal(ui.writes(), 0);
        upper.fire('pointerdown', { clientY: 100 }); ui.window.fire('pointermove', { clientY: 10000 });
        assert.deepEqual(ui.controller.rows(), [165, 145, ...initial.slice(2)]);
        assert.equal(upper.attributes['aria-valuemax'], '165');
        ui.window.fire('pointermove', { clientY: 100 }); ui.window.fire('pointerup', { clientY: 100 }); assert.deepEqual(ui.controller.rows(), initial);
        upper.fire('keydown', { key: 'PageDown' }); upper.fire('keydown', { key: 'PageDown' }); assert.equal(ui.controller.rows()[0], 165);
        ui.resize(height + 300); assert.equal(ui.controller.rows()[0], 165); assert.equal(ui.controller.rows().at(-1), 500);
        upper.fire('dblclick'); assert.equal(ui.controller.rows()[0], 110);
    }));
    test(`${kind}: Dock-Vorschauen erhalten alle Bereichshoehen ohne Speichern, nur die Ablage passt an`, () => fixture(kind, ui => {
        for (let attempt = 0; attempt < 8; attempt++) {
            ui.panel.fire('paneldockstart');
            for (const temporary of [height - 150, 100, height + 200, 200]) ui.resize(temporary);
            assert.deepEqual(ui.controller.rows(), initial); assert.equal(ui.writes(), 0);
            ui.resize(height); ui.panel.fire('paneldockend');
            assert.deepEqual(ui.controller.rows(), initial); assert.equal(ui.writes(), 0);
        }
        ui.panel.fire('paneldockstart'); ui.resize(height - 50); ui.panel.fire('paneldockend');
        assert.deepEqual(ui.controller.rows(), audioOrRfAfterShrink(initial, kind)); assert.equal(ui.writes(), 1);
    }));
    test(`${kind}: Aeusserer Abbruch stellt neben Fensterhoehe die gesamte Aufteilung wieder her`, () => fixture(kind, ui => {
        ui.panel.fire('panelresizestart'); ui.resize(height - 200);
        ui.area.clientHeight = height; ui.panel.fire('panelresizecancel'); assert.deepEqual(ui.controller.rows(), initial);
        ui.panel.fire('panelresizestart'); ui.resize(height - 200); ui.panel.fire('panelresizeend'); ui.resize(height);
        assert.notDeepEqual(ui.controller.rows(), initial);
    }));
    test(`${kind}: Groessenaenderung beendet laufenden Zug; Sicherung stellt alle Hoehen wieder her`, () => {
        let saved, expected;
        fixture(kind, ui => {
            ui.splitters.at(-1).fire('pointerdown', { clientY: 100 }); ui.window.fire('pointermove', { clientY: -100 });
            ui.resize(height - 50); assert.deepEqual(ui.controller.rows(), audioOrRfAfterShrink(initial, kind));
            ui.window.fire('pointerup', { clientY: -100 }); ui.resize(height);
            ui.splitters[0].fire('keydown', { key: 'ArrowUp' });
            saved = parseBackup(JSON.stringify(createBackup({ preferences: { controls: ui.controls() } })), createBackup({})).preferences.controls;
            expected = ui.controller.rows();
        });
        fixture(kind, ui => ui.controller.rows().forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < .02)), saved);
    });
}

test('Stapel erhaelt Summe sowie Mindest- und Pegelhoechsthoehen bei beliebigen Zuegen', () => {
    for (const minima of [[72, 120, 180], [72, 100, 100, 120]]) {
        for (let total = 400; total <= 2000; total += 17) for (const delta of [-3000, -30, 0, 43, 3000]) for (let index = 0; index < minima.length - 1; index++) {
            const rows = fitStack(minima.map(() => 300), total, minima, [165]);
            const next = moveStackSplit(rows, minima, index, delta, [165]);
            assert.ok(Math.abs(next.reduce((a, b) => a + b) - total) < 1e-8);
            next.forEach((value, i) => assert.ok(value >= minima[i])); assert.ok(next[0] <= 165);
        }
    }
    assert.equal(stackSplitterEnabled([72, 100, 120], [72, 100, 120], 0), false);
    assert.equal(stackSplitterEnabled([72, 100, 500], [72, 100, 120], 0, [72]), false);
    assert.equal(stackSplitterEnabled([72, 100, 500], [72, 100, 120], 0), true);
});

test('Alte und ungueltige Pegelhoehen werden beim Laden auf 72 bis 165 Pixel begrenzt', () => {
    for (const id of ['audio-meter-height', 'rf-meter-height']) {
        assert.equal(normalizePreferences({}).controls[id], 110);
        assert.equal(normalizePreferences({ controls: { [id]: 2000 } }).controls[id], 165);
        assert.equal(normalizePreferences({ controls: { [id]: 0 } }).controls[id], 72);
        fixture(id.startsWith('audio') ? 'audio' : 'rf', ui => assert.equal(ui.controller.rows()[0], 165), { [id]: 2000 });
    }
});

test('Signal-Reset setzt die Aufteilung bei gleicher Fensterhoehe erneut auf 1:2', () => fixture('rf', ui => {
    ui.resize(753);
    ui.splitters[1].fire('keydown', { key: 'PageDown' });
    ui.controller.reset();
    const [meter,spectrum,waterfall] = ui.controller.rows();
    assert.equal(meter, 110);
    assert.ok(Math.abs(spectrum - 200) < 1e-8);
    assert.ok(Math.abs(waterfall - 400) < 1e-8);
    assert.equal(ui.controls()['rf-split'], 100 / 3);
    ui.splitters[1].fire('keydown', { key: 'PageUp' });
    ui.splitters[1].fire('dblclick');
    assert.deepEqual(ui.controller.rows(), [110,200,400]);
    ui.resize(415);
    ui.controller.reset();
    assert.deepEqual(ui.controller.rows(), [72,120,180]);
}));
