import test from 'node:test';
import assert from 'node:assert/strict';
import { audioFilterRows } from '../src/audio-filter-layout.js';
import { audioSplitRows } from '../src/audio-layout.js';
import { normalizePreferences } from '../src/preferences.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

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

test('Alle drei Zeichenflaechen haben dieselbe Mindesthoehe; die Filterachse zaehlt zusaetzlich', () => {
    for (const preferred of [0, 113, 120, 153, 500]) for (const percentage of [0, 50, 100]) {
        const filter = audioFilterRows(363, preferred);
        const plots = audioSplitRows(filter.plots, percentage);
        assert.equal(plots.spectrum, 100); assert.equal(plots.waterfall, 100);
        assert.equal(filter.filter - 20, plots.spectrum);
    }
    assert.equal(normalizePreferences({ controls: { 'audio-filter-height': 113 } }).controls['audio-filter-height'], 120);
});
