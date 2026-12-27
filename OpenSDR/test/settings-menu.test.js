import test from 'node:test';
import assert from 'node:assert/strict';
import { initSettingsMenu, createBackup, storeBackup } from '../src/settings-backup.js';
import { preferencesKey, readLocal } from '../src/preferences.js';
import { layoutKey } from '../src/layout.js';
import { rdsHistoryKey } from '../src/rds-history.js';

async function fixture(run) {
    class Element {
        constructor() { this.listeners = {}; this.attributes = {}; this.tagName = 'BUTTON'; this.style = {}; }
        addEventListener(name, callback) { this.listeners[name] = callback; }
        setAttribute(name, value) { this.attributes[name] = value; }
        getBoundingClientRect() { return { left: 740, bottom: 60, width: 280, height: 420 }; }
        focus() { document.activeElement = this; }
        contains() { return true; }
        click() { return this.listeners.click?.(); }
    }
    const ids = ['settings-button', 'settings-menu', 'settings-file', 'settings-muf', 'settings-save', 'settings-load', 'settings-reset-layout', 'settings-reset-all', 'source', 'help-enabled', 'news-ticker-enabled', 'ad-mute'];
    const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
    elements['settings-button'].parentElement = new Element();
    elements['settings-menu'].hidden = true;
    elements.source.tagName = 'SELECT';
    elements['help-enabled'].tagName = 'INPUT';
    elements['news-ticker-enabled'].tagName = 'INPUT';
    elements['ad-mute'].tagName = 'INPUT';
    elements['settings-menu'].querySelectorAll = () => ['source', 'help-enabled', 'news-ticker-enabled', 'ad-mute', 'settings-muf', 'settings-load', 'settings-save', 'settings-reset-layout', 'settings-reset-all'].map(id => elements[id]);
    const oldDocument = globalThis.document, oldWindow = globalThis.window;
    globalThis.document = Object.assign(new EventTarget(),{ getElementById:id=>elements[id], querySelector:()=>null });
    let confirmation = false;
    globalThis.window = { innerWidth: 1024, innerHeight: 768, addEventListener() {}, confirm: () => confirmation };
    try { await run({ elements, confirm: value => { confirmation = value; } }); }
    finally { globalThis.document = oldDocument; globalThis.window = oldWindow; }
}

test('Einstellungsmenue trennt Layout-Reset und bestaetigten vollstaendigen Reset', async () => {
    await fixture(async ({ elements, confirm }) => {
        let layouts = 0, resets = 0;
        const data = new Map([['foreign-app', 'keep'], [preferencesKey, 'old settings'], [layoutKey, 'old layout'], ['websdr-presets', '[{"name":"saved"}]'], [rdsHistoryKey, 'old history']]);
        const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
        const before = new Map(data);
        initSettingsMenu({ snapshot: () => ({}), resetLayout: () => layouts++, report: () => assert.fail('Unexpected error'), restore: value => { resets++; storeBackup(value, storage); } });
        await elements['settings-reset-layout'].click(); assert.equal(layouts, 1); assert.equal(resets, 0);
        await elements['settings-reset-all'].click(); assert.deepEqual(data, before); assert.equal(resets, 0);
        confirm(true); await elements['settings-reset-all'].click(); assert.equal(resets, 1);
        const expected = createBackup({});
        assert.deepEqual(readLocal(preferencesKey, null, storage), expected.preferences);
        assert.deepEqual(readLocal(layoutKey, null, storage), expected.layout);
        assert.deepEqual(readLocal('websdr-presets', null, storage), []);
        assert.deepEqual(readLocal(rdsHistoryKey, null, storage), { version: 1, stations: [] });
        assert.equal(data.get('foreign-app'), 'keep'); assert.equal(elements['settings-menu'].hidden, true);
        assert.equal(elements['settings-button'].disabled, false);
    });
});

test('Quellenauswahl steht zuerst, behaelt native Pfeiltasten und wird bei Empfang uebersprungen', async () => {
    await fixture(async ({ elements }) => {
        initSettingsMenu({ snapshot: () => ({}), resetLayout() {}, restore() {}, report() {} });
        const button = elements['settings-button'], menu = elements['settings-menu'], wrapper = button.parentElement;
        const key = (target, key) => {
            const event = { target, key, preventDefault() { this.prevented = true; }, stopPropagation() {} };
            wrapper.listeners.keydown(event); return event;
        };
        button.click(); assert.equal(document.activeElement, elements.source);
        assert.equal(key(elements.source, 'ArrowDown').prevented, undefined);
        assert.equal(document.activeElement, elements.source);
        key(elements.source, 'Tab'); assert.equal(menu.hidden, false);
        key(elements.source, 'Escape'); assert.equal(menu.hidden, true); assert.equal(document.activeElement, button);
        elements.source.disabled = true;
        button.click(); assert.equal(document.activeElement, elements['help-enabled']);
        key(elements['help-enabled'], 'ArrowDown'); assert.equal(document.activeElement, elements['news-ticker-enabled']);
        key(elements['news-ticker-enabled'], 'ArrowDown'); assert.equal(document.activeElement, elements['ad-mute']);
        key(elements['ad-mute'], 'ArrowDown'); assert.equal(document.activeElement, elements['settings-muf']);
        key(elements['settings-muf'], 'ArrowDown'); assert.equal(document.activeElement, elements['settings-load']);
        key(elements['settings-load'], 'ArrowUp'); assert.equal(document.activeElement, elements['settings-muf']);
        key(elements['settings-muf'], 'ArrowUp'); assert.equal(document.activeElement, elements['ad-mute']);
        key(elements['ad-mute'], 'ArrowUp'); assert.equal(document.activeElement, elements['news-ticker-enabled']);
        key(elements['news-ticker-enabled'], 'ArrowUp'); assert.equal(document.activeElement, elements['help-enabled']);
        key(elements['help-enabled'], 'ArrowUp'); assert.equal(document.activeElement, elements['settings-reset-all']);
        key(elements['settings-reset-all'], 'Home'); assert.equal(document.activeElement, elements['help-enabled']);
    });
});

test('Weltkarte schliesst zuerst das Menue und uebergibt den Einstellungsknopf fuer den Rueckweg', async () => {
    await fixture(({ elements }) => {
        const button = elements['settings-button'], menu = elements['settings-menu'];
        let trigger;
        const restore = [];
        initSettingsMenu({ openMuf: (target, previous) => {
            restore.push(previous);
            assert.equal(menu.hidden, true);
            assert.equal(button.attributes['aria-expanded'], 'false');
            trigger = target;
        } });
        button.click();
        assert.equal(menu.hidden, false);
        elements['settings-muf'].click();
        assert.equal(trigger, button);
        document.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key:'w'}));
        assert.deepEqual(restore,[false,true]);
    });
});

test('Nur geaenderte RDS-Verlaeufe werden ebenfalls geladen', async () => {
    await fixture(async ({ elements }) => {
        const current = createBackup({});
        let restored;
        initSettingsMenu({ snapshot: () => current, resetLayout() {}, restore: value => { restored = value; }, report: message => assert.fail(message) });
        const rdsHistory = { version: 1, stations: [{ name: 'RADIO A', pi: '1234', frequencies: ['usb:97000000'], records: { music: [{ title: 'Song', artist: 'Band', time: 1000 }] } }] };
        const text = JSON.stringify({ rdsHistory });
        elements['settings-file'].files = [{ size: new Blob([text]).size, text: async () => text }];
        await elements['settings-file'].listeners.change();
        assert.equal(restored.rdsHistory.stations[0].records.music[0].title, 'Song');
        assert.deepEqual(restored.preferences, current.preferences);
        assert.equal(elements['settings-button'].disabled, false);
    });
});

test('Dieselbe Sicherung wird ausdruecklich erneut uebernommen, auch bei gleicher laufender Ansicht', async t => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 19, 12) });
    await fixture(async ({ elements }) => {
        const current = createBackup({ preferences: { hz: 97000000 }, layout: { collapsed: { rds: false } } });
        const text = JSON.stringify(current);
        let restores = 0;
        initSettingsMenu({ snapshot: () => current, resetLayout() {}, restore: value => {
            restores++;
            for (const key of ['preferences', 'layout', 'favorites', 'rdsHistory']) assert.deepEqual(value[key], current[key]);
        }, report: message => assert.fail(message) });
        elements['settings-file'].files = [{ size: new Blob([text]).size, text: async () => text }];
        await elements['settings-file'].listeners.change();
        await elements['settings-file'].listeners.change();
        assert.equal(restores, 2);
    });
});

test('Fehlgeschlagener Reset meldet den Fehler und laesst das Menue bedienbar', async () => {
    await fixture(async ({ elements, confirm }) => {
        let message;
        initSettingsMenu({ snapshot: () => ({}), resetLayout() {}, restore: () => { throw new Error('blocked'); }, report: (text, error) => { message = text; assert.equal(error, true); } });
        confirm(true); await elements['settings-reset-all'].click();
        assert.match(message, /bisherigen Einstellungen bleiben erhalten/);
        assert.equal(elements['settings-button'].disabled, false);
    });
});
