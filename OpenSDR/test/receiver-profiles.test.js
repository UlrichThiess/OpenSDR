import test from 'node:test';
import assert from 'node:assert/strict';
import { ReceiverProfiles, receiverKey, normalizeReceiverProfiles } from '../src/receiver-profiles.js';
import { normalizePreferences } from '../src/preferences.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';
const rtl = { vendorId: 0x0bda, productId: 0x2838, serialNumber: 'RTL-A' };
const rsp = { vendorId: 0x1df7, productId: 0x3020, serialNumber: 'RSP-A' };
const base = normalizePreferences({ controls: { 'rtl-sample-rate': '1024000', 'rsp-sample-rate': '8000000' } }).controls;

test('Physische Empfaenger behalten alle Regler getrennt, auch innerhalb desselben Typs', () => {
    const profiles = new ReceiverProfiles({}, base), rtlB = { ...rtl, serialNumber: 'RTL-B' };
    let controls = { ...base, ...profiles.select(rtl, 'rtl', base, 'AM'), source: 'usb', bandwidth: 6000 };
    Object.assign(controls, { agc: false, gain: 37, ppm: 23, 'sample-rate': '2400000', 'rtl-sample-rate': '2400000', 'direct-sampling': 'q', 'bias-tee': true,
        stereo: true, squelch: 2.5, deemphasis: '75', 'cw-tone': 800, 'buffers-per-second': '40' });
    controls = { ...controls, ...profiles.select(rsp, 'sdrplay', controls, 'AM') };
    assert.equal(controls['sample-rate'], '8000000'); assert.equal(controls.ppm, 0);
    Object.assign(controls, { 'rsp-tuner': '2', 'rsp-antenna': 'sma', 'rsp-lna': '5', 'rsp-agc': false, 'rsp-gr': 53, 'rsp-bias': true,
        'rsp-fm-notch': true, 'rsp-dab-notch': true, 'rsp-am-notch': false, ppm: -11, bandwidth: 10000, 'sample-rate': '6000000', 'rsp-sample-rate': '6000000' });
    controls = { ...controls, ...profiles.select(rtlB, 'rtl', controls, 'AM') };
    assert.equal(controls.gain, 25); assert.equal(controls['bias-tee'], false); assert.equal(controls.ppm, 0);
    controls.gain = 7;
    controls = { ...controls, ...profiles.select(rtl, 'rtl', controls, 'AM') };
    for (const [id, value] of Object.entries({ agc: false, gain: 37, ppm: 23, 'sample-rate': '2400000', 'rtl-sample-rate': '2400000', 'direct-sampling': 'q', 'bias-tee': true,
        stereo: true, squelch: 2.5, deemphasis: '75', 'cw-tone': 800, 'buffers-per-second': '40', bandwidth: 6000 })) assert.equal(controls[id], value, id);
    controls = { ...controls, ...profiles.select(rsp, 'sdrplay', controls, 'AM') };
    for (const [id, value] of Object.entries({ 'rsp-tuner': '2', 'rsp-lna': '5', 'rsp-agc': false, 'rsp-gr': 53, 'rsp-bias': true,
        'rsp-fm-notch': true, 'rsp-dab-notch': true, ppm: -11, bandwidth: 10000, 'sample-rate': '6000000', 'rsp-sample-rate': '6000000' })) assert.equal(controls[id], value, id);
});

test('DAB-Zwangswerte und Testsignal ueberschreiben keine Hardwareprofile', () => {
    const profiles = new ReceiverProfiles({}, base);
    let controls = { ...base, ...profiles.select(rtl, 'rtl', base, 'AM'), source: 'usb', bandwidth: 6000, 'direct-sampling': 'q' };
    profiles.capture(controls, 'AM');
    profiles.capture({ ...controls, 'sample-rate': '2048000', 'direct-sampling': 'off', bandwidth: 1536000 }, 'DAB');
    profiles.capture({ ...controls, source: 'demo', ppm: 150, gain: 49, 'sample-rate': '2400000' }, 'WBFM');
    // Auch beim Zurueckschalten des Quellmenues noch keine Demowerte speichern.
    profiles.capture({ ...controls, source: 'usb', ppm: 150, gain: 49 }, 'WBFM');
    const restored = new ReceiverProfiles(profiles.snapshot({}, 'WBFM'), base).select(rtl, 'rtl', base, 'AM');
    assert.equal(restored['sample-rate'], '1024000'); assert.equal(restored['direct-sampling'], 'q');
    assert.equal(restored.gain, 25); assert.equal(restored.ppm, 0); assert.equal(restored.bandwidth, 6000);
});

test('Profile ueberstehen Neuladen und vollstaendige Sicherung; alter Import hat Vorrang', () => {
    const profiles = new ReceiverProfiles({}, base);
    const controls = { ...base, ...profiles.select(rsp, 'sdrplay', base, 'WBFM'), 'usb-receiver': 'sdrplay', 'rsp-tuner': '2', 'rsp-bias': true, ppm: -17 };
    const backup = createBackup({ preferences: { controls, receiverProfiles: profiles.snapshot(controls, 'WBFM') } });
    const loaded = parseBackup(JSON.stringify(backup), createBackup({}), new Date(backup.savedAt));
    assert.deepEqual(loaded, backup);
    const restored = new ReceiverProfiles(loaded.preferences.receiverProfiles, loaded.preferences.controls).select(rsp, 'sdrplay', base, 'WBFM');
    assert.equal(restored.ppm, -17); assert.equal(restored['rsp-bias'], true);
    const old = structuredClone(backup); delete old.preferences.receiverProfiles; old.preferences.controls.ppm = 7;
    const imported = parseBackup(JSON.stringify(old), backup);
    assert.deepEqual(imported.preferences.receiverProfiles, { selected: null, devices: {} });
    assert.equal(new ReceiverProfiles(imported.preferences.receiverProfiles, imported.preferences.controls).select(rsp, 'sdrplay', base, 'WBFM').ppm, 7);
});

test('Teilsicherung aendert nur genannte Werte des ausgewaehlten Empfaengers', () => {
    const profiles = new ReceiverProfiles({}, base);
    const controls = { ...base, ...profiles.select(rtl, 'rtl', base, 'AM'), gain: 31, ppm: 9, bandwidth: 6000 };
    profiles.select(rsp, 'sdrplay', controls, 'AM');
    profiles.select(rtl, 'rtl', { ...base, source: 'usb', ppm: -3 }, 'AM');
    const backup = createBackup({ preferences: { mode: 'AM', controls, receiverProfiles: profiles.snapshot(controls, 'AM') } });
    const loaded = parseBackup(JSON.stringify({ preferences: { controls: { ppm: 16 } } }), backup);
    const saved = loaded.preferences.receiverProfiles.devices;
    assert.equal(saved[receiverKey(rtl, 'rtl')].controls.ppm, 16); assert.equal(saved[receiverKey(rtl, 'rtl')].controls.gain, 31);
    assert.equal(saved[receiverKey(rsp, 'sdrplay')].controls.ppm, -3);
});

test('Profilimport begrenzt Parameter und ignoriert ungueltige Geraetekennungen', () => {
    const key = receiverKey(rsp, 'sdrplay');
    const normalized = normalizeReceiverProfiles(JSON.parse(JSON.stringify({ selected: key, devices: {
        [key]: { controls: { ppm: 9999, 'rsp-gr': -1, 'sample-rate': '123', 'rsp-bias': 'true', gain: 49 }, bandwidths: { WBFM: 123, AM: 6000 } },
        unknown: { controls: { ppm: 1 } }
    } })));
    assert.deepEqual(Object.keys(normalized.devices), [key]);
    assert.equal(normalized.devices[key].controls.ppm, 200); assert.equal(normalized.devices[key].controls['rsp-gr'], 20);
    assert.equal(normalized.devices[key].controls['sample-rate'], '2048000'); assert.equal(normalized.devices[key].controls['rsp-bias'], false);
    assert.equal(normalized.devices[key].controls.gain, undefined); assert.deepEqual(normalized.devices[key].bandwidths, { AM: 6000 });
    for (const receiverProfiles of [{ devices: [] }, { devices: { [key]: { controls: [] } } }]) {
        assert.throws(() => parseBackup(JSON.stringify({ preferences: { receiverProfiles } }), createBackup({})), /ungültige Parameter/);
    }
    assert.equal(receiverKey({ ...rtl, serialNumber: '' }, 'rtl'), receiverKey({ ...rtl, serialNumber: undefined }, 'rtl'));
});

test('dBm-Korrektur und Kalibrierkennzeichnung gehoeren zum physischen Empfaenger und zur Sicherung', () => {
    const profiles = new ReceiverProfiles({}, base);
    let controls = { ...base, ...profiles.select(rtl, 'rtl', base, 'WBFM'), source: 'usb', 'rf-dbm-offset': -53.7, 'rf-dbm-calibrated': true };
    controls = { ...controls, ...profiles.select(rsp, 'sdrplay', controls, 'WBFM') };
    assert.equal(controls['rf-dbm-offset'], 0); assert.equal(controls['rf-dbm-calibrated'], false);
    controls['rf-dbm-offset'] = -72.3;
    const backup = createBackup({ preferences: { controls, receiverProfiles: profiles.snapshot(controls, 'WBFM') } });
    const saved = parseBackup(JSON.stringify(backup), createBackup({})).preferences;
    const restored = new ReceiverProfiles(saved.receiverProfiles, saved.controls);
    const selected = restored.select(rtl, 'rtl', saved.controls, 'WBFM');
    assert.equal(selected['rf-dbm-offset'], -53.7); assert.equal(selected['rf-dbm-calibrated'], true);
    assert.equal(restored.select(rsp, 'sdrplay', { ...saved.controls, ...selected }, 'WBFM')['rf-dbm-offset'], -72.3);
    assert.equal(normalizePreferences({ controls: { 'rf-dbm-offset': Infinity } }).controls['rf-dbm-offset'], 0);
});
