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
const ch = JSON.parse(readFileSync(new URL('../public/tmc-ch.json', import.meta.url)));
const data = { events: de.events, supplementary: de.supplementary, tables: [de, fi, ch] };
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
    assert.equal(formatTmc(message, { ...service, ecc: null, country: 4, table: 9 }, data).geography.country, 'CH');
    assert.equal(formatTmc(message, { ...service, ecc: null, country: 4, table: 9 }, { ...data, tables: [de, fi] }).geography.country, '');
    const restored = formatTmcHistory({ source: 'TMC', id: interRoad.id, time: 123, text: 'Old text' }, data);
    assert.deepEqual(restored.geography, finnish.geography);
    assert.equal(restored.time, 123);
});

test('Schweizer Kantone folgen der Originaltabelle und unterscheiden Liestal von Basel Stadt', () => {
    assert.equal(Object.keys(ch.locations).length, 21124);
    assert.equal(ch.version, '7.5');
    const swissService = { ...service, country: 4, table: 9, ecc: 225 };
    const liestal = formatTmc({ ...message, location: 10425 }, swissService, data);
    const basel = formatTmc({ ...message, location: 10083 }, swissService, data);
    assert.deepEqual(liestal.geography, { country: 'CH', regions: ['9:32'] });
    assert.deepEqual(basel.geography, { country: 'CH', regions: ['9:34'] });
    const filter = { country: 'CH', region: '9:32' };
    assert.ok(matchesTrafficFilter(liestal, filter));
    assert.ok(!matchesTrafficFilter(basel, filter));
    assert.ok(matchesTrafficFilter(formatTmc(message, service, data), filter));
    assert.equal(formatTmc({ ...message, location: 10425 }, { ...swissService, ecc: null }, data).text, liestal.text);
    assert.match(formatTmc({ ...message, location: 10425 }, { ...swissService, ecc: 224 }, data).text, /^Ortscode 10425/);
});

test('Regionalfilter beruecksichtigt Ausdehnung ueber eine Regionsgrenze', () => {
    const local = { ...de, locations: { 100: ['Start', 'A', 0, 101, [263]], 101: ['Ende', 'A', 100, 0, [262]] } };
    const report = formatTmc({ ...message, location: 100, extent: 1 }, service, local);
    assert.deepEqual(report.geography.regions.sort(), ['1:262', '1:263']);
    for (const region of ['1:262', '1:263']) assert.ok(matchesTrafficFilter(report, { country: 'DE', region, unlocated: false }));
});

test('Nur andere bekannte Inlandsregionen werden ausgefiltert; Ausland und unzugeordnete Meldungen bleiben', () => {
    const domestic = formatTmc(message, service, data), unknown = { text: 'Ohne Ort' };
    const abroad = formatTmc(message, { ...service, ecc: 225, country: 6, table: 17 }, data);
    const filter = { country: 'DE', region: '1:262' };
    assert.ok(!matchesTrafficFilter(domestic, filter));
    assert.ok(matchesTrafficFilter(abroad, filter));
    assert.ok(matchesTrafficFilter(unknown, filter));
    assert.ok(matchesTrafficFilter({ geography: { country: 'DE', regions: [] } }, filter));
    assert.ok(matchesTrafficFilter(domestic, { country: '', region: '1:262' }));
    assert.ok(matchesTrafficFilter(domestic, { country: 'DE', region: 'all' }));
    assert.ok(matchesTrafficFilter(domestic, { country: 'DE', region: '1:263' }));
    assert.deepEqual(normalizeTrafficFilter({ country: '<script>', region: '0:99999', unlocated: false }), { regions: {} });
    assert.deepEqual(normalizeTrafficFilter({ country: 'DE', region: '1:263', unlocated: false }), { regions: { DE: '1:263' } });
});

function storage() {
    const values = new Map();
    return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}
function lists() {
    return Object.fromEntries(['current', 'music', 'weather', 'traffic', 'tmc'].map(key => [key, {
        children: [], ownerDocument: { createElement: () => ({ dataset: {} }) }, replaceChildren(...rows) { this.children = rows; }
    }]));
}
const control = () => ({ value: '', disabled: false, children: [], listeners: {},
    ownerDocument: { createElement: () => ({ dataset: {} }) }, replaceChildren(...children) { this.children = children; },
    addEventListener(event, fn) { this.listeners[event] = fn; } });

test('Regionsauswahl folgt TMC-Land und spaeter ECC; INTER-ROAD wechselt das Empfangsland nicht', () => {
    assert.equal(trafficFilterOptions('DE', data).length, 16);
    assert.equal(trafficFilterOptions('FI', data).length, 20);
    assert.equal(trafficFilterOptions('CH', data).length, 26);
    assert.deepEqual(trafficFilterOptions('CH', data).find(option => option.id === '9:32'), { id: '9:32', name: 'Basel Land' });
    const region = control(), changes = [];
    const filter = initTrafficFilter({ region }, { regions: { DE: '1:263', FI: '17:14' } }, (value, changed) => changes.push({ ...value, changed }), data);
    assert.ok(region.disabled); assert.equal(region.value, 'all');
    filter.setService({ ...service, ecc: null });
    assert.equal(region.value, '1:263'); assert.equal(region.children.length, 17);
    const options = region.children;
    filter.setService(service); assert.equal(region.children, options, 'ECC bestaetigt dasselbe Land ohne neuen Aufbau');
    filter.setService({ ...service, messages: [{ ...message, interRoad: 0xfc00 | (6 << 6) | 17 }] });
    assert.equal(region.value, '1:263');
    filter.setService({ ...service, ecc: 225, country: 6, table: 17 });
    assert.equal(region.value, '17:14'); assert.equal(region.children.length, 21);
    region.value = 'all'; region.listeners.change();
    assert.equal(changes.at(-1).changed, true);
    filter.setService(null); assert.ok(region.disabled);
    filter.setService(service); assert.equal(region.value, '1:263');
    filter.setService({ ...service, ecc: null, country: 4, table: 9 }); assert.ok(!region.disabled);
    assert.equal(region.children.length, 27);
    assert.deepEqual(changes.at(-1), { country: 'CH', region: 'all', changed: false });
    assert.deepEqual(filter.value(), { regions: { DE: '1:263' } });
});

test('Live-Regionen filtern ohne Datenverlust; Ausland und unbekannte Orte bleiben auch nach neuer Inlandsmeldung sichtbar', () => {
    const elements = lists(), saved = storage(), region = control(), count = {}; let clock = 100, filter;
    const view = initRdsView(elements, { storage: saved, now: () => clock++, tmcData: data, countElements: { tmc: count }, onTmcService: service => filter?.setService(service) });
    filter = initTrafficFilter({ region }, { regions: { DE: '1:263' } }, value => view.setTrafficFilter(value), data);
    view.beginFrequency(97000000);
    const receive = (report, extra = {}) => view.update({ pi: 'D301', stationName: 'TEST', tmc: { ...service, messages: [report] }, ...extra });
    receive(message); receive({ ...message, location: 28995 });
    const foreign = { ...message, interRoad: 0xfc00 | (6 << 6) | 17 };
    receive(foreign); receive({ ...message, location: 64000 });
    assert.equal(elements.tmc.children.length, 3);
    assert.equal(count.textContent, '3 / 4', 'Region, Ausland und unbekannter Ort zaehlen zu den angezeigten Meldungen');
    assert.ok(elements.tmc.children.some(row => /Tiiliruukinkatu/.test(row.textContent)));
    assert.ok(elements.tmc.children.some(row => /Ortscode 64000/.test(row.textContent)));
    const original = elements.tmc.children.map(row => ({ ...row }));
    region.value = 'all'; region.listeners.change(); assert.equal(elements.tmc.children.length, 4);
    assert.equal(count.textContent, '4');
    region.value = '1:263'; region.listeners.change(); assert.deepEqual(elements.tmc.children, original);
    assert.equal(count.textContent, '3 / 4');
    receive({ ...message, location: 28995 }); assert.deepEqual(elements.tmc.children, original);
    view.beginFrequency(101000000); assert.ok(region.disabled); assert.equal(elements.tmc.children[0].textContent, '—');
    assert.ok(count.hidden); assert.equal(count.textContent, '');
});

test('Regionspraeferenzen werden gespeichert, alte Laender- und Unzugeordnet-Filter werden entfernt', () => {
    const original = createBackup({ preferences: { trafficFilter: { country: 'FI', region: '17:14', unlocated: false } } });
    assert.deepEqual(original.preferences.trafficFilter, { regions: { FI: '17:14' } });
    const target = storage(), parsed = parseBackup(JSON.stringify(original), createBackup({}));
    storeBackup(parsed, target);
    assert.deepEqual(readLocal(preferencesKey, null, target).trafficFilter, original.preferences.trafficFilter);
    const older = parseBackup(JSON.stringify({ preferences: { hz: 99500000 } }), original);
    assert.deepEqual(older.preferences.trafficFilter, original.preferences.trafficFilter);
    assert.throws(() => parseBackup(JSON.stringify({ preferences: { trafficFilter: [] } }), original));
});
