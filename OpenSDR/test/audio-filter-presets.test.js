import test from 'node:test';
import assert from 'node:assert/strict';
import { createFilterPreset, parseFilterPreset, initAudioFilterFiles, maxFilterPresetBytes } from '../src/audio-filter-presets.js';
import { normalizeAudioFilter } from '../src/audio-filter.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

const filter = normalizeAudioFilter({ bypass: false, gain: -18,
    highpass: { frequency: 300, slope: 'vertical', attenuation: 60 }, lowpass: { frequency: 4000, slope: 157.25, attenuation: 24, enabled: false },
    bands: [{ id: 2, type: 'filter', frequency: 1000, bandwidth: 23.45, slope: 17.5, gain: 18 },
        { id: 5, type: 'filter', frequency: 2000, bandwidth: 30, slope: 96, gain: -24, enabled: false }] });

test('Filterdateien und Gesamtsicherung erhalten alle Filterwerte, Vorzeichen und Aktivierung', () => {
    for (const value of [filter, { ...filter, bypass: true }]) {
        const saved = createFilterPreset(value);
        assert.deepEqual(parseFilterPreset('\uFEFF' + JSON.stringify(saved)), value);
        const all = createBackup({ preferences: { audioFilter: value, hz: 97000000, controls: { 'audio-filter-height': 203, 'audio-split': 63.147 } }, favorites: [{ name: 'Test', hz: 97000000, mode: 'WBFM' }] });
        assert.deepEqual(parseFilterPreset(JSON.stringify(all)), value);
        const restored = parseBackup(JSON.stringify(all), createBackup({}));
        assert.deepEqual(restored.preferences.audioFilter, value);
        assert.equal(restored.preferences.controls['audio-split'], 63.147); assert.equal(restored.preferences.controls['audio-filter-height'], 203);
    }
});

test('Filterdateien erkennen Format, Version, Groesse und beschaedigte Parameter', () => {
    const saved = createFilterPreset(filter);
    for (const bad of [null, [], {}, { ...saved, format: 'wrong' }, { ...saved, version: 2 }, { ...saved, filter: null },
        ...[{ gain: '12' }, { bypass: 1 }, { bands: [{ type: 'invalid' }] }, { bands: {} }, { bands: Array(33).fill(filter.bands[0]) },
            { highpass: { slope: null } }, { lowpass: { enabled: 'yes' } }].map(patch => ({ ...saved, filter: { ...filter, ...patch } }))]) {
        assert.throws(() => parseFilterPreset(JSON.stringify(bad)));
    }
    assert.throws(() => parseFilterPreset('{'));
    assert.throws(() => parseFilterPreset(' '.repeat(maxFilterPresetBytes + 1)), /1 MB/);
});

async function fixture(run) {
    const events = {}, input = { value: '', click() { this.clicked = true; }, addEventListener: (name, fn) => { events[name] = fn; } };
    const load = { addEventListener: (name, fn) => { events.load = fn; } }, save = { addEventListener: (name, fn) => { events.save = fn; } };
    let downloaded, current = filter, applied = 0, closed = 0; const reports = [];
    const before = { document: globalThis.document, setTimeout: globalThis.setTimeout };
    globalThis.document = { getElementById: id => ({ 'audio-filter-file': input, 'audio-filter-load': load, 'audio-filter-save': save })[id],
        createElement: () => ({ click() { downloaded = { url: this.href, name: this.download }; }, remove() {} }), body: { append() {} } };
    const timers = []; globalThis.setTimeout = callback => { timers.push(callback); };
    try {
        initAudioFilterFiles({ snapshot: () => current, restore: value => { current = value; applied++; }, close: () => closed++, report: (text, error) => reports.push({ text, error }) });
        await run({ events, input, load, reports, current: () => current, applied: () => applied, closed: () => closed, downloaded: () => downloaded });
    } finally { timers.forEach(fn => fn()); Object.assign(globalThis, before); }
}

test('Sichern erzeugt eine eigenstaendige Filterdatei; Laden ersetzt Filter ohne Seitenneustart', async () => fixture(async ui => {
    ui.events.save(); const download = ui.downloaded(); assert.match(download.name, /^opensdr-filter-.*\.json$/);
    assert.deepEqual(parseFilterPreset(await (await fetch(download.url)).text()), filter);
    ui.events.load(); assert.equal(ui.input.clicked, true); assert.equal(ui.closed(), 2);
    const other = normalizeAudioFilter({ bypass: true, bands: [], highpass: { slope: 0 } });
    ui.input.files = [{ size: 1000, text: async () => JSON.stringify(createFilterPreset(other)) }];
    await ui.events.change(); assert.deepEqual(ui.current(), other); assert.equal(ui.applied(), 1);
    assert.equal(ui.load.disabled, false); assert.equal(ui.input.value, '');
    await ui.events.change(); assert.equal(ui.applied(), 2);
}));

test('Abbruch, falsche Dateien und Lesefehler lassen die bisherigen Filter unveraendert', async () => fixture(async ui => {
    await ui.events.change(); assert.equal(ui.applied(), 0);
    for (const file of [{ size: 2, text: async () => '{}' }, { size: 10, text: async () => { throw new Error('Lesefehler'); } },
        { size: maxFilterPresetBytes + 1, text: () => assert.fail('Too large file read') }]) {
        ui.input.files = [file]; await ui.events.change(); assert.deepEqual(ui.current(), filter); assert.equal(ui.applied(), 0);
        assert.equal(ui.load.disabled, false); assert.equal(ui.input.value, ''); assert.equal(ui.reports.at(-1).error, true);
    }
}));
