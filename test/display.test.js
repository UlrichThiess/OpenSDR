import test from 'node:test';
import assert from 'node:assert/strict';
import { WaterfallTimeline } from '../src/waterfall-time.js';
import { ScopeLevels } from '../src/scope.js';
import { normalizePreferences } from '../src/preferences.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';
import { audioSplitRows } from '../src/audio-layout.js';

test('UTC-Linien treffen Fuenfsekundengrenzen auch bei unregelmaessigen Bildraten', () => {
    const time = new WaterfallTimeline(), start = Date.parse('2026-12-05T23:59:54.970Z');
    time.advance(0, 1000, start);
    time.advance(2, 1000, start + 80);
    assert.equal(time.markers.length, 1);
    assert.equal(new Date(time.markers[0].utc).toISOString(), '2026-12-05T23:59:55.000Z');
    assert.equal(time.markers[0].y, 1.25);
    for (let milliseconds = 160; milliseconds <= 10080; milliseconds += 80) time.advance(2, 1000, start + milliseconds);
    assert.equal(time.markers.length, 3);
    assert.deepEqual(time.markers.map(marker => new Date(marker.utc).toISOString()), ['2026-12-06T00:00:05.000Z', '2026-12-06T00:00:00.000Z', '2026-12-05T23:59:55.000Z']);
    assert.ok(time.markers.every(marker => marker.y >= 0));
});

test('Zeitmarken skalieren beim Resize; Pause, Reset und Nullzeilen erzeugen keine Duplikate', () => {
    const time = new WaterfallTimeline();
    time.advance(0, 100, 4950); time.advance(2, 100, 5050);
    assert.equal(time.markers[0].y, 1);
    time.advance(0, 100, 5100); assert.equal(time.markers[0].y, 1);
    time.resize(100, 200); assert.equal(time.markers[0].y, 2);
    time.advance(2, 200, 15050); assert.equal(time.markers.length, 1);
    time.advance(200, 200, 15100); assert.equal(time.markers.length, 0);
    time.reset(); assert.equal(time.last, null);
});

test('Spitzenwerte halten ungeklaettete Maxima je Frequenz und werden bei Reset geloescht', () => {
    const levels = new ScopeLevels(4);
    levels.update(new Float32Array([-80, -40, -90, -70]), .1, 2.5);
    levels.update(new Float32Array([-85, -65, -75, -100]), .1, 2.5);
    assert.deepEqual([...levels.peaks], [-75, -70, -80, -40]);
    assert.ok(levels.smooth[3] < levels.peaks[3]);
    levels.resetPeaks(); levels.update(new Float32Array([-90, -85, -80, -75]), .1);
    assert.deepEqual([...levels.peaks], [-80, -75, -90, -85]);
    levels.reset(); assert.ok([...levels.peaks].every(value => value === -Infinity));
});

test('Audio-Skalen und Spitzenwertschalter bleiben in Sicherungen und Teilimporten erhalten', () => {
    const preferences = normalizePreferences({ controls: { 'audio-level-offset': -18, 'audio-contrast': 135, 'peak-hold': true, 'audio-split': 70 } });
    const backup = createBackup({ preferences, layout: null, favorites: [] });
    const partial = parseBackup('{"preferences":{"controls":{"volume":20}}}', backup);
    for (const id of ['audio-level-offset', 'audio-contrast', 'peak-hold', 'audio-split']) assert.equal(partial.preferences.controls[id], preferences.controls[id]);
    const bounded = normalizePreferences({ controls: { 'audio-level-offset': -900, 'audio-contrast': 999, 'peak-hold': 'true', 'audio-split': 999 } });
    assert.equal(bounded.controls['audio-level-offset'], -120); assert.equal(bounded.controls['audio-contrast'], 200); assert.equal(bounded.controls['peak-hold'], false);
    assert.equal(bounded.controls['audio-split'], 90);
});

test('Audioaufteilung behaelt das Verhaeltnis bei; kleine Fenster schuetzen die Mindesthoehen', () => {
    assert.deepEqual(audioSplitRows(809, 35), { available: 800, spectrum: 280, waterfall: 520 });
    assert.deepEqual(audioSplitRows(1609, 35), { available: 1600, spectrum: 560, waterfall: 1040 });
    for (const preference of [10, 50, 90]) {
        const small = audioSplitRows(227, preference);
        assert.equal(small.spectrum, 104); assert.equal(small.waterfall, 114);
    }
    assert.deepEqual(audioSplitRows(0, 70), { available: 0, spectrum: 0, waterfall: 0 });
    assert.equal(audioSplitRows(809, NaN).spectrum, 400);
});
