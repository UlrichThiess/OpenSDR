import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initKiwiControls } from '../src/kiwi-controls.js';
import { KIWI_MODES, kiwiDefaults, kiwiProfile, kiwiSoundCommands } from '../src/kiwi-profiles.js';
import { normalizePreferences } from '../src/preferences.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

const one = { url: 'https://receiver.example/', name: 'Nord' };
const two = { url: 'http://receiver.example:8073/', name: 'Sued' };
const kiwiReceivers = [one, two];

function controls(profiles) {
    const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
    const fields = {};
    for (const [, tag, id, attrs] of html.matchAll(/<(input|select|div|output) id="(kiwi-[^"]+)"([^>]*)>/g)) {
        const row = {};
        fields[id] = { id, type: /type="(\w+)"/.exec(attrs)?.[1] ?? tag, closest: () => row,
            addEventListener(name, callback) { this[name] = callback; }, setAttribute(name, value) { this[name] = value; } };
    }
    const state = { hz: 7100000, mode: 'AM' };
    let receiver = one, commands = 0;
    const ui = initKiwiControls({ $: id => fields[id], state, profiles, selected: () => receiver,
        client: () => ({ applyProfile: () => commands++ }) });
    function select(row, mode) { receiver = row; state.mode = mode; ui.refresh(); }
    const field = key => fields['kiwi-' + key];
    function change(key, value) {
        const control = field(key);
        if (control.type === 'checkbox') control.checked = value;
        else control.value = String(value);
        control[control.type === 'range' ? 'input' : 'change']();
    }
    ui.refresh();
    return { select, field, change, state, ui, commands: () => commands };
}

test('Bedienelemente wechseln nach gespeicherter Adresse und OpenSDR-Betriebsart, auch nach Sicherung und Umbenennung', () => {
    const kiwiProfiles = {};
    const f = controls(kiwiProfiles);
    assert.equal(f.field('gain').closest().hidden, true);
    assert.equal(f.field('threshold').closest().hidden, false);
    f.change('agc', false);
    assert.equal(f.field('gain').closest().hidden, false);
    assert.equal(f.field('hang').closest().hidden, true);
    f.change('gain', 68);
    assert.equal(f.field('waterfall'), undefined);
    f.change('compression', true);
    f.select(one, 'USB');
    assert.equal(f.field('agc').checked, true);
    f.change('blanker', true);
    f.change('reduction', true);
    f.change('notch', true);
    f.change('threshold', -87);
    f.change('hang', true);
    f.change('slope', 5);
    f.change('decay', 700);
    f.change('squelch', 7);
    f.select(one, 'FT4/FT8');
    assert.deepEqual(f.ui.profile(one.url), kiwiDefaults);
    f.select(two, 'AM');
    assert.deepEqual(f.ui.profile(two.url), kiwiDefaults);
    f.change('agc', false);
    f.change('gain', 33);
    assert.equal(f.commands(), 13);
    f.select(undefined, 'AM');
    assert.equal(f.field('controls').hidden, true);
    const current = { preferences: { kiwiReceivers, kiwiProfiles }, layout: {}, favorites: [], rdsHistory: {} };
    const saved = createBackup(current);
    const restored = parseBackup(JSON.stringify(saved), { ...current, preferences: {} }).preferences;
    assert.deepEqual(restored.kiwiProfiles, kiwiProfiles);
    const g = controls(restored.kiwiProfiles);
    g.select({ ...one, name: 'West' }, 'AM');
    assert.equal(g.field('gain').value, '68');
    assert.ok(!('waterfall' in restored.kiwiProfiles[one.url].AM));
    assert.equal(g.field('compression').checked, true);
    g.select(one, 'USB');
    assert.equal(g.field('threshold-output').textContent, '-87 dBm');
    assert.equal(g.field('notch').checked, true);
    g.select(two, 'AM');
    assert.equal(g.field('gain').value, '33');
    g.ui.remove(one.url);
    assert.deepEqual(Object.keys(restored.kiwiProfiles), [two.url]);
    g.select(one, 'AM');
    assert.equal(g.field('gain').value, '50');
});

test('Nur bekannte Adressen, Betriebsarten und gueltige Parameter gelangen zum KiwiSDR', () => {
    const kiwiProfiles = { [one.url]: { AM: { gain: -4, hang: 1, blanker: '0', squelch: 41, waterfall: 2,
        decay: 21, threshold: '0 SET', compression: null, extra: true }, DVB: { notch: true } }, other: { USB: { notch: true } } };
    assert.deepEqual(normalizePreferences({ kiwiReceivers, kiwiProfiles }).kiwiProfiles, { [one.url]: { AM: kiwiDefaults } });
    assert.deepEqual(normalizePreferences({ kiwiReceivers }).kiwiProfiles, {});
    assert.throws(() => parseBackup(JSON.stringify({ preferences: { kiwiProfiles: { [one.url]: { AM: [] } } } }), {}));
    for (const mode of KIWI_MODES) {
        const initial = kiwiProfile({}, mode);
        assert.equal(initial.agc, true);
        for (const key of ['blanker', 'reduction', 'notch', 'compression', 'squelch']) assert.ok(!initial[key]);
    }
    const f = controls({});
    f.select(one, 'NBFM');
    assert.equal(f.field('squelch').max, '99');
    f.change('squelch', 78);
    assert.equal(f.field('squelch-output').textContent, '78');
    f.select(one, 'AM');
    assert.equal(f.field('squelch').max, '40');
    f.change('squelch', 4);
    assert.equal(f.field('squelch-output').textContent, '4 dB');
});

test('LMS kann Rauschminderung und Notch getrennt ein- und ausschalten', () => {
    const both = { ...kiwiDefaults, reduction: true, notch: true };
    const notch = { ...kiwiDefaults, notch: true };
    assert.deepEqual(kiwiSoundCommands(both, both), []);
    const commands = kiwiSoundCommands(notch, both);
    assert.equal(commands[0], 'SET nr algo=2');
    assert.ok(!commands.some(c => c.includes('type=0')));
    assert.equal(commands.at(-1), 'SET nr type=1 en=1');
    assert.deepEqual(kiwiSoundCommands(kiwiDefaults, notch), ['SET nr algo=0']);
});

test('Kiwi-I/Q blendet nur die in DRM wirkungslosen Audioeinstellungen aus',()=>{
    const f = controls({});
    f.select(one,'DRM');
    const keys = ['blanker','notch','reduction','squelch','compression'];
    for (const k of keys) assert.equal(f.field(k).closest().hidden,true);
    assert.equal(f.field('threshold').closest().hidden,false);
    f.select(one,'AM');
    for (const k of keys) assert.equal(f.field(k).closest().hidden,false);
});
