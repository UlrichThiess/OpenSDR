import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioFilterProcessor, normalizeAudioFilter, audioFilterSections, filterResponseDb, filterBandEdges, filterBandwidthAt } from '../src/audio-filter.js';
import { MonitoredPlayer } from '../src/audio-analysis.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

const config = bands => normalizeAudioFilter({ bypass: false, highpass: { enabled: false }, lowpass: { enabled: false }, bands });
const tone = (hz, length = 96000, amplitude = .1) => Float32Array.from({ length }, (_, i) => amplitude * Math.sin(2 * Math.PI * hz * i / 48000));
const rms = (values, start = 48000) => Math.sqrt(values.slice(start).reduce((sum, value) => sum + value * value, 0) / (values.length - start));
const measured = (filter, hz) => { const input = tone(hz); return 20 * Math.log10(rms(new AudioFilterProcessor(48000, filter).process(input)[0]) / rms(input)); };
const near = (a, b, tolerance = .03) => assert.ok(Math.abs(a - b) < tolerance, `${a} / ${b}`);

test('Tief/Hoch heben die richtige Frequenzseite an; Anhebung spiegelt Absenkung ohne Resonanz', () => {
    for (const type of ['highpass', 'lowpass']) for (const slope of [12, 17, 48, 768, 'vertical']) {
        const edge = { enabled: true, frequency: 1000, slope };
        const cut = audioFilterSections({ ...config([]), [type]: { ...edge, attenuation: 12 } });
        const value = { ...config([]), [type]: { ...edge, attenuation: -12 } };
        const boost = audioFilterSections(value);
        near(filterResponseDb(boost, type === 'highpass' ? 0 : 24000), 12, .001);
        near(filterResponseDb(boost, type === 'highpass' ? 24000 : 0), 0, .001);
        for (let hz = 20; hz < 24000; hz *= 1.1) {
            const db = filterResponseDb(boost, hz);
            assert.ok(db >= -.001 && db <= 12.001);
            near(db, -filterResponseDb(cut, hz), .001);
        }
        const hz = type === 'highpass' ? 600 : 1500;
        near(measured(value, hz), filterResponseDb(boost, hz), .04);
    }
});

test('T/H-Anhebung bleibt bei extremem Grundpegel und steilen Flanken endlich und klingt ab', () => {
    for (const type of ['highpass', 'lowpass']) for (const frequency of [20, 1000, 19999]) {
        const value = { ...config([]), gain: -96, [type]: { enabled: true, frequency, slope: 'vertical', attenuation: -114 } };
        const normalized = normalizeAudioFilter(value);
        assert.deepEqual(normalizeAudioFilter(normalized), normalized);
        const processor = new AudioFilterProcessor(48000, value), impulse = new Float32Array(96000);
        impulse[0] = .01;
        const [response] = processor.process(impulse);
        assert.ok(response.every(sample => Number.isFinite(sample) && Math.abs(sample) < 1));
        assert.ok(rms(processor.process(new Float32Array(96000))[0]) < 1e-6);
    }
});

test('Ohne ist der verlustfreie Standard; ungueltige Werte bleiben begrenzt und IDs eindeutig', () => {
    const filter = new AudioFilterProcessor(), left = tone(1000, 100), right = tone(2000, 100);
    const output = filter.process(left, right); assert.strictEqual(output[0], left); assert.strictEqual(output[1], right);
    const value = normalizeAudioFilter({ bypass: false, highpass: { frequency: Infinity, slope: 30 }, lowpass: { frequency: -1 }, bands: [
        { type: 'notch', id: Number.MAX_SAFE_INTEGER, frequency: NaN, bandwidth: -5 }, { type: 'peak', id: Number.MAX_SAFE_INTEGER, gain: 100 },
        { type: 'invalid' }, null, { type: 'notch', id: 1 }] });
    assert.equal(value.highpass.frequency, 20); assert.equal(value.highpass.slope, 30); assert.equal(value.lowpass.frequency, 21);
    assert.equal(value.bands[0].bandwidth, .001); assert.equal(value.bands[1].gain, 18);
    assert.equal(new Set(value.bands.map(row => row.id)).size, 3);
    assert.equal(normalizeAudioFilter({ bands: Array.from({ length: 100 }, () => ({ type: 'notch' })) }).bands.length, 32);
    assert.deepEqual(normalizeAudioFilter(value), value);
});

test('Notch unterdrueckt den Stoerton, Peak hebt an; beide Audiokanaele bleiben unabhaengig', () => {
    const notch = config([{ id: 1, type: 'filter', frequency: 1000, bandwidth: 10, gain: -60 }]);
    near(measured(notch, 1000), -60); near(measured(notch, 4000), 0, .04);
    const peak = config([{ id: 1, type: 'peak', frequency: 1000, bandwidth: 500, gain: 12 }]);
    near(measured(peak, 1000), 12);
    const left = tone(1000), right = tone(3000), copy = left.slice();
    const [l, r] = new AudioFilterProcessor(48000, notch).process(left, right);
    near(rms(l) / rms(left), .001, 1e-6); assert.ok(rms(r) > .05); assert.deepEqual(left, copy);
    const [silent] = new AudioFilterProcessor(48000, peak).process(new Float32Array(right.length), right);
    assert.ok(silent.every(value => value === 0));
});

test('Bandbreitengriffe entsprechen halber Anhebung und halber Daempfung', () => {
    for (const frequency of [40, 1000, 10000, 19000]) for (const bandwidth of [1, 100, 1000]) {
        const edges = filterBandEdges(frequency, bandwidth);
        near(edges.max - edges.min, bandwidth, 1e-8);
        for (const edge of [edges.min, edges.max]) {
            near(filterBandwidthAt(frequency, edge), bandwidth, .001);
            for (const gain of [-12, 12]) {
                const sections = audioFilterSections(config([{ id: 1, type: 'filter', frequency, bandwidth, gain }]));
                near(filterResponseDb(sections, edge), gain / 2, .001);
            }
        }
    }
});

test('Hoch- und Tiefpass liefern die gewaehlte Butterworth-Steigung ohne Resonanzueberhoehung', () => {
    for (const type of ['highpass', 'lowpass']) for (const slope of [12, 24, 48, 96]) {
        const value = config([]); value[type] = { enabled: true, frequency: 1000, slope };
        near(measured(value, 1000), -3.0103);
        // Im messbaren Uebergang pruefen, oberhalb des Float32-Quantisierungsrauschens.
        const distant = type === 'lowpass' ? 1500 : 1000 / 1.5;
        const attenuation = measured(value, distant);
        assert.ok(attenuation < -slope * Math.log2(1.5) * .97, `${type} ${slope}: ${attenuation}`);
        const sections = audioFilterSections(value);
        near(attenuation, filterResponseDb(sections, distant));
        for (let hz = 20; hz < 20000; hz *= 1.05) assert.ok(filterResponseDb(sections, hz) <= .00001);
    }
});

test('Mehrere Filter werden kombiniert; Blockgrenzen und Neustart veraendern den Klang nicht', () => {
    const value = config([{ id: 1, type: 'notch', frequency: 1000, bandwidth: 100 }, { id: 2, type: 'notch', frequency: 2000, bandwidth: 50 }, { id: 3, type: 'peak', frequency: 3000, bandwidth: 200, gain: 9 }]);
    const input = tone(3000), once = new AudioFilterProcessor(48000, value).process(input)[0], processor = new AudioFilterProcessor(48000, value);
    const blocks = new Float32Array(input.length);
    for (let offset = 0; offset < input.length; offset += 1024) blocks.set(processor.process(input.subarray(offset, offset + 1024))[0], offset);
    assert.deepEqual(blocks, once);
    near(20 * Math.log10(rms(once) / rms(input)), filterResponseDb(audioFilterSections(value), 3000));
    processor.reset(); assert.ok(processor.process(new Float32Array(4000))[0].every(value => value === 0));
    assert.deepEqual(processor.config, value);
});

test('HP/TP begrenzen die Sperrdaempfung unabhaengig von der Steigung und bleiben monoton', () => {
    for (const type of ['highpass', 'lowpass']) for (const slope of [12, 24, 48, 96]) for (const attenuation of [0, 6, 24, 60, 96]) {
        const value = config([]); value[type] = { enabled: true, frequency: 1000, slope, attenuation };
        const sections = audioFilterSections(value);
        near(filterResponseDb(sections, type === 'highpass' ? 0 : 24000), -attenuation, .001);
        near(filterResponseDb(sections, type === 'highpass' ? 24000 : 0), 0, .001);
        // Analytischer Butterworth-Shelf nach bilinearer Frequenzabbildung.
        const frequency = type === 'highpass' ? 600 : 1500;
        const ratio = Math.tan(Math.PI * frequency / 48000) / Math.tan(Math.PI * 1000 / 48000);
        const power = ratio ** (slope / 3), floor = 10 ** (-attenuation / 10);
        const expected = 10 * Math.log10(type === 'highpass' ? (power + floor) / (1 + power) : (1 + floor * power) / (1 + power));
        near(measured(value, frequency), expected, .04);
        let previous = type === 'highpass' ? -attenuation : 0;
        for (let hz = 20; hz < 24000; hz *= 1.1) {
            const db = filterResponseDb(sections, hz);
            assert.ok(db >= -attenuation - .001 && db <= .001);
            assert.ok(type === 'highpass' ? db >= previous - .001 : db <= previous + .001);
            previous = db;
        }
    }
});

test('96-dB-Flanken bleiben auch an den Frequenzgrenzen bei langem Betrieb stabil', () => {
    for (const frequency of [20, 1000, 19999]) {
        const value = config([]); value.highpass = { frequency, slope: 96, attenuation: 96, enabled: true };
        value.lowpass = { frequency: frequency + 1, slope: 96, attenuation: 96, enabled: true };
        const processor = new AudioFilterProcessor(48000, value), impulse = new Float32Array(48000); impulse[0] = 1;
        const [response] = processor.process(impulse);
        assert.ok(response.every(sample => Number.isFinite(sample) && Math.abs(sample) < 1));
        assert.ok(rms(processor.process(new Float32Array(96000))[0]) < 1e-6);
    }
});

test('Umschalten blendet ueber, umgeht danach unveraendert und aktiviert gespeicherte Filter erneut', () => {
    const value = config([{ id: 1, type: 'peak', frequency: 1000, bandwidth: 100, gain: 12 }]);
    const processor = new AudioFilterProcessor(), input = new Float32Array(2048).fill(.1);
    processor.set(value); assert.equal(processor.process(input)[0][0], input[0]);
    processor.set({ ...value, bypass: true }); processor.process(input);
    assert.strictEqual(processor.process(input)[0], input);
    processor.set(value); assert.equal(processor.config.bands.length, 1);
    assert.ok(processor.process(input)[0].every(Number.isFinite));
    for (const frequency of [20, 19999]) {
        processor.set({ ...value, highpass: { frequency, slope: 48 }, lowpass: { frequency: frequency + 1, slope: 48 } });
        assert.ok(processor.process(input)[0].every(Number.isFinite));
    }
});

test('Analog- und Digitalausgang sowie Pegelmessung verwenden dieselben gefilterten Samples', () => {
    let received;
    const monitor = new MonitoredPlayer({ sampleRate: 48000, play: (l, r) => { received = [l, r]; } }, config([{ id: 1, type: 'filter', frequency: 1500, bandwidth: 2, gain: -96 }]));
    for (const digital of [false, true]) {
        monitor.setDigital(digital); monitor.play(tone(1500));
        assert.ok(rms(received[0]) < 1.2e-6); assert.deepEqual(received[0], received[1]);
        assert.ok(Math.max(...monitor.analysis.read().spectrum) < -100);
        monitor.reset(); assert.equal(monitor.filter.config.bands.length, 1);
    }
});

test('Sicherung erhaelt mehrere Filter, Bypass und beide Steigungen; Teilimporte erhalten fehlende Werte', () => {
    const value = config([{ id: 1, type: 'notch', frequency: 200, bandwidth: 20 }, { id: 2, type: 'peak', frequency: 3000, bandwidth: 500, gain: 8, enabled: false }]);
    value.highpass.slope = 48; value.lowpass.slope = 12;
    const saved = createBackup({ preferences: { audioFilter: value } });
    assert.deepEqual(parseBackup(JSON.stringify(saved), createBackup({})).preferences.audioFilter, value);
    assert.deepEqual(parseBackup('{"preferences":{"controls":{"volume":20}}}', saved).preferences.audioFilter, value);
    const partial = parseBackup('{"preferences":{"audioFilter":{"highpass":{"frequency":100},"bypass":true}}}', saved).preferences.audioFilter;
    assert.equal(partial.highpass.frequency, 100); assert.equal(partial.highpass.slope, 48); assert.equal(partial.lowpass.slope, 12);
    assert.deepEqual(partial.bands, value.bands); assert.equal(partial.bypass, true);
    for (const bad of [{ bands: {} }, { highpass: [] }, []]) assert.throws(() => parseBackup(JSON.stringify({ preferences: { audioFilter: bad } }), saved));
    const legacy = structuredClone(saved); delete legacy.preferences.audioFilter;
    assert.deepEqual(parseBackup(JSON.stringify(legacy), saved).preferences.audioFilter, normalizeAudioFilter());
});

test('Gesamtpegel wirkt auf beide Kanaele und die angezeigte Kurve, Ohne ueberbrueckt ihn', () => {
    for (const gain of [-96, -60, -18, 6, 18]) {
        const value = { ...config([]), gain }, sections = audioFilterSections(value);
        near(measured(value, 1000), gain);
        for (const hz of [20, 1000, 10000, 20000]) near(filterResponseDb(sections, hz), gain);
        const input = tone(1000), [left, right] = new AudioFilterProcessor(48000, value).process(input, Float32Array.from(input, v => -v));
        near(rms(left), rms(right), 1e-8);
        const bypass = new AudioFilterProcessor(48000, { ...value, bypass: true });
        assert.strictEqual(bypass.process(input)[0], input); assert.equal(bypass.config.gain, gain);
    }
    assert.equal(normalizeAudioFilter({}).gain, 0); assert.equal(normalizeAudioFilter({ gain: NaN }).gain, 0);
    assert.equal(normalizeAudioFilter({ gain: -100 }).gain, -96); assert.equal(normalizeAudioFilter({ gain: 100 }).gain, 18);
});

test('Zwei schmale Peaks heben RTTY-Toene ueber einen abgesenkten Grundpegel', () => {
    const value = { ...config([{ id: 1, type: 'peak', frequency: 1000, bandwidth: 20, gain: 18 },
        { id: 2, type: 'peak', frequency: 1170, bandwidth: 20, gain: 18 }]), gain: -18 };
    for (const hz of [1000, 1170]) near(measured(value, hz), 0, .2);
    near(measured(value, 3000), -18, .05);
    const saved = createBackup({ preferences: { audioFilter: value } });
    assert.deepEqual(parseBackup(JSON.stringify(saved), createBackup({})).preferences.audioFilter, value);
    const partial = parseBackup('{"preferences":{"audioFilter":{"gain":-24}}}', saved).preferences.audioFilter;
    assert.equal(partial.gain, -24); assert.deepEqual(partial.bands, value.bands);
    assert.equal(parseBackup('{"preferences":{"controls":{"volume":20}}}', saved).preferences.audioFilter.gain, -18);
    const legacy = structuredClone(saved); delete legacy.preferences.audioFilter.gain;
    assert.equal(parseBackup(JSON.stringify(legacy), saved).preferences.audioFilter.gain, 0);
});


test('Peaks ueber 18 dB wirken im Audiosignal und bleiben in Sicherungen erhalten', () => {
    for (const gain of [24, 48, 60]) {
        const value = normalizeAudioFilter({ bypass: false, bands: [{ id: 1, type: 'peak', frequency: 1000, bandwidth: 500, gain }], gain: -gain });
        near(measured(value, 1000), 0);
        const sections = audioFilterSections(value);
        near(filterResponseDb(sections, 1000), 0);
        for (const edge of Object.values(filterBandEdges(1000, 500))) near(filterResponseDb(sections, edge), -gain / 2);
        const saved = createBackup({ preferences: { audioFilter: value } });
        assert.deepEqual(parseBackup(JSON.stringify(saved), createBackup({})).preferences.audioFilter, value);
    }
});


test('Steilheit null ist unabhaengig von Frequenz und Daempfung ein unveraenderter Durchlass', () => {
    const defaults = normalizeAudioFilter(); assert.equal(defaults.highpass.slope, 0); assert.equal(defaults.lowpass.slope, 0);
    for (const hz of [20, 1000, 10000]) {
        const value = { bypass: false, highpass: { frequency: hz, slope: 0 }, lowpass: { frequency: hz + 1, slope: 0 } };
        assert.deepEqual(audioFilterSections(value), []);
        const input = tone(1000, 4096), output = new AudioFilterProcessor(48000, value).process(input);
        assert.strictEqual(output[0], input); assert.strictEqual(output[1], input);
    }
    const value = normalizeAudioFilter({ highpass: { slope: -1 }, lowpass: { slope: 100 } });
    assert.equal(value.highpass.slope, 0); assert.equal(value.lowpass.slope, 100);
    assert.equal(normalizeAudioFilter({ highpass: { slope: NaN } }).highpass.slope, 0);
});

test('Freie Steilheiten folgen der logarithmischen Interpolation und wirken auf das echte Audio', () => {
    for (const type of ['highpass', 'lowpass']) for (const slope of [.1, 6, 17.5, 30.25, 55.7, 95.9]) {
        const value = config([]); value[type] = { enabled: true, frequency: 1000, slope, attenuation: 96 };
        const sections = audioFilterSections(value), lower = Math.floor(slope / 12) * 12, weight = (slope - lower) / 12;
        const low = audioFilterSections({ ...value, [type]: { ...value[type], slope: lower } });
        const high = audioFilterSections({ ...value, [type]: { ...value[type], slope: lower + 12 } });
        let previous = type === 'highpass' ? -100 : 0;
        for (let hz = 20; hz < 23000; hz *= 1.07) {
            const actual = filterResponseDb(sections, hz);
            const expected = filterResponseDb(low, hz) * (1 - weight) + filterResponseDb(high, hz) * weight;
            near(actual, expected, .35); assert.ok(actual <= .001);
            assert.ok(type === 'highpass' ? actual >= previous - .001 : actual <= previous + .001);
            previous = actual;
        }
        const hz = type === 'highpass' ? 600 : 1500;
        near(measured(value, hz), filterResponseDb(sections, hz), .04);
        const saved = createBackup({ preferences: { audioFilter: value } });
        assert.deepEqual(parseBackup(JSON.stringify(saved), createBackup({})).preferences.audioFilter, value);
    }
});

test('Uebergaenge bei null und zwischen Butterworth-Ordnungen bleiben ohne Sprung', () => {
    for (const type of ['highpass', 'lowpass']) for (const boundary of [0, 12, 24, 36, 48, 60, 72, 84, 96]) {
        const section = slope => audioFilterSections({ ...config([]), [type]: { enabled: true, frequency: 1000, slope } });
        const below = section(Math.max(0, boundary - .001)), above = section(Math.min(96, boundary + .001));
        for (const hz of [100, 600, 1000, 1500, 10000]) near(filterResponseDb(below, hz), filterResponseDb(above, hz), .02);
    }
});

test('Gebrochene Steilheiten bleiben bei Grenzfrequenzen und Aenderungen im Datenstrom stabil', () => {
    for (const frequency of [20, 1000, 19999]) {
        const value = { ...config([]), highpass: { enabled: true, frequency, slope: 17.5 },
            lowpass: { enabled: true, frequency: frequency + 1, slope: 95.9 } };
        const processor = new AudioFilterProcessor(48000, value), impulse = new Float32Array(48000); impulse[0] = 1;
        assert.ok(processor.process(impulse)[0].every(sample => Number.isFinite(sample) && Math.abs(sample) < 1));
        for (const slope of [17.6, 24, 24.1, 0, .1, 96]) {
            processor.set({ ...value, highpass: { ...value.highpass, slope }, lowpass: { ...value.lowpass, slope } });
            const input = tone(1000, 2048);
            assert.ok(processor.process(input, Float32Array.from(input, v => -v)).every(channel => channel.every(Number.isFinite)));
        }
    }
});

test('Blockweise Berechnung erhaelt Stereo und Ueberblendung bei beliebigen Blockgrenzen', () => {
    const first = { ...config([]), lowpass: { enabled: true, frequency: 1800, slope: 17.5 } };
    const second = { ...config([]), highpass: { enabled: true, frequency: 500, slope: 55.7 } };
    const input = tone(1000, 4096), right = tone(700, 4096);
    const run = block => {
        const processor = new AudioFilterProcessor(48000, first), leftOut = new Float32Array(input.length), rightOut = new Float32Array(input.length);
        processor.process(tone(1000, 2048), tone(700, 2048)); processor.set(second);
        for (let offset = 0; offset < input.length; offset += block) {
            const [l, r] = processor.process(input.subarray(offset, offset + block), right.subarray(offset, offset + block));
            leftOut.set(l, offset); rightOut.set(r, offset);
        }
        return [leftOut, rightOut];
    };
    assert.deepEqual(run(137), run(4096)); assert.deepEqual(run(1024), run(4096));
});


test('Notch-/Peak-Flanken sind unabhaengig von Bandbreite und Anhebung und wirken im Audio', () => {
    for (const gain of [-12, 12]) {
        let previous = Infinity;
        for (const slope of [6, 12, 17.5, 24, 55.7, 96]) {
            const value = config([{ id: 1, type: 'filter', frequency: 1000, bandwidth: 200, gain, slope }]);
            const sections = audioFilterSections(value), edges = filterBandEdges(1000, 200);
            for (const hz of [edges.min, edges.max]) near(filterResponseDb(sections, hz), gain / 2, .2);
            const side = Math.abs(filterResponseDb(sections, 1500)); assert.ok(side < previous + .00001); previous = side;
            near(filterResponseDb(sections, 1000), gain, .001);
            const hz = gain < 0 ? edges.min : 1000;
            near(measured(value, hz), filterResponseDb(sections, hz), .04);
            const saved = createBackup({ preferences: { audioFilter: value } });
            assert.deepEqual(parseBackup(JSON.stringify(saved), createBackup({})).preferences.audioFilter, value);
        }
        const zero = config([{ id: 1, type: 'filter', frequency: 1000, bandwidth: 200, gain, slope: 0 }]);
        assert.deepEqual(audioFilterSections(zero), []);
        const input = tone(1000, 1024); assert.strictEqual(new AudioFilterProcessor(48000, zero).process(input)[0], input);
        const legacy = normalizeAudioFilter({ bands: [{ type: 'filter' }] }); assert.equal(legacy.bands[0].slope, 6);
    }
});

test('Gebrochene Bandflanken bleiben an den Frequenzgrenzen stabil und erhoehen keine Seitenbaender', () => {
    for (const gain of [-12, 12]) for (const frequency of [20, 1000, 19999]) for (const slope of [17.5, 95.9]) {
        const value = config([{ id: 1, type: 'filter', frequency, bandwidth: 50, gain, slope }]);
        const processor = new AudioFilterProcessor(48000, value), impulse = new Float32Array(4096); impulse[0] = 1;
        const [left, right] = processor.process(impulse, new Float32Array(4096));
        assert.ok(left.every(sample => Number.isFinite(sample) && Math.abs(sample) < 2)); assert.ok(right.every(sample => sample === 0));
        const sections = audioFilterSections(value);
        for (let hz = 20; hz < 23000; hz *= 1.1) {
            const db = filterResponseDb(sections, hz); assert.ok(Number.isFinite(db));
            assert.ok(gain < 0 ? db >= -12.001 && db <= .001 : db >= -.001 && db <= 12.001);
        }
    }
});

test('Bandflanken aendern sich stetig an den Ordnungsgrenzen und beim Anpassen im Datenstrom', () => {
    for (const gain of [-12, 12]) {
        const value = slope => config([{ id: 1, type: 'filter', frequency: 1000, bandwidth: 200, gain, slope }]);
        for (const boundary of [0, 6, 12, 24, 48, 96]) {
            const below = audioFilterSections(value(Math.max(0, boundary - .001)));
            const above = audioFilterSections(value(Math.min(96, boundary + .001)));
            for (const hz of [800, 900, 1100, 1400]) near(filterResponseDb(below, hz), filterResponseDb(above, hz), .03);
        }
        const processor = new AudioFilterProcessor(48000, value(6)), input = tone(1000, 2048);
        for (const slope of [6.1, 17.5, 48, 95.9, 0]) {
            processor.set(value(slope)); assert.ok(processor.process(input)[0].every(Number.isFinite));
        }
    }
});

test('Ein Filter hebt an und senkt ab, null ist verlustfrei; Sicherungen behalten das Vorzeichen', () => {
    for (const gain of [-60, -12, -.5, 0, .5, 12, 18]) {
        const value = config([{ id: 1, type: 'filter', frequency: 1500, bandwidth: 200, gain }]);
        assert.equal(value.bands[0].gain, gain);
        near(measured(value, 1500), gain);
        const saved = createBackup({ preferences: { audioFilter: value } });
        assert.deepEqual(parseBackup(JSON.stringify(saved), createBackup({})).preferences.audioFilter, value);
        if (!gain) {
            assert.deepEqual(audioFilterSections(value), []);
            const input = tone(1500, 2048); assert.strictEqual(new AudioFilterProcessor(48000, value).process(input)[0], input);
        }
    }
    for (const gain of [-120, 120]) assert.equal(config([{ type: 'filter', gain }]).bands[0].gain, Math.min(18, gain));
});

test('Anhebung und Daempfung sind auch mit freien Flanken reziprok und wechseln ohne Kanalvermischung', () => {
    for (const slope of [.1, 3, 6, 12, 17.5, 48, 95.9, 96]) {
        const value = gain => config([{ id: 1, type: 'filter', frequency: 1500, bandwidth: 200, slope, gain }]);
        const boost = audioFilterSections(value(18)), cut = audioFilterSections(value(-18));
        for (const hz of [20, 1000, 1400, 1500, 1600, 2000, 19000]) near(filterResponseDb(boost, hz) + filterResponseDb(cut, hz), 0, .001);
        const processor = new AudioFilterProcessor(48000, value(12));
        for (const gain of [1, 0, -1, -24, 0, 12]) {
            processor.set(value(gain));
            const [left, right] = processor.process(tone(1500, 2048), new Float32Array(2048));
            assert.ok(left.every(Number.isFinite)); assert.ok(right.every(sample => sample === 0));
        }
    }
});

test('Gespeicherte Notches werden einmalig zu absenkenden Filtern mit erhaltener Sperrbreite', () => {
    for (const slope of [6, 12, 17.5, 24, 55.7, 96]) {
        const legacy = { bypass: false, bands: [{ id: 7, type: 'notch', frequency: 1000, bandwidth: 100, slope },
            { id: 9, type: 'peak', frequency: 3000, bandwidth: 500, gain: 8, enabled: false }] };
        const value = normalizeAudioFilter(legacy), filter = value.bands[0];
        assert.equal(filter.type, 'filter'); assert.equal(filter.gain, -96); assert.equal(filter.id, 7);
        assert.equal(filter.frequency, 1000); assert.equal(filter.slope, slope);
        assert.equal(value.bands[1].type, 'filter'); assert.equal(value.bands[1].gain, 8);
        assert.equal(value.bands[1].bandwidth, 500); assert.equal(value.bands[1].enabled, false);
        const sections = audioFilterSections(value);
        near(filterResponseDb(sections, 1000), -96, .001);
        for (const edge of Object.values(filterBandEdges(1000, 100))) near(filterResponseDb(sections, edge), -3.0103, .5);
        assert.deepEqual(normalizeAudioFilter(value), value);
        const restored = parseBackup(JSON.stringify({ preferences: { audioFilter: legacy } }), createBackup({})).preferences.audioFilter;
        assert.deepEqual(restored, value);
    }
});

test('Sehr steile HP/TP und senkrechte Endstellung wirken im Audio und bleiben endlich', () => {
    for (const type of ['highpass', 'lowpass']) for (const slope of [120, 384, 767.5, 'vertical']) {
        const value = config([]); value[type] = { enabled: true, frequency: 1000, slope, attenuation: 96 };
        const sections = audioFilterSections(value);
        near(filterResponseDb(sections, 1000), -3.0103, .15);
        const hz = type === 'highpass' ? 900 : 1100;
        near(measured(value, hz), filterResponseDb(sections, hz), .15);
        assert.ok(filterResponseDb(sections, hz) < -15);
        for (const frequency of [20, 1000, 19999]) {
            value[type].frequency = frequency;
            const processor = new AudioFilterProcessor(48000, value), impulse = new Float32Array(48000); impulse[0] = 1;
            const [left, right] = processor.process(impulse, new Float32Array(48000));
            assert.ok(left.every(sample => Number.isFinite(sample) && Math.abs(sample) < 1.01));
            assert.ok(right.every(sample => sample === 0));
        }
        const restored = parseBackup(JSON.stringify(createBackup({ preferences: { audioFilter: value } })), createBackup({}));
        assert.equal(restored.preferences.audioFilter[type].slope, slope);
    }
});
