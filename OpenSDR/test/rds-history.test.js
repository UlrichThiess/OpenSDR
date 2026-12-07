import { readLocal, settingsStateKey } from '../src/settings-storage.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { RdsDecoder } from '../src/rds.js';
import { initRdsView } from '../src/rds-view.js';
import { RdsHistoryStore, rdsHistoryKey } from '../src/rds-history.js';
import { createBackup, parseBackup, storeBackup } from '../src/settings-backup.js';

function memoryStorage(initial) {
    const values = new Map(initial ? [[rdsHistoryKey, initial]] : []);
    return { writes: 0, getItem: key => values.get(key) ?? null, setItem(key, value) { this.writes++; values.set(key, value); }, removeItem: key => values.delete(key) };
}
function fixture(storage = memoryStorage()) {
    storage = { ...storage }; // Jede Testansicht entspricht einer neu geladenen Seite.
    const panel = { scrollTop: 0 }, lists = {};
    for (const field of ['current', 'music', 'weather', 'traffic', 'tmc']) lists[field] = {
        children: [], closest: () => panel,
        ownerDocument: { createElement: () => ({ textContent: '', title: '' }) },
        replaceChildren(...items) { this.children = items; }
    };
    let clock = 1000, errors = 0;
    const view = initRdsView(lists, { storage, now: () => clock++, formatTime: value => `Zeit ${value}`, onStorageError: () => errors++ });
    const receive = (name = 'RADIO A', pi = '1234', text = '', rtPlus = null) => view.update({ stationName: name, pi, text, textComplete: true, rtPlus });
    const entries = field => lists[field].children.map(item => item.textContent);
    return { lists, panel, storage, view, receive, entries, errors: () => errors };
}

test('Senderverlaeufe enthalten genau die letzten zehn Meldungen je Bereich und bleiben beim Frequenzwechsel erhalten', () => {
    const f = fixture(); f.view.beginFrequency(97000000);
    for (let i = 0; i < 13; i++) f.receive('RADIO A', '1234', `Text ${i}`, { itemId: i, running: true, title: `Titel ${i}`, artist: `Artist ${i}`, weather: `Wetter ${i}`, traffic: `Verkehr ${i}` });
    for (const field of ['music', 'weather', 'traffic']) assert.equal(f.lists[field].children.length, 10);
    assert.deepEqual(f.entries('music'), Array.from({ length: 10 }, (_, i) => `Titel ${12 - i} / Artist ${12 - i}`));
    const times = f.lists.weather.children.map(item => item.title);
    f.view.beginFrequency(101000000);
    assert.deepEqual(f.entries('weather'), ['—']);
    f.receive('RADIO B', '5678', 'Text B', { weather: 'Wetter B' });
    assert.equal(f.view.beginFrequency(97000000), 'RADIO A');
    assert.deepEqual(f.entries('weather'), Array.from({ length: 10 }, (_, i) => `Wetter ${12 - i}`));
    assert.deepEqual(f.lists.weather.children.map(item => item.title), times);
    assert.deepEqual(f.entries('current'), ['Text 12']);
    f.view.beginFrequency(101000000);
    assert.deepEqual(f.entries('weather'), ['Wetter B']);
    const stations = JSON.parse(f.storage.getItem(rdsHistoryKey)).stations;
    assert.equal(stations.length, 2);
    for (const field of ['current', 'music', 'weather', 'traffic']) assert.equal(stations.find(s => s.name === 'RADIO A').records[field].length, 10);
    assert.deepEqual(stations.find(s => s.name === 'RADIO A').records.tmc, []);
});

test('Neustart laedt Sendername, Frequenzen, Meldungen und unveraenderte Empfangszeiten', () => {
    const storage = memoryStorage(), first = fixture(storage);
    first.view.beginFrequency(97000000);
    first.receive('RADIO A', '1234', 'Radiotext', { itemId: 7, running: true, title: 'Song', artist: 'Band', weather: 'Sonne' });
    const expectedTime = first.lists.music.children[0].title;
    const next = fixture(storage);
    assert.equal(next.view.beginFrequency(97000000), 'RADIO A');
    assert.deepEqual(next.entries('music'), ['Song / Band']);
    assert.equal(next.lists.music.children[0].title, expectedTime);
    next.receive('RADIO A', '1234', 'Radiotext', { itemId: 1, running: true, title: 'Song' });
    assert.deepEqual(next.entries('music'), ['Song / Band'], 'Teilweiser Wiederempfang erzeugt keinen doppelten Eintrag');
    next.receive('RADIO A', '1234', 'Radiotext', { itemId: 1, running: true, artist: 'Band' });
    assert.deepEqual(next.entries('music'), ['Song / Band']);
    assert.equal(next.lists.music.children[0].title, expectedTime);
    next.receive('RADIO A', '1234', 'Radiotext', { itemId: 2, running: true, title: 'Neu' });
    assert.equal(next.entries('music')[0], 'Neu / —');
    next.receive('RADIO A', '1234', 'Radiotext', { itemId: 2, running: true, artist: 'Andere Band' });
    assert.deepEqual(next.entries('music'), ['Neu / Andere Band', 'Song / Band']);
});

test('JSON-Sicherung uebertraegt alle Senderverlaeufe samt Zeiten auf ein anderes Browserprofil', () => {
    const first = fixture();
    first.view.beginFrequency(97000000);
    for (let i = 0; i < 12; i++) first.receive('RADIO A', '1234', `Text ${i}`, { itemId: i, running: true, title: `Song ${i}`, artist: 'Band', weather: `Wetter ${i}`, traffic: `Verkehr ${i}` });
    const expected = Object.fromEntries(['current', 'music', 'weather', 'traffic', 'tmc'].map(field => [field, first.lists[field].children.map(({ textContent, title }) => ({ textContent, title }))]));
    first.view.beginFrequency(101000000);
    first.receive('RADIO B', '5678', 'Text B', { weather: 'Wetter B' });
    const backup = createBackup({ rdsHistory: first.view.snapshot() });
    const storage = memoryStorage();
    storeBackup(parseBackup(JSON.stringify(backup), createBackup({})), storage);
    const next = fixture(storage);
    assert.equal(next.view.beginFrequency(97000000), 'RADIO A');
    for (const [field, rows] of Object.entries(expected)) assert.deepEqual(next.lists[field].children.map(({ textContent, title }) => ({ textContent, title })), rows);
    assert.equal(next.view.beginFrequency(101000000), 'RADIO B');
    assert.deepEqual(next.entries('weather'), ['Wetter B']);
    const snapshot = next.view.snapshot();
    snapshot.stations[0].records.weather[0].text = 'Changed outside';
    next.view.beginFrequency(97000000);
    assert.equal(next.entries('weather')[0], 'Wetter 11', 'Eine Sicherung veraendert den laufenden Verlauf nicht');
    next.receive('RADIO A', '1234', 'Neuer Radiotext', { itemId: 99, running: true, title: 'Neuer Titel', artist: 'Neue Band' });
    assert.deepEqual(next.entries('music').slice(0, 3), ['Neuer Titel / Neue Band', 'Song 11 / Band', 'Song 10 / Band']);
    const reopened = fixture(storage); reopened.view.beginFrequency(97000000);
    assert.deepEqual(reopened.entries('music'), next.entries('music'), 'Neue Empfangsdaten ergaenzen den importierten Stand dauerhaft');
    reopened.view.beginFrequency(101000000);
    assert.deepEqual(reopened.entries('weather'), ['Wetter B'], 'Andere importierte Sender bleiben erhalten');
});

test('Laden und vollstaendiges Zuruecksetzen bleiben vor RDS-Daten bis zum Neuladen geschuetzt', () => {
    const saved = fixture(); saved.view.beginFrequency(97000000);
    saved.receive('RADIO A', '1234', 'Gesicherter Radiotext', { itemId: 1, running: true, title: 'Gesicherter Titel', artist: 'Interpret', weather: 'Sonne', traffic: 'Stau' });
    const backup = createBackup({ preferences: { hz: 97000000, mode: 'WBFM', controls: { source: 'usb' } }, rdsHistory: saved.view.snapshot() });
    for (const imported of [backup, createBackup({})]) {
        const running = fixture(); running.view.beginFrequency(97000000);
        running.receive('RADIO A', '1234', 'Vor dem Import', { itemId: 1, running: true, title: 'Alter Titel' });
        const before = running.entries('music');
        running.view.setUpdatingEnabled(false);
        storeBackup(imported, running.storage);
        // Zwischen location.reload() und pagehide kann noch IQ eintreffen.
        running.receive('RADIO A', '1234', 'Verspaeteter Radiotext', { itemId: 2, running: true, title: 'Verspaeteter Titel', weather: 'Regen' });
        assert.deepEqual(readLocal(rdsHistoryKey, null, running.storage), imported.rdsHistory);
        assert.deepEqual(running.entries('music'), before, 'Die auslaufende Ansicht verarbeitet keine weiteren Daten');
        const restarted = fixture(running.storage);
        restarted.view.beginFrequency(imported.preferences.hz, imported.preferences.controls.source);
        for (const field of ['current', 'music', 'weather', 'traffic', 'tmc']) {
            assert.deepEqual(restarted.lists[field].children.map(({ textContent, title }) => ({ textContent, title })),
                imported === backup ? saved.lists[field].children.map(({ textContent, title }) => ({ textContent, title })) : [{ textContent: '—', title: '' }]);
        }
    }
});

test('Fehlgeschlagener Import laesst sich zurueckrollen und RDS laeuft danach weiter', () => {
    const running = fixture(); running.view.beginFrequency(97000000);
    running.receive('RADIO A', '1234', 'Vorher', { weather: 'Sonne' });
    const before = running.view.snapshot(), write = running.storage.setItem;
    let fail = true;
    running.storage.setItem = function(key, value) {
        if (key === settingsStateKey && fail) { fail = false; throw Error('quota'); }
        write.call(this, key, value);
    };
    running.view.setUpdatingEnabled(false);
    assert.throws(() => storeBackup(createBackup({}), running.storage));
    running.view.setUpdatingEnabled(true);
    assert.deepEqual(readLocal(rdsHistoryKey, null, running.storage), before);
    running.receive('RADIO A', '1234', 'Nachher', { weather: 'Regen' });
    assert.deepEqual(running.entries('weather'), ['Regen', 'Sonne']);
    assert.equal(readLocal(rdsHistoryKey, null, running.storage).stations[0].records.current[0].text, 'Nachher');
});

test('Derselbe Sendername auf anderer Frequenz erhaelt denselben Verlauf, auch mit anderem PI', () => {
    const f = fixture(); f.view.beginFrequency(97000000);
    f.receive('RADIO A', '1234', 'Erste Meldung', { traffic: 'Stau' });
    f.view.beginFrequency(104000000);
    f.receive('RADIO A', '9999', 'Zweite Meldung', { weather: 'Regen' });
    assert.deepEqual(f.entries('traffic'), ['Stau']);
    assert.deepEqual(f.entries('weather'), ['Regen']);
    const store = new RdsHistoryStore(f.storage);
    assert.equal(store.atFrequency('usb:97000000').name, 'RADIO A');
    assert.equal(store.atFrequency('usb:97000000').pi, '1234');
    assert.equal(store.atFrequency('usb:104000000').name, 'RADIO A');
    assert.equal(store.atFrequency('usb:104000000').pi, '9999');
    assert.deepEqual(store.get('RADIO A').records.current.map(item => item.text), ['Zweite Meldung', 'Erste Meldung']);
    f.view.beginFrequency(97000000);
    f.receive('', '1234');
    assert.deepEqual(f.entries('weather'), ['Regen'], 'Bekannter regionaler PI loescht den vorgeladenen Verlauf nicht');
});

test('Vor Sendername empfangene Texte werden spaeter zugeordnet; Fragmente speichern keine Sender', () => {
    const f = fixture(); f.view.beginFrequency(97000000);
    f.receive('', '1234', 'Frueher Text', { weather: 'Sonne' });
    assert.equal(f.storage.getItem(rdsHistoryKey), null);
    f.view.update({ pi: '1234', stationName: '', ps: 'RAD', text: 'Fragment', textComplete: false });
    assert.deepEqual(f.entries('current'), ['Frueher Text']);
    f.receive('RADIO A', '1234');
    assert.deepEqual(f.entries('weather'), ['Sonne']);
    assert.equal(JSON.parse(f.storage.getItem(rdsHistoryKey)).stations[0].name, 'RADIO A');
});

test('Anderer Sender auf bekannter Frequenz erbt keinen alten Verlauf und ersetzt die Frequenzzuordnung', () => {
    const f = fixture(); f.view.beginFrequency(97000000);
    f.receive('RADIO A', '1234', 'Text A', { weather: 'Sonne A' });
    f.view.beginFrequency(97000000);
    f.receive('', '5678', 'Text B', { traffic: 'Stau B' });
    assert.deepEqual(f.entries('weather'), ['—']);
    f.receive('RADIO B', '5678', 'Text B');
    assert.deepEqual(f.entries('weather'), ['—']);
    assert.deepEqual(f.entries('traffic'), ['Stau B']);
    f.view.beginFrequency(97000000);
    assert.deepEqual(f.entries('current'), ['Text B']);
    assert.deepEqual(f.entries('weather'), ['—']);
    f.view.beginFrequency(105000000);
    f.receive('RADIO A', '1234');
    assert.deepEqual(f.entries('weather'), ['Sonne A']);
});

test('Vorgeladene Meldungen wandern auch bei gleichem PI nicht zu einem neu erkannten Sendernamen', () => {
    const f = fixture(); f.view.beginFrequency(97000000);
    f.receive('RADIO A', '1234', 'Alt', { weather: 'Sonne A' });
    f.view.beginFrequency(97000000);
    f.receive('', '1234', 'Neu', { traffic: 'Stau B' });
    f.receive('RADIO B', '1234', 'Neu');
    assert.deepEqual(f.entries('weather'), ['—']);
    assert.deepEqual(f.entries('traffic'), ['Stau B']);
    assert.deepEqual(new RdsHistoryStore(f.storage).get('RADIO B').records.current.map(item => item.text), ['Neu']);
});

test('Wiederholungen behalten die Zeit, schreiben nicht erneut und bewegen das Gesamtfenster nicht', () => {
    const f = fixture(); f.view.beginFrequency(97000000);
    f.receive('RADIO A', '1234', 'Text', { weather: 'Sonne' });
    const time = f.lists.weather.children[0].title, writes = f.storage.writes;
    f.panel.scrollTop = 123;
    f.receive('RADIO A', '1234', 'Text', { weather: 'Sonne' });
    assert.equal(f.storage.writes, writes);
    assert.equal(f.lists.weather.children[0].title, time);
    f.receive('RADIO A', '1234', 'Neu', { weather: 'Regen' });
    assert.equal(f.panel.scrollTop, 123);
    assert.deepEqual(f.entries('weather'), ['Regen', 'Sonne']);
    assert.equal(f.lists.weather.children[1].title, time);
});

test('Unvollstaendige Musikdaten nach Rueckkehr mischen keinen alten Interpreten in einen neuen Eintrag', () => {
    const f = fixture(); f.view.beginFrequency(97000000);
    f.receive('RADIO A', '1234', 'Text', { itemId: 1, running: true, title: 'Song', artist: 'Alte Band' });
    f.view.beginFrequency(97000000);
    f.receive('RADIO A', '1234', 'Text', { itemId: 1, running: true, title: 'Song' });
    f.receive('RADIO A', '1234', 'Text', { itemId: 1, running: true, artist: 'Neue Band' });
    assert.deepEqual(f.entries('music'), ['Song / Neue Band', 'Song / Alte Band']);
});

test('Fehlerhafter oder gesperrter Speicher verhindert weder Empfang noch Wechsel im laufenden Programm', () => {
    for (const initial of ['{broken', '{"version":1,"stations":[null,{}, {"name":"BAD","records":{"weather":[null,{"text":"X","time":"bad"}]}}]}', '{"version":99,"stations":[]}']) {
        const f = fixture(memoryStorage(initial));
        f.view.beginFrequency(97000000); f.receive('RADIO A', '1234', 'Text');
        assert.deepEqual(f.entries('current'), ['Text']);
    }
    const f = fixture({ getItem() { throw Error('blocked'); }, setItem() { throw Error('quota'); } });
    f.view.beginFrequency(97000000); f.receive('RADIO A', '1234', 'Text', { weather: 'Sonne' });
    f.receive('RADIO A', '1234', 'Weiter', { weather: 'Regen' });
    assert.equal(f.errors(), 1);
    f.view.beginFrequency(101000000); f.view.beginFrequency(97000000);
    assert.deepEqual(f.entries('weather'), ['Regen', 'Sonne']);
});

test('Gespeicherte Meldungen sind reiner Text; zu lange und fehlerhafte Listen werden begrenzt', () => {
    const storage = memoryStorage(JSON.stringify({ version: 1, stations: [{ name: 'toString', pi: '1234', frequencies: ['usb:97000000'], records: {
        weather: Array.from({ length: 15 }, (_, i) => ({ text: '<img src=x onerror=alert(1)>', time: i + 1 })),
        music: [{ title: 'A'.repeat(1000), artist: 'B', time: 5, token: 999 }]
    } }] }));
    const f = fixture(storage); f.view.beginFrequency(97000000);
    assert.equal(f.lists.weather.children.length, 10);
    assert.equal(f.entries('weather')[0], '<img src=x onerror=alert(1)>');
    assert.equal(f.entries('music')[0], 'A'.repeat(64) + ' / B');
    assert.equal(new RdsHistoryStore(storage).get('toString').records.music[0].token, undefined);
});

test('Demo und USB behalten getrennte Frequenzzuordnungen', () => {
    const f = fixture(); f.view.beginFrequency(99500000, 'usb');
    f.receive('LIVE FM', '1234', 'Live');
    f.view.beginFrequency(99500000, 'demo');
    assert.deepEqual(f.entries('current'), ['—']);
    f.receive('TESTFM', '0001', 'Demo');
    f.view.beginFrequency(99500000, 'usb');
    assert.deepEqual(f.entries('current'), ['Live']);
});

test('RDS bestaetigt den Sendernamen erst nach zwei vollstaendigen gleichen PS-Zyklen', () => {
    let data;
    const decoder = new RdsDecoder(value => { data = value; });
    const cycle = (name, pi = 0x1234, segments = [0, 1, 2, 3]) => {
        const padded = name.padEnd(8);
        for (const segment of segments) {
            decoder.sampleCount += 100;
            decoder.decodeGroup([pi, segment, 0, padded.charCodeAt(segment * 2) * 256 + padded.charCodeAt(segment * 2 + 1)]);
        }
    };
    cycle('RADIO A', 0x1234, [0, 0, 1, 3]);
    assert.equal(data.stationName, '');
    cycle('RADIO A', 0x1234, [2]);
    assert.equal(data.stationName, '');
    cycle('RADIO A', 0x1234, [3, 1, 0, 2]);
    assert.equal(data.stationName, 'RADIO A');
    cycle('Lauftext'); cycle('Lauftext');
    assert.equal(data.stationName, 'RADIO A', 'Lauftext im PS benennt den Speicher nicht laufend um');
    cycle('RADIO B', 0x5678);
    assert.equal(data.stationName, '');
    cycle('RADIO B', 0x5678);
    assert.equal(data.stationName, 'RADIO B');
    decoder.reset(); cycle('RADIO B', 0x5678);
    assert.equal(data.stationName, '');
});
