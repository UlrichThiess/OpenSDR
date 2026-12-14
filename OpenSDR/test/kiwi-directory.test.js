import test from 'node:test';
import assert from 'node:assert/strict';
import { loadKiwiDirectory, parseKiwiDirectory, fetchKiwiStatus, kiwiTarget, kiwiStatus } from '../src/kiwi-directory.js';
const receiver = { url: 'http://receiver.example:8073', name: 'Kiwi test', loc: 'Test site', bands: [0, 30000000] };
const payload = (rows = [receiver]) => ({ schema: 1, fetched_at: new Date().toISOString(), receivers: rows });
const json = data => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
const storage = () => { const map = new Map(); return { getItem: key => map.get(key), setItem: (key, value) => map.set(key, value) }; };
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

test('Oeffentliches Mirror-Format: Version, Flag, URLs, Duplikate und Alter', () => {
    const data = parseKiwiDirectory(payload([receiver, receiver, { ...receiver, url: 'http://flagged.example', flagged: true }, { url: 'javascript:alert(1)' }]));
    assert.equal(data.receivers.length, 1); assert.equal(data.receivers[0].url, receiver.url + '/');
    assert.equal(data.stale, false);
    assert.equal(parseKiwiDirectory({ ...payload(), fetched_at: '2020-01-01T00:00:00Z' }).stale, true);
    for (const data of [{ schema: 2, receivers: [receiver] }, { receivers: [] }, {}, { receivers: 'invalid' }]) assert.throws(() => parseKiwiDirectory(data));
});

test('Statische Website ohne Relay laedt direkt per HTTPS; erneuter Aufruf fragt Quellen wieder ab', async () => {
    const calls = [], updates = [], cache = storage();
    const request = async (url, options) => {
        calls.push([String(url), options]);
        if (String(url).startsWith('https://cdn.aethersdr.com/')) return json(payload());
        return new Response('<html>Not found</html>', { status: 404 });
    };
    for (let i = 0; i < 2; i++) {
        const result = await loadKiwiDirectory({ fallback: null, request, storage: cache, onUpdate: data => updates.push(data) });
        assert.equal(result.receivers.length, 1); assert.equal(result.stale, false);
    }
    assert.equal(calls.length, 2); assert.ok(calls.every(([url]) => url === 'https://cdn.aethersdr.com/kiwi.json')); assert.equal(calls[0][1].credentials, 'omit');
    assert.equal(calls[0][1].cache, undefined, 'Mirror-Cache respektieren');
    assert.ok(updates.some(data => data.cached && data.stale));
});

test('Ausfall des Mirrors erhaelt gespeicherte Liste, erzeugt aber keine Verfuegbarkeit', async () => {
    const cache = storage();
    await loadKiwiDirectory({ fallback: null, storage: cache, request: async () => json(payload()) });
    const result = await loadKiwiDirectory({ fallback: null, storage: cache, request: async () => { throw new Error('offline'); } });
    assert.equal(result.receivers.length, 1); assert.equal(result.stale, true); assert.equal(result.cached, true);
    assert.equal(result.receivers[0].status, undefined);
});

test('Schliessen verhindert spaete Aktualisierung und Cache-Schreiben', async () => {
    const controller = new AbortController(), slow = deferred(), cache = storage(), updates = [];
    const loading = loadKiwiDirectory({ fallback: null, signal: controller.signal, storage: cache, request: () => slow.promise, onUpdate: data => updates.push(data) });
    controller.abort(); slow.resolve(json(payload()));
    await assert.rejects(loading, { name: 'AbortError' });
    assert.deepEqual(updates, []); assert.equal(cache.getItem('opensdr-kiwi-directory-v2'), undefined);
});


test('Erster Start bei DNS-Ausfall bleibt mit datierter realer Startliste gefuellt', async () => {
    const updates = [];
    const result = await loadKiwiDirectory({ storage: storage(), request: async () => { throw new Error('DNS'); }, onUpdate: data => updates.push(data) });
    assert.ok(result.receivers.length > 500); assert.equal(result.bundled, true); assert.equal(result.stale, true);
    assert.equal(result.unavailable, true); assert.ok(Number.isFinite(Date.parse(result.date)));
    assert.equal(updates[0].receivers.length, result.receivers.length);
    assert.ok(result.receivers.every(row => !('status' in row) && !('users' in row)));
});

test('Verbindungsadresse zeigt explizite Ports, Standardports, IPv6 und Proxy-Pfade', async () => {
    const { kiwiEndpoint } = await import('../src/kiwi-directory.js');
    assert.equal(kiwiEndpoint('http://192.0.2.10:8073/'), '192.0.2.10:8073');
    assert.equal(kiwiEndpoint('http://receiver.example/'), 'receiver.example:80');
    assert.equal(kiwiEndpoint('https://receiver.example/proxy/'), 'receiver.example:443/proxy/');
    assert.equal(kiwiEndpoint('http://[2001:db8::1]:8073/'), '[2001:db8::1]:8073');
});

const rawStatus = 'status=active\r\nusers=1\r\nusers_max=4\next_api=2\nlatencyMs=123456\nconnectionUrl=https://fake.example/\nresolvedIps=1.2.3.4';
test('Direkte Textabfrage ohne Cookies oder Referer, eigene Zeitmessung und gepruefter WebSocket-Pfad', async () => {
    const requests = [];
    const reply = await fetchKiwiStatus('https://kiwi.example:8443/path/', undefined, async (url, opts) => {
        requests.push([url.href, opts]);
        const response = new Response(rawStatus);
        Object.defineProperty(response, 'url', { value: 'https://rx.example:4443/base/status' });
        return response;
    });
    const [[url, options]] = requests;
    assert.equal(requests.length, 1); assert.equal(url, 'https://kiwi.example:8443/path/status');
    assert.equal(options.credentials, 'omit'); assert.equal(options.mode, 'cors');
    assert.equal(options.referrerPolicy, 'no-referrer'); assert.equal(options.cache, 'no-store');
    assert.equal(reply.connectionUrl, 'https://rx.example:4443/base/');
    assert.equal(kiwiStatus(reply).free, 3); assert.equal(kiwiStatus(reply).status, 'available');
    assert.ok(reply.latencyMs >= 0 && reply.latencyMs < 123456); assert.equal(reply.resolvedIps, undefined);
});

test('Direkte HTTP-Statusabfrage aus Datei und HTTPS-Seite ohne Server-Fallback', async t => {
    const previous = globalThis.document; t.after(() => { globalThis.document = previous; });
    globalThis.document = { baseURI: 'file:///local/OpenSDR-Kiwi.html' };
    const calls = [];
    const get = async url => { calls.push(url.href); return new Response(rawStatus); };
    assert.equal((await fetchKiwiStatus(receiver.url, undefined, get)).connectionUrl, receiver.url + '/');
    globalThis.document.baseURI = 'https://www.opensdr.io/OpenSDR/index.html';
    assert.equal((await fetchKiwiStatus(receiver.url, undefined, get)).connectionUrl, receiver.url + '/');
    await assert.rejects(fetchKiwiStatus(receiver.url, undefined, async () => { throw new TypeError('Failed to fetch'); }), /httpCheck/);
    await assert.rejects(fetchKiwiStatus(receiver.url, undefined, async () => new Response('offline', { status: 503 })), /unreachable/);
    await fetchKiwiStatus('https://secure.example/', undefined, get);
    assert.deepEqual(calls, ['http://receiver.example:8073/status', 'http://receiver.example:8073/status', 'https://secure.example/status']);
});

test('Keine lokalen Adressen, unsicheren Weiterleitungen, fremden Seiten oder uebergrossen Antworten', async () => {
    for (const host of ['127.1', '0x7f000001', '192.168.10.2', 'localhost', 'device.local', '169.254.169.254', '[::1]', '[::ffff:7f00:1]', 'www.opensdr.io']) {
        assert.throws(() => kiwiTarget('http://' + host), /invalid/);
    }
    for (const target of ['http://rx.example/status', 'https://127.0.0.1/status', 'https://rx.example/index.html']) {
        const response = new Response(rawStatus);
        Object.defineProperty(response, 'url', { value: target });
        await assert.rejects(fetchKiwiStatus('https://rx.example', undefined, async () => response), /unreachable/);
    }
    for (const text of ['<html>404</html>', rawStatus + 'a'.repeat(32768)]) {
        await assert.rejects(fetchKiwiStatus(receiver.url, undefined, async () => new Response(text)), /unreachable/);
    }
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(fetchKiwiStatus(receiver.url, controller.signal, () => assert.fail()), { name: 'AbortError' });
});
