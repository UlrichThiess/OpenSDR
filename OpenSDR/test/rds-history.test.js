import { readLocal, settingsStateKey } from '../src/settings-storage.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { RdsDecoder } from '../src/rds.js';
import { initRdsView } from '../src/rds-view.js';
import { RdsHistoryStore, rdsHistoryKey } from '../src/rds-history.js';
import { createBackup, parseBackup, storeBackup } from '../src/settings-backup.js';
import { element } from './helpers/element.js';

function memoryStorage(initial) {
    const values = new Map(initial ? [[rdsHistoryKey, initial]] : []);
    return { writes: 0, getItem: key => values.get(key) ?? null, setItem(key, value) { this.writes++; values.set(key, value); }, removeItem: key => values.delete(key) };
}
function fixture(storage = memoryStorage()) {
    storage = { ...storage }; // Jede Testansicht entspricht einer neu geladenen Seite.
    const panel = { scrollTop: 0 }, lists = {}, station = { dataset: {} };
    for (const field of ['current', 'music', 'weather', 'traffic', 'tmc']) lists[field] = {
        children: [], closest: () => panel,
        ownerDocument: { createElement: element },
        replaceChildren(...items) { this.children = items; }
    };
    let clock = 1000, errors = 0;
    const view = initRdsView(lists, { storage, stationElement: station, radioTextDelay: 0, now: () => clock++, formatTime: value => `Zeit ${value}`, onStorageError: () => errors++ });
    const receive = (name = 'RADIO A', pi = '1234', text = '', rtPlus = null) => view.update({ stationName: name, pi, text, textComplete: true, rtPlus });
    const entries = field => lists[field].children.map(item => item.textContent);
    return { lists, panel, station, storage, view, receive, entries, errors: () => errors };
}

test('RDS zeigt zehn Meldungen je Bereich; nur Musiktitel bleiben nach Senderwechsel erhalten', () => {
    const f = fixture(); f.view.beginFrequency(97000000);
    for (let i = 0; i < 13; i++) f.receive('RADIO A', '1234', `Text ${i}`, { itemId: i, running: true, title: `Titel ${i}`, artist: `Artist ${i}`, weather: `Wetter ${i}`, traffic: `Verkehr ${i}` });
    for (const field of ['current', 'music', 'weather', 'traffic']) assert.equal(f.lists[field].children.length, 10);
    assert.deepEqual(f.entries('current'), Array.from({ length: 10 }, (_, i) => `Text ${12 - i}`));
    const titles = f.entries('music'), time = f.lists.music.children[0].dataset.help;
    f.view.beginFrequency(101000000); f.receive('RADIO B', '5678', 'Text B', { weather: 'Wetter B' });
    assert.equal(f.view.beginFrequency(97000000), 'RADIO A');
    assert.deepEqual(f.entries('music'), titles); assert.equal(f.lists.music.children[0].dataset.help, time);
    for (const field of ['current', 'weather', 'traffic', 'tmc']) assert.deepEqual(f.entries(field), ['—']);
    const stations = JSON.parse(f.storage.getItem(rdsHistoryKey)).stations;
    for (const station of stations) assert.deepEqual(Object.keys(station.records), ['music']);
    assert.equal(stations[0].records.music.length, 10);
});

test('Neustart laedt Sendername, Frequenzen, Meldungen und unveraenderte Empfangszeiten', () => {
    const storage = memoryStorage(), first = fixture(storage);
    first.view.beginFrequency(97000000);
    first.receive('RADIO A', '1234', 'Radiotext', { itemId: 7, running: true, title: 'Song', artist: 'Band', weather: 'Sonne' });
    const expectedTime = first.lists.music.children[0].dataset.help;
    const next = fixture(storage);
    assert.equal(next.view.beginFrequency(97000000), 'RADIO A');
    assert.ok(next.station.hidden, 'Gespeicherte Namen erscheinen erst nach erneutem Empfang in der Kopfzeile');
    assert.equal(next.station.textContent, '');
    assert.deepEqual(next.entries('music'), ['Song / Band']);
    assert.equal(next.lists.music.children[0].dataset.help, expectedTime);
    next.receive('RADIO A', '1234', 'Radiotext', { itemId: 1, running: true, title: 'Song' });
    assert.deepEqual(next.entries('music'), ['Song / Band'], 'Teilweiser Wiederempfang erzeugt keinen doppelten Eintrag');
    next.receive('RADIO A', '1234', 'Radiotext', { itemId: 1, running: true, artist: 'Band' });
    assert.deepEqual(next.entries('music'), ['Song / Band']);
    assert.equal(next.lists.music.children[0].dataset.help, expectedTime);
    next.receive('RADIO A', '1234', 'Radiotext', { itemId: 2, running: true, title: 'Neu' });
    assert.equal(next.entries('music')[0], 'Neu / —');
    next.receive('RADIO A', '1234', 'Radiotext', { itemId: 2, running: true, artist: 'Andere Band' });
    assert.deepEqual(next.entries('music'), ['Neu / Andere Band', 'Song / Band']);
});

test('JSON-Sicherungen uebertragen nur Musik samt Zeiten; spaetere Titel ergaenzen den Import', () => {
    const first = fixture(); first.view.beginFrequency(97000000);
    first.receive('RADIO A', '1234', 'Radiotext', { itemId: 1, running: true, title: 'Song', artist: 'Band', weather: 'Sonne', traffic: 'Stau' });
    const expected = first.lists.music.children.map(({ textContent, dataset }) => ({ textContent, help: dataset.help }));
    const backup = createBackup({ rdsHistory: first.view.snapshot() });
    assert.deepEqual(Object.keys(backup.rdsHistory.stations[0].records), ['music']);
    const storage = memoryStorage(); storeBackup(parseBackup(JSON.stringify(backup), createBackup({})), storage);
    const next = fixture(storage); next.view.beginFrequency(97000000);
    assert.deepEqual(next.lists.music.children.map(({ textContent, dataset }) => ({ textContent, help: dataset.help })), expected);
    for (const field of ['current', 'weather', 'traffic', 'tmc']) assert.deepEqual(next.entries(field), ['—']);
    const snapshot = next.view.snapshot(); snapshot.stations[0].records.music[0].title = 'Outside';
    next.view.beginFrequency(97000000); assert.deepEqual(next.entries('music'), ['Song / Band']);
    next.receive('RADIO A', '1234', 'Neu', { itemId: 2, running: true, title: 'Neuer Titel', artist: 'Neue Band' });
    const reopened = fixture(storage); reopened.view.beginFrequency(97000000);
    assert.deepEqual(reopened.entries('music'), ['Neuer Titel / Neue Band', 'Song / Band']);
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
            assert.deepEqual(restarted.lists[field].children.map(({ textContent, dataset }) => ({ textContent, help: dataset.help })),
                imported === backup && field === 'music' ? saved.lists[field].children.map(({ textContent, dataset }) => ({ textContent, help: dataset.help })) : [{ textContent: '—', help: '' }]);
        }
    }
});

test('Fehlgeschlagener Import laesst sich zurueckrollen und RDS laeuft danach weiter', () => {
    const running = fixture(); running.view.beginFrequency(97000000);
    running.receive('RADIO A', '1234', 'Vorher', { weather: 'Sonne', running: true, itemId: 1, title: 'Song' });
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
    assert.deepEqual(Object.keys(readLocal(rdsHistoryKey, null, running.storage).stations[0].records), ['music']);
});

test('Derselbe Sendername auf anderer Frequenz erhaelt nur die Musik, auch mit anderem PI', () => {
    const f = fixture(); f.view.beginFrequency(97000000);
    f.receive('RADIO A', '1234', 'Erste Meldung', { traffic: 'Stau', running: true, itemId: 1, title: 'Song', artist: 'Band' });
    f.view.beginFrequency(104000000); f.receive('RADIO A', '9999', 'Zweite Meldung', { weather: 'Regen' });
    assert.deepEqual(f.entries('music'), ['Song / Band']);
    assert.deepEqual(f.entries('traffic'), ['—']); assert.deepEqual(f.entries('current'), ['Zweite Meldung']);
    const store = new RdsHistoryStore(f.storage);
    assert.equal(store.atFrequency('usb:97000000').pi, '1234');
    assert.equal(store.atFrequency('usb:104000000').pi, '9999');
    f.view.beginFrequency(97000000); f.receive('', '1234');
    assert.deepEqual(f.entries('music'), ['Song / Band']); assert.deepEqual(f.entries('weather'), ['—']);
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
    assert.deepEqual(f.entries('current'), ['—']);
    assert.deepEqual(f.entries('weather'), ['—']);
    f.view.beginFrequency(105000000);
    f.receive('RADIO A', '1234');
    assert.deepEqual(f.entries('weather'), ['—']);
});

test('Vorgeladene Meldungen wandern auch bei gleichem PI nicht zu einem neu erkannten Sendernamen', () => {
    const f = fixture(); f.view.beginFrequency(97000000);
    f.receive('RADIO A', '1234', 'Alt', { weather: 'Sonne A' });
    f.view.beginFrequency(97000000);
    f.receive('', '1234', 'Neu', { traffic: 'Stau B' });
    f.receive('RADIO B', '1234', 'Neu');
    assert.deepEqual(f.entries('weather'), ['—']);
    assert.deepEqual(f.entries('traffic'), ['Stau B']);
    assert.deepEqual(new RdsHistoryStore(f.storage).get('RADIO B').records, { music: [] });
});

test('Wiederholungen behalten die Zeit, schreiben nicht erneut und bewegen das Gesamtfenster nicht', () => {
    const f = fixture(); f.view.beginFrequency(97000000);
    f.receive('RADIO A', '1234', 'Text', { weather: 'Sonne' });
    const time = f.lists.weather.children[0].dataset.help, writes = f.storage.writes;
    f.panel.scrollTop = 123;
    f.receive('RADIO A', '1234', 'Text', { weather: 'Sonne' });
    assert.equal(f.storage.writes, writes);
    assert.equal(f.lists.weather.children[0].dataset.help, time);
    f.receive('RADIO A', '1234', 'Neu', { weather: 'Regen' });
    assert.equal(f.panel.scrollTop, 123);
    assert.equal(f.storage.writes, writes, 'Neue Radiotexte und Wetter loesen keine Speicherung aus');
    assert.deepEqual(f.entries('weather'), ['Regen', 'Sonne']);
    assert.equal(f.lists.weather.children[1].dataset.help, time);
});

test('Erneut gesendete Radiotexte, Wetter, Verkehr und Musiktitel ersetzen den alten Eintrag', () => {
    const f = fixture(); f.view.beginFrequency(97000000);
    for (const [id, value] of [[1, 'A'], [2, 'B'], [3, 'A']]) {
        f.receive('RADIO A', '1234', value, { itemId: id, running: true, title: value, artist: 'Band', weather: value, traffic: value });
    }
    for (const field of ['current', 'weather', 'traffic']) assert.deepEqual(f.entries(field), ['A', 'B']);
    assert.deepEqual(f.entries('music'), ['A / Band', 'B / Band']);
    const saved = new RdsHistoryStore(f.storage).get('RADIO A').records.music;
    assert.equal(saved.length, 2);
    assert.ok(saved[0].time > saved[1].time);
});

test('Alte doppelte Musiktitel werden beim Laden zusammengefasst', () => {
    const entry = { title: 'Song', artist: 'Band', time: 2000 };
    const f = fixture(memoryStorage(JSON.stringify({ version: 1, stations: [{ name: 'RADIO A', records: { music: [entry, { ...entry, time: 1000 }] } }] })));
    f.receive('RADIO A');
    assert.deepEqual(f.entries('music'), ['Song / Band']);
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
    assert.deepEqual(f.entries('weather'), ['—']);
});

test('Gespeicherte Meldungen sind reiner Text; zu lange und fehlerhafte Listen werden begrenzt', () => {
    const storage = memoryStorage(JSON.stringify({ version: 1, stations: [{ name: 'toString', pi: '1234', frequencies: ['usb:97000000'], records: {
        weather: Array.from({ length: 15 }, (_, i) => ({ text: '<img src=x onerror=alert(1)>', time: i + 1 })),
        music: [{ title: 'A'.repeat(1000), artist: 'B', time: 5, token: 999 }]
    } }] }));
    const f = fixture(storage); f.view.beginFrequency(97000000);
    assert.deepEqual(f.entries('weather'), ['—']);
    f.receive('toString', '1234', '<img src=x onerror=alert(1)>');
    assert.equal(f.entries('current')[0], '<img src=x onerror=alert(1)>');
    assert.equal(f.entries('music')[0], 'A'.repeat(64) + ' / B');
    assert.equal(new RdsHistoryStore(storage).get('toString').records.music[0].token, undefined);
});

test('Demo und USB behalten getrennte Frequenzzuordnungen', () => {
    const f = fixture(); f.view.beginFrequency(99500000, 'usb');
    f.receive('LIVE FM', '1234', 'Live', { itemId: 1, running: true, title: 'Live song' });
    f.view.beginFrequency(99500000, 'demo');
    assert.deepEqual(f.entries('current'), ['—']);
    f.receive('TESTFM', '0001', 'Demo');
    f.view.beginFrequency(99500000, 'usb');
    assert.deepEqual(f.entries('current'), ['—']);
    assert.deepEqual(f.entries('music'), ['Live song / —']);
});

test('RDS bestaetigt den Sendernamen erst nach zwei vollstaendigen gleichen PS-Zyklen', () => {
    const f = fixture(); let data;
    const decoder = new RdsDecoder(value => { data = value; f.view.update(value); });
    const cycle = (name, pi = 0x1234, segments = [0, 1, 2, 3]) => {
        const padded = name.padEnd(8);
        for (const segment of segments) {
            decoder.sampleCount += 100;
            decoder.decodeGroup([pi, segment, 0, padded.charCodeAt(segment * 2) * 256 + padded.charCodeAt(segment * 2 + 1)]);
        }
    };
    cycle('RADIO A', 0x1234, [0, 0, 1, 3]);
    assert.equal(data.stationName, '');
    assert.ok(f.station.hidden); assert.equal(f.station.textContent, '');
    cycle('RADIO A', 0x1234, [2]);
    assert.equal(data.stationName, '');
    assert.ok(f.station.hidden);
    cycle('RADIO A', 0x1234, [3, 1, 0, 2]);
    assert.equal(data.stationName, 'RADIO A');
    assert.equal(f.station.textContent, 'RADIO A'); assert.equal(f.station.dataset.help, 'RADIO A'); assert.ok(!f.station.hidden);
    cycle('Lauftext'); cycle('Lauftext');
    assert.equal(data.stationName, 'RADIO A', 'Lauftext im PS benennt den Speicher nicht laufend um');
    assert.equal(f.station.textContent, 'RADIO A');
    cycle('RADIO B', 0x5678);
    assert.equal(data.stationName, '');
    assert.ok(f.station.hidden); assert.equal(f.station.textContent, '');
    cycle('RADIO B', 0x5678);
    assert.equal(data.stationName, 'RADIO B');
    assert.equal(f.station.textContent, 'RADIO B');
    f.view.beginFrequency(101000000);
    assert.ok(f.station.hidden); assert.equal(f.station.textContent, '');
    decoder.reset(); cycle('RADIO B', 0x5678);
    assert.equal(data.stationName, '');
});
