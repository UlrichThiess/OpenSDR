import test from 'node:test';
import assert from 'node:assert/strict';
import { DlsDecoder, DlsHistory } from '../src/dls.js';
import { initRdsView } from '../src/rds-view.js';
import { normalizeRdsHistory } from '../src/rds-history.js';
import { element } from './helpers/element.js';

function crc(bytes, length = bytes.length) {
    let value = 0xffff;
    for (const byte of bytes.slice(0, length)) {
        value ^= byte << 8;
        for (let n = 0; n < 8; n++) value = ((value << 1) ^ ((value & 0x8000) ? 0x1021 : 0)) & 0xffff;
    }
    return value ^ 0xffff;
}
function group(a, b, body = []) {
    const bytes = [a, b, ...body], checksum = crc(bytes);
    return Uint8Array.from([...bytes, checksum >> 8, checksum & 255]);
}
const decoder = () => new DlsDecoder(crc, (bytes, charset) => new TextDecoder(charset === 6 ? 'utf-16be' : 'utf-8').decode(bytes));
const label = (text, toggle = 0) => group((toggle << 7) | 0x60 | (text.length - 1), 0xf0, new TextEncoder().encode(text));

test('DLS prueft CRC und setzt DL+-Tags erst auf das vollstaendige zugehoerige Label', () => {
    const d = decoder(), bytes = label('Title / Artist');
    d.receive(true, bytes.slice(0, 3)); assert.equal(d.snapshot().textComplete, false);
    d.receive(false, bytes.slice(3)); assert.equal(d.snapshot().text, 'Title / Artist');
    const tags = [5, 1, 0, 4, 4, 8, 5]; // IR=1, zwei Tags: Titel und Interpret.
    d.receive(true, group(0x72, 0x86, tags)); assert.equal(d.snapshot().rtPlusDetected, false); // Falsches Link-Bit.
    const damaged = group(0x72, 6, tags); damaged[damaged.length - 1] ^= 1;
    assert.equal(d.crcErrors, 0);
    d.receive(true, damaged); assert.equal(d.snapshot().rtPlusDetected, false);
    assert.equal(d.crcErrors, 1);
    d.receive(true, group(0x72, 6, tags));
    assert.equal(d.snapshot().rtPlus.title, 'Title'); assert.equal(d.snapshot().rtPlus.artist, 'Artist');
    assert.deepEqual(d.snapshot().rtPlus.musicTexts, ['Title / Artist']);
    const revision = d.revision;
    d.receive(true, group(0x72, 6, tags)); assert.equal(d.revision, revision);
    d.receive(true, label('Other text', 1)); assert.equal(d.snapshot().rtPlus, null);
    d.receive(true, group(0x72, 6, tags)); assert.equal(d.snapshot().rtPlus, null);
    d.receive(true, group(0x72, 0x83, [4, 0, 0, 0])); // Dummy klassifiziert allgemeinen Text.
    assert.ok(d.snapshot().rtPlus.classifiedTexts.includes('Other text'));
    d.receive(true, group(0x11, 0)); assert.equal(d.snapshot().text, '');
});

test('DLS und DL+-Kommandos werden segmentiert zusammengesetzt; Tagpositionen behalten Leerzeichen', () => {
    const d = decoder();
    const part1 = new TextEncoder().encode('  Long title is '), part2 = new TextEncoder().encode('here / Artist');
    d.receive(true, group(0x40 | (part1.length - 1), 0xf0, part1));
    assert.equal(d.snapshot().textComplete, false);
    d.receive(true, group(0x20 | (part2.length - 1), 0x10, part2));
    assert.equal(d.snapshot().text, 'Long title is here / Artist');
    d.receive(true, group(0x52, 3, [5, 1, 2, 17]));
    assert.equal(d.snapshot().rtPlus, null);
    d.receive(true, group(0x32, 0x12, [4, 23, 5]));
    assert.equal(d.snapshot().rtPlus.title, 'Long title is here');
    assert.equal(d.snapshot().rtPlus.artist, 'Artist');
});

function historyFixture() {
    const memory = new Map(), storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
    const lists = Object.fromEntries(['current', 'music', 'weather', 'traffic', 'tmc'].map(field => [field, {
        children: [], ownerDocument: { createElement: element }, replaceChildren(...children) { this.children = children; }
    }]));
    const counts = { rds: {}, tmc: {} }, station = { dataset: {} }, received = [], copied = [];
    let time = 1000, timer;
    const view = initRdsView(lists, { storage, now: () => time, stationElement: station, countElements: counts,
        onRadioText: text => received.push(text), onMusicCopy: text => copied.push(text),
        schedule: fn => { timer = fn; return fn; }, cancel: fn => { if (fn === timer) timer = null; } });
    const history = new DlsHistory(view);
    return { view, history, lists, counts, station, received, copied, rows: field => lists[field].children.map(node => node.textContent),
        flush() { time += 3000; timer?.(); } };
}

test('DLS nutzt Verlauf, Zaehler, Kopieren und Klassifikation ohne Textblitzen und ohne Sendervermischung', () => {
    const f = historyFixture();
    f.history.select(218640000, 1);
    f.history.receive({ stations: [{ sid: 1, label: 'SENDER NAME LANG' }, { sid: 2, label: 'SENDER B' }] });
    const d = decoder(); d.receive(true, label('Title / Artist'));
    f.history.receive({ dls: { sid: 1, ...d.snapshot() } });
    assert.deepEqual(f.rows('current'), ['—']);
    d.receive(true, group(0x72, 6, [5, 1, 0, 4, 4, 8, 5]));
    f.history.receive({ dls: { sid: 1, ...d.snapshot() } }); f.flush();
    assert.deepEqual(f.rows('current'), ['—']); assert.deepEqual(f.rows('music'), ['Title / Artist']);
    assert.equal(f.counts.rds.hidden, true); assert.equal(f.station.textContent, 'SENDER NAME LANG');
    f.lists.music.children[0].children[0].onclick({}); assert.deepEqual(f.copied, ['Title / Artist']);
    assert.ok(f.lists.music.children[0].dataset.help);
    assert.doesNotMatch(f.lists.music.children[0].dataset.help, /Quelle:|Typ:|DL\+/);
    f.history.receive({ dls: { sid: 1, text: 'Werbung beginnt', textComplete: true, rtPlusDetected: true,
        rtPlus: { classifiedTexts: ['Werbung beginnt'] } } });
    assert.deepEqual(f.rows('current'), ['Werbung beginnt']); assert.equal(f.counts.rds.textContent, '1');
    assert.ok(f.lists.current.children[0].dataset.help);
    assert.doesNotMatch(f.lists.current.children[0].dataset.help, /Quelle:|Typ:|DLS/);
    f.history.receive({ dls: { sid: 1, text: 'Werbung beginnt', textComplete: true, rtPlusDetected: true,
        rtPlus: { classifiedTexts: ['Werbung beginnt'] } } });
    assert.equal(f.received.filter(text => text === 'Werbung beginnt').length, 1);
    f.history.select(218640000, 2);
    assert.deepEqual(f.rows('current'), ['—']); assert.deepEqual(f.rows('music'), ['—']);
    f.history.receive({ dls: { sid: 1, text: 'Falscher Sender', textComplete: true } }); f.flush();
    assert.deepEqual(f.rows('current'), ['—']);
    f.history.select(218640000, 1); assert.deepEqual(f.rows('music'), ['Title / Artist']);
    const saved = normalizeRdsHistory(JSON.parse(JSON.stringify(f.view.snapshot())));
    assert.equal(saved.stations[0].name, 'SENDER NAME LANG'); assert.equal(saved.stations[0].id, 'usb:dab:218640000:1');
    f.view.beginFrequency(99500000);
    f.view.update({ stationName: 'RADIO A', pi: '1234' }); assert.deepEqual(f.rows('music'), ['—']);
});

test('DLS behaelt 128 Zeichen und zehn eindeutige Meldungen; Import-Sperre blockiert spaete Daten', () => {
    const f = historyFixture(); f.history.select(218640000, 1);
    f.history.receive({ stations: [{ sid: 1, label: 'TEST' }] });
    for (let n = 0; n < 12; n++) { f.history.receive({ dls: { sid: 1, text: String(n).padEnd(128, '.'), textComplete: true } }); f.flush(); }
    assert.equal(f.rows('current').length, 10); assert.equal(f.rows('current')[0].length, 128);
    assert.equal(f.counts.rds.textContent, '10');
    f.view.setUpdatingEnabled(false);
    f.history.receive({ dls: { sid: 1, text: 'Import darf nicht ueberschrieben werden', textComplete: true } }); f.flush();
    assert.equal(f.rows('current')[0].length, 128);
});
