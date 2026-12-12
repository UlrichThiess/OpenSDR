import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TpegDecoder, tpegCrc } from '../src/tpeg.js';
import { DabPacketChannel, DabPacketGroups, DabTpegSignalling, correctPacketRs } from '../src/dab-packets.js';
import { TpegTraffic, formatTpeg, tpegStatus } from '../src/tpeg-traffic.js';
import { initRdsView } from '../src/rds-view.js';
import { DlsHistory } from '../src/dls.js';
import { element } from './helpers/element.js';
import { composeDabSource } from '../scripts/dab-source.mjs';
import { capturedSni, componentFrame, tecMessage, transport, tecTransport, packets, fecBlock, rsEncode, fib, fig, tpegFibs, checksum } from './helpers/tpeg-fixtures.js';

test('TPEG2 dekodiert SNI und TEC mit CRC, MMC, Ursache und TMC-Ortsreferenz', () => {
    assert.equal(tpegCrc(Buffer.from('123456789')), 0xd64e);
    const d = new TpegDecoder(), messages = d.receive(tecTransport());
    assert.equal(d.errors, 0); assert.equal(messages.length, 1);
    const message = messages[0];
    assert.equal(message.id, 42); assert.equal(message.version, 1); assert.equal(message.expires, 2147483647000);
    assert.equal(message.provider, 'TTS TPEG'); assert.equal(message.event.effect, 6); assert.equal(message.event.length, 100);
    assert.deepEqual(message.event.causes, [{ code: 3, warning: 1 }]);
    assert.deepEqual(message.location, { type: 'tmc', code: 100, country: 1, table: 1, positive: false, both: false, extent: 0 });
    assert.equal(d.receive(transport([componentFrame(1, [0, 1, ...tecMessage({ cancel: true, version: 2 })])]))[0].cancelled, true);
    // SCID ist keine AID; ohne SNI keine geratenen Verkehrsmeldungen.
    assert.equal(new TpegDecoder().receive(transport([componentFrame(5, [0, 1, ...tecMessage()])])).length, 0);
    assert.equal(new TpegDecoder().receive(transport([componentFrame(1, [0, 1, ...tecMessage()]), capturedSni])).length, 1);
    // Abweichende Content-ID und Originator-SID sind keine anderen Codecs.
    const origin = componentFrame(0, [1, 1, 0, 10, 0, 125, 9, 1, 0xe1, 0x40, 2, 17, 0, 5]);
    const relayed = new TpegDecoder().receive(transport([origin, componentFrame(9, [0, 1, ...tecMessage()])]))[0];
    assert.equal(relayed.service, 'e14002'); assert.equal(relayed.coid, 17);
});

test('Transport- und Nutzdatenfehler, Verschluesselung und fremde Anwendungen bleiben isoliert', () => {
    const frame = tecTransport();
    for (let p = 0; p < frame.length; p++) {
        const broken = frame.slice(); broken[p] ^= 128;
        const d = new TpegDecoder(); assert.equal(d.receive(broken).length, 0, `Byte ${p}`);
    }
    for (let n = 0; n < frame.length; n++) assert.doesNotThrow(() => new TpegDecoder().receive(frame.slice(0, n)));
    const d = new TpegDecoder(); assert.equal(d.receive(transport([capturedSni], 1)).length, 0); assert.equal(d.encrypted, true);
    const unknown = new TpegDecoder(); unknown.receive(transport([capturedSni, componentFrame(2, [0, 1, ...tecMessage()])]));
    assert.ok(unknown.unsupported.has('AID/7'));
    const malformed = new TpegDecoder();
    assert.equal(malformed.receive(transport([capturedSni, componentFrame(1, [0, 1, 0, 0xff, 0xff, 0xff, 0xff, 0xff])])).length, 0);
    assert.equal(malformed.receive(frame).length, 1); // Fehler beendet nicht den Empfang.
    assert.match(tpegStatus({ detected: true, encrypted: true }), /Verschlüsselte/);
});

test('Paket- und Datengruppen-CRC, Sequenzluecken, Wiederholungen und Grenzen', () => {
    const received = [], group = new DabPacketGroups(1, data => received.push(new TpegDecoder().receive(data)));
    const all = packets(tecTransport());
    for (const p of all) { group.packet(p); group.packet(p); }
    assert.equal(received.length, 1); assert.equal(received[0][0].id, 42);
    received.length = 0; group.reset();
    for (const [i, p] of all.entries()) if (i !== 2) group.packet(p);
    assert.equal(received.length, 0);
    group.reset(); const broken = all.map(p => p.slice()); broken[2][4] ^= 1;
    for (const p of broken) group.packet(p);
    assert.equal(received.length, 0);
    // Korrekte Paket-CRC, aber falsche Datengruppen-CRC.
    const last = broken.at(-1); last[3 + last[2] - 1] ^= 1;
    for (const p of broken) { const crc = checksum(p.subarray(0, -2)); p[p.length - 2] = crc >> 8; p[p.length - 1] = crc & 255; group.packet(p); }
    assert.equal(received.length, 0);
    for (const p of all) group.packet(p);
    assert.equal(received.length, 1);
});

test('RS(204,188) korrigiert acht Bytefehler, FEC setzt gruppenweise ueber CIF-Grenzen zusammen', () => {
    const data = Uint8Array.from({ length: 188 }, (_, i) => i), original = rsEncode(data);
    assert.equal(correctPacketRs(original.slice()), 0);
    for (let errors = 1; errors <= 8; errors++) {
        const word = original.slice();
        for (let i = 0; i < errors; i++) word[i * 25] ^= i + 99;
        assert.equal(correctPacketRs(word), errors); assert.deepEqual(word, original);
    }
    const word = original.slice(); for (let i = 0; i < 9; i++) word[i * 22] ^= i + 33;
    assert.equal(correctPacketRs(word), -1);
    const frames = [], groups = new DabPacketGroups(1, data => frames.push(new TpegDecoder().receive(data)));
    const channel = new DabPacketChannel(true, packet => groups.packet(packet), () => groups.reset());
    const block = fecBlock(packets(tecTransport()));
    // Acht Fehler je RS-Zeile, einschliesslich Paketheader: ohne FEC unlesbar.
    for (let i = 0; i < 96; i++) block[i] ^= 0x55;
    for (let p = 0; p < block.length; p += 37) channel.receive(block.subarray(p, p + 37));
    assert.equal(channel.corrected, 96); assert.equal(frames[0][0].id, 42);
    assert.ok(channel.buffer.length < 2472);
    const bad = fecBlock(packets(tecTransport())); for (let i = 0; i < 108; i++) bad[i] ^= 0x55;
    channel.receive(bad); assert.equal(channel.failed, 1); assert.equal(frames.length, 1);
    channel.receive(fecBlock(packets(tecTransport()))); assert.equal(frames.length, 2);
});

test('FIC identifiziert TPEG-Komponenten samt FEC und ignoriert fremde/kuenftige Konfiguration', () => {
    const signal = new DabTpegSignalling();
    for (const data of [...tpegFibs].reverse()) signal.receive(data);
    assert.deepEqual(signal.channels(), [{ type: 5, groups: true, sub: 3, address: 1, sid: 0xe0100001, scids: 0, ca: false, fec: 1, ecc: 224, country: 1 }]);
    signal.receive(fib(fig(0xce, [12]))); assert.equal(signal.channels()[0].fec, 1);
    signal.receive(fib(fig(0x22, [0xe0, 0x10, 0, 1, 1, 0xc0, 7]))); assert.equal(signal.channels()[0].ca, true);
    signal.receive(fib(fig(0x2d, [0xe0, 0x10, 0, 1, 1, 0, 0xe0]))); assert.equal(signal.channels().length, 0);
});

const tables = { tables: [{ country: 'DE', ecc: 224, countryCodes: [1], table: 1, locations: { 100: ['Teststadt', 'A 5', 0, 0, [10]], 200: ['Nord', 'B 31', 0, 0, [20]] } },
    { country: 'CH', ecc: 225, countryCodes: [4], table: 9, locations: { 100: ['Basel', 'A 2', 0, 0, [11]] } }] };

test('TPEG zeigt Meldungen mit Browser-Timern und entfernt sie bei Aufhebung oder Ablauf', () => {
    let clock = 1000, nextTimer = 0;
    const timers = new Map(), cancelled = [];
    // Browser-Timer akzeptieren kein beliebiges Objekt als this. Pfeilfunktionen
    // im Test wuerden den Aufruffehler aus dem Live-Empfang verdecken.
    function schedule(callback, delay) {
        if (this !== undefined) throw new TypeError('Illegal invocation');
        assert.ok(delay > 0);
        timers.set(++nextTimer, callback); return nextTimer;
    }
    function cancel(id) {
        if (this !== undefined) throw new TypeError('Illegal invocation');
        cancelled.push(id); timers.delete(id);
    }
    const lists = Object.fromEntries(['current', 'music', 'weather', 'traffic', 'tmc'].map(key => [key, { ...element(), ownerDocument: { createElement: element } }]));
    const count = {};
    const view = initRdsView(lists, { now: () => clock, tmcData: tables, countElements: { tmc: count }, storage: { getItem() { return null; }, setItem() {} } });
    const dls = new DlsHistory(view); dls.select(201072000, 0xd301);
    const traffic = new TpegTraffic((rows, service) => view.setTpegTraffic(rows, service), { now: () => clock, data: tables, schedule, cancel });
    const feed = options => traffic.receive({ ensemble: 4331, service: { ecc: 224, country: 13 }, messages: new TpegDecoder().receive(tecTransport(options)) });
    assert.doesNotThrow(() => feed({ expires: 3 }));
    assert.equal(count.textContent, '1'); assert.match(lists.tmc.children[0].textContent, /Teststadt/);
    assert.equal(timers.size, 1);
    dls.receive({ stations: [{ sid: 0xd301, label: 'SWR' }] });
    feed({ expires: 3 }); assert.equal(count.textContent, '1'); assert.equal(timers.size, 1);
    feed({ version: 2, expires: 4 }); assert.ok(cancelled.length > 0); assert.equal(timers.size, 1);
    clock = 4000;
    const callback = [...timers.values()][0]; timers.clear(); callback();
    assert.equal(count.hidden, true); assert.equal(lists.tmc.children[0].textContent, '—');
    feed({ version: 3, expires: 5 }); assert.equal(count.textContent, '1');
    feed({ version: 4, cancel: true }); assert.equal(count.hidden, true); assert.equal(timers.size, 0);
    feed({ version: 5, expires: 5 }); assert.equal(timers.size, 1);
    assert.doesNotThrow(() => traffic.reset()); assert.equal(timers.size, 0); assert.equal(count.hidden, true);
});

test('TPEG erneuert die Ablaufzeit gleicher Versionen ohne neue Zeile oder Hervorhebung', () => {
    let clock = 1000, nextTimer = 0, emissions = 0;
    const timers = new Map();
    const lists = Object.fromEntries(['current', 'music', 'weather', 'traffic', 'tmc'].map(key => [key, { ...element(), ownerDocument: { createElement: element } }]));
    const count = {};
    const view = initRdsView(lists, { now: () => clock, tmcData: tables, countElements: { tmc: count }, storage: { getItem() { return null; }, setItem() {} } });
    view.beginDab(218640000, 1);
    const history = new TpegTraffic((rows, service) => { emissions++; view.setTpegTraffic(rows, service); }, {
        now: () => clock, data: tables,
        schedule: (callback, delay) => { timers.set(++nextTimer, { callback, at: clock + delay }); return nextTimer; },
        cancel: id => timers.delete(id)
    });
    const feed = options => history.receive({ ensemble: 1, service: { ecc: 224, country: 1 }, messages: new TpegDecoder().receive(tecTransport(options)) });
    const advanceTo = time => {
        clock = time;
        for (const [id, timer] of [...timers]) if (timer.at <= clock) { timers.delete(id); timer.callback(); }
    };
    feed({ expires: 3 });
    const first = lists.tmc.children[0], title = first.dataset.help;
    clock = 1500; feed({ id: 43, location: 200, expires: 20 });
    assert.equal(lists.tmc.children[1].className, 'latest-message');
    const initialEmissions = emissions;
    clock = 2000; feed({ expires: 6 });
    assert.equal([...timers.values()][0].at, 6000, 'Verlaengerung gleicher Version verschiebt den Ablauf');
    assert.equal(emissions, initialEmissions, 'Reine Verlaengerung zeichnet die Liste nicht neu');
    advanceTo(3000);
    assert.equal(count.textContent, '2'); assert.equal(lists.tmc.children[0], first); assert.equal(first.dataset.help, title);
    assert.equal(lists.tmc.children[1].className, 'latest-message');
    feed({ expires: 6 }); feed({ expires: 3 }); feed({ version: 0, expires: 30 });
    assert.equal([...timers.values()][0].at, 6000, 'Wiederholung und alte Version aendern die Frist nicht');
    assert.equal(emissions, initialEmissions);
    advanceTo(6000); assert.equal(count.textContent, '1');
    // Nach einer Empfangsluecke darf eine erneuerte, nur abgelaufene Meldung zurueckkehren.
    clock = 7000; feed({ expires: 10 });
    assert.equal(count.textContent, '2'); assert.equal(lists.tmc.children[0].dataset.help, title);
    assert.equal(lists.tmc.children[1].className, 'latest-message');
    feed({ expires: 20, effect: 7 });
    assert.equal([...timers.values()][0].at, 10000, 'Geaenderter Inhalt ohne neue Version wird verworfen');
    assert.doesNotMatch(lists.tmc.children[0].textContent, /Straße gesperrt/);
    advanceTo(10000); assert.equal(count.textContent, '1');
    advanceTo(20000); assert.equal(count.hidden, true); assert.equal(timers.size, 0);
});

test('TPEG unterscheidet Ablauf von Aufhebung und laesst gesperrte Versionen nicht wieder erscheinen', () => {
    let clock = 1000, timer = null, rows = [];
    const history = new TpegTraffic(value => { rows = value; }, {
        now: () => clock, data: tables,
        schedule: callback => { timer = callback; return callback; }, cancel: () => { timer = null; }
    });
    const feed = options => history.receive({ ensemble: 1, service: { ecc: 224, country: 1 }, messages: new TpegDecoder().receive(tecTransport(options)) });
    feed({ expires: 3 }); feed({ cancel: true });
    assert.equal(rows.length, 0); assert.equal(timer, null);
    feed({ expires: 30 }); assert.equal(rows.length, 0, 'Gleiche Version hebt eine explizite Aufhebung nicht auf');
    feed({ version: 2, expires: 3 }); assert.equal(rows.length, 1);
    clock = 3000; timer(); assert.equal(rows.length, 0);
    feed({ version: 2, cancel: true }); feed({ version: 2, expires: 30 });
    assert.equal(rows.length, 0, 'Aufhebung nach Ablauf sperrt die Version weiterhin');
    feed({ version: 3, expires: 6 }); assert.equal(rows.length, 1);
    feed({ version: 2, cancel: true }); assert.equal(rows.length, 1);
    history.reset(); assert.equal(rows.length, 0); assert.equal(timer, null);
});

test('Ortsreferenzen behalten ECC, Richtung und Ausdehnung; OpenLR zeigt nur die Koordinate', () => {
    const component = (id, attributes = [], children = []) => [id, 1 + attributes.length + children.length, attributes.length, ...attributes, ...children];
    const reference = component(2, [], component(2, [0, 100, 1, 1, 92, 1, 224, 1]));
    const message = new TpegDecoder().receive(tecTransport({ reference }))[0];
    assert.deepEqual(message.location, { type: 'tmc', code: 100, country: 1, table: 1, positive: true, both: false, extent: 1, ecc: 224, tableVersion: 1 });
    const regional = structuredClone(tables);
    regional.tables[0].locations[100][3] = 200;
    const row = formatTpeg(message, regional, 'de');
    assert.match(row.text, /Teststadt – Nord/); assert.deepEqual(row.geography.regions, ['1:10', '1:20']);
    assert.deepEqual(formatTpeg(message, tables, 'de').geography.regions, []);
    const openlr = component(2, [], component(8, [16], component(0, [8, 0, 0, 32, 0, 0])));
    const coordinates = new TpegDecoder().receive(tecTransport({ reference: openlr }))[0];
    assert.equal(coordinates.location.type, 'openlr');
    assert.ok(Math.abs(coordinates.location.longitude - 11.25) < 0.00002);
    assert.ok(Math.abs(coordinates.location.latitude - 45) < 0.00002);
    assert.equal(formatTpeg(coordinates, tables).locationKnown, false);
    const unknown = new TpegDecoder().receive(tecTransport({ reference: component(2, [], component(3)) }))[0];
    assert.deepEqual(unknown.location, { type: 'unknown', method: 3 });
});

test('Anzeige: neueste Meldung gruen, Regionen inkl. Ausland, Wiederholungen, Versionen, Aufhebungen und Ablauf', () => {
    let clock = 1000, timer = null;
    const lists = Object.fromEntries(['current', 'music', 'weather', 'traffic', 'tmc'].map(key => [key, { ...element(), ownerDocument: { createElement: element } }]));
    const counts = { tmc: {}, rds: {} };
    const view = initRdsView(lists, { now: () => clock, tmcData: tables, countElements: counts, storage: { getItem() { return null; }, setItem() {} } });
    view.beginDab(218640000, 1); view.setTrafficFilter({ country: 'DE', region: '1:10' });
    const history = new TpegTraffic((rows, service) => view.setTpegTraffic(rows, service), { now: () => clock, data: tables, schedule: fn => { timer = fn; return fn; }, cancel: fn => { if (timer === fn) timer = null; } });
    const feed = options => history.receive({ ensemble: 1, service: { ecc: 224, country: 1 }, messages: new TpegDecoder().receive(tecTransport(options)) });
    feed({}); feed({ id: 43, location: 200 }); feed({ id: 44, country: 4, table: 9 });
    assert.equal(counts.tmc.textContent, '2 / 3'); assert.match(lists.tmc.children[1].textContent, /Schweiz.*Basel/);
    assert.equal(lists.tmc.children.filter(node => node.className === 'latest-message').length, 1);
    assert.equal(lists.tmc.children[1].className, 'latest-message');
    clock += 1000; feed({}); assert.equal(lists.tmc.children[1].className, 'latest-message');
    // Audioprogramm-/DL+-Wechsel laesst Verkehrsservice und Regionszaehler stehen.
    view.beginDab(218640000, 2); view.update({ pi: '0002', stationName: 'Audio B' }); assert.equal(counts.tmc.textContent, '2 / 3');
    feed({ version: 2, effect: 7 }); assert.equal(lists.tmc.children[0].className, 'latest-message');
    feed({ version: 1 }); assert.match(lists.tmc.children[0].textContent, /Straße gesperrt/);
    feed({ version: 3, cancel: true }); assert.equal(counts.tmc.textContent, '1 / 2');
    feed({ version: 2, effect: 7 }); assert.equal(counts.tmc.textContent, '1 / 2');
    feed({ version: 4, expires: 3 }); assert.equal(counts.tmc.textContent, '2 / 3');
    clock = 3000; timer(); assert.equal(counts.tmc.textContent, '1 / 2');
    history.reset(); assert.equal(counts.tmc.hidden, true);
    feed({ version: 255 }); feed({ version: 0, effect: 7 }); assert.match(lists.tmc.children[0].textContent, /Straße gesperrt/);
    view.beginFrequency(99500000); assert.equal(counts.tmc.hidden, true);
    history.reset();
    assert.match(formatTpeg({ service: '000001', coid: 0, id: 1, version: 1, event: { effect: 99, causes: [{ code: 99 }] } }, tables).text, /TPEG-Ereigniscode 99.*TPEG-Ursachencode 99/);
});

test('Worker-Integration dekodiert TPEG parallel zum Audiopfad und setzt den Multiplex zurueck', () => {
    const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
    const messages = [], self = { postMessage: message => messages.push(message) };
    const source = composeDabSource(read('third_party/offgrid-dab/decoder.js'), ['dls', 'tpeg', 'dab-packets'].map(name => read(`src/${name}.js`)), read('src/dab-worker.js'));
    const receiver = new Function('self', source + '\nreturn dabRx;')(self);
    for (const data of tpegFibs) receiver.figs(data);
    receiver.subch.set(3, { start: 71, size: 12, eep: { opt: 0, lev: 2 } });
    receiver.tpegPrepare(); assert.equal(receiver.tpegStates.size, 1);
    const block = fecBlock(packets(tecTransport()));
    receiver.tpegStates.get(3).packet.receive(block);
    self.postMessage({ quality: {} }); assert.equal(messages.at(-1).tpeg.messages[0].id, 42);
    assert.equal(messages.at(-1).tpeg.supported, true);
    self.postMessage({ quality: {} }); assert.equal(messages.at(-1).tpeg.messages.length, 0);
    receiver.forget(); assert.equal(receiver.tpegSnapshot().detected, false); assert.equal(receiver.tpegStates.size, 0);
});

test('TPEG durchlaeuft OFDM-IQ, FIC, MSC, Interleaver, Viterbi, RS und Worker-Nachrichten', async () => {
    const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
    const upstream = read('third_party/offgrid-dab/decoder.js'), fixtures = JSON.parse(read('third_party/offgrid-dab/demo.json'));
    // Nur der Testsender ersetzt den SPI-Dienst durch TPEG und signalisiert FEC.
    const signalSource = upstream.split('// ---- the worker.')[0]
        .replace('fig0(3, [0x00, 0x10, 60,', 'fig0(14, [13]), fig0(3, [0x00, 0x10, 5,')
        .replace('0x01, 0x00, 0xe1, 0x01]', '0x01, 0x00, 0x80]');
    const lib = new Function(signalSource + '; return { dabDemoSignal, D: { DAB_Tu, DAB_Tg, DAB_Tn, DAB_K, DAB_FR, DAB_PRS, DAB_PERM, DAB_BIN, DAB_FFT, DAB_OUT, DAB_PCODES, DAB_PIX, DAB_IMAP, DAB_UEP, DAB_UEP_PROF, dabPrbs, dabCrc16 } };')();
    const block = fecBlock(packets(tecTransport()));
    // Die Kanalcodierung transportiert absichtlich fehlerhafte Paketbytes.
    // Erst der zusaetzliche RS-Paketschutz stellt sie wieder her.
    for (let n = 0; n < 36; n++) block[n] ^= 0x37;
    const stream = Uint8Array.from({ length: 480 * 48 }, (_, n) => block[n % block.length]);
    const demo = lib.dabDemoSignal(lib.D, Buffer.from(fixtures.dabdemoplus, 'base64'), Buffer.from(fixtures.dabdemomp2, 'base64'), stream);
    const received = [], self = { postMessage: message => received.push(message) };
    const worker = composeDabSource(upstream, ['dls', 'tpeg', 'dab-packets'].map(name => read(`src/${name}.js`)), read('src/dab-worker.js'));
    const rx = new Function('self', worker + '\nreturn dabRx;')(self);
    await self.onmessage({ data: { init: JSON.parse(read('third_party/offgrid-dab/codecs.json')) } });
    let decoded = 0, audio = 0;
    for (let n = 0; n < 70; n++) {
        if (n === 40) await self.onmessage({ data: { select: 0xf0d1 } });
        const frame = demo.frame(n);
        await self.onmessage({ data: { re: frame.re, im: frame.im } });
        for (const update of received.splice(0)) {
            assert.ok(!update.error, update.error);
            for (const message of update.tpeg?.messages || []) { assert.equal(message.id, 42); decoded++; }
            if (update.pcm?.length) audio++;
        }
        if (n === 39) assert.ok(decoded > 0, JSON.stringify({ status: rx.tpegSnapshot(), channels: rx.tpegSignalling?.channels(), buffers: [...(rx.tpegStates?.values() || [])].map(c => ({ count: c.ilCount, pending: c.packet.buffer.length, failed: c.packet.failed, corrected: c.packet.corrected })) }));
    }
    assert.ok(decoded > 1); assert.ok(audio > 0);
});
