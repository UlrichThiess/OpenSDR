import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeTrafficFilter, matchesTrafficFilter, trafficFilterOptions, initTrafficFilter } from '../src/traffic-filter.js';
import { formatTmc, formatTmcHistory } from '../src/tmc-format.js';
import { initRdsView } from '../src/rds-view.js';
import { createBackup, parseBackup, storeBackup } from '../src/settings-backup.js';
import { readLocal, preferencesKey } from '../src/preferences.js';

const de = JSON.parse(readFileSync(new URL('../public/tmc-de.json', import.meta.url)));
const fi = JSON.parse(readFileSync(new URL('../public/tmc-fi.json', import.meta.url)));
const data = { events: de.events, supplementary: de.supplementary, tables: [de, fi] };
const service = { ecc: 224, country: 13, table: 1, service: 3 };
const message = { event: 101, location: 11571, negative: false, extent: 0, duration: 1, diversion: false, fields: [] };

test('Reale Ortscodes unterscheiden Laender und Regionen unabhaengig von Bandwahl und Senderland', () => {
    const freiburg = formatTmc(message, service, data);
    assert.deepEqual(freiburg.geography, { country: 'DE', regions: ['1:263'] });
    const mainz = formatTmc({ ...message, location: 28995 }, service, data);
    assert.deepEqual(mainz.geography, { country: 'DE', regions: ['1:262'] });
    const finnish = formatTmc(message, { ...service, ecc: 225, country: 6, table: 17 }, data);
    assert.match(finnish.text, /^Tiiliruukinkatu:/);
    assert.deepEqual(finnish.geography, { country: 'FI', regions: ['17:14'] });
    const interRoad = formatTmc({ ...message, interRoad: 0xfc00 | (6 << 6) | 17 }, service, data);
    assert.equal(interRoad.text, finnish.text);
    assert.deepEqual(interRoad.geography, finnish.geography);
    assert.equal(formatTmc(message, { ...service, ecc: 226 }, data).geography.country, 'RS');
    assert.equal(formatTmc(message, { ...service, ecc: 225, country: 4, table: 9 }, data).geography.country, 'CH');
    assert.equal(formatTmc(message, { ...service, ecc: null, country: 4, table: 9 }, data).geography.country, '');
    const restored = formatTmcHistory({ source: 'TMC', id: interRoad.id, time: 123, text: 'Old text' }, data);
    assert.deepEqual(restored.geography, finnish.geography);
    assert.equal(restored.time, 123);
});

test('Regionalfilter beruecksichtigt Ausdehnung ueber eine Regionsgrenze', () => {
    const local = { ...de, locations: { 100: ['Start', 'A', 0, 101, [263]], 101: ['Ende', 'A', 100, 0, [262]] } };
    const report = formatTmc({ ...message, location: 100, extent: 1 }, service, local);
    assert.deepEqual(report.geography.regions.sort(), ['1:262', '1:263']);
    for (const region of ['1:262', '1:263']) assert.ok(matchesTrafficFilter(report, { country: 'DE', region, unlocated: false }));
});

test('Filter zeigt standardmaessig alle Meldungen; unzugeordnete Texte lassen sich gezielt ausblenden', () => {
    const report = formatTmc(message, service, data), unknown = { text: 'RT+ Verkehr', source: 'RT+' };
    const defaults = normalizeTrafficFilter();
    assert.deepEqual(defaults, { country: 'all', region: 'all', unlocated: true });
    assert.ok(matchesTrafficFilter(report, defaults));
    assert.ok(matchesTrafficFilter(unknown, defaults));
    assert.ok(!matchesTrafficFilter(report, { ...defaults, country: 'FI' }));
    assert.ok(!matchesTrafficFilter(unknown, { ...defaults, unlocated: false }));
    assert.ok(!matchesTrafficFilter(report, { ...defaults, country: 'DE', region: '1:262' }));
    assert.ok(matchesTrafficFilter(report, { ...defaults, country: 'DE', region: '1:263' }));
    assert.deepEqual(normalizeTrafficFilter({ country: '<script>', region: '0:99999', unlocated: 'false' }), defaults);
});

function storage() {
    const values = new Map();
    return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}
function lists() {
    return Object.fromEntries(['current', 'music', 'weather', 'traffic'].map(key => [key, {
        children: [], ownerDocument: { createElement: () => ({}) }, replaceChildren(...rows) { this.children = rows; }
    }]));
}

test('Umschalten filtert den vorhandenen Verlauf ohne Verlust, neue Meldungszeit oder Wiederholung', () => {
    const elements = lists(), saved = storage(); let clock = 100;
    const view = initRdsView(elements, { storage: saved, now: () => clock++, tmcData: data });
    view.beginFrequency(97000000);
    const receive = (location, tmc = service) => view.update({ pi: 'D301', stationName: 'TEST', tmc: { ...tmc, messages: [{ ...message, location }] } });
    receive(11571); receive(28995);
    const before = view.snapshot(), times = elements.traffic.children.map(row => row.title);
    view.setTrafficFilter({ country: 'DE', region: '1:263', unlocated: false });
    assert.equal(elements.traffic.children.length, 1);
    assert.match(elements.traffic.children[0].textContent, /Freiburg-Süd/);
    receive(28995);
    assert.deepEqual(view.snapshot(), before);
    view.setTrafficFilter({ country: 'FI', unlocated: false });
    assert.equal(elements.traffic.children[0].textContent, '—');
    view.setTrafficFilter({});
    assert.deepEqual(elements.traffic.children.map(row => row.title), times);
    assert.deepEqual(view.snapshot(), before);
});

test('Filter und empfangene Meldungen ueberstehen JSON-Import; alte und teilweise Sicherungen bleiben kompatibel', () => {
    const original = createBackup({ preferences: { trafficFilter: { country: 'FI', region: '17:14', unlocated: false } } });
    const target = storage(), parsed = parseBackup(JSON.stringify(original), createBackup({}));
    storeBackup(parsed, target);
    assert.deepEqual(readLocal(preferencesKey, null, target).trafficFilter, original.preferences.trafficFilter);
    const partial = parseBackup(JSON.stringify({ preferences: { trafficFilter: { unlocated: true } } }), original);
    assert.deepEqual(partial.preferences.trafficFilter, { country: 'FI', region: '17:14', unlocated: true });
    const older = parseBackup(JSON.stringify({ preferences: { hz: 99500000 } }), original);
    assert.deepEqual(older.preferences.trafficFilter, original.preferences.trafficFilter);
    assert.throws(() => parseBackup(JSON.stringify({ preferences: { trafficFilter: [] } }), original));
});

test('Filterauswahl wird aus den mitgelieferten Tabellen erzeugt und setzt die Region beim Laenderwechsel zurueck', () => {
    const options = trafficFilterOptions(data);
    assert.ok(['DE', 'FI', 'CH', 'FR'].every(id => options.some(row => row.id === id)));
    assert.equal(options.find(row => row.id === 'DE').regions.length, 16);
    assert.ok(options.find(row => row.id === 'DE').regions.some(row => row.id === '1:263' && row.name === 'Baden-Württemberg'));
    const control = () => ({ value: '', checked: false, disabled: false, children: [], listeners: {},
        ownerDocument: { createElement: () => ({}) }, replaceChildren(...children) { this.children = children; },
        addEventListener(event, fn) { this.listeners[event] = fn; } });
    const controls = { country: control(), region: control(), unlocated: control() };
    const changes = [], view = initTrafficFilter(controls, { country: 'DE', region: '1:263' }, value => changes.push(value), data);
    assert.equal(controls.region.value, '1:263');
    controls.country.value = 'FI'; controls.country.listeners.change();
    assert.equal(view.value().country, 'FI'); assert.equal(view.value().region, 'all');
    assert.ok(controls.region.children.some(option => option.value === '17:14'));
    controls.country.value = 'all'; controls.country.listeners.change();
    assert.ok(controls.region.disabled);
    assert.equal(changes.at(-1).unlocated, true);
});
