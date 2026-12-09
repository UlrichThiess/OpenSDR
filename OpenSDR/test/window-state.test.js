import { readLocal } from '../src/settings-storage.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLayout, layoutKey } from '../src/layout.js';
import { createBackup, parseBackup, storeBackup } from '../src/settings-backup.js';
import { normalizePreferences, preferencesKey } from '../src/preferences.js';

const now = new Date('2026-12-07T12:00:00Z');
const ids = ['settings', 'presets', 'mode', 'receiver', 'bands', 'spectrum', 'rds', 'tmc', 'dab', 'audio', 'stations'];
const variable = ['bands', 'spectrum', 'rds', 'tmc', 'dab', 'audio', 'stations'];
const flags = value => Object.fromEntries(ids.map(id => [id, value]));
const memory = () => {
    const values = new Map();
    return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
};

test('Neues TMC-Fenster startet eingeklappt unter RDS, auch in verschobenen alten Layouts', () => {
    for (const zone of ['top', 'left', 'main', 'side', 'bottom']) {
        const layout = normalizeLayout({ [zone]: ['rds'], collapsed: { rds: false } });
        assert.equal(layout[zone][layout[zone].indexOf('rds') + 1], 'tmc');
        assert.equal(layout.collapsed.tmc, true);
        assert.equal(layout.collapsed.rds, false);
        assert.deepEqual(normalizeLayout(layout), layout);
    }
    const moved = normalizeLayout({ top: ['tmc'], side: ['rds'], collapsed: { tmc: false }, heights: { tmc: 450 } });
    assert.deepEqual(moved.top, ['tmc']);
    assert.equal(moved.collapsed.tmc, false);
    assert.equal(moved.heights.tmc, 450);
});

test('Alle elf Fenster stellen gespeichertes Offen UND Geschlossen gegen den jeweils anderen Zustand wieder her', () => {
    for (const closed of [false, true]) {
        const saved = createBackup({ layout: { collapsed: flags(closed) } }, now);
        const current = createBackup({ layout: { collapsed: flags(!closed) } }, now);
        const loaded = parseBackup(JSON.stringify(saved), current, now);
        for (const id of ids) assert.equal(loaded.layout.collapsed[id], closed, id);
        const storage = memory(); storeBackup(loaded, storage);
        assert.deepEqual(normalizeLayout(readLocal(layoutKey, null, storage)), saved.layout);
    }
});

test('Vollstaendige Sicherung stellt Reihenfolge, alle Spalten, beide Breiten und automatische Hoehen wieder her', () => {
    const saved = createBackup({ layout: { top: ['spectrum'], left: ['presets', 'settings'], main: ['waterfall', 'audio'], side: ['rds', 'tmc', 'dab', 'mode', 'bands'], bottom: ['stations', 'receiver'],
        width: null, leftWidth: null, heights: { rds: 330, audio: 520 }, collapsed: { audio: true, settings: true } } }, now);
    const current = createBackup({ layout: { width: 400, leftWidth: 350, heights: Object.fromEntries(variable.map(id => [id, 700])), collapsed: flags(true) } }, now);
    assert.deepEqual(parseBackup(JSON.stringify(saved), current, now).layout, saved.layout);
});

test('Alte vollstaendige Sicherungen erkennen fehlende Zuklapp- und Hoehenwerte als offen und automatisch', () => {
    const saved = createBackup({ layout: { collapsed: { bands: true }, heights: { rds: 330 } } }, now);
    const legacy = structuredClone(saved);
    legacy.layout.collapsed = { bands: true };
    legacy.layout.heights = { rds: 330 };
    const current = createBackup({ layout: { collapsed: flags(true), heights: Object.fromEntries(variable.map(id => [id, 700])) } }, now);
    assert.deepEqual(parseBackup(JSON.stringify(legacy), current, now).layout, saved.layout);
});

test('Teilsicherungen aendern nur angegebene Fenster; false und null setzen gezielt zurueck', () => {
    const current = createBackup({ layout: { collapsed: flags(true), heights: Object.fromEntries(variable.map(id => [id, 700])), width: 420, leftWidth: 310 } }, now);
    const loaded = parseBackup('{"layout":{"collapsed":{"rds":false},"heights":{"rds":null}}}', current, now);
    const expected = structuredClone(current.layout); expected.collapsed.rds = false; expected.heights.rds = null;
    assert.deepEqual(loaded.layout, expected);
    assert.deepEqual(parseBackup('{"layout":{"collapsed":{},"heights":{}}}', current, now).layout, current.layout);
});

test('Filterfavoriten, RDS-Unterbereiche und Senderfilter werden in beiden Richtungen wiederhergestellt', () => {
    assert.equal(normalizePreferences(null, now).details.audioFilterFavorites, false);
    assert.equal(normalizePreferences({ details: { audioFilterFavorites: 'true' } }, now).details.audioFilterFavorites, false);
    for (const open of [false, true]) {
        const details = { filters: open, audioFilterFavorites: open, rdsMusic: open, rdsWeather: open, rdsTraffic: open };
        const saved = createBackup({ preferences: { details } }, now);
        const current = createBackup({ preferences: { details: Object.fromEntries(Object.keys(details).map(key => [key, !open])) } }, now);
        const storage = memory(); storeBackup(parseBackup(JSON.stringify(saved), current, now), storage);
        assert.deepEqual(normalizePreferences(readLocal(preferencesKey, null, storage), now).details, details);
    }
});
