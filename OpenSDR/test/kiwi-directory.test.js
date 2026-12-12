import test from 'node:test';
import assert from 'node:assert/strict';
import { loadKiwiDirectory, parseKiwiDirectory } from '../src/kiwi-directory.js';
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
    assert.equal(calls.length, 4); assert.equal(calls[0][1].credentials, 'omit');
    assert.equal(calls[0][1].cache, undefined, 'Mirror-Cache respektieren');
    assert.ok(updates.some(data => data.cached && data.stale));
});

test('Schneller Mirror wird angezeigt waehrend Relay noch wartet; spaete alte Liste ersetzt keine frischen Namen', async () => {
    const slow = deferred(), updates = [];
    const loading = loadKiwiDirectory({ fallback: null, storage: storage(), request: async url => String(url).startsWith('https:') ? json(payload()) : slow.promise,
        onUpdate: data => updates.push(data) });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(updates.length, 1); assert.equal(updates[0].receivers[0].name, receiver.name);
    slow.resolve(json({ stale: true, receivers: [{ ...receiver, name: 'Old name' }, { ...receiver, url: 'http://another.example' }] }));
    const result = await loading;
    assert.equal(result.receivers.length, 2); assert.equal(result.receivers[0].name, receiver.name); assert.equal(result.stale, false);
});

test('Ausfall beider Quellen erhaelt gespeicherte Liste, erzeugt aber keine Verfuegbarkeit', async () => {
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
    assert.deepEqual(updates, []); assert.equal(cache.getItem('opensdr-kiwi-directory-v1'), undefined);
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
