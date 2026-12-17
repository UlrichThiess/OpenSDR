import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createBackup, storeBackup } from '../src/settings-backup.js';
import { createLocalSettings, settingsStateKey } from '../src/settings-storage.js';
import { preferencesKey } from '../src/preferences.js';
import { RspSource } from '../src/rsp-source.js';

const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const settings = main.slice(main.indexOf('function setSettingsSavingEnabled('), main.indexOf('dabView = initDabView('));
const lifecycle = main.slice(main.indexOf('let pageShutdown ='), main.indexOf("document.addEventListener('visibilitychange'"));
const deferred = () => {
    let resolve, reject;
    const promise = new Promise((ok, no) => { resolve = ok; reject = no; });
    return { promise, resolve, reject };
};
const tick = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

function page(t, { holdAudio = false, holdReads = false } = {}) {
    const data = new Map(), events = [], listeners = {}, audio = deferred(), reads = deferred();
    const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
    const old = createBackup({ preferences: { hz: 88000000 }, favorites: [] });
    const imported = createBackup({ preferences: { hz: 97000000 }, favorites: [{ name: 'Neu', hz: 97000000, mode: 'WBFM' }] });
    storeBackup(old, storage);
    const session = createLocalSettings(); session.readLocal(preferencesKey, null, storage);
    let menu, closeRequest, stopped = false, reloads = 0, failStorage = false;
    const worker = {
        postMessage: message => { assert.equal(message.type, 'close'); events.push('worker-close'); closeRequest = message; },
        terminate: () => { stopped = true; events.push('worker-terminated'); }
    };
    const source = new RspSource(() => ({}), worker);
    t.after(() => source.dispose(new Error('Test beendet')));
    if (!holdAudio) audio.resolve();
    if (!holdReads) reads.resolve();
    const state = { playing: true, busy: false, mode: 'WBFM', custom: [] };
    const context = vm.createContext({ dvb: { setRunning() {} }, kiwi: null, kiwiStartAbort: null, kiwiPicker: null, state, preferencesReady: true, settingsStateKey,
        rc28: {
            close: async remember => { assert.equal(remember, true); events.push('rc28-close'); },
            restore: async () => events.push('rc28-restore')
        },
        currentPreferences: () => old.preferences,
        layout: { setSavingEnabled: value => events.push('layout-saving:' + value), snapshot: () => ({}), reset() {} },
        radioTextHistory: { setUpdatingEnabled: value => events.push('history-saving:' + value), snapshot: () => ({}) },
        initSettingsMenu: options => { menu = options; },
        storeBackup: value => { if (failStorage) throw new Error('Speicher voll'); storeBackup(value, storage); events.push('stored'); },
        persistPreferences: () => { if (context.preferencesReady) session.writeLocal(preferencesKey, old.preferences, storage); },
        hasNewLocalSettings: () => session.hasNewLocalSettings(storage),
        cancelDabSearch: () => events.push('scan-cancel'), dab: { setRunning: value => events.push('dab:' + value) },
        audioPlayer: { stop: () => { events.push('audio-stop'); return audio.promise; } },
        radio: { stop: async () => { events.push('radio-stop'); await reads.promise; await source.close(); events.push('radio-stopped'); } },
        dabView: { setMode() {} }, status() {}, showMessage() {}, t: value => value,
        window: { addEventListener: (name, callback) => { listeners[name] = callback; }, location: { reload: () => {
            assert.equal(stopped, true, 'Worker muss STOP/Flush und USB-Close vor dem Seitenneustart bestaetigen');
            reloads++; events.push('reload'); listeners.pagehide();
        } } }
    });
    vm.runInContext(settings + '\n' + lifecycle, context);
    return { context, menu, state, events, imported, listeners, audio, reads, storage,
        get reloads() { return reloads; }, get closeRequested() { return !!closeRequest; },
        finishUsb(error) {
            assert.ok(closeRequest, 'Close-Auftrag muss bereits im Worker liegen');
            worker.onmessage({ data: { id: closeRequest.id, ...(error ? { error } : { result: null }) } });
        }, failStorage: () => { failStorage = true; },
        saved: () => createLocalSettings().readLocal(preferencesKey, null, storage) };
}

test('Ruecksicherung wartet auf alte Reads und bestaetigtes Worker-Close, erst dann wird neu geladen', async t => {
    const f = page(t, { holdReads: true });
    const restoring = f.menu.restore(f.imported);
    await tick();
    assert.equal(f.saved().hz, 97000000); assert.equal(f.context.preferencesReady, false);
    assert.equal(f.state.playing, false); assert.equal(f.state.busy, true);
    assert.equal(f.reloads, 0); assert.equal(f.closeRequested, false);
    f.reads.resolve(); await tick();
    assert.equal(f.closeRequested, true); assert.equal(f.reloads, 0);
    f.finishUsb(); await restoring;
    assert.equal(f.reloads, 1); assert.equal(f.saved().hz, 97000000);
    assert.equal(f.events.filter(value => value === 'radio-stop').length, 1, 'pagehide startet keinen zweiten Stop');
    assert.deepEqual(f.events.filter(value => value.startsWith('rc28-')), ['rc28-close']);
    assert.ok(f.events.indexOf('worker-terminated') < f.events.indexOf('reload'));
});

test('Ruecksicherung wartet auch nach USB-Close auf das Audioende', async t => {
    const f = page(t, { holdAudio: true }), restoring = f.menu.restore(f.imported);
    await tick(); f.finishUsb(); await tick();
    assert.equal(f.reloads, 0);
    f.audio.resolve(); await restoring;
    assert.equal(f.reloads, 1);
});

test('Speicherfehler startet weder USB-Stopp noch Neuladen und aktiviert Speicherung wieder', t => {
    const f = page(t); f.failStorage();
    assert.throws(() => f.menu.restore(f.imported), /Speicher voll/);
    assert.equal(f.saved().hz, 88000000); assert.equal(f.context.preferencesReady, true);
    assert.equal(f.state.playing, true); assert.equal(f.state.busy, false);
    assert.equal(f.events.includes('radio-stop'), false); assert.equal(f.reloads, 0);
});

test('Import in einem anderen Tab und wiederholte Ereignisse teilen einen abgewarteten Neustart', async t => {
    const f = page(t);
    f.listeners.storage({ key: 'unrelated' }); assert.equal(f.events.length, 0);
    f.listeners.storage({ key: settingsStateKey }); assert.equal(f.events.length, 0);
    storeBackup(f.imported, f.storage);
    f.listeners.storage({ key: settingsStateKey });
    f.listeners.storage({ key: settingsStateKey });
    await tick(); assert.equal(f.reloads, 0); assert.equal(f.context.preferencesReady, false);
    f.finishUsb(); await tick();
    assert.equal(f.reloads, 1); assert.equal(f.events.filter(value => value === 'radio-stop').length, 1);
    assert.equal(f.saved().hz, 97000000);
});

test('Rueckkehr aus dem Seitencache wartet bei geaenderten Einstellungen vor dem Neuladen', async t => {
    const f = page(t);
    f.listeners.pagehide();
    storeBackup(f.imported, f.storage);
    f.listeners.pageshow({ persisted: true });
    await tick(); assert.equal(f.reloads, 0);
    f.finishUsb(); await tick();
    assert.equal(f.reloads, 1); assert.equal(f.saved().hz, 97000000);
    assert.equal(f.events.filter(value => value === 'radio-stop').length, 1);
});

test('Rueckkehr ohne Import entsperrt die Seite und erlaubt spaeter eine neue Bereinigung', async t => {
    const f = page(t);
    f.listeners.pagehide(); f.listeners.pageshow({ persisted: true });
    await tick(); assert.equal(f.state.busy, true);
    f.finishUsb(); await tick();
    assert.equal(f.state.busy, false); assert.equal(f.reloads, 0);
    f.listeners.pagehide(); await tick();
    assert.equal(f.events.filter(value => value === 'radio-stop').length, 2);
    assert.deepEqual(f.events.filter(value => value.startsWith('rc28-')), ['rc28-close', 'rc28-restore', 'rc28-close']);
});

test('Bereinigungsfehler werden abgeholt; Neuladen wartet trotzdem auf die abgeschlossene Freigabe', async t => {
    const f = page(t, { holdAudio: true }), restoring = f.menu.restore(f.imported);
    await tick(); f.audio.reject(new Error('Audio already closed')); await tick();
    assert.equal(f.reloads, 0);
    f.finishUsb('USB close failed'); await restoring;
    assert.equal(f.reloads, 1); assert.equal(f.saved().hz, 97000000);
});
