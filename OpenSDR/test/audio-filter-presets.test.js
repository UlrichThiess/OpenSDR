import test from 'node:test';
import assert from 'node:assert/strict';
import { createFilterPreset, parseFilterPreset, normalizeAudioFilterFavorites, saveAudioFilterFavorite, maxFilterPresetBytes, fixedAudioFilterFavorites, audioFilterFavoriteDetails } from '../src/audio-filter-presets.js';
import { normalizeAudioFilter, audioFilterSections, filterResponseDb, AudioFilterProcessor } from '../src/audio-filter.js';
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

test('Filterfavoriten behalten alle Werte, Reihenfolge und Teilimporte; alte Gesamtsicherungen setzen sie zurueck', () => {
    let rows = saveAudioFilterFavorite([], 'RTTY', filter);
    rows = saveAudioFilterFavorite(rows, 'Sprache', { ...filter, gain: -24, bypass: true });
    const backup = createBackup({ preferences: { audioFilterFavorites: rows } });
    assert.deepEqual(parseBackup(JSON.stringify(backup), createBackup({})).preferences.audioFilterFavorites, rows);
    assert.deepEqual(parseBackup('{"preferences":{"controls":{"volume":20}}}', backup).preferences.audioFilterFavorites, rows);
    assert.deepEqual(parseBackup('{"preferences":{"audioFilterFavorites":[]}}', backup).preferences.audioFilterFavorites, []);
    const old = structuredClone(backup); delete old.preferences.audioFilterFavorites;
    assert.deepEqual(parseBackup(JSON.stringify(old), backup).preferences.audioFilterFavorites, []);
    for (const bad of [{}, [null], [{ name: 'Test' }], [{ name: '', filter }]]) assert.throws(() => parseBackup(JSON.stringify({ preferences: { audioFilterFavorites: bad } }), backup));
    const normalized = normalizeAudioFilterFavorites(rows); rows[0].filter.gain = 99;
    assert.equal(normalized[0].filter.gain, -18);
});

test('Benannte Filterfavoriten lassen sich aktualisieren und umbenennen; Begrenzung schuetzt die Liste', () => {
    let rows = saveAudioFilterFavorite([], '  RTTY  ', filter);
    rows = saveAudioFilterFavorite(rows, 'RTTY', { ...filter, gain: -24 });
    assert.equal(rows.length, 1); assert.equal(rows[0].filter.gain, -24);
    rows = saveAudioFilterFavorite(rows, 'Daten', rows[0].filter, 0); assert.equal(rows[0].name, 'Daten');
    assert.throws(() => saveAudioFilterFavorite(rows, ' ', filter));
    rows = saveAudioFilterFavorite(rows, 'Sprache', filter);
    assert.throws(() => saveAudioFilterFavorite(rows, 'Sprache', filter, 0));
    rows = Array.from({ length: 30 }, (_, i) => ({ name: `Filter ${i}`, filter }));
    assert.throws(() => saveAudioFilterFavorite(rows, 'Neu', filter), /30/);
    assert.equal(saveAudioFilterFavorite(rows, 'Filter 0', { ...filter, gain: -30 })[0].filter.gain, -30);
    assert.deepEqual(normalizeAudioFilterFavorites(null), []);
});

test('Feste CW-Favoriten behalten ihre Durchlassbreiten und unabhaengige Kopien', () => {
    const presets = fixedAudioFilterFavorites(); assert.equal(presets.length, 13);
    const widths = [100, 250, 500];
    presets.slice(0, 3).forEach(({ filter }, index) => {
        const hp = filter.highpass.frequency, lp = filter.lowpass.frequency, sections = audioFilterSections(filter);
        assert.equal(filter.bypass, false); assert.equal(filter.gain, 0); assert.equal(lp - hp, widths[index]); assert.equal((hp + lp) / 2, 600);
        assert.ok(Math.abs(filterResponseDb(sections, 600)) < .1);
        for (const hz of [hp, lp]) assert.ok(Math.abs(filterResponseDb(sections, hz) + 3.0103) < .02, `Bandgrenze bei ${hz} Hz`);
        for (const hz of [hp - 100, lp + 100]) assert.ok(filterResponseDb(sections, hz) < -40, `Sperrbereich bei ${hz} Hz`);
    });
    const original = fixedAudioFilterFavorites(); presets[0].filter.highpass.frequency = 999;
    assert.deepEqual(fixedAudioFilterFavorites(), original);
});

test('SSB Weit hat die Grenzfrequenzen 200 und 3000 Hz bei 48 dB pro Oktave', () => {
    const { filter } = fixedAudioFilterFavorites().find(row => row.name === 'SSB Weit (200–3000 Hz)');
    const sections = audioFilterSections(filter);
    for (const [edge, hz] of [[filter.highpass, 200], [filter.lowpass, 3000]]) {
        assert.equal(edge.frequency, hz);
        assert.equal(edge.slope, 48);
        assert.ok(Math.abs(filterResponseDb(sections, hz) + 3.0103) < .02);
    }
});

test('Neue Daten- und Sprachfilter erhalten Nutztoene sowie Synchronisation und unterdruecken Signale ausserhalb', () => {
    const cases = [
        ['Wetterfax', [1475, 1500, 1900, 2300, 2325]],
        ['NAVTEX / SITOR-B', [1565, 1615, 1700, 1785, 1835]],
        ['SSTV', [600, 800, 1100, 1200, 1500, 1900, 2100, 2300]],
        ['PSK31', [984, 1000, 1016]], ['PSK63', [968, 1000, 1032]],
        ['FT8 / FT4', [200, 500, 1000, 2000, 3000, 3500]],
        ['SSB Normal', [500, 1000, 1500, 2200]], ['SSB Schmal', [500, 1000, 1500]],
        ['SSB Weit', [250, 500, 1000, 1800, 2500]]
    ];
    for (const [prefix, tones] of cases) {
        const preset = fixedAudioFilterFavorites().find(row => row.name.startsWith(prefix)), filter = preset.filter;
        assert.equal(filter.bypass, false); assert.equal(filter.gain, 0); assert.deepEqual(filter.bands, []);
        const sections = audioFilterSections(filter);
        for (const hz of tones) assert.ok(filterResponseDb(sections, hz) > -1, `${prefix}: Nutzton ${hz} Hz`);
        for (const hz of [filter.highpass.frequency / 2, filter.lowpass.frequency * 1.5]) {
            assert.ok(filterResponseDb(sections, hz) < -24, `${prefix}: Stoerfrequenz ${hz} Hz`);
        }
        for (let hz = 20; hz <= 20000; hz *= 1.03) {
            const db = filterResponseDb(sections, hz); assert.ok(Number.isFinite(db) && db < .01, `${prefix}: keine Anhebung`);
        }
        const input = Float32Array.from({ length: 48000 }, (_, i) => .1 * Math.sin(2 * Math.PI * tones[1] * i / 48000));
        const [left, right] = new AudioFilterProcessor(48000, filter).process(input, new Float32Array(input.length));
        assert.ok(left.every(value => Number.isFinite(value) && Math.abs(value) < .15));
        assert.ok(right.every(value => value === 0));
        const energy = values => values.slice(24000).reduce((sum, value) => sum + value * value, 0);
        assert.ok(Math.abs(10 * Math.log10(energy(left) / energy(input)) - filterResponseDb(sections, tones[1])) < .03);
        const backup = createBackup({ preferences: { audioFilter: filter, audioFilterFavorites: [preset] } });
        const restored = parseBackup(JSON.stringify(backup), createBackup({}));
        assert.deepEqual(restored.preferences.audioFilter, filter);
        assert.deepEqual(restored.preferences.audioFilterFavorites[0], preset);
    }
});

test('Ausserhalb von RTTY bleibt der Doppelfilter mit 150 Hz je Ton erhalten', () => {
    const presets = fixedAudioFilterFavorites().filter(row => row.name.startsWith('RTTY'));
    assert.deepEqual(presets.map(row=>row.name), ['RTTY 170 Hz (2 × 150 Hz)']);
    const [{name, filter}] = presets;
    const sections = audioFilterSections(filter);
    assert.equal(filter.bypass, false); assert.equal(filter.bands.length, 2);
    assert.deepEqual(filter.bands.map(band => band.frequency), [2125, 2295]);
    assert.ok(filter.bands.every(band => band.bandwidth === 150 && band.enabled && band.gain > 0));
    assert.notEqual(filter.bands[0].id, filter.bands[1].id);
    assert.equal(filter.gain, -96);
    assert.deepEqual(filter.bands.map(band => filter.gain + band.gain), [0, 0]);
    for (const hz of [2125, 2295]) assert.ok(Math.abs(filterResponseDb(sections, hz)) < .01, `Ton ${hz} Hz`);
    assert.ok(filterResponseDb(sections, 2210) < -30, 'Zwei getrennte Durchlassbereiche');
    for (const hz of [1000, 2000, 2420, 4000]) assert.ok(filterResponseDb(sections, hz) < -90, `Stoerfrequenz ${hz} Hz`);
    for (let hz = 1900; hz <= 2500; hz += .25) assert.ok(filterResponseDb(sections, hz) < .05, 'Hoechstens 0,05 dB Ueberhoehung durch Ueberlappung');
    const favorites = saveAudioFilterFavorite([], name, filter), backup = createBackup({ preferences: { audioFilter: filter, audioFilterFavorites: favorites } });
    const restored = parseBackup(JSON.stringify(backup), createBackup({}));
    assert.deepEqual(restored.preferences.audioFilter, filter);
    assert.deepEqual(restored.preferences.audioFilterFavorites, favorites);
});

test('Eigene schmale RTTY-Filter bleiben beim Wiederherstellen der Favoriten erhalten', () => {
    const filter = fixedAudioFilterFavorites().find(row=>row.name.startsWith('RTTY')).filter;
    for (const band of filter.bands) { band.bandwidth = 50; band.slope = 48; }
    const saved = saveAudioFilterFavorite([], 'Mein schmaler RTTY-Filter', filter);
    const backup = createBackup({ preferences: { audioFilterFavorites:saved } });
    const restored = parseBackup(JSON.stringify(backup), createBackup({}));
    assert.deepEqual(restored.preferences.audioFilterFavorites,saved);
});

test('RTTY-Twin-Peaks wirken im Audioprozessor auf beide Kanaele wie in der Filterkurve', () => {
    // Bei -96 dB den Einschwingvorgang der Filter vor der Messung abwarten.
    const rate = 48000, length = rate * 2, rms = values => Math.sqrt(values.slice(rate).reduce((sum, value) => sum + value * value, 0) / rate);
    const tone = hz => Float32Array.from({ length }, (_, i) => .1 * Math.sin(2 * Math.PI * hz * i / rate));
    for (const { filter } of fixedAudioFilterFavorites().filter(row => row.name.startsWith('RTTY'))) {
        const processor = new AudioFilterProcessor(rate, filter), left = tone(2125), right = tone(2295);
        const output = processor.process(left, right);
        for (const [channel, input] of [[0, left], [1, right]]) {
            assert.ok(output[channel].every(Number.isFinite));
            assert.ok(Math.abs(20 * Math.log10(rms(output[channel]) / rms(input))) < .02);
        }
        processor.reset(); const between = tone(2210), filtered = processor.process(between)[0];
        const measured = 20 * Math.log10(rms(filtered) / rms(between));
        assert.ok(measured < -10);
        assert.ok(Math.abs(measured - filterResponseDb(audioFilterSections(filter), 2210)) < .02);
    }
});

test('RTTY-Grundpegel bleibt auch beim schnellen Ziehen ueber den ganzen Bereich ohne Pegelspitzen', () => {
    const rate = 48000;
    for (const { name, filter } of fixedAudioFilterFavorites().filter(row => row.name.startsWith('RTTY'))) for (const [step, size] of [[1, 960], [6, 960], [30, 960], [30, 128]]) {
        const processor = new AudioFilterProcessor(rate, filter); let sample = 0;
        const input = length => Float32Array.from({ length }, (_, i) => .05 * (
            Math.sin(2 * Math.PI * 2125 * (sample + i) / rate) + Math.sin(2 * Math.PI * 2295 * (sample + i) / rate)));
        const prime = input(rate); processor.process(prime, new Float32Array(rate)); sample += rate;
        const targets = [];
        for (let cycle = 0; cycle < 2; cycle++) {
            for (let gain = -18; gain >= -96; gain -= step) targets.push(gain);
            targets.push(-96);
            for (let gain = -96; gain <= 18; gain += step) targets.push(gain);
            targets.push(18);
        }
        targets.push(filter.gain);
        for (const gain of targets) {
            processor.set({ ...filter, gain, bands: filter.bands.map(band => ({ ...band, gain: -gain })) });
            const [left, right] = processor.process(input(size), new Float32Array(size)); sample += size;
            assert.ok(left.every(value => Number.isFinite(value) && Math.abs(value) < .15), `${name}, ${gain} dB, ${step}-dB-Schritte, ${size} Samples`);
            assert.ok(right.every(value => value === 0));
        }
        // Auch die letzte Einstellung einer Folge kuerzer als die Ueberblendung muss ankommen.
        processor.process(input(4096)); sample += 4096;
        const signal = input(rate * 2), actual = processor.process(signal)[0];
        const expected = new AudioFilterProcessor(rate, filter).process(signal)[0];
        for (let i = rate; i < signal.length; i++) assert.ok(Math.abs(actual[i] - expected[i]) < 1e-5);
        const [tail] = processor.process(new Float32Array(rate * 2));
        assert.ok(tail.slice(rate).every(value => Number.isFinite(value) && Math.abs(value) < 1e-6));
    }
});

test('Filterfavoriten-Sortierung bleibt in Gesamtsicherungen und Teilimporten erhalten', () => {
    for (const sort of ['name', 'manual']) {
        const backup = createBackup({ preferences: { audioFilterFavoriteSort: sort, audioFilterFavorites: [{ name: 'Test', filter }] } });
        assert.equal(parseBackup(JSON.stringify(backup), createBackup({})).preferences.audioFilterFavoriteSort, sort);
        assert.equal(parseBackup('{"preferences":{"controls":{"volume":20}}}', backup).preferences.audioFilterFavoriteSort, sort);
        const old = structuredClone(backup); delete old.preferences.audioFilterFavoriteSort;
        assert.equal(parseBackup(JSON.stringify(old), backup).preferences.audioFilterFavoriteSort, 'manual');
    }
    assert.equal(createBackup({ preferences: { audioFilterFavoriteSort: 'invalid' } }).preferences.audioFilterFavoriteSort, 'manual');
});


test('Favoritenhinweise zeigen Grundpegel und jeden Filter mit allen Werten und absolutem Pegel', () => {
    const row = { name: 'Test', filter: normalizeAudioFilter({ bypass: false, gain: -120,
        highpass: { frequency: 250.25, slope: 'vertical', attenuation: 48.12 }, lowpass: { frequency: 4000.75, slope: 24.36, attenuation: 96, enabled: false },
        bands: [{ id: 8, type: 'filter', frequency: 2125.25, bandwidth: 50.75, slope: 48.25, gain: 120 },
            { id: 9, type: 'filter', frequency: 2295, bandwidth: 100, slope: 24, gain: 117.66, enabled: false }] }) };
    const lines = audioFilterFavoriteDetails(row).split('\n');
    assert.equal(lines.length, 6); assert.equal(lines[0], 'Test');
    assert.match(lines[1], /Grundpegel: -96 dB.*Aktiv/);
    assert.match(lines[2], /Tief:.*250 Hz.*Senkrecht.*-168 dB.*Aktiv/);
    assert.match(lines[3], /Hoch:.*4.001 Hz.*24 dB\/Oktave.*-210 dB.*Aus/);
    assert.match(lines[4], /Filter 1 \(F1\):.*2.125 Hz.*51 Hz.*Pegel: 0 dB.*48 dB\/Oktave.*Aktiv/);
    assert.match(lines[5], /Filter 2 \(F2\):.*Pegel: -2 dB.*Aus/);
    const restored = parseBackup(JSON.stringify(createBackup({ preferences: { audioFilterFavorites: [row] } })), createBackup({}));
    assert.equal(audioFilterFavoriteDetails(restored.preferences.audioFilterFavorites[0]), lines.join('\n'));
});

test('Alte RTTY-Favoriten und Sicherungen begrenzen den Grundpegel und erhalten absolute Filterpegel', () => {
    for (const { name, filter } of fixedAudioFilterFavorites().filter(row => row.name.startsWith('RTTY'))) {
        for (const gain of [-150, -130, 48]) {
            const old = { ...filter, gain, bands: filter.bands.map(band => ({ ...band, gain: -gain })) };
            const expected = normalizeAudioFilter(old);
            assert.equal(expected.gain, gain < 0 ? -96 : 18);
            assert.deepEqual(expected.bands.map(band => band.gain + expected.gain), [0, 0]);
            assert.deepEqual(normalizeAudioFilter(expected), expected);
            const preset = { ...createFilterPreset(filter), filter: old };
            assert.deepEqual(parseFilterPreset(JSON.stringify(preset)), expected);
            assert.deepEqual(normalizeAudioFilterFavorites([{ name, filter: old }])[0].filter, expected);
            const saved = createBackup({}); saved.preferences.audioFilter = old;
            saved.preferences.audioFilterFavorites = [{ name, filter: old }];
            const restored = parseBackup(JSON.stringify(saved), createBackup({}));
            assert.deepEqual(restored.preferences.audioFilter, expected);
            assert.deepEqual(restored.preferences.audioFilterFavorites[0].filter, expected);
            if (gain > 0) continue;
            const processor = new AudioFilterProcessor(48000, old);
            const input = Float32Array.from({ length: 96000 }, (_, i) => .05 * (
                Math.sin(2 * Math.PI * 2125 * i / 48000) + Math.sin(2 * Math.PI * 2295 * i / 48000)));
            const [left, right] = processor.process(input, new Float32Array(input.length));
            assert.ok(left.every(sample => Number.isFinite(sample) && Math.abs(sample) < .15));
            assert.ok(right.every(sample => sample === 0));
            const sections = audioFilterSections(expected);
            for (const hz of [2125, 2295]) assert.ok(Math.abs(filterResponseDb(sections, hz)) < 1);
        }
    }
});
