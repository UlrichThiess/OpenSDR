import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalSettings, settingsStateKey } from '../src/settings-storage.js';
import { createBackup, parseBackup, storeBackup } from '../src/settings-backup.js';
import { preferencesKey } from '../src/preferences.js';
import { layoutKey } from '../src/layout.js';
import { rdsHistoryKey } from '../src/rds-history.js';

const entries = backup => [[preferencesKey, backup.preferences], [layoutKey, backup.layout], ['websdr-presets', backup.favorites], [rdsHistoryKey, backup.rdsHistory]];
const memory = () => {
    const data = new Map();
    return { data, getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
};
const saved = () => createBackup({ preferences: { hz: 97000000, mode: 'WBFM', controls: { volume: 0, stereo: false }, details: { rdsMusic: true } },
    layout: { heights: { rds: 450 }, collapsed: { rds: false, receiver: true } }, favorites: [],
    rdsHistory: { version: 1, stations: [{ name: 'RADIO A', pi: '1234', frequencies: ['usb:97000000'], records: { music: [{ title: 'Titel', artist: 'Interpret', time: 1000 }] } }] } });

test('Alle geladenen Bereiche haben dauerhaft Vorrang vor alten einzelnen Speicherwerten', () => {
    const storage = memory(), old = createBackup({ preferences: { hz: 88000000, controls: { volume: 80, stereo: true } }, layout: { collapsed: { rds: true } }, favorites: [{ name: 'Alt', hz: 88000000, mode: 'WBFM' }] });
    for (const [key, value] of entries(old)) storage.setItem(key, JSON.stringify(value));
    storage.setItem('foreign-app', 'behalten');
    const imported = parseBackup(JSON.stringify(saved()), old);
    storeBackup(imported, storage);
    // Ein noch offenes altes OpenSDR schreibt nach dem Import seine alten Daten.
    for (const [key, value] of entries(old)) storage.setItem(key, JSON.stringify(value));
    const restarted = createLocalSettings();
    for (const [key, value] of entries(imported)) assert.deepEqual(restarted.readLocal(key, null, storage), value, key);
    assert.equal(storage.getItem('foreign-app'), 'behalten');
});

test('Alte Seiten koennen auch vor dem storage-Ereignis keinen neueren Import ueberschreiben', () => {
    const storage = memory(), first = createLocalSettings(), other = createLocalSettings(), backup = saved();
    for (const tab of [first, other]) tab.readLocal(preferencesKey, null, storage);
    first.storeLocalSettings(entries(backup), storage);
    for (const tab of [first, other]) {
        assert.equal(tab.hasNewLocalSettings(storage), true);
        for (const [key, value] of entries(backup)) {
            assert.deepEqual(tab.readLocal(key, null, storage), value);
            assert.equal(tab.writeLocal(key, { stale: true }, storage), false);
        }
    }
    const restarted = createLocalSettings();
    const preferences = restarted.readLocal(preferencesKey, null, storage);
    assert.equal(restarted.hasNewLocalSettings(storage), false);
    preferences.controls.volume = 35;
    assert.equal(restarted.writeLocal(preferencesKey, preferences, storage), true);
    assert.equal(restarted.readLocal(preferencesKey, null, storage).controls.volume, 35);
    for (const [key, value] of entries(backup).slice(1)) assert.deepEqual(restarted.readLocal(key, null, storage), value);
    assert.equal(restarted.hasNewLocalSettings(storage), false, 'Normale Bedienung erzeugt keine neue Importrevision');
});

test('Jeder ausdrueckliche Import erhaelt Vorrang, auch bei erneut geladener gleicher Datei', () => {
    const storage = memory(), importing = createLocalSettings();
    importing.storeLocalSettings(entries(saved()), storage);
    const restarted = createLocalSettings(); restarted.readLocal(preferencesKey, null, storage);
    const before = JSON.parse(storage.getItem(settingsStateKey)).revision;
    restarted.storeLocalSettings(entries(saved()), storage);
    assert.notEqual(JSON.parse(storage.getItem(settingsStateKey)).revision, before);
    assert.equal(restarted.writeLocal(rdsHistoryKey, { version: 1, stations: [] }, storage), false);
    assert.equal(createLocalSettings().readLocal(rdsHistoryKey, null, storage).stations[0].records.music[0].title, 'Titel');
});

test('Fehler beim einzigen Importschreibvorgang lassen alle bisherigen Bereiche unveraendert', () => {
    for (const existing of [false, true]) {
        const storage = memory();
        for (const [key, value] of entries(saved())) storage.setItem(key, JSON.stringify(value));
        if (existing) createLocalSettings().storeLocalSettings(entries(saved()), storage);
        const before = new Map(storage.data);
        storage.setItem = () => { throw Error('QuotaExceeded'); };
        assert.throws(() => storeBackup(createBackup({}), storage), /Laden wurde abgebrochen/);
        assert.deepEqual(storage.data, before);
    }
});

test('Nicht loeschbare alte Schluessel aendern den Vorrang des Imports nicht', () => {
    const storage = memory(); storage.setItem(preferencesKey, JSON.stringify({ hz: 88000000 }));
    storage.removeItem = () => { throw Error('blocked'); };
    storeBackup(saved(), storage);
    assert.equal(createLocalSettings().readLocal(preferencesKey, null, storage).hz, 97000000);
});

test('Ein gesperrter localStorage-Zugriff verhindert den Programmstart nicht', () => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('blocked'); } });
    try {
        const tab = createLocalSettings();
        assert.equal(tab.readLocal(preferencesKey, 'fallback'), 'fallback');
        assert.equal(tab.writeLocal(preferencesKey, {}), false);
        assert.equal(tab.hasNewLocalSettings(), false);
    } finally {
        if (previous) Object.defineProperty(globalThis, 'localStorage', previous); else delete globalThis.localStorage;
    }
});
