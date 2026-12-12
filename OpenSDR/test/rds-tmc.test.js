import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RdsTmc, tmcFields } from '../src/rds-tmc.js';
import { RdsDecoder, makeRdsBlock } from '../src/rds.js';
import { formatTmc, formatTmcHistory, hasTmcLocations, tmcQuantifier, tmcStatus } from '../src/tmc-format.js';
import { initRdsView } from '../src/rds-view.js';
import { element } from './helpers/element.js';
import { createBackup, parseBackup, storeBackup } from '../src/settings-backup.js';
import { normalizeRdsHistory, rdsHistoryKey } from '../src/rds-history.js';
import { TmcUpdates } from '../src/tmc-updates.js';

const table = JSON.parse(readFileSync(new URL('../public/tmc-de.json', import.meta.url)));
const baseService = { detected: true, initialized: true, encrypted: false, table: 1, ecc: 224, country: 13, service: 3, provider: 'TEST TMC' };
const baseMessage = { event: 101, location: 11571, negative: false, extent: 0, duration: 1, diversion: false, fields: [] };
function send(decoder, b, c, d, pi = 0xd301) { decoder.receive(pi, b, c, d); return decoder.read(); }
function ready(options) {
    const decoder = new RdsTmc(options);
    send(decoder, 0x1000, 0x00e0, 0);
    send(decoder, 0x3010, 0x0064, 0xcd46);
    send(decoder, 0x3010, 0x40cd, 0xcd46);
    return decoder;
}
function continuation(bits, ci = 1) {
    const count = Math.ceil(bits.length / 28);
    bits = bits.padEnd(count * 28, '0');
    return Array.from({ length: count }, (_, i) => [0x8000 + ci,
        (i === 0 ? 0x4000 : 0) + (count - i - 1) * 4096 + parseInt(bits.slice(i * 28, i * 28 + 12), 2),
        parseInt(bits.slice(i * 28 + 12, (i + 1) * 28), 2)]);
}

test('TMC braucht 3A/CD46; 8A ohne Kennung und Gruppen einer anderen ODA bleiben unbeachtet', () => {
    const d = new RdsTmc();
    assert.deepEqual(send(d, 0x8009, 0x0065, 11571).messages, []);
    send(d, 0x3010, 0x0064, 0x4bd7);
    assert.deepEqual(send(d, 0x8009, 0x0065, 11571).messages, []);
    send(d, 0x3010, 0x0064, 0xcd46);
    const s = send(d, 0x8009, 0x0865, 11571);
    assert.deepEqual(s.messages, [{ ...baseMessage, extent: 1 }]);
    assert.equal(s.table, 1);
    assert.equal(s.ecc, null, 'Die Ersatzzuordnung darf keine empfangene ECC erfinden');
});

test('Dynamische ODA-Zuordnung, Abmeldung und Gruppenversion B', () => {
    const d = ready();
    send(d, 0x3016, 0x0064, 0xcd46);
    assert.equal(send(d, 0x8009, 101, 11571).messages.length, 0);
    assert.equal(send(d, 0xb009, 101, 11571).messages.length, 1);
    assert.equal(send(d, 0xb809, 101, 11571).messages.length, 0);
    send(d, 0x3016, 0, 0x4bd7);
    assert.equal(send(d, 0xb009, 101, 11571).detected, false);
    send(d, 0x3017, 0x0064, 0xcd46);
    assert.equal(d.read().detected, false);
});

test('Dienstkennung, ECC, Providername und verschluesselter Dienst sind getrennt von Nutzmeldungen', () => {
    const d = ready();
    send(d, 0x8014, 0x5445, 0x5354);
    send(d, 0x8015, 0x2054, 0x4d43);
    assert.deepEqual({ ...d.read(), messages: undefined }, { ...baseService, messages: undefined });
    send(d, 0x3010, 0x0004, 0xcd46);
    assert.equal(d.read().encrypted, true);
    assert.equal(send(d, 0x8009, 101, 11571).messages.length, 0);
    assert.equal(send(d, 0x8000, 0x1234, 0xffff).messages.length, 0);
    assert.match(tmcStatus(d.read(), table), /verschlüsselt/);
    assert.equal(formatTmc(baseMessage, d.read(), table), null);
});

test('PI-Wechsel, Reset, Dienst- oder Tabellenwechsel verwerfen Fragmente', () => {
    for (const change of [d => send(d, 0x3010, 0x0064, 0xcd46, 0xd302), d => d.reset(),
        d => send(d, 0x3010, 0x0084, 0xcd46), d => send(d, 0x3010, 0x410d, 0xcd46)]) {
        const d = ready(); send(d, 0x8001, 0x8065, 11571); change(d);
        assert.deepEqual(send(d, 0x8001, 0x4000, 0).messages, []);
    }
});

test('Spaete TMC-Laenderkennungen verwerfen nur Fragmente einer anderen Ortszuordnung', () => {
    for (const countryWord of [0x40cf, 0x80e1]) {
        const d = new RdsTmc();
        send(d, 0x1000, 0x00e0, 0);
        send(d, 0x3010, 0x0064, 0xcd46);
        send(d, 0x8001, 0x8065, 11571);
        send(d, 0x3010, countryWord, 0xcd46);
        assert.deepEqual(send(d, 0x8001, 0x4000, 0).messages, []);
    }
    const d = new RdsTmc();
    send(d, 0x1000, 0x00e0, 0);
    send(d, 0x3010, 0x0064, 0xcd46);
    send(d, 0x8001, 0x8065, 11571);
    send(d, 0x3010, 0x40cd, 0xcd46);
    send(d, 0x3010, 0x80e0, 0xcd46);
    assert.equal(send(d, 0x8001, 0x4000, 0).messages.length, 1);
});

test('Unabhaengige redsea-Empfangsvektoren: Daenemark 2019, Baustelle, Tempo und Enddatum', () => {
    // Referenz: windytan/redsea test/components-tmc.cc (MIT), b16943e.
    const d = new RdsTmc();
    send(d, 0x3410, 0x0267, 0xcd46, 0x9602);
    send(d, 0x3410, 0x5b49, 0xcd46, 0x9602);
    assert.equal(d.read().table, 9); assert.equal(d.read().service, 45);
    send(d, 0x8406, 0xd2bd, 0x06db, 0x9602);
    const s = send(d, 0x8406, 0x4384, 0x7e00, 0x9602), m = s.messages[0];
    assert.equal(m.event, 701); assert.equal(m.location, 1755);
    assert.equal(m.negative, true); assert.equal(m.extent, 2);
    assert.deepEqual(m.fields, [{ label: 3, value: 16 }, { label: 8, value: 252 }]);
    const f = formatTmc(m, s, table);
    assert.match(f.text, /Baustelle/); assert.match(f.text, /80 km\/h/); assert.match(f.text, /Mitte des Monats 11/);
    assert.match(f.text, /Ortscode 1755/); assert.doesNotMatch(f.text, /A5/);
});

test('Unabhaengiger Oesterreich-Vektor: mehrere Ereignisse und 5-bit-Quantifier', () => {
    const d = new RdsTmc();
    send(d, 0x3010, 0x0064, 0xcd46, 0xa201);
    send(d, 0x8003, 0xc641, 0x8097, 0xa201);
    const s = send(d, 0x8003, 0x441f, 0x4865, 0xa201);
    assert.equal(s.messages[0].event, 1601);
    const f = formatTmc(s.messages[0], s, table);
    assert.match(f.text, /15 min/); assert.match(f.text, /Stau/);
});

test('Mehrteilige Meldung wird erst vollstaendig ausgegeben; doppelte Folgegruppe bleibt ohne Wirkung', () => {
    const d = ready();
    // Zusatzereignis 201, Quantifier 2, Tempo 80, Ende 12:00; 43 Bit.
    const bits = '1001' + '00011001001' + '0100' + '00010' + '0011' + '10000' + '1000' + '00110000';
    const groups = continuation(bits);
    send(d, 0x8001, 0x8065, 11571);
    assert.equal(send(d, ...groups[0]).messages.length, 0);
    assert.equal(send(d, ...groups[0]).messages.length, 0);
    const s = send(d, ...groups[1]);
    assert.equal(s.messages.length, 1);
    assert.match(formatTmc(s.messages[0], s, table).text, /2 Unfälle/);
    assert.match(formatTmc(s.messages[0], s, table).text, /Ende: 12:00/);
    assert.equal(send(d, ...groups[1]).messages.length, 0);
});

test('Fehlende, vertauschte, widerspruechliche oder veraltete Fragmente werden nicht zusammengesetzt', () => {
    let time = 0;
    const bits = ('0110' + '00000010').repeat(7), groups = continuation(bits);
    for (const sequence of [[groups[2]], [groups[1], groups[0], groups[2]], [groups[0], groups[2]],
        [groups[0], [groups[0][0], groups[0][1] ^ 1, groups[0][2]], groups[1], groups[2]]]) {
        const d = ready(); send(d, 0x8001, 0x8065, 11571);
        for (const group of sequence) assert.equal(send(d, ...group).messages.length, 0);
    }
    const d = ready({ now: () => time }); send(d, 0x8001, 0x8065, 11571);
    time = 15001;
    for (const group of groups) assert.equal(send(d, ...group).messages.length, 0);
    const other = ready(); send(other, 0x8001, 0x8065, 11571);
    for (let n = 0; n < 129; n++) send(other, 0, 0, 0);
    for (const group of groups) assert.equal(send(other, ...group).messages.length, 0);
});

test('Kontinuitaetskennungen koennen verschachtelt sein; maximale fuenf Gruppen bleiben begrenzt', () => {
    const d = ready(), groups = continuation(('0110' + '00000010').repeat(9));
    assert.equal(groups.length, 4);
    send(d, 0x8001, 0x8065, 11571); send(d, 0x8002, 0x80c9, 11572);
    for (const group of groups) send(d, ...group);
    assert.equal(d.read().messages[0].event, 101);
    const second = send(d, 0x8002, 0x4000, 0);
    assert.equal(second.messages[0].event, 201);
    assert.equal(d.parts.size, 0);
    assert.equal(tmcFields('1001001'), null);
    assert.equal(tmcFields('11110000'), null);
});

test('Nullmeldungen und reservierter Ereigniscode 0 erzeugen keine Verkehrsmeldung', () => {
    const d = ready();
    for (const code of [0, 2047]) assert.equal(send(d, 0x8009, code, 11571).messages.length, 0);
    assert.equal(send(d, 0x8009, 101, 0).messages.length, 0);
    const s = send(d, 0x8009, 128, 11571);
    assert.match(formatTmc(s.messages[0], s, table).text, /Meldung aufgehoben/);
});

test('Unvollstaendige Zusatzlabels verwerfen die Meldung, kurze Nullfuellung bleibt erlaubt', () => {
    // Nach zwei Zusatztexten (24 Bit) und einem Separator (4 Bit)
    // sind kurze Restbits nur als Nullfuellung gueltig.
    const fields = ('0110' + '00000010').repeat(2) + '1110';
    for (const tail of ['1', '10', '101']) assert.equal(tmcFields(fields + tail), null);
    for (const tail of ['', '0', '00', '000']) assert.equal(tmcFields(fields + tail).length, 3);
    const d = ready();
    send(d, 0x8001, 0x8065, 11571);
    // 12 + 7 + 7 + 2 = 28 Bit, die letzten zwei Bit sind ein abgebrochenes Label.
    const groups = continuation('011000000010' + '0001010' + '0001011' + '10');
    assert.deepEqual(send(d, ...groups[0]).messages, []);
});

test('Ortsaufloesung beachtet ECC, Land, Tabelle und Nachbarrichtung', () => {
    assert.equal(Object.keys(table.locations).length, 51902);
    assert.equal(Object.keys(table.events).length, 1552);
    assert.match(formatTmc(baseMessage, baseService, table).text, /^A5 · Freiburg-Süd: Stau$/);
    for (const service of [{ ...baseService, table: 2 }, { ...baseService, ecc: 225 }, { ...baseService, country: 15 }]) {
        assert.equal(hasTmcLocations(service, table), false);
        assert.match(formatTmc(baseMessage, service, table).text, /Ortscode 11571/);
    }
    assert.equal(hasTmcLocations({ ...baseService, country: 1 }, table), true);
    const plus = formatTmc({ ...baseMessage, extent: 1 }, baseService, table);
    const minus = formatTmc({ ...baseMessage, extent: 1, negative: true }, baseService, table);
    assert.ok(plus.text.includes(table.locations[15343][0]));
    assert.ok(minus.text.includes(table.locations[11570][0]));
    assert.match(formatTmc({ ...baseMessage, location: 65535 }, baseService, table).text, /Ortscode 65535/);
    assert.match(formatTmc({ ...baseMessage, location: 52680, extent: 7 }, baseService, table).text, /nicht vollständig aufgelöst/);
});

test('TMC-Land verwendet nicht versehentlich die ECC des ausstrahlenden fremden Senders', () => {
    const d = ready();
    send(d, 0x3010, 0x40cf, 0xcd46);
    assert.equal(d.read().ecc, null);
    send(d, 0x3010, 0x80e1, 0xcd46);
    assert.equal(d.read().ecc, 225);
    assert.equal(hasTmcLocations(d.read(), table), false);
});

test('Quantifier und Informationsbloecke bleiben getrennt; unbekannte Ereignisse bleiben als Code lesbar', () => {
    assert.equal(tmcQuantifier(0, 0), '36'); assert.equal(tmcQuantifier(1, 16), '200');
    assert.equal(tmcQuantifier(3, 25), null); assert.equal(tmcQuantifier(6, 46), '-5 °C');
    const f = formatTmc({ ...baseMessage, fields: [{ label: 1, value: 2 }, { label: 14, value: 0 }, { label: 9, value: 201 }] }, baseService, table);
    assert.match(f.text, /beide Richtungen/); assert.match(f.text, /Stau; Unfall/);
    assert.match(formatTmc({ ...baseMessage, event: 3 }, baseService, table).text, /Ereigniscode 3/);
    for (const lang of ['en', 'fr', 'it']) assert.doesNotMatch(tmcStatus(baseService, table, lang), /deutsche Ortstabelle/);
    assert.match(formatTmc(baseMessage, baseService, table, 'en').text, /stationary traffic/);
});

test('Mengenangaben ersetzen auch eingebettete Platzhalter und erhalten den Ereigniszusammenhang', () => {
    const formatted = (event, value, lang) => formatTmc({ ...baseMessage, event,
        fields: [{ label: table.events[event].q <= 5 ? 4 : 5, value }] }, baseService, table, lang).text;
    assert.match(formatted(39, 2, 'de'), /um 00:10 Uhr/);
    assert.doesNotMatch(formatted(39, 2, 'de'), /\bQ\b/);
    assert.match(formatted(1106, 2, 'de'), /Sichtweiten unter 20 m/);
    assert.match(formatted(12, 1, 'en'), /1 accident, traffic/);
    assert.match(formatted(12, 2, 'en'), /2 accidents, traffic/);
    assert.match(formatted(403, 2, 'en'), /heavy vehicles over 0.2 t/);
    assert.match(formatted(1905, 2, 'en'), /less than 2 car parking spaces/);
});

test('RDS-Bitpfad gibt nur CRC-gueltige TMC-Gruppen weiter und reset verwirft den Dienst', () => {
    let received;
    const d = new RdsDecoder(data => { received = data; });
    const track = { shift: 0, count: 0, stage: 0, next: 0, blocks: [], previous: null };
    function group(words, corrupt = false) {
        words.forEach((value, i) => {
            const word = makeRdsBlock(value, ['A', 'B', 'C', 'D'][i]) ^ (corrupt && i === 3 ? 1 : 0);
            for (let bit = 25; bit >= 0; bit--) { d.sampleCount += 16; d.pushBit(track, (word >>> bit) & 1); }
        });
    }
    group([0xd301, 0x3010, 0x0064, 0xcd46]);
    group([0xd301, 0x8009, 101, 11571], true);
    assert.equal(received.tmc.messages.length, 0);
    group([0xd301, 0x8009, 101, 11571]);
    assert.equal(received.tmc.messages[0].event, 101);
    d.reset(); assert.equal(d.tmc.read().detected, false);
});

function viewFixture(storage, tmcData = table, options = {}) {
    const values = new Map();
    storage ||= { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
    const sections = Object.fromEntries(['music', 'weather', 'traffic'].map(field => [field, { hidden: true, open: false }]));
    const lists = Object.fromEntries(['current', 'music', 'weather', 'traffic', 'tmc'].map(field => [field, {
        closest: selector => selector === 'details' ? sections[field] : null,
        children: [], ownerDocument: { createElement: element }, replaceChildren(...items) { this.children = items; }
    }]));
    let time = 1000;
    const view = initRdsView(lists, { storage: { ...storage }, radioTextDelay: 0, now: () => time++, formatTime: value => `Zeit ${value}`, tmcData, ...options });
    view.beginFrequency(97000000);
    const receive = (message = baseMessage, extra = {}) => view.update({ stationName: 'TESTFM', pi: 'D301', textComplete: true, text: 'Radiotext',
        rtPlus: { traffic: 'RT+ Verkehr', weather: 'Sonne' }, tmc: { ...baseService, messages: message ? [message] : [] }, ...extra });
    return { view, lists, storage, receive, sections, setTime: value => { time = value; } };
}

test('ECC durchlaeuft CRC-Bitpfad und spaete TMC-Anmeldung', () => {
    const f = viewFixture();
    let received;
    const decoder = new RdsDecoder(data => { received = data; f.view.update(data); });
    const track = { shift: 0, count: 0, stage: 0, next: 0, blocks: [], previous: null };
    function group(words, corruptBlock = -1) {
        words.forEach((value, i) => {
            const kind = i === 2 && (words[1] & 0x800) ? 'Cp' : ['A', 'B', 'C', 'D'][i];
            const word = makeRdsBlock(value, kind) ^ (i === corruptBlock ? 1 : 0);
            for (let bit = 25; bit >= 0; bit--) { decoder.sampleCount += 16; decoder.pushBit(track, (word >>> bit) & 1); }
        });
    }
    group([0xd301, 0, 0, 0]);
    assert.equal(received.ecc, null);
    group([0xd301, 0x1000, 0x10e1, 0]); // Variante 1 ist keine ECC.
    group([0xd301, 0x1800, 0xd301, 0]); // 1B enthaelt nur die PI-Wiederholung.
    group([0xd301, 0x1000, 0x00e0, 0], 2);
    group([0xd301, 0x1000, 0x00e0, 0], 3);
    assert.equal(received.ecc, null);
    group([0xd301, 0x1000, 0x8fe0, 0]); // LA und PIN-Bits duerfen Variante 0 nicht verdecken.
    assert.equal(received.ecc, 224);
    assert.equal(received.tmc.detected, false);
    group([0xd301, 0x3010, 0x0064, 0xcd46]);
    group([0xd301, 0x3010, 0x40cd, 0xcd46]);
    group([0xd301, 0x8009, 101, 30748]);
    assert.equal(received.tmc.ecc, 224);
    assert.match(f.lists.tmc.children[0].textContent, /^A861 · Rheinfelden:/);
    group([0xd302, 0, 0, 0]);
    assert.equal(received.ecc, null);
    group([0xd302, 0x1000, 0x00e0, 0]);
    decoder.reset(); f.view.beginFrequency(101000000);
    assert.equal(decoder.tmc.ecc, null);
});

test('Sender-ECC bleibt von einer abweichenden TMC-ECC getrennt', () => {
    const f = viewFixture();
    let received;
    const decoder = new RdsDecoder(data => { received = data; f.view.update(data); });
    const feed = (b, c, d = 0) => decoder.decodeGroup([0xd301, b, c, d]);
    feed(0x3010, 0x0064, 0xcd46);
    feed(0x3010, 0x40cd, 0xcd46);
    feed(0x3010, 0x80e0, 0xcd46);
    assert.equal(received.ecc, null);
    feed(0x1000, 0x00e1);
    assert.equal(received.ecc, 225);
    assert.equal(received.tmc.ecc, 224);
    // Abmeldung der TMC-ODA darf die Sender-ECC nicht loeschen.
    feed(0x3010, 0, 0x4bd7);
    assert.equal(received.tmc.detected, false);
    assert.equal(received.ecc, 225);
});

test('TMC-Status wechselt bei spaeter ECC in allen Sprachen zur empfangenen Kennung', () => {
    for (const language of ['de', 'en', 'fr', 'it']) {
        assert.doesNotMatch(tmcStatus({ ...baseService, ecc: null }, table, language), /ECC E0/);
        const status = tmcStatus(baseService, table, language);
        assert.match(status, /ECC E0/);
        assert.doesNotMatch(status, /\{0\}/);
    }
});

test('TMC- und RDS-Hinweise zeigen nur die Zeit; Wiederholungen behalten Reihenfolge und Zeit', () => {
    const f = viewFixture(); f.receive();
    assert.deepEqual(f.lists.tmc.children.map(x => x.textContent), ['A5 · Freiburg-Süd: Stau']);
    const before = f.lists.tmc.children.map(x => ({ ...x }));
    for (let i = 0; i < 10; i++) f.receive();
    assert.deepEqual(f.lists.tmc.children, before);
    assert.match(before[0].dataset.help, /^Zeit \d+$/);
    assert.match(f.lists.traffic.children[0].dataset.help, /^Zeit \d+$/);
    assert.match(f.lists.weather.children[0].dataset.help, /^Zeit \d+$/);
    assert.match(f.lists.current.children[0].dataset.help, /^Zeit \d+$/);
    assert.equal(f.lists.weather.children[0].textContent, 'Sonne');
    assert.equal(f.lists.current.children[0].textContent, 'Radiotext');
    f.receive({ ...baseMessage, event: 128 });
    assert.equal(f.lists.tmc.children[0].textContent, '—');
    assert.equal(f.lists.traffic.children[0].textContent, 'RT+ Verkehr');
});

test('TMC ist unbegrenzt, behaelt lange Texte und wird bei Wechsel sowie Neustart geleert', () => {
    const f = viewFixture();
    for (let i = 0; i < 12; i++) f.receive({ ...baseMessage, location: 50000 + i });
    const long = { ...baseMessage, fields: [{ label: 6, value: 61 }, { label: 3, value: 16 }, { label: 7, value: 48 }] };
    f.receive(long);
    assert.equal(f.lists.tmc.children.length, 13); assert.ok(f.lists.tmc.children[0].textContent.length > 64);
    assert.deepEqual(Object.keys(f.view.snapshot().stations[0].records), ['music']);
    assert.equal(f.view.snapshot().stations[0].tmcSeen, undefined);
    assert.equal(viewFixture(f.storage).lists.tmc.children[0].textContent, '—');
    f.view.beginFrequency(101000000); f.view.beginFrequency(97000000);
    assert.equal(f.lists.tmc.children[0].textContent, '—');
    f.receive(long); assert.ok(f.lists.tmc.children[0].textContent.length > 64);
    f.view.setUpdatingEnabled(false);
    const before = f.lists.tmc.children.map(row => ({ ...row })); f.receive({ ...baseMessage, event: 902 });
    assert.deepEqual(f.lists.tmc.children, before);
});

test('TMC sortiert Strassen nach A, B, K, L und Nummer; nur die neueste sichtbare Meldung ist gruen', () => {
    const roads = ['K100', 'A81', 'B27', 'A5', 'K2', 'B3', 'L10', 'E2', 'A8'];
    const locations = Object.fromEntries(roads.map((road, i) => [50000 + i, [`Ort ${i}`, road, 0, 0, [i === 8 ? 2 : 1]]]));
    const f = viewFixture(undefined, { ...table, locations });
    roads.forEach((road, i) => f.receive({ ...baseMessage, location: 50000 + i }));
    const rows = () => f.lists.tmc.children;
    assert.deepEqual(rows().map(row => row.textContent.split(' · ')[0]), ['A5', 'A8', 'A81', 'B3', 'B27', 'K2', 'K100', 'L10', 'E2']);
    assert.deepEqual(rows().filter(row => row.className === 'latest-message').map(row => row.textContent.split(' · ')[0]), ['A8']);
    f.view.setTrafficFilter({ country: 'DE', region: '1:1' });
    assert.deepEqual(rows().filter(row => row.className === 'latest-message').map(row => row.textContent.split(' · ')[0]), ['E2']);
    f.view.setTrafficFilter({ country: 'DE', region: 'all' });
    f.receive({ ...baseMessage, location: 50008, event: 128 });
    assert.equal(rows().length, 8);
    assert.deepEqual(rows().filter(row => row.className === 'latest-message').map(row => row.textContent.split(' · ')[0]), ['E2']);
});

test('TMC zeigt Inland, benanntes Ausland und zuletzt unbekannte Ortscodes; beide Strassengruppen sind sortiert', () => {
    // Kuenstliche FR/CH-Orte pruefen die Darstellung, nicht den Inhalt fremder Tabellen.
    const makeLocations = roads => Object.fromEntries(roads.map((road, i) => [50000 + i, [`Testort ${i}`, road, 0, 0]]));
    const domestic = { ...table, locations: { ...makeLocations(['B2', 'A20', 'L7', 'K100', 'E5']), 60000: ['Bekanntes Gebiet', '', 0, 0] } };
    const swiss = { country: 'CH', ecc: 225, countryCodes: [4], table: 9, locations: makeLocations(['L2', 'B12', 'K1', 'A10']) };
    const french = { country: 'FR', ecc: 225, countryCodes: [15], table: 1, locations: makeLocations(['A2', 'L1']) };
    const f = viewFixture(undefined, { ...table, tables: [domestic, swiss, french] });
    for (const [locations, interRoad] of [[domestic.locations, undefined], [swiss.locations, 64777], [french.locations, 0xffc1]]) {
        for (const code of Object.keys(locations)) f.receive({ ...baseMessage, location: Number(code), interRoad });
    }
    f.receive({ ...baseMessage, location: 64000 });
    f.receive({ ...baseMessage, location: 64001, interRoad: 64777 });
    const rows = () => f.lists.tmc.children;
    const prefixes = rows().map(row => row.textContent.split(':')[0]);
    assert.deepEqual(prefixes.slice(0, 6), ['A20 · Testort 1', 'B2 · Testort 0', 'K100 · Testort 3', 'L7 · Testort 2', 'Bekanntes Gebiet', 'E5 · Testort 4']);
    assert.deepEqual(prefixes.slice(6, 12), ['Frankreich · A2 · Testort 0', 'Schweiz · A10 · Testort 3', 'Schweiz · B12 · Testort 1',
        'Schweiz · K1 · Testort 2', 'Frankreich · L1 · Testort 1', 'Schweiz · L2 · Testort 0']);
    assert.match(prefixes[12], /^Schweiz · Ortscode 64001/);
    assert.match(prefixes[13], /^Ortscode 64000/);
    assert.equal(rows()[12].className, 'latest-message');
    // Regionseinstellungen aendern weder Empfangsland noch Auslandskennzeichnung.
    f.view.setTrafficFilter({ country: 'DE', region: 'all' });
    assert.deepEqual(rows().map(row => row.textContent.split(':')[0]), prefixes);
    const before = rows().map(row => ({ ...row }));
    f.receive({ ...baseMessage, location: 50000, interRoad: 0xffc1 });
    assert.deepEqual(rows(), before, 'Wiederholung erhaelt Position, Zeit und eindeutigen Laenderpraefix');
    f.view.beginFrequency(101000000);
    f.receive({ ...baseMessage, location: 50003 }, { tmc: { ...baseService, country: 4, table: 9, ecc: 225, messages: [{ ...baseMessage, location: 50003 }] } });
    assert.equal(rows()[0].textContent, 'A10 · Testort 3: Stau', 'Schweizer Inlandsmeldung ohne Auslandspraefix');
});

test('TMC vor Sendername bleibt erhalten; ein anderer PI erbt nichts, alte Sicherungen bleiben kompatibel', () => {
    const f = viewFixture(); f.receive(baseMessage, { stationName: '' });
    assert.equal(f.storage.getItem(rdsHistoryKey), null);
    f.receive(null);
    assert.match(f.lists.tmc.children[0].textContent, /Freiburg-Süd/);
    assert.equal(f.view.snapshot().stations[0].records.tmc, undefined);
    f.receive(null, { stationName: '', pi: 'D302', rtPlus: null });
    assert.equal(f.lists.tmc.children[0].textContent, '—');
    const legacy = normalizeRdsHistory({ version: 1, stations: [{ name: 'OLD', records: { traffic: [{ text: 'Alt', time: 1 }] } }] });
    assert.deepEqual(legacy.stations[0].records, { music: [] });
});

const missingEccService = { ...baseService, ecc: null };
const reportedMessage = { ...baseMessage, event: 701, location: 39233, extent: 2,
    fields: [{ label: 14, value: 0 }, { label: 9, value: 664 }, { label: 6, value: 4 }, { label: 1, value: 2 }] };

test('Fehlende ECC verwendet passende TMC-Laender- und Tabellencodes ohne lokale Laenderwahl', () => {
    assert.equal(hasTmcLocations(missingEccService, table), true);
    assert.equal(hasTmcLocations({ ...missingEccService, country: 1 }, table), true);
    for (const service of [{ ...missingEccService, country: 15 }, { ...missingEccService, country: null },
        { ...missingEccService, table: 2 }, { ...missingEccService, ecc: 225 }, { ...missingEccService, ecc: 226 },
        { ...missingEccService, encrypted: true }]) assert.equal(hasTmcLocations(service, table), false);
    assert.equal(hasTmcLocations(baseService, table), true);
    for (const language of ['de', 'en', 'fr', 'it']) {
        assert.notEqual(tmcStatus(missingEccService, table, language), tmcStatus(baseService, table, language));
        if (language !== 'de') assert.doesNotMatch(tmcStatus(missingEccService, table, language), /Zuordnung ohne/);
    }
});

test('Gemeldeter Ortscode 39233 wird automatisch zu B521 und Buedingen-Duedelsheim', () => {
    const raw = formatTmc(reportedMessage, missingEccService, null);
    const mapped = formatTmc(reportedMessage, missingEccService, table);
    assert.match(mapped.text, /^B521 · Büdingen-Düdelsheim: Baustelle; Richtungsfahrbahn gesperrt/);
    assert.match(mapped.text, /eine Umleitung ist eingerichtet/);
    assert.match(mapped.info, /Erweiterte Länderkennung fehlt; Zuordnung vorläufig/);
    assert.doesNotMatch(mapped.info, /Bandwahl/);
    assert.match(mapped.info, /Land \?\/D/);
    assert.equal(mapped.id, raw.id);
    assert.equal(missingEccService.ecc, null);
    const extended = formatTmc({ ...baseMessage, extent: 1 }, missingEccService, table);
    assert.match(extended.text, /Freiburg-Süd – Moos/);
});

test('Alte gespeicherte TMC-Meldungen und Wiederholungscaches werden beim Laden entfernt', () => {
    const f = viewFixture(), entry = { ...formatTmc(reportedMessage, missingEccService, table), time: 10 };
    const legacy = { version: 1, stations: [{ name: 'TESTFM', pi: 'D301', frequencies: ['usb:97000000'],
        records: { current: [{ text: 'Alt', time: 1 }], weather: [], traffic: [entry], tmc: [entry], music: [{ title: 'Song', artist: 'Band', time: 5 }] },
        tmcSeen: [{ key: entry.updateKey, content: entry.content, time: 10 }] }] };
    f.storage.setItem(rdsHistoryKey, JSON.stringify(legacy));
    const restored = viewFixture(f.storage);
    assert.equal(restored.lists.tmc.children[0].textContent, '—');
    assert.equal(restored.lists.music.children[0].textContent, 'Song / Band');
    const cleaned = restored.view.snapshot();
    assert.deepEqual(Object.keys(cleaned.stations[0].records), ['music']);
    assert.equal(cleaned.stations[0].tmcSeen, undefined);
    assert.deepEqual(JSON.parse(f.storage.getItem(rdsHistoryKey)), cleaned);
    // Alte Duplikatdaten duerfen den ersten neuen Empfang nicht unterdruecken.
    restored.receive(reportedMessage, { tmc: { ...missingEccService, messages: [reportedMessage] } });
    assert.match(restored.lists.tmc.children[0].textContent, /^B521 · Büdingen-Düdelsheim:/);
    const target = viewFixture(); storeBackup(parseBackup(JSON.stringify({ rdsHistory: legacy }), createBackup({})), target.storage);
    assert.equal(viewFixture(target.storage).lists.tmc.children[0].textContent, '—');
});

test('Beschaedigte historische TMC-IDs und RT+-Texte werden unveraendert angezeigt', () => {
    const raw = { ...formatTmc(baseMessage, missingEccService, table), time: 1234 };
    for (const id of ['', 'invalid', raw.id + '/6', raw.id + '/15:0', raw.id + '/6:256', raw.id.replace('/11571/', '/999999/'),
        raw.id.replace('/101/', '/0/'), raw.id.replace('/101/', '/-1/')]) {
        const entry = { ...raw, id };
        assert.equal(formatTmcHistory(entry, table, 'de'), entry);
    }
    const rt = { source: 'RT+', text: 'Ortscode 39233', time: 1 };
    assert.equal(formatTmcHistory(rt, table, 'de'), rt);
});

test('Empfangsbeispiele ohne ECC zeigen bekannte Ortsnamen und lassen unbekannte Codes stehen', () => {
    const known = [
        [28995, 'L423 · Mainz-Mombach'], [30748, 'A861 · Rheinfelden'],
        [23496, 'B43 · Hanau Anschluss B8'], [36962, 'B3 · Abzweig Petterweil'],
        [30555, 'B10 · Zuffenhausen-Süd'], [11592, 'A5 · Ettlingen'], [37062, 'B448 · Hainburg']
    ];
    for (const [location, prefix] of known) {
        const f = viewFixture();
        f.receive(null, { tmc: { ...missingEccService, messages: [{ ...baseMessage, location }] } });
        assert.ok(f.lists.tmc.children[0].textContent.startsWith(prefix), String(location));
    }
    const unknown = formatTmc({ ...baseMessage, location: 64777 }, missingEccService, table);
    assert.match(unknown.text, /^Tabellenverweis 64777 \(Land 4, Tabelle 9; Ortscode fehlt\)/);
});

test('INTER-ROAD 64777 trennt den fremden Ortscode von Laengen- und Zeitfeldern', () => {
    const d = ready();
    // Erste 16 Bit: Ort 32034. Danach regulaeres Zusatzlabel 2 (18 km).
    // Diese Ortsbits duerfen keine vermeintlichen Zusatzfelder ergeben.
    const bits = (32034).toString(2).padStart(16, '0') + '0010' + '01110';
    send(d, 0x8001, 0xb865, 64777);
    const s = send(d, ...continuation(bits)[0]);
    const message = s.messages[0];
    assert.equal(message.location, 32034);
    assert.equal(message.interRoad, 64777);
    assert.deepEqual(message.fields, [{ label: 2, value: 14 }]);
    const formatted = formatTmc(message, s, table);
    assert.match(formatted.text, /^Ortscode 32034 \(Tabelle 9, Land \?\/4\): Stau/);
    assert.match(formatted.text, /18 km/);
    assert.doesNotMatch(formatted.text, /Beginn:|Ende:|Zusatzfeld/);
    const restored = formatTmcHistory({ ...formatted, time: 23 }, table);
    assert.equal(restored.text, formatted.text);
    assert.equal(restored.id, formatted.id);
    assert.equal(restored.time, 23);
    assert.equal(send(d, 0x8009, 101, 64777).messages.length, 0, 'Einzelgruppe enthaelt keinen Zielort');
    for (const code of [0, 0xfc00, 65535]) {
        send(d, 0x8001, 0x8065, 64777);
        assert.equal(send(d, ...continuation(code.toString(2).padStart(16, '0'))[0]).messages.length, 0);
    }
});

test('Alte INTER-ROAD-Verlaeufe zeigen keine falsch dekodierten Zusatzangaben', () => {
    const old = { source: 'TMC', id: '/13/1/3/101/64777/0/7//0/2:23/7:116/8:136',
        time: 42, text: 'Stau · 60 km · Beginn morgen', info: 'Alte ungesicherte Zusatzangaben' };
    const result = formatTmcHistory(old, table);
    assert.match(result.text, /Tabellenverweis 64777/);
    assert.match(result.text, /Erneuten Empfang abwarten/);
    assert.doesNotMatch(result.text, /60 km|Beginn|Ende/);
    assert.doesNotMatch(result.info, /ungesicherte/);
    assert.equal(result.time, 42);
    assert.equal(result.id, old.id);
});

test('Mehrere Ortstabellen waehlen ECC und INTER-ROAD-Ziel statt Senderland', () => {
    // Kuenstliche Ortsnamen pruefen nur die Auswahl, keine gelieferten Laenderdaten.
    const foreign = { country: 'CH', ecc: 225, countryCodes: [4], table: 9, version: 'test',
        attribution: 'Test fixture', locations: { 32034: ['Testort', 'Teststrasse', 0, 32035], 32035: ['Testende', '', 32034, 0] } };
    const data = { ...table, tables: [table, foreign] };
    assert.equal(hasTmcLocations({ ...baseService, country: 4, table: 9, ecc: 225 }, data), true);
    assert.equal(hasTmcLocations({ ...baseService, country: 4, table: 9, ecc: 224 }, data), false);
    const message = { ...baseMessage, location: 32034, interRoad: 64777, extent: 1 };
    assert.match(formatTmc(message, baseService, data).text, /^Teststrasse · Testort – Testende:/);
    assert.match(formatTmc(message, baseService, data).info, /Zielland 4 · Zieltabelle 9/);
    const ambiguous = { ...data, tables: [...data.tables, { ...foreign, ecc: 226, country: 'VA' }] };
    assert.match(formatTmc(message, baseService, ambiguous).text, /^Ortscode 32034/);
    assert.equal(hasTmcLocations({ ...baseService, country: 4, table: 9, ecc: 225 }, ambiguous), true);
});

test('Schweizer Originaltabelle loest die empfangenen INTER-ROAD-Orte und Nachbarabschnitte auf', () => {
    const swiss = JSON.parse(readFileSync(new URL('../public/tmc-ch.json', import.meta.url)));
    const data = { ...table, tables: [table, swiss] }, f = viewFixture(undefined, data);
    for (const [location, extent, expected, region] of [
        [10425, 5, 'A2 · Liestal – Sissach: Stau', '9:32'],
        [10083, 1, 'A3 · Verzweigung Wiese – Basel-Kleinhüningen: Stau', '9:34']
    ]) {
        const decoder = ready();
        send(decoder, 0x8001, 0x8000 | 0x4000 | (extent << 11) | 101, 64777);
        const received = send(decoder, ...continuation(location.toString(2).padStart(16, '0'))[0]);
        const formatted = formatTmc(received.messages[0], received, data);
        assert.equal(formatted.text, expected);
        assert.deepEqual(formatted.geography, { country: 'CH', regions: [region] });
        f.receive(received.messages[0]);
    }
    f.view.setTrafficFilter({ country: 'DE', region: '1:262' });
    assert.equal(f.lists.tmc.children.length, 2, 'Schweizer Meldungen bleiben beim deutschen Regionalfilter sichtbar');
    assert.match(f.lists.tmc.children[0].textContent, /^Schweiz · A2 · Liestal/);
    assert.match(f.lists.tmc.children[1].textContent, /^Schweiz · A3 · Verzweigung Wiese/);
    assert.equal(f.lists.tmc.children[1].className, 'latest-message');
    const positive = formatTmc({ ...baseMessage, location: 10425, extent: 5, interRoad: 64777 }, baseService, data);
    assert.equal(positive.text, 'A2 · Liestal – Verzweigung Hagnau: Stau');
    const boundary = formatTmc({ ...baseMessage, location: 10083, extent: 1, interRoad: 64777 }, baseService, data);
    assert.match(boundary.text, /^A3 · Verzweigung Wiese: Stau/);
    assert.match(boundary.text, /nicht vollständig aufgelöst/, 'Am Tabellenende keine fehlenden Nachbarn erfinden');
});

test('Grosse TMC-Sendezyklen bleiben vollstaendig und erzeugen keine Wiederholungen oder Speicherzugriffe', () => {
    const f = viewFixture();
    const messages = Array.from({ length: 1100 }, (_, i) => ({ ...baseMessage, location: 11571 + i }));
    f.receive(null, { rtPlus: null });
    const stored = f.storage.getItem(rdsHistoryKey);
    for (const m of messages) f.receive(m, { rtPlus: null });
    const before = f.lists.tmc.children.map(x => ({ ...x }));
    assert.equal(before.length, 1100);
    for (const m of messages) f.receive(m, { rtPlus: null });
    assert.deepEqual(f.lists.tmc.children, before); assert.equal(f.storage.getItem(rdsHistoryKey), stored);
    const changed = { ...messages[0], fields: [{ label: 2, value: 2 }] };
    f.receive(changed, { rtPlus: null }); assert.match(f.lists.tmc.children.find(row => row.className === 'latest-message').textContent, /2 km/);
    const updated = f.lists.tmc.children;
    f.receive(messages[0], { rtPlus: null });
    assert.equal(f.lists.tmc.children, updated, 'Alte Fassung wird sofort ohne neue Zeit, Markierung oder Listenaufbau verworfen');
    assert.match(f.lists.tmc.children.find(row => row.className === 'latest-message').textContent, /2 km/);
    assert.equal(f.lists.tmc.children.length, 1100);
    f.receive(null, { stationName: 'OTHER', pi: 'D302', rtPlus: null });
    assert.equal(f.lists.tmc.children[0].textContent, '—');
    f.receive(messages[0], { stationName: 'OTHER', pi: 'D302', rtPlus: null });
    assert.match(f.lists.tmc.children[0].textContent, /^A5 · Freiburg-Süd:/);
});

test('Spaete ECC und schon empfangene A-B-A-Fassungen sind keine neuen Meldungen', () => {
    const f = viewFixture();
    f.receive(baseMessage, { rtPlus: null, tmc: { ...baseService, ecc: null, messages: [baseMessage] } });
    const before = f.lists.tmc.children.map(x => ({ ...x }));
    f.receive(baseMessage, { rtPlus: null });
    assert.deepEqual(f.lists.tmc.children, before);
    f.receive({ ...baseMessage, extent: 1 }, { rtPlus: null });
    assert.match(f.lists.tmc.children[0].textContent, /Freiburg-Süd – Moos/);
    const updated = f.lists.tmc.children.map(row => ({ ...row }));
    f.receive(baseMessage, { rtPlus: null });
    assert.deepEqual(f.lists.tmc.children, updated);
});

test('Letzter neuer TMC-Inhalt bleibt auch bei gleicher oder rueckwaerts laufender Uhr gruen', () => {
    const f = viewFixture();
    const receive = (message, time) => { f.setTime(time); f.receive(message, { rtPlus: null, textComplete: false }); };
    const second = { ...baseMessage, location: 11572 };
    receive(baseMessage, 5000);
    receive(second, 5000);
    assert.equal(f.lists.tmc.children.filter(row => row.className === 'latest-message').length, 1);
    assert.equal(f.lists.tmc.children.find(row => row.className === 'latest-message').textContent, formatTmc(second, baseService, table).text);
    const third = { ...baseMessage, location: 11573 };
    receive(third, 1000);
    const before = f.lists.tmc.children.map(row => ({ ...row }));
    assert.equal(before.find(row => row.className === 'latest-message').textContent, formatTmc(third, baseService, table).text);
    receive(baseMessage, 9000); receive(second, 10000);
    assert.deepEqual(f.lists.tmc.children, before, 'Wiederholungen veraendern weder Farbe noch Empfangszeit');
    receive({ ...third, event: 128 }, 11000);
    assert.equal(f.lists.tmc.children.length, 2);
    assert.equal(f.lists.tmc.children.find(row => row.className === 'latest-message').textContent, formatTmc(second, baseService, table).text);
});

test('TMC-Wiederholungsspeicher behaelt mehrere Fassungen je Vorfall auch beim Rundlauf', () => {
    const first = { updateKey: 'key', content: 'first' }, changed = { ...first, content: 'changed' };
    const seen = new TmcUpdates();
    assert.equal(seen.accept(first, 1), true);
    assert.equal(seen.accept(changed, 2), true);
    assert.equal(seen.accept(first, 3), false);
    const restored = new TmcUpdates(JSON.parse(JSON.stringify(seen.snapshot())));
    restored.restore(seen.snapshot());
    assert.equal(restored.snapshot().length, 2);
    assert.equal(restored.accept(first, 4), false);
    assert.equal(restored.accept(changed, 5), false);
});

test('TMC-Wiederholungsspeicher ist zeitlich und mengenmaessig begrenzt', () => {
    const seen = new TmcUpdates();
    const entry = { updateKey: 'key', content: 'value' };
    assert.equal(seen.accept(entry, 0), true);
    assert.equal(seen.accept(entry, 1000), false);
    assert.equal(seen.accept(entry, 86400000), true);
    for (let i = 0; i < 1100; i++) seen.accept({ updateKey: `key${i}`, content: 'value' }, 86400000);
    assert.equal(seen.snapshot().length, 1024);
    assert.equal(seen.accept(entry, 86400001), true);
});

test('Alle stillen ECL-Aufhebungen werden erkannt; Alarmhinweise und Entwarnungen bleiben getrennt', () => {
    for (const [code, event] of Object.entries(table.events)) {
        if (Number(code) === 2047) continue;
        assert.equal(formatTmc({ ...baseMessage, event: Number(code) }, baseService, table).cancelled,
            event.en === 'message cancelled', `Ereignis ${code}`);
    }
});

test('Aufhebung entfernt alle Versionen nur des betroffenen TMC-Vorfalls und bleibt nach Neustart entfernt', () => {
    const f = viewFixture();
    f.receive(); f.receive({ ...baseMessage, extent: 1 });
    const others = [
        [{ ...baseMessage, negative: true }, baseService],
        [{ ...baseMessage, event: 201 }, baseService],
        [{ ...baseMessage, location: 11572 }, baseService],
        [baseMessage, { ...baseService, service: 4 }],
        [baseMessage, { ...baseService, table: 2 }],
        [baseMessage, { ...baseService, ecc: 225, country: 6, table: 17 }],
        [{ ...baseMessage, interRoad: 64777 }, baseService]
    ];
    for (const [message, service] of others) f.receive(message, { tmc: { ...service, messages: [message] } });
    const expected = f.lists.tmc.children.filter(row => !row.textContent.startsWith('A5 · Freiburg-Süd – Moos:')).map(row => ({ ...row }));
    f.receive({ ...baseMessage, event: 128, extent: 3 });
    assert.deepEqual(f.lists.tmc.children, expected);
    f.receive(baseMessage); f.receive({ ...baseMessage, extent: 1 });
    assert.deepEqual(f.lists.tmc.children, expected, 'Wiederholungen aller entfernten Fassungen bleiben verworfen');
    assert.equal(f.lists.traffic.children[0].textContent, 'RT+ Verkehr');
    const next = viewFixture(f.storage);
    assert.equal(next.lists.tmc.children[0].textContent, '—');
    next.receive({ ...baseMessage, event: 128, extent: 3 });
    assert.equal(next.lists.tmc.children[0].textContent, '—');
    // Ein spaeter neu ausgestrahlter Vorfall darf wieder erscheinen.
    next.receive(baseMessage);
    assert.match(next.lists.tmc.children[0].textContent, /Freiburg-Süd: Stau/);
});

test('Auch wiederholte TMC-Aufhebungen entfernen sofort neue Fassungen und markieren keine Loeschmeldung', () => {
    const f = viewFixture();
    const other = { ...baseMessage, location: 11572 };
    const cancel = { ...baseMessage, event: 128 };
    f.receive(other); f.receive(baseMessage);
    const otherText = formatTmc(other, baseService, table).text;
    f.receive(cancel);
    assert.deepEqual(f.lists.tmc.children.map(row => row.textContent), [otherText]);
    assert.equal(f.lists.tmc.children[0].className, 'latest-message');
    const remaining = f.lists.tmc.children;
    f.receive(baseMessage); f.receive(cancel);
    assert.equal(f.lists.tmc.children, remaining, 'Alte Meldung und wiederholte Aufhebung bauen die Liste nicht neu auf');
    const changed = { ...baseMessage, extent: 2 };
    f.receive(changed);
    assert.equal(f.lists.tmc.children.length, 2, 'Ein bislang unbekannter Inhalt wird angenommen');
    f.receive(cancel);
    assert.deepEqual(f.lists.tmc.children.map(row => row.textContent), [otherText]);
    f.receive(changed); f.receive(baseMessage);
    assert.deepEqual(f.lists.tmc.children.map(row => row.textContent), [otherText]);
    f.receive({ ...other, event: 128 });
    assert.deepEqual(f.lists.tmc.children.map(row => row.textContent), ['—']);
    assert.equal(f.lists.tmc.children[0].className, '');
    f.view.beginFrequency(101000000); f.receive(baseMessage);
    assert.equal(f.lists.tmc.children[0].className, 'latest-message', 'Neuer Empfang beginnt mit leerem Wiederholungsspeicher');
});

test('Aufhebung vor bestaetigtem Sendernamen bereinigt Vorschau und gespeicherten Verlauf', () => {
    const first = viewFixture(); first.receive();
    const next = viewFixture(first.storage);
    next.receive({ ...baseMessage, event: 128 }, { stationName: '', rtPlus: null });
    assert.equal(next.lists.tmc.children[0].textContent, '—');
    next.receive(null, { rtPlus: null });
    assert.equal(next.view.snapshot().stations[0].records.tmc, undefined);
    assert.equal(viewFixture(first.storage).lists.tmc.children[0].textContent, '—');
    const pending = viewFixture();
    pending.receive(baseMessage, { stationName: '', rtPlus: null });
    pending.receive({ ...baseMessage, event: 128 }, { stationName: '', rtPlus: null });
    pending.receive(null, { rtPlus: null });
    assert.equal(pending.lists.tmc.children[0].textContent, '—');
    assert.equal(pending.view.snapshot().stations[0].records.tmc, undefined);
});

test('Auch ein neuer bestaetigter Sendername bei gleichem PI leert TMC und RT+', () => {
    const f = viewFixture(); f.receive();
    f.receive(null, { stationName: 'OTHER', rtPlus: null, textComplete: false });
    for (const field of ['tmc', 'current', 'weather', 'traffic']) assert.equal(f.lists[field].children[0].textContent, '—');
    f.receive(baseMessage, { stationName: 'OTHER', rtPlus: null });
    assert.match(f.lists.tmc.children[0].textContent, /Freiburg-Süd/);
});

test('Leere RT+-Bereiche sind verborgen; TMC und Regionalfilter veraendern sie nicht', () => {
    const f = viewFixture();
    const hidden = () => Object.values(f.sections).map(section => section.hidden);
    assert.deepEqual(hidden(), [true, true, true]);
    f.receive(baseMessage, { rtPlus: null });
    assert.deepEqual(hidden(), [true, true, true]);
    f.receive(null, { rtPlus: { running: true, itemId: 1, artist: 'Interpret' } });
    assert.deepEqual(hidden(), [false, true, true]);
    f.sections.music.open = true;
    f.receive(null, { rtPlus: { weather: 'Sonne', traffic: 'RT+ Verkehr' } });
    f.view.setTrafficFilter({ country: 'DE', region: '1:262' });
    assert.deepEqual(hidden(), [false, false, false]);
    assert.equal(f.lists.tmc.children[0].textContent, '—');
    assert.equal(f.lists.traffic.children[0].textContent, 'RT+ Verkehr');
    f.view.beginFrequency(101000000);
    assert.deepEqual(hidden(), [true, true, true]);
    f.view.beginFrequency(97000000);
    assert.deepEqual(hidden(), [false, true, true]);
    assert.equal(f.sections.music.open, true);
    f.receive(null, { pi: 'D302', stationName: '', rtPlus: null });
    assert.deepEqual(hidden(), [true, true, true]);
});


test('Kopfzeile bekommt neue RDS/DLS- und Verkehrsmeldungen, keine Wiederholungen oder gespeicherte Historie', () => {
    const news = [];
    const f = viewFixture(null, table, { onNews: (source, text) => news.push([source, text]) });
    assert.deepEqual(news, []);
    f.receive(); assert.deepEqual(news.map(row => row[0]), ['RDS', 'TMC']);
    assert.equal(news[0][1], 'Radiotext'); assert.ok(news[1][1].includes('A'));
    f.receive(); assert.equal(news.length, 2);
    f.view.beginFrequency(97000000); assert.equal(news.length, 2, 'Gespeicherte Eintraege laufen nicht erneut durch');
    f.view.beginDab(200000000, 123);
    f.view.update({ stationName: 'DAB', pi: '123', textComplete: true, text: 'Neue DLS-Nachricht' });
    assert.deepEqual(news.at(-1), ['DLS', 'Neue DLS-Nachricht']);
    const rows = [{ text: 'A5: Stau', time: 100, source: 'TPEG' }];
    f.view.setTpegTraffic(rows, null); assert.deepEqual(news.at(-1), ['TPEG', 'A5: Stau']);
    const length = news.length;
    f.view.setTpegTraffic([...rows], null); f.view.setTpegTraffic([], null);
    assert.equal(news.length, length, 'Wiederholung und Ablauf erzeugen keine neue Nachricht');
    f.view.setUpdatingEnabled(false);
    f.view.update({ pi: '123', textComplete: true, text: 'Nach Import ignorieren' });
    f.view.setTpegTraffic([{ text: 'A8: Stau', time: 101 }], null); assert.equal(news.length, length);
});
