import test from 'node:test';
import assert from 'node:assert/strict';
import { kiwiUrl, normalizeKiwiReceivers, kiwiStatus } from '../src/kiwi-directory.js';
import { decodeKiwiMessage, KiwiResampler, KiwiClient, kiwiTuning } from '../src/kiwi-client.js';
import { normalizePreferences } from '../src/preferences.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

const receiver = { url: 'http://receiver.example:8073/', name: 'Test receiver', loc: 'Test site', bands: [0, 30000000] };
const msg = text => new TextEncoder().encode('MSG ' + text).buffer;
function audio(sequence = 1, little = false) {
    const bytes = new Uint8Array(18), view = new DataView(bytes.buffer);
    bytes.set(new TextEncoder().encode('SND')); bytes[3] = little ? 0x80 : 0;
    view.setUint32(4, sequence, true); view.setUint16(8, 570);
    [-32768, 0, 16384, 32767].forEach((value, i) => view.setInt16(10 + i * 2, value, little));
    return bytes.buffer;
}

test('Kiwi URLs, Deduplizierung, untrusted Namen und Frequenzgrenzen', () => {
    assert.equal(kiwiUrl('HTTP://Receiver.Example:80/?f=7000'), 'http://receiver.example/');
    for (const url of ['javascript:alert(1)', 'https://name:secret@example.com/', 'ftp://example.com/', 'http://example.com/%2fadmin']) assert.throws(() => kiwiUrl(url));
    const rows = normalizeKiwiReceivers([receiver, receiver, { url: 'https://next.example/', name: '<img>\x00', bands: '0-32000000' }, {}]);
    assert.equal(rows.length, 2); assert.equal(rows[1].name, 'img'); assert.deepEqual(rows[1].bands, [0, 32000000]);
});

test('Verfuegbarkeit setzt ausdrueckliche API-Freigabe voraus und unterscheidet Fehler', () => {
    const base = { status: 'active', users: '1', users_max: '4', ext_api: '2' };
    assert.deepEqual(kiwiStatus(base).status, 'available'); assert.equal(kiwiStatus(base).free, 3);
    for (const [extra, expected] of [[{ ext_api: 0 }, 'forbidden'], [{ ext_api: undefined }, 'unknown'], [{ ext_api: '' }, 'unknown'],
        [{ users: 4 }, 'busy'], [{ status: 'offline' }, 'offline'], [{ offline: 'yes' }, 'offline'], [{ auth: 'password' }, 'password'],
        [{ status: 'private' }, 'private'], [{ users: undefined }, 'unknown']]) assert.equal(kiwiStatus({ ...base, ...extra }).status, expected);
});

test('Gespeicherte Quellen ueberleben Normalisierung und JSON-Sicherung', () => {
    const preferences = normalizePreferences({ controls: { source: 'kiwi:' + receiver.url }, kiwiReceivers: [receiver, receiver] });
    assert.equal(preferences.controls.source, 'kiwi:' + receiver.url); assert.equal(preferences.kiwiReceivers.length, 1);
    const current = { preferences, layout: {}, favorites: [], rdsHistory: {} };
    const backup = createBackup(current);
    const restored = parseBackup(JSON.stringify(backup), current);
    assert.deepEqual(restored.preferences.kiwiReceivers, [receiver]);
    assert.equal(restored.preferences.controls.source, 'kiwi:' + receiver.url);
    assert.equal(normalizePreferences({ controls: { source: 'kiwi:missing' } }).controls.source, 'usb');
});
test('Laufzeit akzeptiert nur gueltige nichtnegative Messwerte und bleibt ohne Messung leer', () => {
    for (const value of [undefined, null, '', false, -1, Infinity, 'NaN']) assert.equal(kiwiStatus({ latencyMs: value }).latencyMs, null);
    assert.equal(kiwiStatus({ latencyMs: 125.4 }).latencyMs, 125.4);
    assert.equal(kiwiStatus({ latencyMs: 0 }).latencyMs, 0);
});

test('SND-Protokoll: Little-/Big-Endian, Sequenz und S-Meter', () => {
    for (const little of [false, true]) {
        const packet = decodeKiwiMessage(audio(0xffffffff, little));
        assert.deepEqual([...packet.samples], [-1, 0, .5, 32767 / 32768]);
        assert.equal(packet.sequence, 0xffffffff); assert.equal(packet.db, -70);
    }
    const compressed = audio(); new Uint8Array(compressed)[3] = 0x10;
    assert.equal(decodeKiwiMessage(compressed), null);
    assert.equal(decodeKiwiMessage(new Uint8Array([83, 78, 68]).buffer), null);
    assert.deepEqual(decodeKiwiMessage(msg('badp=0 sample_rate=12000')).values, { badp: '0', sample_rate: '12000' });
});

test('Wasserfall: Padding, Header und absolute Frequenzzuordnung', () => {
    const packet = new Uint8Array(1040), view = new DataView(packet.buffer);
    packet.set(new TextEncoder().encode('W/F')); view.setUint32(4, 1024 * 8192, true); view.setUint32(8, 8, true);
    packet.fill(155, 16); packet[16 + 512] = 225;
    const client = new KiwiClient({ ...receiver, player: {}, tuning: () => ({ hz: 15000000 + 30000000 / 512 }) });
    client.frame = decodeKiwiMessage(packet.buffer);
    const result = new Float32Array(1024); client.getSpectrum(result);
    assert.equal(result[0], -30); assert.equal(result[1], -30); assert.equal(result[200], -100);
    client.close();
});

test('Fortlaufende Audio-Interpolation bleibt bei Paketgrenzen unveraendert', () => {
    const signal = Float32Array.from({ length: 12001 }, (_, i) => Math.sin(2 * Math.PI * 600 * i / 12000));
    const full = new KiwiResampler(12000, 48000).process(signal), split = new KiwiResampler(12000, 48000), output = [];
    for (let i = 0; i < signal.length; i += 512) output.push(...split.process(signal.subarray(i, i + 512)));
    assert.equal(full.length, 48000); assert.deepEqual(output, [...full]);
    assert.ok(full.every(value => Number.isFinite(value) && Math.abs(value) <= 1));
});

test('Kiwi-Abstimmung unterstuetzt schmalbandige Betriebsarten und begrenzt Filter', () => {
    assert.match(kiwiTuning(7100000, 'LSB', 3000), /mod=lsb low_cut=-3000 high_cut=-100 freq=7100.000/);
    assert.match(kiwiTuning(7100000, 'AM', 25000), /low_cut=-5000 high_cut=5000/);
    assert.match(kiwiTuning(7100000, 'CW', 100, 600), /low_cut=550 high_cut=650 freq=7099.400/);
    assert.throws(() => kiwiTuning(7100000, 'DAB', 1536000));
});

test('HTTPS-Seite oeffnet direkte WS-Kanaele fuer PCM und Wasserfall und gibt beide wieder frei', async t => {
    const previous = globalThis.document; t.after(() => { globalThis.document = previous; });
    globalThis.document = { baseURI: 'https://www.opensdr.io/OpenSDR/index.html' };
    const sockets = [], played = [], errors = [];
    const client = new KiwiClient({ url: receiver.url, player: { sampleRate: 48000, play: l => played.push(l), reset() {} },
        tuning: () => ({ hz: 7100000, mode: 'AM', bandwidth: 6000 }), onError: e => errors.push(e),
        makeSocket: url => {
            const socket = { url, readyState: 1, sent: [], send(v) { this.sent.push(v); }, close() { this.closed = true; } };
            sockets.push(socket); return socket;
        } });
    const starting = client.start(); let ready = false; starting.then(() => { ready = true; });
    sockets[0].onopen(); sockets[0].onmessage({ data: msg('badp=0 audio_rate=12000 sample_rate=12000') });
    await Promise.resolve(); assert.equal(ready, false);
    assert.ok(sockets[0].sent.includes('SET compression=0'));
    sockets[0].onmessage({ data: audio() }); await starting;
    assert.equal(played.length, 1); assert.equal(sockets.length, 2);
    assert.deepEqual(sockets.map(s => s.url), ['ws://receiver.example:8073/' + client.session + '/SND', 'ws://receiver.example:8073/' + client.session + '/W/F']);
    sockets[1].onopen(); sockets[1].onmessage({ data: msg('bandwidth=30000000 wf_setup') });
    assert.ok(sockets[1].sent.includes('SET wf_comp=0'));
    sockets[0].onclose(); assert.equal(errors.length, 1); assert.ok(sockets.every(s => s.closed));
});

test('Abbruch und belegte Empfaenger hinterlassen weder Sockets noch Startversprechen', async () => {
    for (const cancel of [true, false]) {
        let socket;
        const client = new KiwiClient({ url: receiver.url, player: {}, tuning: () => ({}), makeSocket: () => (socket = { readyState: 1, send() {}, close() { this.closed = true; } }) });
        const start = client.start();
        if (cancel) client.close(); else socket.onmessage({ data: msg('too_busy=4') });
        await assert.rejects(start, cancel ? /cancelled/ : /busy/); assert.equal(socket.closed, true);
    }
});

test('WSS verwendet den Pfad des KiwiSDR, Fehler loesen keine weiteren Netzabfragen aus', async t => {
    const warnings = [], requests = [];
    t.mock.method(console, 'warn', (...args) => warnings.push(args));
    t.mock.method(globalThis, 'fetch', async url => { requests.push(url); });
    let socket;
    const client = new KiwiClient({ url: 'https://kiwi.example:444/radio/', player: {}, tuning: () => ({}),
        makeSocket: url => (socket = { url, close() { this.closed = true; } }) });
    const start = client.start();
    assert.equal(socket.url, 'wss://kiwi.example:444/radio/' + client.session + '/SND');
    socket.onerror(); await assert.rejects(start, /disconnected/);
    assert.equal(socket.closed, true); assert.deepEqual(requests, []);
    assert.ok(warnings.some(([message]) => message.includes('https://kiwi.example:444/radio/')));
});

test('Blockierter WebSocket hinterlaesst keine Timer, bei fehlendem Wasserfall spielt Audio weiter', async t => {
    t.mock.method(console, 'warn', () => {});
    const blocked = new KiwiClient({ url: receiver.url, makeSocket: () => { throw new Error('blocked'); } });
    await assert.rejects(blocked.start(), /blocked/); assert.ok(blocked.closed);
    let socket;
    const warnings = [];
    const client = new KiwiClient({ url: receiver.url, player: { sampleRate: 48000, play() {} }, onWarning: code => warnings.push(code),
        tuning: () => ({ hz: 7100000, mode: 'AM', bandwidth: 6000 }),
        makeSocket: () => {
            if (socket) throw new Error('blocked');
            return socket = { readyState: 1, send() {}, close() {} };
        } });
    const start = client.start();
    socket.onmessage({ data: msg('sample_rate=12000') });
    socket.onmessage({ data: audio() }); await start;
    assert.deepEqual(warnings, ['waterfall']); assert.equal(client.closed, false);
    client.close();
});

test('WebSocket-Sperre des Browsers wird gemeldet und der Empfang vollstaendig beendet', async t => {
    t.mock.method(console, 'warn', () => {});
    const client = new KiwiClient({ url: receiver.url, makeSocket: () => { throw new DOMException('Denied', 'SecurityError'); } });
    await assert.rejects(client.start(), /socketBlocked/);
    assert.ok(client.closed); assert.equal(client.sockets.length, 0);
});
