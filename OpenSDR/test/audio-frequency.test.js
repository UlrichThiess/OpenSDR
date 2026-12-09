import test from 'node:test';
import assert from 'node:assert/strict';
import { withAxisDom } from './helpers/axis-dom.js';
import { audioFrequencyBounds, audioFrequencyPart, dragAudioFrequency, adjustAudioFrequency, audioFrequencyPosition, audioHistoryCrop, audioFrequencyTicks, wireAudioFrequency, audioZoomLevel, zoomAudioFrequency } from '../src/audio-frequency.js';
import { normalizePreferences } from '../src/preferences.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

test('Audio-Zoom bewahrt die logarithmische Mitte und haelt alle Ausschnitte innerhalb der Frequenzgrenzen', () => {
    const initial = { min: 20, max: 20000 };
    assert.equal(audioZoomLevel(initial), 0);
    for (let level = .5; level <= 5; level += .5) {
        const zoomed = zoomAudioFrequency(initial, level);
        assert.ok(Math.abs(audioZoomLevel(zoomed) - level) < .02);
        assert.ok((zoomed.min - .5) * (zoomed.max - .5) <= initial.min * initial.max);
        assert.ok((zoomed.min + .5) * (zoomed.max + .5) >= initial.min * initial.max);
        for (const bounds of [{ min: 20, max: 70 }, { min: 19500, max: 20000 }]) {
            const edge = zoomAudioFrequency(bounds, level);
            assert.ok(edge.min >= 20 && edge.max <= 20000 && edge.max - edge.min >= 50);
            assert.ok(Math.abs(audioZoomLevel(edge) - level) < .02);
        }
        assert.deepEqual(zoomAudioFrequency(zoomed, 0), initial);
    }
    const limited = zoomAudioFrequency(initial, 2, 12000);
    assert.ok(limited.max <= 12000);
    assert.deepEqual(zoomAudioFrequency(limited, 0, 12000), { min: 20, max: 12000 });
});

test('Audio-X-Achse aendert links/rechts nur eine Grenze, Mitte verschiebt den logarithmischen Bereich', () => {
    const initial = { min: 100, max: 10000 };
    assert.equal(audioFrequencyPart(10, 300), 'lower'); assert.equal(audioFrequencyPart(150, 300), 'middle'); assert.equal(audioFrequencyPart(299, 300), 'upper');
    assert.deepEqual(adjustAudioFrequency(initial, 'lower', Math.log(2)), { min: 200, max: 10000 });
    assert.deepEqual(adjustAudioFrequency(initial, 'upper', -Math.log(2)), { min: 100, max: 5000 });
    assert.deepEqual(adjustAudioFrequency(initial, 'middle', Math.log(2)), { min: 200, max: 20000 });
    assert.deepEqual(dragAudioFrequency(initial, 'middle', 150, 300), { min: 20, max: 2000 });
    assert.deepEqual(adjustAudioFrequency(initial, 'lower', 100), { min: 9950, max: 10000 });
    assert.deepEqual(adjustAudioFrequency(initial, 'upper', -100), { min: 100, max: 150 });
    assert.deepEqual(audioFrequencyBounds(NaN, NaN), { min: 20, max: 20000 });
});

test('Wasserfallhistorie bleibt beim Aendern der Audioachse frequenzrichtig', () => {
    const previous = { min: 50, max: 20000 }, next = { min: 200, max: 2000 }, width = 400;
    const crop = audioHistoryCrop(previous, next, width);
    const sourceTone = audioFrequencyPosition(440, previous) * width;
    const mappedTone = crop.targetX + (sourceTone - crop.sourceX) / crop.sourceWidth * crop.targetWidth;
    assert.ok(Math.abs(mappedTone - audioFrequencyPosition(440, next) * width) < 1e-8);
    assert.equal(crop.targetX, 0); assert.ok(Math.abs(crop.targetWidth - width) < 1e-8);
    assert.equal(audioHistoryCrop({ min: 50, max: 1000 }, { min: 2000, max: 4000 }, width), null);
    assert.equal(audioHistoryCrop(previous, next, 0), null);
});

test('Audiofrequenzraster beschriftet enge und breite Ausschnitte ohne Ueberlappung', () => {
    for (const bounds of [{ min: 50, max: 20000 }, { min: 390, max: 470 }, { min: 700, max: 4000 }, { min: 15850, max: 18700 }]) {
        const ticks = audioFrequencyTicks(bounds, 190), labels = ticks.filter(tick => tick.label);
        assert.ok(ticks.every(tick => tick.position >= 0 && tick.position <= 1));
        assert.equal(labels[0].hz, bounds.min); assert.equal(labels.at(-1).hz, bounds.max);
        const boxes = labels.map(tick => [tick.labelX, tick.labelX + tick.label.length * 5.5]).sort((a, b) => a[0] - b[0]);
        for (let i = 1; i < boxes.length; i++) assert.ok(boxes[i][0] >= boxes[i - 1][1] + 6);
        assert.ok(labels.length >= 3);
    }
});

test('Aufgezogene Audioachsen ergaenzen beschriftete Zwischenfrequenzen auch ueber mehrere Oktaven', () => {
    for (const bounds of [{ min: 1000, max: 4000 }, { min: 400, max: 3000 }, { min: 2100, max: 2300 }]) {
        const narrow = audioFrequencyTicks(bounds, 200), wide = audioFrequencyTicks(bounds, 1000);
        assert.ok(wide.length > narrow.length);
        assert.ok(wide.filter(tick => tick.label).length > narrow.filter(tick => tick.label).length);
        assert.ok(wide.some(tick => tick.label && !narrow.some(old => old.hz === tick.hz)));
        const boxes = wide.filter(tick => tick.label).map(tick => [tick.labelX, tick.labelX + tick.label.length * 5.5]).sort((a, b) => a[0] - b[0]);
        for (let i = 1; i < boxes.length; i++) assert.ok(boxes[i][0] >= boxes[i - 1][1] + 6);
    }
});

test('Audio-Frequenzbereich wird gespeichert, alte und teilweise Sicherungen bleiben kompatibel', () => {
    const current = createBackup({ preferences: { controls: { 'audio-frequency-min': 100, 'audio-frequency-max': 5000 } }, layout: null, favorites: [] });
    const partial = parseBackup('{"preferences":{"controls":{"volume":20}}}', current);
    assert.equal(partial.preferences.controls['audio-frequency-min'], 100); assert.equal(partial.preferences.controls['audio-frequency-max'], 5000);
    const old = normalizePreferences({ controls: { 'audio-contrast': 130 } });
    assert.equal(old.controls['audio-frequency-min'], 20); assert.equal(old.controls['audio-frequency-max'], 20000);
});

test('Beide Audioachsen bleiben synchron; Startzone und Abbruch bleiben stabil', () => {
    withAxisDom(({ Element }) => {
        const axes = [new Element(), new Element()]; let bounds = { min: 100, max: 10000 };
        wireAudioFrequency(axes, { get: () => bounds, set: value => { bounds = value; }, reset: () => { bounds = { min: 50, max: 20000 }; } });
        axes[0].fire('pointerdown', { clientX: 120 }); axes[0].fire('pointermove', { clientX: 350 });
        assert.equal(bounds.max, 10000); assert.equal(bounds.min, 20);
        assert.equal(axes[1].children[0].attributes['aria-valuenow'], '20');
        axes[0].fire('pointercancel', { clientX: 350 }); assert.deepEqual(bounds, { min: 100, max: 10000 });
        axes[1].fire('keydown', { key: 'ArrowLeft', target: axes[1].children[2] });
        assert.equal(bounds.min, 100); assert.ok(bounds.max < 10000);
        assert.equal(axes[0].children[2].attributes['aria-valuenow'], String(bounds.max));
        axes[1].fire('keydown', { key: 'Home', target: axes[1].children[2] }); assert.deepEqual(bounds, { min: 50, max: 20000 });
    });
});
