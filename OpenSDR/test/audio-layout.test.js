import test from 'node:test';
import assert from 'node:assert/strict';
import { initAudioFilterSplit } from '../src/audio-filter-layout.js';
import { initRfSplit } from '../src/rf-layout.js';
import { fitStack, moveStackSplit, stackSplitterEnabled } from '../src/stack-layout.js';
import { withAxisDom } from './helpers/axis-dom.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

function fixture(kind, run, saved) {
    withAxisDom(({ Element, window }) => {
        const audio = kind === 'audio', prefix = audio ? 'audio' : 'rf';
        const ids = [`${prefix}-views`, `${prefix}-plots`, `${prefix}-split`, `${prefix}-splitter`,
            audio ? 'audio-filter-height' : 'rf-meter-height', audio ? 'audio-filter-splitter' : 'rf-meter-splitter'];
        const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
        for (const element of Object.values(elements)) { element.style = {}; element.classList.remove = () => {}; }
        const area = elements[`${prefix}-views`], plots = elements[`${prefix}-plots`], panel = new Element(); area.clientHeight = 643;
        area.closest = () => panel;
        elements[`${prefix}-split`].value = 50;
        elements[audio ? 'audio-filter-height' : 'rf-meter-height'].value = 200;
        if (saved) for (const [id, value] of Object.entries(saved)) if (elements[id]) elements[id].value = value;
        document.getElementById = id => elements[id];
        const before = globalThis.ResizeObserver; let observer, writes = 0;
        globalThis.ResizeObserver = class { constructor(fn) { observer = fn; } observe() {} };
        try {
            const controller = (audio ? initAudioFilterSplit : initRfSplit)(() => writes++);
            run({ controller, window, area, plots, elements, panel, writes: () => writes,
                splitters: audio ? [elements['audio-splitter'], elements['audio-filter-splitter']] : [elements['rf-meter-splitter'], elements['rf-splitter']],
                resize(height) { area.clientHeight = height; observer(); },
                controls() { return Object.fromEntries(Object.entries(elements).filter(([, value]) => value.value !== undefined).map(([id, value]) => [id, Number(value.value)])); }
            });
        } finally { globalThis.ResizeObserver = before; }
    });
}

for (const kind of ['audio', 'rf']) {
    const minima = kind === 'audio' ? [100, 100, 120] : [72, 120, 100];
    test(`${kind}: Aeusserer Abbruch stellt neben Fensterhoehe die drei Bereiche wieder her`, () => fixture(kind, ui => {
        ui.panel.fire('panelresizestart'); ui.resize(443);
        ui.area.clientHeight = 643; ui.panel.fire('panelresizecancel');
        assert.deepEqual(ui.controller.rows(), [200, 200, 200]);
        ui.panel.fire('panelresizestart'); ui.resize(443); ui.panel.fire('panelresizeend'); ui.resize(643);
        assert.notDeepEqual(ui.controller.rows(), [200, 200, 200]);
    }));
    test(`${kind}: Fenster schrumpft unten nach oben; Wachstum vergroessert nur unten`, () => fixture(kind, ui => {
        assert.deepEqual(ui.controller.rows(), [200, 200, 200]);
        ui.resize(593); assert.deepEqual(ui.controller.rows(), [200, 200, 150]);
        ui.resize(493); assert.deepEqual(ui.controller.rows(), [200, 250 - minima[2], minima[2]]);
        ui.resize(393); assert.deepEqual(ui.controller.rows(), [350 - minima[1] - minima[2], minima[1], minima[2]]);
        assert.equal(ui.splitters[1].attributes['aria-disabled'], 'true');
        ui.resize(minima.reduce((a, b) => a + b) + 43); assert.deepEqual(ui.controller.rows(), minima);
        assert.equal(ui.splitters[0].attributes['aria-disabled'], 'true');
        ui.resize(643); assert.deepEqual(ui.controller.rows(), [minima[0], minima[1], 600 - minima[0] - minima[1]]);
        ui.resize(0); assert.deepEqual(ui.controller.rows(), [minima[0], minima[1], 600 - minima[0] - minima[1]]);
        ui.resize(643); assert.equal(ui.controller.rows().reduce((a, b) => a + b), 600);
    }));
    for (const index of [0, 1]) for (const release of ['pointerup', 'mouseup', 'pointermove']) {
        test(`${kind}: Trenner ${index} uebernimmt ${release} trotz Capture-Verlust`, () => fixture(kind, ui => {
            const splitter = ui.splitters[index];
            splitter.fire('pointerdown', { clientY: 100 }); splitter.releasePointerCapture(1);
            ui.window.fire(release, { clientY: 130, buttons: 0 });
            assert.deepEqual(ui.controller.rows(), index === 0 ? [230, 170, 200] : [200, 230, 170]);
            assert.equal(ui.area.clientHeight, 643);
            ui.window.fire('pointercancel'); assert.deepEqual(ui.controller.rows(), index === 0 ? [230, 170, 200] : [200, 230, 170]);
        }));
    }
    for (const cancel of ['Escape', 'pointercancel', 'blur']) test(`${kind}: ${cancel} stellt alle Bereiche wieder her`, () => fixture(kind, ui => {
        const splitter = ui.splitters[1];
        splitter.fire('pointerdown', { clientY: 100 }); ui.window.fire('pointermove', { clientY: -200 });
        assert.deepEqual(ui.controller.rows(), [minima[0], minima[1], 600 - minima[0] - minima[1]]);
        ui.window.fire('pointermove', { clientY: 100 }); assert.deepEqual(ui.controller.rows(), [200, 200, 200]);
        ui.window.fire('pointermove', { clientY: -200 });
        if (cancel === 'Escape') splitter.fire('keydown', { key: cancel }); else ui.window.fire(cancel);
        assert.deepEqual(ui.controller.rows(), [200, 200, 200]);
        ui.window.fire('pointerup', { clientY: -200 }); assert.deepEqual(ui.controller.rows(), [200, 200, 200]);
    }));
    test(`${kind}: reine Klicks schreiben nichts; Tastatur, Grenze und Rueckziehen funktionieren`, () => fixture(kind, ui => {
        const [upper, lower] = ui.splitters;
        lower.fire('pointerdown', { clientY: 100 }); ui.window.fire('pointerup', { clientY: 100 }); assert.equal(ui.writes(), 0);
        upper.fire('keydown', { key: 'ArrowDown' }); assert.deepEqual(ui.controller.rows(), [205, 195, 200]);
        lower.fire('pointerdown', { clientY: 100 }); ui.window.fire('pointermove', { clientY: -1000 });
        assert.deepEqual(ui.controller.rows(), [minima[0], minima[1], 600 - minima[0] - minima[1]]);
        assert.equal(upper.attributes['aria-disabled'], 'true');
        ui.window.fire('pointermove', { clientY: 100 }); ui.window.fire('pointerup', { clientY: 100 });
        assert.deepEqual(ui.controller.rows(), [205, 195, 200]);
    }));
    test(`${kind}: Groessenaenderung beendet laufenden Zug; gespeicherte Aufteilung ueberlebt Sicherung`, () => {
        let saved, expected;
        fixture(kind, ui => {
            ui.splitters[1].fire('pointerdown', { clientY: 100 }); ui.window.fire('pointermove', { clientY: -100 });
            ui.resize(543); assert.deepEqual(ui.controller.rows(), fitStack([200, 200, 200], 500, minima));
            ui.window.fire('pointerup', { clientY: -100 });
            ui.resize(643);
            saved = parseBackup(JSON.stringify(createBackup({ preferences: { controls: ui.controls() } })), createBackup({})).preferences.controls;
            expected = ui.controller.rows();
        });
        fixture(kind, ui => ui.controller.rows().forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < .02)), saved);
    });
}

test('Stapel bleibt bei beliebigen Hoehen und Zuegen begrenzt und erhaelt die Summe', () => {
    for (let total = 320; total <= 2000; total += 17) for (const delta of [-3000, -30, 0, 43, 3000]) for (const index of [0, 1]) {
        const minima = [100, 100, 120], rows = fitStack([200, 200, 200], total, minima);
        const next = moveStackSplit(rows, minima, index, delta);
        assert.ok(Math.abs(next.reduce((a, b) => a + b) - total) < 1e-8);
        next.forEach((value, i) => assert.ok(value >= minima[i]));
    }
    assert.equal(stackSplitterEnabled([100, 100, 500], [100, 100, 120], 0), false);
});
