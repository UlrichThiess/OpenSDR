import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePreferences, preferencesKey, readLocal } from '../src/preferences.js';
import { createBackup, parseBackup, storeBackup } from '../src/settings-backup.js';
import { createRfZoom } from '../src/plot-zoom.js';

const independent = {
    zoom: 1, 'spectrum-view': '3d', 'audio-spectrum-view': '3d', averaging: '0.05', 'audio-averaging': '0.05',
    'spectrum-palette': 'fire', 'audio-spectrum-palette': 'red', 'spectrum-resolution': '16384', 'audio-spectrum-resolution': '8192',
    'peak-hold': '10', 'audio-peak-hold': 'Infinity', 'waterfall-speed': 'fast', 'audio-waterfall-speed': 'slow',
    'audio-frequency-min': 100, 'audio-frequency-max': 10000
};

test('Unabhaengige Diagrammwerte ueberstehen JSON-Import und Neustart aus dem Browserspeicher', () => {
    const backup = createBackup({ preferences: { controls: independent } });
    const loaded = parseBackup(JSON.stringify(backup), createBackup({}));
    const data = new Map(), storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
    storeBackup(loaded, storage);
    const restored = normalizePreferences(readLocal(preferencesKey, null, storage));
    for (const [key, value] of Object.entries(independent)) assert.equal(restored.controls[key], value, key);
});

test('Alte gemeinsame Werte werden beim Start und vollstaendigen Import auf alle passenden Diagramme uebertragen', () => {
    const legacy = { zoom: 2, averaging: '1.2', 'peak-hold': '30', 'waterfall-speed': 'fast', 'audio-frequency-min': 150, 'audio-frequency-max': 7500 };
    const saved = createBackup({ preferences: { controls: independent } });
    saved.preferences.controls = legacy;
    for (const preferences of [normalizePreferences({ controls: legacy }), parseBackup(JSON.stringify(saved), createBackup({ preferences: { controls: independent } })).preferences]) {
        assert.equal(preferences.controls.zoom, 2);
        assert.equal(Object.hasOwn(preferences.controls, 'waterfall-zoom'), false);
        assert.equal(preferences.controls['audio-averaging'], '1.2');
        assert.equal(preferences.controls['audio-peak-hold'], '30');
        assert.equal(preferences.controls['audio-waterfall-speed'], 'fast');
        assert.equal(preferences.controls['audio-frequency-min'], 150);
        assert.equal(preferences.controls['audio-frequency-max'], 7500);
    }
});

test('Teilimport betrifft nur die angegebene Fenster-Einstellung; Defaults und ungueltige Werte bleiben getrennt', t => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 19, 12) });
    const current = createBackup({ preferences: { controls: independent } });
    for (const patch of [{ zoom: 4 }, { averaging: '0.3' }, { 'peak-hold': 'off' }, { 'waterfall-speed': 'normal' }, { 'audio-frequency-min': 200 }, { 'audio-peak-hold': '20' }]) {
        const loaded = parseBackup(JSON.stringify({ preferences: { controls: patch } }), current);
        assert.deepEqual(loaded.preferences.controls, { ...current.preferences.controls, ...patch });
    }
    const controls = normalizePreferences({ controls: { 'waterfall-zoom': 999, 'audio-averaging': 'invalid', 'audio-peak-hold': '-1', 'audio-waterfall-speed': 'warp' } }).controls;
    assert.equal(controls.zoom, Math.log2(Number(controls['sample-rate']) / 1000)); assert.equal(Object.hasOwn(controls, 'waterfall-zoom'), false);
    assert.equal(controls['audio-averaging'], '0.3'); assert.equal(controls['audio-peak-hold'], 'off');
    assert.equal(controls['audio-waterfall-speed'], 'normal');
    assert.equal(normalizePreferences({}).controls['waterfall-speed'], 'normal');
});

test('HF-Zoom koppelt beide Spannweiten und benachrichtigt nur bei einer Aenderung', () => {
    const state = { zoom: 1 }; let changes = 0;
    const plots = createRfZoom(state, () => changes++);
    plots.spectrum.setZoom(3);
    assert.deepEqual(state, { zoom: 8, frequencyOffset: 0 });
    assert.equal(2048000 / plots.spectrum.getFactor(), 256000);
    assert.equal(2048000 / plots.waterfall.getFactor(), 256000);
    plots.waterfall.setZoom(2); plots.spectrum.setZoom(2);
    assert.deepEqual(state, { zoom: 4, frequencyOffset: 0 });
    assert.equal(plots.spectrum.getZoom(), plots.waterfall.getZoom());
    assert.equal(changes, 2);
});

test('Getrennte alte HF-Zoomwerte werden zusammengefuehrt; Teilimporte akzeptieren auch den alten Wasserfallzoom', () => {
    const old = { ...independent, 'waterfall-zoom': 4 };
    const normalized = normalizePreferences({ controls: old }).controls;
    assert.equal(normalized.zoom, 1); assert.equal(Object.hasOwn(normalized, 'waterfall-zoom'), false);
    const current = createBackup({ preferences: { controls: independent } });
    const loaded = parseBackup(JSON.stringify({ preferences: { controls: { 'waterfall-zoom': 3 } } }), current);
    assert.deepEqual(loaded.preferences.controls, { ...current.preferences.controls, zoom: 3 });
    const both = parseBackup(JSON.stringify({ preferences: { controls: { zoom: 2, 'waterfall-zoom': 3 } } }), current);
    assert.equal(both.preferences.controls.zoom, 2);
});

test('Getrennte alte Audiobereiche werden zu einem gemeinsamen Bereich; Teilimporte akzeptieren auch den alten Wasserfallschluessel', () => {
    const old = { ...independent, 'audio-waterfall-frequency-min': 700, 'audio-waterfall-frequency-max': 9000 };
    const normalized = normalizePreferences({ controls: old }).controls;
    assert.equal(normalized['audio-frequency-min'], 100); assert.equal(normalized['audio-frequency-max'], 10000);
    assert.equal(Object.hasOwn(normalized, 'audio-waterfall-frequency-min'), false);
    const current = createBackup({ preferences: { controls: independent } });
    const loaded = parseBackup(JSON.stringify({ preferences: { controls: { 'audio-waterfall-frequency-min': 300 } } }), current);
    assert.deepEqual(loaded.preferences.controls, { ...current.preferences.controls, 'audio-frequency-min': 300 });
    const both = parseBackup(JSON.stringify({ preferences: { controls: { 'audio-frequency-min': 200, 'audio-waterfall-frequency-min': 300 } } }), current);
    assert.equal(both.preferences.controls['audio-frequency-min'], 200);
});

test('Sitzungsstart korrigiert vom Browser ersetzte Menuewerte, Aenderungen beider Diagramme bleiben erhalten',async t=>{
    const {initPlotPreferences} = await import('../src/plot-menu.js');
    const before = globalThis.window;
    globalThis.window = new EventTarget();
    t.after(()=>{ if (before) globalThis.window=before; else delete globalThis.window; });
    const fields = {};
    const saved = normalizePreferences({controls:{...independent,'peak-hold':'off','spectrum-angle':-12,'audio-spectrum-angle':23}}).controls;
    const values=initPlotPreferences(saved,id=>fields[id]=Object.assign(new EventTarget(),{value:String(saved[id])}));
    function change(id,value) {
        fields[id].value=value;
        fields[id].dispatchEvent(new Event('change'));
    }
    change('peak-hold','30');
    change('audio-peak-hold','off');
    change('audio-spectrum-angle','17');
    change('waterfall-palette','blue');
    for (const prefix of ['','audio-']) {
        fields[prefix+'spectrum-view'].value='2d';
        fields[prefix+'peak-hold'].value='10';
        fields[prefix+'spectrum-angle'].value='0';
    }
    window.dispatchEvent(new Event('pageshow'));
    for (const [id,field] of Object.entries(fields)) assert.equal(field.value,String(values[id]),id);
    assert.equal(values['spectrum-view'],'3d');
    assert.equal(values['audio-spectrum-view'],'3d');
    assert.equal(values['peak-hold'],'30');
    assert.equal(values['audio-peak-hold'],'off');
    assert.equal(values['audio-spectrum-angle'],17);
    assert.equal(values['spectrum-angle'],-12);
    assert.equal(values['waterfall-palette'],'blue');
});
