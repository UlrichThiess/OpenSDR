import test from 'node:test';
import assert from 'node:assert/strict';
import { withAxisDom } from './helpers/axis-dom.js';
import { rfFrequencyBounds, rfFrequencyViewport, adjustRfFrequency, rfHistoryCrop, wireRfFrequency } from '../src/rf-frequency.js';
import { createRfZoom } from '../src/plot-zoom.js';
import { scopeBinIndex, frequencyTicks } from '../src/scope.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';
import { normalizePreferences } from '../src/preferences.js';

const center = 100000000, rate = 2048000;
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);

test('HF-Achse aendert einzelne Grenzen und verschiebt linear innerhalb des Empfangsbandes', () => {
    const limits = { min: 90, max: 110 }, initial = { min: 95, max: 105 };
    assert.deepEqual(adjustRfFrequency(initial, 'lower', 2, limits), { min: 97, max: 105 });
    assert.deepEqual(adjustRfFrequency(initial, 'upper', -2, limits), { min: 95, max: 103 });
    assert.deepEqual(adjustRfFrequency(initial, 'middle', 100, limits), { min: 100, max: 110 });
    assert.deepEqual(adjustRfFrequency(initial, 'middle', -100, limits), { min: 90, max: 100 });
    assert.equal(adjustRfFrequency(initial, 'lower', 100, limits).min, 104.375);
    assert.equal(adjustRfFrequency(initial, 'upper', -100, limits).max, 95.625);
    for (const zoom of [1, 1.7, 4, 32]) for (const offset of [-1, -.2, 0, .2, 1]) {
        const bounds = rfFrequencyBounds(center, rate, zoom, offset);
        assert.ok(bounds.min >= center - rate / 2 && bounds.max <= center + rate / 2);
        const saved = rfFrequencyViewport(bounds, center, rate);
        close(saved.zoom, zoom);
        const restored = rfFrequencyBounds(center, rate, saved.zoom, saved.frequencyOffset);
        close(restored.min, bounds.min); close(restored.max, bounds.max);
    }
});

test('Freier HF-Ausschnitt bleibt nach JSON-Import exakt und beide Diagramme verwenden dieselben FFT-Bins', () => {
    const state = { hz: center, zoom: 1, frequencyOffset: 0 }, plots = createRfZoom(state, () => {});
    const bounds = { min: center - 123456, max: center + 376544 };
    plots.spectrum.setBounds(bounds, center, rate);
    const backup = createBackup({ preferences: { hz: center, controls: { zoom: plots.spectrum.getZoom() }, scope: { frequencyOffset: state.frequencyOffset } } });
    const restored = parseBackup(JSON.stringify(backup), createBackup({})).preferences;
    const view = rfFrequencyBounds(restored.hz, rate, 2 ** restored.controls.zoom, restored.scope.frequencyOffset);
    close(view.min, bounds.min); close(view.max, bounds.max);
    assert.deepEqual(plots.spectrum.bounds(center, rate), plots.waterfall.bounds(center, rate));
    for (const fraction of [0, .1, .5, .99]) {
        const hz = bounds.min + fraction * (bounds.max - bounds.min);
        const bin = Math.floor((hz - (center - rate / 2)) / rate * 2048);
        assert.equal(scopeBinIndex(fraction * 400, 400, 2048, state.zoom, state.frequencyOffset), bin);
        assert.equal(scopeBinIndex(fraction * 800, 800, 2048, state.zoom, state.frequencyOffset), bin);
    }
    plots.waterfall.setZoom(0);
    assert.equal(state.frequencyOffset, 0); assert.equal(state.hz, center);
    assert.equal(normalizePreferences({}).scope.frequencyOffset, 0);
    assert.equal(normalizePreferences({ scope: { frequencyOffset: .3 } }).scope.frequencyOffset, 0);
});

test('HF-Wasserfall bleibt beim Verschieben und Zoomen frequenzrichtig; Empfangsmarke folgt der Abstimmung', () => {
    const previous = { min: 98e6, max: 102e6 }, next = { min: 99e6, max: 101e6 }, width = 400;
    const crop = rfHistoryCrop(previous, next, width);
    const tone = 100500000, source = (tone - previous.min) / (previous.max - previous.min) * width;
    close(crop.targetX + (source - crop.sourceX) / crop.sourceWidth * crop.targetWidth, (tone - next.min) / (next.max - next.min) * width);
    assert.equal(rfHistoryCrop(previous, { min: 103e6, max: 104e6 }, width), null);
    const ticks = frequencyTicks(100e6, 2e6, 600, 'de-DE', 100500000);
    const mark = ticks.find(tick => tick.center);
    assert.equal(mark.hz, 100500000); assert.equal(mark.position, .75);
    assert.ok(!frequencyTicks(100e6, 2e6, 600, 'de-DE', 103e6).some(tick => tick.center));
});

test('HF-Achse behaelt Startzone, setzt Abbrueche zurueck und trennt ihre Tastaturbedienung vom Hoehengriff', () => {
    withAxisDom(({ Element }) => {
        const axis = new Element(), initial = { min: 95, max: 105 }, domain = { min: 90, max: 110 };
        let bounds = initial, writes = 0;
        wireRfFrequency(axis, { get: () => bounds, set: value => { bounds = value; writes++; }, limits: () => domain, reset: () => { bounds = domain; } });
        axis.fire('pointerdown', { clientX: 120 }); axis.fire('pointerup', { clientX: 120 }); assert.equal(writes, 0);
        for (const cancel of ['pointercancel', 'Escape']) {
            axis.fire('pointerdown', { clientX: 120 }); axis.fire('pointermove', { clientX: 350 });
            assert.equal(bounds.max, 105); assert.equal(bounds.min, 90);
            if (cancel === 'Escape') axis.fire('keydown', { key: 'Escape' }); else axis.fire(cancel);
            assert.deepEqual(bounds, initial); assert.equal(axis.pointer, null);
        }
        axis.fire('keydown', { key: 'ArrowLeft', target: axis.children[2] });
        assert.equal(bounds.min, 95); assert.ok(bounds.max < 105);
        assert.equal(axis.children[0].attributes['aria-valuenow'], '95');
        const before = bounds; axis.fire('keydown', { key: 'ArrowDown' }); assert.equal(bounds, before);
        axis.fire('keydown', { key: 'Home' }); assert.deepEqual(bounds, domain);
    });
});

test('Kontinuierlicher Zoom folgt Ziel und Richtungswechsel, manuelles Ziehen bricht ihn ab', () => {
    const state = { zoom: 1 }, factors = [];
    const { spectrum, waterfall } = createRfZoom(state, () => factors.push(state.zoom));
    spectrum.animateTo(5);
    for (let time = 0; time < 1000; time += 16) waterfall.advance(time);
    assert.ok(factors.length > 10);
    assert.ok(factors.every((value,i) => value > (factors[i-1] || 1) && value <= 32));
    assert.equal(spectrum.getFactor(),32);
    waterfall.zoomBy(-.07); spectrum.zoomBy(-.09);
    spectrum.advance(1016);
    const intermediate = spectrum.getFactor();
    assert.ok(intermediate < 32 && intermediate > 2 ** (5 - .16));
    waterfall.zoomBy(.01); spectrum.advance(1032);
    assert.ok(spectrum.getFactor() > intermediate);
    waterfall.setBounds({min: center - 92000, max: center + 150000},center,rate);
    assert.equal(spectrum.advance(1048),false);
    close(spectrum.getFactor(),rate/242000);
    spectrum.animateTo(0);
    for (let time = 1100; time < 2100; time += 20) waterfall.advance(time);
    assert.equal(waterfall.getFactor(),1);
    assert.equal(state.frequencyOffset,0);
});

test('Schrittweite bestimmt Raster und feste MHz-Nachkommastellen der HF-Achse', () => {
    for (const [step,hz,label] of [
        [1,5209120,'5,209120'], [10,5209120,'5,20912'], [100,5209100,'5,2091'],
        [1000,5210000,'5,210'], [10000,5210000,'5,21'], [100000,5200000,'5,2'],
        [1000000,5000000,'5'], [10000000,100000000,'100'], [100000000,200000000,'200']
    ]) {
        const ticks = frequencyTicks(hz,4*step,700,'de-DE',hz,step);
        assert.equal(ticks.find(t=>t.center).label, label + ' MHz');
        assert.equal(ticks.length,5);
        for (const [i,tick] of ticks.entries()) {
            assert.equal(tick.hz,hz + (i-2)*step);
            assert.equal(tick.position,i/4);
            const expected = (tick.hz/1e6).toFixed(Math.max(0,6-Math.log10(step))).replace('.',',');
            assert.equal(tick.label,expected + (i===2 ? ' MHz' : ''));
        }
    }
});

test('Breite HF-Ausschnitte zeigen nur ganze Schrittvielfache ohne ueberlappende Beschriftung', () => {
    for (const [hz,span,width,step] of [[15000000,30000000,620,1], [99500000,2048000,640,10000],
        [7100000,13570,186,100], [1750111230,63133,768,10], [7100000,1000,640,100000]]) {
        const ticks = frequencyTicks(hz,span,width,'en-GB',hz,step);
        assert.ok(ticks.length <= width/7+4);
        assert.ok(ticks.some(tick => tick.center && tick.label));
        let end = -8;
        for (const tick of ticks) {
            assert.equal(tick.hz % step,0);
            if (!tick.label) continue;
            const size = tick.label.length*6+4, mid = width*tick.position + tick.labelOffset;
            assert.ok(mid - size/2 >= end + 7.99);
            end = mid + size/2;
            assert.ok(end <= width+.01);
            assert.equal(tick.label.replace(' MHz',''), (tick.hz/1e6).toFixed(6-Math.log10(step)));
        }
    }
});

test('Waehrend der Gleitbewegung zeigt die Achse sofort den Zielwert und keine Zwischenfrequenz', () => {
    const ticks = frequencyTicks(5209123.75,100,900,'de-DE',5209123.75,10,5209140);
    assert.equal(ticks.find(tick=>tick.center).label, '5,20914 MHz');
    assert.equal(ticks.filter(tick=>tick.label.startsWith('5,20914')).length,1);
    assert.ok(ticks.filter(tick=>tick.label).every(tick=>/^5,\d{5}( MHz)?$/.test(tick.label)));
    const preset = frequencyTicks(5209123,1000000,640,'de-DE',5209123,10000);
    assert.equal(preset.find(tick=>tick.center).label, '5,209123 MHz');
});
