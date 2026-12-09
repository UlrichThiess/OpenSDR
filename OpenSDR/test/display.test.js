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

test('Spitzenwerte erkennen rohe Signalspitzen, sinken zur Kurve und werden bei Reset geloescht', () => {
    const levels = new ScopeLevels(4);
    levels.update(new Float32Array([-80, -40, -90, -70]), .1, 2.5, false, 10);
    levels.update(new Float32Array([-85, -65, -75, -100]), .1, 2.5, false, 10);
    assert.equal(levels.peaks[0], -75);
    for (const [index, previous] of [[1, -70], [2, -80], [3, -40]]) {
        assert.ok(levels.peaks[index] < previous);
        assert.ok(levels.peaks[index] >= levels.smooth[index]);
    }
    assert.ok(levels.smooth[3] < levels.peaks[3]);
    levels.resetPeaks(); assert.ok([...levels.peaks].every(value => value === -Infinity));
    levels.update(new Float32Array([-90, -85, -80, -75]), .1, .3, false, 10);
    for (let i = 0; i < 4; i++) assert.equal(levels.peaks[i], Math.max(levels.raw[i], levels.smooth[i]));
    levels.reset(); assert.ok([...levels.peaks].every(value => value === -Infinity));
});

test('Audio-Skalen und Spitzenwertdauer bleiben in Sicherungen und Teilimporten erhalten', () => {
    const preferences = normalizePreferences({ controls: { 'audio-level-offset': -18, 'audio-contrast': 135, 'peak-hold': '20', 'audio-split': 70 } });
    const backup = createBackup({ preferences, layout: null, favorites: [] });
    const partial = parseBackup('{"preferences":{"controls":{"volume":20}}}', backup);
    for (const id of ['audio-level-offset', 'audio-contrast', 'peak-hold', 'audio-split']) assert.equal(partial.preferences.controls[id], preferences.controls[id]);
    const bounded = normalizePreferences({ controls: { 'audio-level-offset': -900, 'audio-contrast': 999, 'peak-hold': 'true', 'audio-split': 999 } });
    assert.equal(bounded.controls['audio-level-offset'], -120); assert.equal(bounded.controls['audio-contrast'], 200); assert.equal(bounded.controls['peak-hold'], 'off');
    assert.equal(bounded.controls['audio-split'], 100);
});

test('Spitzenwerte fallen linear in 10, 20 oder 30 Sekunden ab, unabhaengig von der Bildrate', () => {
    for (const duration of [10, 20, 30]) for (const dt of [.05, .1, .2]) {
        const levels = new ScopeLevels(4), high = new Float32Array(4).fill(-40), low = new Float32Array(4).fill(-100);
        levels.update(high, dt, .001, false, duration);
        for (let i = 0; i < Math.round(duration / dt / 2); i++) levels.update(low, dt, .001, false, duration);
        assert.ok(Math.abs(levels.peaks[0] + 70) < .002, `Halbzeit ${duration}s / ${dt}s: ${levels.peaks[0]}`);
        for (let i = 0; i < Math.round(duration / dt / 2); i++) levels.update(low, dt, .001, false, duration);
        assert.ok(Math.abs(levels.peaks[0] + 100) < .002, `Ende ${duration}s / ${dt}s: ${levels.peaks[0]}`);
    }
});

test('Neue Signalspitzen starten die Abklingzeit neu; Zeitwechsel erhaelt Spitzen, Aus und lange Pausen nicht', () => {
    const levels = new ScopeLevels(4), signal = value => new Float32Array(4).fill(value);
    levels.update(signal(-40), .1, .001, false, 10);
    levels.update(signal(-100), 5, .001, false, 10);
    assert.equal(levels.peaks[0], -70);
    levels.update(signal(-30), .1, .001, false, 10);
    levels.update(signal(-100), 5, .001, false, 10);
    assert.equal(levels.peaks[0], -65);
    levels.update(signal(-100), 5, .001, false, 10);
    assert.equal(levels.peaks[0], -100);
    levels.update(signal(-20), .1, .001, false, 10);
    levels.update(signal(-100), 35, .001, false, 10);
    assert.equal(levels.peaks[0], -100);
    levels.update(signal(-20), .1, .001, false, 10);
    levels.update(signal(-100), .1, .001, false, 20);
    assert.ok(Math.abs(levels.peaks[0] + 20.4) < .001);
    levels.update(signal(-20), .1, .001, false, 0);
    assert.ok([...levels.peaks].every(value => value === -Infinity));
    levels.update(signal(-100), .1, .001, false, 30);
    assert.equal(levels.peaks[0], -100);
});

test('Unendlich haelt Spitzenwerte ohne Abfall; Zeitwechsel erhaelt sie, Reset und Aus loeschen sie', () => {
    const levels = new ScopeLevels(4), high = new Float32Array([-60, -30, -90, -50]), low = new Float32Array(4).fill(-110);
    levels.update(high, .1, .001);
    assert.ok([...levels.peaks].every(value => value === -Infinity));
    levels.update(high, .1, .001, false, Infinity);
    const held = [...levels.peaks];
    for (const seconds of [1, 10, 30, 3600, 86400]) levels.update(low, seconds, .001, false, Infinity);
    assert.deepEqual([...levels.peaks], held);
    levels.update(new Float32Array([-20, -80, -110, -70]), .1, .001, false, Infinity);
    assert.deepEqual([...levels.peaks], [-90, -50, -20, -30]);
    levels.resetPeaks(); levels.update(low, .1, .001, false, Infinity);
    assert.deepEqual([...levels.peaks], [-110, -110, -110, -110]);
    levels.update(high, .1, .001, false, Infinity);
    levels.update(low, .1, .001, false, 10);
    for (let i = 0; i < held.length; i++) assert.ok(Math.abs(levels.peaks[i] - (held[i] + (-110 - held[i]) / 100)) < .001);
    levels.update(high, .1, .001, false, Infinity);
    levels.update(low, .1, .001, false, 0);
    assert.ok([...levels.peaks].every(value => value === -Infinity));
});

test('Alle Zeitwechsel erhalten die Linie sofort und starten die neue Dauer ab dem Wechsel', () => {
    for (const before of [10, 20, 30, Infinity]) for (const after of [10, 20, 30, Infinity]) {
        if (before === after) continue;
        const levels = new ScopeLevels(4), signal = value => new Float32Array(4).fill(value);
        levels.update(signal(-20), .1, .001, false, before);
        levels.update(signal(-100), 5, .001, false, before);
        const peak = levels.peaks[0];
        levels.setPeakDuration(after);
        assert.equal(levels.peaks[0], peak);
        levels.update(signal(-100), after === Infinity ? 600 : after / 2, .001, false, after);
        assert.ok(Math.abs(levels.peaks[0] - (after === Infinity ? peak : (peak - 100) / 2)) < .001);
        if (after !== Infinity) {
            levels.update(signal(-100), after / 2, .001, false, after);
            assert.equal(levels.peaks[0], -100);
        }
    }
});

test('Spitzenwerte starten ausgeschaltet und uebernehmen alle Zeitwerte und alte Ein/Aus-Sicherungen', () => {
    assert.equal(normalizePreferences(null).controls['peak-hold'], 'off');
    for (const [value, expected] of [[true, 'Infinity'], [false, 'off'], ['10', '10'], ['20', '20'], ['30', '30'], ['Infinity', 'Infinity'], ['off', 'off'], ['invalid', 'off']]) {
        const preferences = normalizePreferences({ controls: { 'peak-hold': value } });
        assert.equal(preferences.controls['peak-hold'], expected);
        const backup = createBackup({ preferences, layout: null, favorites: [] });
        const imported = parseBackup(JSON.stringify(backup), { preferences: null, layout: null, favorites: [] });
        assert.equal(imported.preferences.controls['peak-hold'], expected);
    }
    const current = createBackup({ preferences: { controls: { 'peak-hold': '30' } }, layout: null, favorites: [] });
    assert.equal(parseBackup('{"preferences":{"controls":{"peak-hold":false}}}', current).preferences.controls['peak-hold'], 'off');
});

test('Audioaufteilung behaelt das Verhaeltnis bei; kleine Fenster schuetzen die Mindesthoehen', () => {
    assert.deepEqual(audioSplitRows(834, 35), { available: 800, spectrum: 280, waterfall: 520 });
    assert.deepEqual(audioSplitRows(1634, 35), { available: 1600, spectrum: 560, waterfall: 1040 });
    for (const preference of [10, 50, 90]) {
        const small = audioSplitRows(234, preference);
        assert.equal(small.spectrum, 100); assert.equal(small.waterfall, 100);
    }
    assert.deepEqual(audioSplitRows(0, 70), { available: 0, spectrum: 0, waterfall: 0 });
    assert.equal(audioSplitRows(834, NaN).spectrum, 400);
});
