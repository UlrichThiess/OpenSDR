import test from 'node:test';
import assert from 'node:assert/strict';
import { initAudioSplit } from '../src/audio-layout.js';
import { withAxisDom } from './helpers/axis-dom.js';

function fixture(height, percentage, run) {
    withAxisDom(({ Element, window }) => {
        const area = new Element(), splitter = new Element(), input = new Element();
        area.style = {}; splitter.classList.remove = () => {};
        area.clientHeight = height; input.value = percentage;
        let panelHeight = height + 344;
        const panel = { getBoundingClientRect: () => ({ height: panelHeight }) }; area.closest = () => panel;
        const oldObserver = globalThis.ResizeObserver; let resize, writes = 0;
        document.getElementById = id => ({ 'audio-plots': area, 'audio-splitter': splitter, 'audio-split': input })[id];
        globalThis.ResizeObserver = class { constructor(callback) { resize = callback; } observe() {} };
        try {
            initAudioSplit(() => writes++);
            run({ area, splitter, input, window, resize: next => { area.clientHeight = next; panelHeight = next + 344; resize(); },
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
        setPanelHeight(580); assert.equal(splitter.attributes['aria-disabled'], 'true');
        setPanelHeight(581); assert.equal(splitter.attributes['aria-disabled'], 'false');
        splitter.fire('pointerdown', { clientY: 100 }); splitter.releasePointerCapture(1);
        window.fire(release, { clientY: 180, buttons: 0 });
        assert.equal(input.value, 60); assert.equal(area.style.gridTemplateRows, '480px 34px 320px');
        window.fire('pointercancel'); assert.equal(input.value, 60);
        splitter.fire('pointerdown', { clientY: 100 }); window.fire('pointermove', { clientY: 180 });
        window.fire('blur'); assert.equal(input.value, 60);
        splitter.fire('pointerdown', { clientY: 100 }); window.fire('pointermove', { clientY: 180 });
        setPanelHeight(580); assert.equal(input.value, 60);
    });
});
