import test from 'node:test';
import assert from 'node:assert/strict';
import { audioFilterRows, initAudioFilterSplit } from '../src/audio-filter-layout.js';
import { audioSplitRows } from '../src/audio-layout.js';
import { withAxisDom } from './helpers/axis-dom.js';
import { normalizePreferences } from '../src/preferences.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

function fixture(run) {
    withAxisDom(({ Element, window }) => {
        const area = new Element(), splitter = new Element(), input = new Element();
        area.style = {}; area.clientHeight = 500; input.value = '153';
        let panelHeight = 744;
        const panel = { getBoundingClientRect: () => ({ height: panelHeight }) };
        area.closest = () => panel;
        splitter.classList.remove = () => {};
        document.getElementById = id => ({ 'audio-views': area, 'audio-filter-splitter': splitter, 'audio-filter-height': input })[id];
        const original = globalThis.ResizeObserver; let resize, writes = 0;
        globalThis.ResizeObserver = class { constructor(callback) { resize = callback; } observe() {} };
        try {
            initAudioFilterSplit(() => writes++);
            run({ area, splitter, input, window, writes: () => writes, resize: height => { area.clientHeight = height; resize(); }, setPanelHeight: height => { panelHeight = height; resize(); } });
        } finally { if (original) globalThis.ResizeObserver = original; else delete globalThis.ResizeObserver; }
    });
}

test('Filtertrenner uebernimmt ohne Wartezeit trotz verlorener Erfassung und behaelt die gespeicherte Hoehe', () => {
    for (const release of ['pointerup', 'mouseup', 'pointermove']) fixture(({ area, splitter, input, window, resize }) => {
        splitter.fire('pointerdown', { clientY: 300 }); splitter.releasePointerCapture(1);
        window.fire(release, { clientY: 250, buttons: 0 });
        assert.equal(input.value, '203'); assert.equal(area.style.gridTemplateRows, '288px 9px 203px');
        window.fire('pointercancel'); assert.equal(input.value, '203');
        resize(363); assert.equal(input.value, '120'); assert.equal(splitter.attributes['aria-disabled'], 'true');
        assert.equal(area.style.gridTemplateRows, '234px 9px 120px');
        resize(500); assert.equal(area.style.gridTemplateRows, '234px 9px 257px');
    });
});

test('Filtertrenner stellt bei Abbruch wieder her und bietet Tastatur sowie Doppelklick', () => fixture(({ splitter, input, window, writes }) => {
    splitter.fire('pointerdown', { clientY: 300 }); window.fire('pointerup', { clientY: 300 }); assert.equal(writes(), 0);
    for (const cancel of ['pointercancel', 'blur', 'Escape']) {
        splitter.fire('pointerdown', { clientY: 300 }); window.fire('pointermove', { clientY: 220 }); assert.equal(input.value, '233');
        if (cancel === 'Escape') splitter.fire('keydown', { key: 'Escape' }); else window.fire(cancel);
        assert.equal(input.value, '153');
    }
    splitter.fire('keydown', { key: 'ArrowUp' }); assert.equal(input.value, '158');
    splitter.fire('keydown', { key: 'PageUp' }); assert.equal(input.value, '188');
    splitter.fire('dblclick'); assert.equal(input.value, '120');
}));

test('Filterhoehe begrenzt beide Bereiche und ueberlebt Sicherungen und Teilimporte', () => {
    for (const height of [0, 100, 334, 396, 1000, 10000]) for (const preference of [0, 113, 153, 500, 3000]) {
        const rows = audioFilterRows(height, preference);
        assert.ok(rows.plots >= 0 && rows.filter >= 0);
        assert.ok(Math.abs(rows.plots + rows.filter - Math.max(0, height - 9)) < 1e-8);
        assert.ok(rows.filter >= rows.min && rows.filter <= rows.max && rows.filter <= 2000);
    }
    assert.equal(normalizePreferences({}).controls['audio-filter-height'], 120);
    const current = createBackup({ preferences: { controls: { 'audio-filter-height': 260 }, audioFilter: { bypass: false,
        highpass: { slope: 96, attenuation: 15 }, lowpass: { slope: 48, attenuation: 36 } } } });
    const restored = parseBackup(JSON.stringify(current), createBackup({}));
    assert.equal(restored.preferences.controls['audio-filter-height'], 260);
    assert.equal(restored.preferences.audioFilter.highpass.slope, 96); assert.equal(restored.preferences.audioFilter.highpass.attenuation, 15);
    assert.equal(restored.preferences.audioFilter.lowpass.attenuation, 36);
    assert.equal(parseBackup('{"preferences":{"controls":{"volume":20}}}', current).preferences.controls['audio-filter-height'], 260);
});

test('Minimales Audiofenster sperrt Filtertrenner trotz verfuegbarem Platz und erhaelt gespeicherte Hoehe', () => fixture(({ area, splitter, input, window, writes, setPanelHeight }) => {
    input.value = '203'; setPanelHeight(547);
    assert.equal(splitter.attributes['aria-disabled'], 'true'); assert.equal(splitter.tabIndex, -1);
    assert.equal(area.style.gridTemplateRows, '288px 9px 203px');
    splitter.fire('pointerdown', { clientY: 300 }); window.fire('pointermove', { clientY: 250 }); window.fire('pointerup', { clientY: 250 });
    for (const key of ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home']) splitter.fire('keydown', { key });
    splitter.fire('dblclick'); assert.equal(input.value, '203'); assert.equal(writes(), 0);
    setPanelHeight(548); assert.equal(splitter.attributes['aria-disabled'], 'false'); assert.equal(splitter.tabIndex, 0);
    splitter.fire('pointerdown', { clientY: 300 }); window.fire('pointermove', { clientY: 250 }); assert.equal(input.value, '253');
    setPanelHeight(547); assert.equal(input.value, '203');
    window.fire('pointerup', { clientY: 250 }); assert.equal(input.value, '203');
    setPanelHeight(744); splitter.fire('keydown', { key: 'ArrowUp' }); assert.equal(input.value, '208');
}));

test('Alle drei Zeichenflaechen haben dieselbe Mindesthoehe; die Filterachse zaehlt zusaetzlich', () => {
    for (const preferred of [0, 113, 120, 153, 500]) for (const percentage of [0, 50, 100]) {
        const filter = audioFilterRows(363, preferred);
        const plots = audioSplitRows(filter.plots, percentage);
        assert.equal(plots.spectrum, 100); assert.equal(plots.waterfall, 100);
        assert.equal(filter.filter - 20, plots.spectrum);
    }
    assert.equal(normalizePreferences({ controls: { 'audio-filter-height': 113 } }).controls['audio-filter-height'], 120);
});
