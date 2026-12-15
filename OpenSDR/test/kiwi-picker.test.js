import test from 'node:test';
import assert from 'node:assert/strict';
import { initKiwiPicker } from '../src/kiwi-picker.js';
import { loadKiwiDirectory } from '../src/kiwi-directory.js';
class Element {
    constructor() { this.children = []; this.nodes = {}; this.listeners = {}; this.value = ''; this.checked = false; this.attributes = {}; this.dataset = {}; }
    append(...items) { for (const item of items) { if (typeof item === 'object') { item.remove(); item.parentElement = this; } this.children.push(item); } }
    replaceChildren(...items) { for (const item of [...this.children]) if (typeof item === 'object') item.remove(); this.children = []; this.append(...items); }
    insertBefore(item, before) { item.remove(); item.parentElement = this; const i = before ? this.children.indexOf(before) : this.children.length; this.children.splice(i, 0, item); }
    remove() { if (this.parentElement) { const list = this.parentElement.children; list.splice(list.indexOf(this), 1); this.parentElement = null; } }
    get firstChild() { return this.children[0] || null; }
    get nextSibling() { const list = this.parentElement?.children; return list?.[list.indexOf(this) + 1] || null; }
    setAttribute(key, value) { this.attributes[key] = value; }
    querySelector(selector) { return this.nodes[selector] ??= new Element(); }
    querySelectorAll(selector) { return selector === 'th' ? Array.from({ length: 7 }, (_, i) => this.querySelector('th' + i)) : []; }
    addEventListener(key, callback) { (this.listeners[key] ??= []).push(callback); }
    removeEventListener(key, callback) { this.listeners[key] = (this.listeners[key] || []).filter(fn => fn !== callback); }
    fire(key, event = {}) { for (const fn of this.listeners[key] || []) fn({ preventDefault() {}, ...event }); }
    focus() {}
    showModal() { this.open = true; }
    close() { this.open = false; this.fire('close'); }
}
const json = data => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
const rows = [{ url: 'http://receiver.example', name: 'Test receiver', bands: [0, 30000000] }];
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };
const originalGlobals = { document: globalThis.document, fetch: globalThis.fetch };
function setup(t, request, { all = true, continent = 'unknown', saved = [], initialSelection, languages = [], secure = false, direct = false, href, history, onReload } = {}) {
    const document = Object.assign(new Element(), { body: new Element(), baseURI: secure ? 'https://app.example/' : 'file:///OpenSDR-Kiwi.html', createElement: () => new Element() });
    if (href) document.location = new URL(href);
    document.defaultView = { history };
    globalThis.document = document; globalThis.fetch = request;
    t.after(() => { Object.assign(globalThis, originalGlobals); });
    const added = [], selections = [];
    const picker = initKiwiPicker({ saved: () => saved, initialSelection, languages, onReload, onSelectionChange: value => selections.push(value), onAdd: row => added.push(row), report: () => {},
        checkStatus: direct ? undefined : async (url, signal) => {
            const response = await request(new URL('status', url), { signal });
            if (!response.ok) throw new Error('HTTP ' + response.status);
            const data = await response.json();
            if (data.error) throw new Error(data.error);
            return data;
        },
        loadDirectory: options => loadKiwiDirectory({ ...options, fallback: null, storage: null }) });
    const dialog = document.body.children[0]; if (all !== null) dialog.querySelector('.kiwi-available').checked = !all;
    return { picker, added, selections, dialog, help: document.body.children[1], open() { picker.open(); if (dialog.querySelector('.kiwi-continent').value !== continent) { dialog.querySelector('.kiwi-continent').value = continent; dialog.querySelector('.kiwi-continent').fire('change'); } } };
}
const getReceiver = value => new URL(value).pathname.endsWith('/status') ? new URL('.', value).href : null;
test('HTTPS prueft HTTP direkt und aktiviert Plus nach Freigabe, auch nach zuvor blockierter Anfrage', async t => {
    t.mock.method(console, 'warn', () => {});
    const checks = [];
    let blocked = true;
    const f = setup(t, async (url, options) => {
        if (String(url).startsWith('https://cdn.aethersdr.com/')) return json({ schema: 1, receivers: rows });
        checks.push([String(url), options.mode, options.credentials]);
        if (blocked) throw new TypeError('Failed to fetch');
        return new Response('status=active\nusers=1\nusers_max=4\next_api=1');
    }, { secure: true, direct: true, all: null });
    f.open(); await settle();
    assert.equal(f.dialog.querySelector('.kiwi-available').checked, true);
    const warning = f.dialog.querySelector('.kiwi-access');
    assert.equal(warning.hidden, false); assert.equal(warning.dataset.level, 'possible');
    assert.match(warning.textContent, /HTTP-Zugriff prüfen/);
    warning.fire('click'); assert.equal(f.help.open, true); assert.equal(f.dialog.open, true);
    assert.equal(f.help.querySelector('.kiwi-access-reason').textContent,
        'Es ist kein HTTP-Status lesbar. Vermutlich sperrt der Browser gemischte bzw. unsichere Inhalte.');
    assert.equal(f.help.querySelector('.kiwi-access-protocol').textContent,
        'OpenSDR läuft verschlüsselt über HTTPS. Viele KiwiSDR sind nur per unverschlüsseltem HTTP zu erreichen. Browser können diese unverschlüsselten Verbindungen als „gemischte Inhalte“ sperren.');
    assert.equal(f.help.querySelector('h3').textContent, 'Browser-Ausnahme für app.example');
    assert.equal(f.help.querySelector('.kiwi-access-risk').textContent, 'Die Ausnahme gilt für diese URL/Website.');
    assert.equal(f.help.querySelector('.kiwi-access-alternative').textContent,
        'Ohne Ausnahme können nur Empfänger mit verschlüsseltem HTTPS verwendet werden.');
    assert.match(f.help.querySelector('.kiwi-step-site').textContent, /app.example/);
    assert.match(f.help.querySelector('.kiwi-step-permission').textContent, /Unsichere Inhalte/);
    assert.equal(f.help.querySelector('.kiwi-step-reload').textContent, 'Webseite neu laden');
    f.help.close();
    const available = f.dialog.querySelector('.kiwi-available'); available.checked = false; available.fire('change'); await settle();
    const first = f.dialog.querySelector('tbody').children[0];
    const [add] = first.children[6].children;
    assert.equal(first.children[0].textContent, 'Test receiver');
    assert.equal(first.children[6].children.length, 1);
    assert.equal(add.disabled, true); assert.equal(add.hidden, true);
    assert.match(first.children[4].textContent, /HTTP-Status nicht abrufbar/);
    assert.equal(f.dialog.querySelector('.kiwi-download').hidden, false);
    assert.match(f.dialog.querySelector('.kiwi-count').textContent, /0 Verfügbar · 1 geprüft/);
    blocked = false;
    f.dialog.querySelector('.kiwi-refresh').fire('click'); await settle();
    assert.equal(f.dialog.querySelector('tbody').children[0], first);
    assert.equal(first.children[3].textContent, '3 / 4');
    assert.equal(warning.hidden, true);
    for (const el of [f.dialog.querySelector('.kiwi-refresh'), f.dialog.querySelector('th5').firstChild, first.children[0], add]) {
        assert.equal(el.title, undefined); assert.ok(el.dataset.help);
    }
    assert.equal(first.children[4].textContent, 'Verfügbar');
    assert.equal(add.disabled, false); assert.equal(add.hidden, false);
    assert.deepEqual(checks, Array(2).fill(['http://receiver.example/status', 'cors', 'omit']));
    add.fire('click'); assert.equal(f.added[0].url, 'http://receiver.example/'); assert.equal(f.dialog.open, false);
    f.open(); await settle(); assert.equal(checks.length, 3);
    f.picker.close();
});

test('Chrome-Einstellungen verwenden die aktuelle OpenSDR-Adresse mit Port und ohne Pfad oder Empfangsdaten', async t => {
    const previous = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    let denied = false;
    const copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        async writeText(text) {
            if (denied) throw new DOMException('Denied', 'NotAllowedError');
            copied.push(text);
        }
    } });
    t.after(() => {
        if (previous) Object.defineProperty(navigator, 'clipboard', previous);
        else delete navigator.clipboard;
    });
    const f = setup(t, async () => json({ receivers: [] }), {
        secure: true, href: 'https://radio.example:8443/OpenSDR/index.html?rx=123#kiwisdr'
    });
    f.picker.setSocketBlocked(true);
    f.open(); await settle();
    const warning = f.dialog.querySelector('.kiwi-access');
    warning.fire('click');
    const field = selector => f.help.querySelector(selector);
    const copy = field('.kiwi-copy-settings'), status = field('.kiwi-copy-status');
    assert.equal(field('section').hidden, false);
    assert.match(field('h3').textContent, /radio\.example:8443/);
    assert.match(copy.textContent, /Adresse der Website-Einstellungen kopieren/);
    assert.match(field('.kiwi-keys-mac').textContent, /⌘ \+ T → ⌘ \+ V → Return/);
    assert.match(field('.kiwi-keys-win').textContent, /Strg \+ T → Strg \+ V → Enter/);
    assert.deepEqual(copied, []);
    copy.fire('click'); await settle();
    assert.deepEqual(copied, ['chrome://settings/content/siteDetails?site=https%3A%2F%2Fradio.example%3A8443']);
    assert.equal(status.textContent, 'Kopiert');
    assert.equal(f.help.open, true); assert.equal(f.dialog.open, true);
    f.help.close(); warning.fire('click');
    assert.equal(status.textContent, '');
    denied = true; copy.fire('click'); await settle();
    assert.match(status.textContent, /nicht möglich/);
    assert.equal(field('.kiwi-step-tab').hidden, true);
    assert.equal(field('.kiwi-step-site').hidden, false);
    assert.match(field('.kiwi-step-site').textContent, /Reglersymbol/);
    assert.equal(copy.disabled, false);
    denied = false; copy.fire('click'); await settle();
    assert.equal(field('.kiwi-step-tab').hidden, false);
    assert.equal(field('.kiwi-step-site').hidden, true);
    assert.equal(status.textContent, 'Kopiert');
    f.picker.close();
});

test('Die lokale KiwiSDR-Datei bietet bei einer Sperre keine Chrome-Ausnahme an', async t => {
    const f = setup(t, async () => json({ receivers: [] }));
    f.picker.setSocketBlocked(true);
    f.open(); await settle();
    f.dialog.querySelector('.kiwi-access').fire('click');
    assert.equal(f.help.open, true);
    assert.equal(f.help.querySelector('section').hidden, true);
    f.picker.close();
});

test('Webseite neu laden oeffnet die Auswahl einmalig mit der letzten Region und veraendert die URL nicht', async t => {
    let reloads = 0;
    const history = { state: { existing: 42 }, replaceState(value, title, url) {
        assert.equal(url, undefined); this.state = value;
    } };
    const options = { secure: true, history, all: null, onReload: () => { reloads++; } };
    const request = async () => json({ receivers: [] });
    const f = setup(t, request, { ...options, continent: 'EU', initialSelection: { continent: 'EU', country: 'DE' } });
    f.open(); await settle();
    f.dialog.querySelector('.kiwi-refresh').fire('click'); await settle();
    assert.equal(reloads, 0);
    f.picker.setSocketBlocked(true);
    f.dialog.querySelector('.kiwi-access').fire('click');
    assert.match(f.help.innerHTML, /<button type="button" class="kiwi-step-reload">/);
    const reload = f.help.querySelector('.kiwi-step-reload');
    reload.fire('click'); reload.fire('click');
    assert.equal(reloads, 1);
    f.picker.close();
    const g = setup(t, request, options);
    assert.equal(g.picker.reopenAfterReload, true);
    assert.deepEqual(g.picker.selection(), { continent: 'EU', country: 'DE', place: '' });
    assert.deepEqual(history.state, { existing: 42 });
    assert.equal(setup(t, request, options).picker.reopenAfterReload, false);
});

test('Neuladen prueft die letzte bestaetigte eigene Adresse erneut, ohne Eingabeentwurf oder URL-Parameter', async t => {
    t.mock.method(console, 'warn', () => {});
    const history = { state: null, replaceState(value) { this.state = value; } };
    const options = { secure: true, direct: true, all: null, continent: 'manual', history, onReload: () => {} };
    const calls = [];
    const request = async url => {
        calls.push(String(url));
        if (calls.length === 1) throw new TypeError('Failed to fetch');
        return new Response('status=active\nusers=0\nusers_max=4\next_api=1');
    };
    const f = setup(t, request, { ...options, initialSelection: { continent: 'manual' } });
    f.open();
    f.dialog.querySelector('.kiwi-manual input').value = 'http://test.example:8073/radio/?test=1';
    f.dialog.querySelector('.kiwi-manual').fire('submit'); await settle();
    f.dialog.querySelector('.kiwi-manual input').value = 'http://draft.example/';
    f.dialog.querySelector('.kiwi-access').fire('click');
    f.help.querySelector('.kiwi-step-reload').fire('click');
    f.picker.close();
    const g = setup(t, request, options);
    assert.equal(g.picker.reopenAfterReload, true);
    g.picker.open(); await settle();
    assert.equal(g.dialog.querySelector('.kiwi-manual input').value, 'http://test.example:8073/radio/');
    assert.equal(g.dialog.querySelector('.kiwi-available').checked, false);
    assert.deepEqual(calls, Array(2).fill('http://test.example:8073/radio/status'));
    assert.equal(g.dialog.querySelector('.kiwi-access').hidden, true);
    assert.equal(history.state, null);
    g.picker.close();
});

test('HTTPS prueft manuelle HTTP-Adresse und verweigert Plus bei gesperrter API', async t => {
    const calls = [];
    const f = setup(t, async url => {
        calls.push(String(url));
        return new Response('status=active\nusers=0\nusers_max=4\next_api=0');
    }, { secure: true, direct: true, continent: 'manual' });
    f.open(); await settle();
    f.dialog.querySelector('.kiwi-manual input').value = 'http://test.example:8073/radio/';
    f.dialog.querySelector('.kiwi-manual').fire('submit'); await settle();
    const first = f.dialog.querySelector('tbody').children[0];
    assert.deepEqual(calls, ['http://test.example:8073/radio/status']);
    assert.equal(first.children[4].textContent, 'Externe Anwendungen gesperrt');
    assert.equal(first.children[6].children[0].disabled, true);
    f.picker.close();
});

test('Plus erst nach erfolgreicher Statuspruefung; Hinzufuegen schliesst Auswahl und uebergibt Empfaenger', async t => {
    const f = setup(t, async url => String(url).endsWith('/status') ? json({ status: 'active', users: 0, users_max: 4, ext_api: 2 }) : json({ schema: 1, receivers: rows }));
    f.open(); await settle();
    const plus = f.dialog.querySelector('tbody').children[0].children[6].children[0];
    assert.equal(plus.disabled, false); plus.fire('click');
    assert.equal(f.dialog.open, false); assert.equal(f.added[0].url, 'http://receiver.example/');
});
test('Schliessen waehrend Verzeichnisabruf verhindert spaete UI- und Statusanfragen', async t => {
    let resolve, statuses = 0;
    const deferred = new Promise(r => { resolve = r; });
    const f = setup(t, async url => { if (String(url).endsWith('/status')) statuses++; return deferred.then(() => json({ schema: 1, receivers: rows })); });
    f.open(); f.picker.close(); resolve(); await settle();
    assert.equal(f.dialog.open, false); assert.ok(statuses === 0, 'Nur die vor dem Schliessen gestarteten Pruefungen'); assert.equal(f.picker.checking, false);
});

test('Adresse und Port werden sichtbar ausgegeben; Nur fehlgeschlagene/offline Eintraege verschwinden', async t => {
    const list = [
        { url: 'http://192.0.2.10:8073', name: 'A reachable' },
        { url: 'https://receiver.example/', name: 'B busy' },
        { url: 'http://offline.example/', name: 'C offline' },
        { url: 'http://failed.example/', name: 'D failed' },
        { url: 'http://forbidden.example/', name: 'E forbidden' }
    ];
    const f = setup(t, async value => {
        const url = new URL(value), receiver = getReceiver(url);
        if (!receiver) return json({ schema: 1, receivers: list });
        if (receiver.includes('failed.example')) return new Response('unreachable', { status: 502 });
        return json({ status: 'active', users: receiver.includes('receiver.example') ? 4 : 0, users_max: 4, ext_api: receiver.includes('forbidden.example') ? 0 : 4, offline: receiver.includes('offline.example') });
    });
    f.open(); await settle();
    const visible = f.dialog.querySelector('tbody').children;
    assert.deepEqual(visible.map(row => row.children[0].textContent), ['A reachable', 'B busy', 'E forbidden']);
    assert.equal(visible[0].children[1].textContent, '192.0.2.10:8073');
    assert.equal(visible[1].children[1].textContent, 'receiver.example:443');
    assert.equal(visible[0].children[6].children[0].disabled, false);
    assert.equal(visible[1].children[6].children[0].disabled, true);
    assert.equal(f.dialog.querySelector('.kiwi-count').textContent, '1 Verfügbar · 5 geprüft · 5 in dieser Auswahl');
    f.picker.close();
});

test('Nachrueckende Empfaenger werden automatisch geprueft; Neu laden holt entfernte zurueck', async t => {
    let recovered = false, inFlight = 0, maximum = 0;
    const list = Array.from({ length: 25 }, (_, i) => ({ url: 'http://test-' + i + '.example/', name: String(i).padStart(2, '0') }));
    const seen = new Set();
    const f = setup(t, async (value, options) => {
        const url = new URL(value), receiver = getReceiver(url);
        if (!receiver) return json({ schema: 1, receivers: list });
        inFlight++; maximum = Math.max(maximum, inFlight);
        let active = true;
        const release = () => { if (active) { inFlight--; active = false; } };
        options.signal.addEventListener('abort', release, { once: true });
        await new Promise(resolve => setImmediate(resolve)); release();
        options.signal.removeEventListener('abort', release);
        options.signal.throwIfAborted();
        const index = Number(/test-(\d+)/.exec(receiver)?.[1]); seen.add(index);
        return !recovered && index < 23 ? new Response('unreachable', { status: 502 }) : json({ status: 'active', users: 0, users_max: 4, ext_api: 4 });
    });
    f.open();
    for (let i = 0; i < 5; i++) await settle();
    assert.ok(seen.has(24), 'Auch Eintrag hinter der ersten Seite wird nach dem Nachruecken geprueft');
    assert.equal(f.dialog.querySelector('tbody').children.length, 2);
    maximum = 0; recovered = true;
    f.dialog.querySelector('.kiwi-refresh').fire('click');
    for (let i = 0; i < 5; i++) await settle();
    assert.equal(f.dialog.querySelector('.kiwi-refresh').textContent, '↻ Neu laden');
    assert.equal(f.dialog.querySelector('tbody').children.length, 25);
    assert.equal(maximum, 12, 'Zwoelf parallele Abfragen auch bei mehr als zwoelf Empfaengern');
    f.picker.close();
});

for (const failure of ['network', 'overload']) test('Fehler eines HTTPS-Empfaengers verhindert keine weiteren Direktpruefungen: ' + failure, async t => {
    t.mock.method(console, 'warn', () => {});
    const calls = [];
    const f = setup(t, async value => {
        const receiver = getReceiver(value);
        if (!receiver) return json({ schema: 1, receivers: [
            ...rows, { url: 'https://bad.example/', name: 'A' }, { url: 'https://ok.example/', name: 'B' }
        ] });
        calls.push(receiver);
        if (receiver === 'https://ok.example/') return json({ status: 'active', users: 0, users_max: 4, ext_api: 2 });
        if (failure === 'network') throw new TypeError('Failed to fetch');
        return new Response('Service unavailable', { status: 503 });
    }, { secure: true, all: false });
    f.open(); await settle();
    assert.deepEqual(calls, ['https://bad.example/', 'https://ok.example/', 'http://receiver.example/']);
    const body = f.dialog.querySelector('tbody').children;
    assert.equal(body.length, 1); assert.equal(body[0].children[0].textContent, 'B');
    assert.equal(body[0].children[6].children[0].disabled, false);
    assert.equal(f.picker.checking, false); f.picker.close();
});

test('Erst Kontinent auswaehlen, dann Verzeichnis laden und ausschliesslich passende Empfaenger pruefen', async t => {
    const requests = [], checked = [];
    const list = [{ url: 'http://eu.example/', name: 'Europe', gps: [48, 8] },
        { url: 'http://sa.example/', name: 'South America', gps: [-27.3, -58.55] },
        { url: 'http://unknown.example/', name: 'Unknown' }];
    const f = setup(t, async value => {
        requests.push(String(value)); const receiver = getReceiver(value);
        if (!receiver) return json({ schema: 1, receivers: list });
        checked.push(receiver); return json({ status: 'active', users: 0, users_max: 4, ext_api: 4 });
    }, { all: false, continent: 'EU', saved: [{ url: 'http://eu.example/', name: 'Saved without GPS' }] });
    f.picker.open(); await settle(); assert.equal(requests.length, 0);
    assert.equal(f.dialog.querySelector('.kiwi-table-scroll').hidden, true);
    const select = f.dialog.querySelector('.kiwi-continent'); select.value = 'EU'; select.fire('change'); await settle();
    assert.deepEqual([...new Set(checked)], ['http://eu.example/']);
    assert.equal(f.dialog.querySelector('tbody').children[0].children[0].textContent, 'Europe');
    checked.length = 0; select.value = 'SA'; select.fire('change'); await settle();
    assert.deepEqual([...new Set(checked)], ['http://sa.example/']);
    assert.equal(f.dialog.querySelector('tbody').children[0].children[0].textContent, 'South America');
    f.picker.close();
});

test('Alle Empfaenger werden ohne weiteren Klick geprueft und in einer durchgehenden Liste angezeigt', async t => {
    const list = Array.from({ length: 100 }, (_, i) => ({ url: 'http://receiver-' + i + '.example/', name: String(i).padStart(3, '0') }));
    const checked = [];
    const f = setup(t, async value => {
        const receiver = getReceiver(value);
        if (!receiver) return json({ schema: 1, receivers: list });
        const index = Number(/receiver-(\d+)/.exec(receiver)[1]); checked.push(index);
        return json({ status: 'active', users: index < 12 ? 4 : 0, users_max: 4, ext_api: 4 });
    }, { all: false });
    f.open(); for (let i = 0; i < 8; i++) await settle();
    assert.equal(f.dialog.querySelector('tbody').children.length, 88);
    assert.equal(f.dialog.querySelector('tbody').children[0].children[0].textContent, '012');
    assert.equal(new Set(checked).size, 100);
    assert.equal(f.dialog.querySelector('tbody').children.at(-1).children[0].textContent, '099');
    f.dialog.querySelector('.kiwi-available').checked = false; f.dialog.querySelector('.kiwi-available').fire('change'); await settle();
    assert.equal(f.dialog.querySelector('tbody').children[0].children[0].textContent, '000');
    assert.equal(f.dialog.querySelector('tbody').children.length, 100); f.picker.close();
});

test('Direkte Browserfehler mit URL, Port und Ursache protokollieren', async t => {
    const warnings = []; t.mock.method(console, 'warn', (...args) => warnings.push(args));
    let requests = 0;
    const list = Array.from({ length: 150 }, (_, i) => ({ url: 'http://missing-' + i + '.example/', name: String(i).padStart(3, '0') }));
    const f = setup(t, async value => {
        if (!getReceiver(value)) return json({ schema: 1, receivers: list });
        requests++;
        throw new TypeError('Failed to fetch');
    }, { all: false });
    f.open(); for (let i = 0; i < 20; i++) await settle();
    assert.equal(warnings.length, 150); assert.equal(requests, 150); assert.equal(f.picker.checking, false);
    const [message, details] = warnings.find(([message]) => message.includes('http://missing-0.example:80'));
    assert.ok(message.includes('http://missing-0.example:80'));
    assert.equal(details.reason, 'Failed to fetch'); assert.equal(details.host, 'missing-0.example'); assert.equal(details.port, 80);
    assert.equal(details.resolvedIps, undefined);
    f.picker.close();
});


test('Verfuegbar ist standardmaessig aktiv und filtert auch die Ortsauswahl; Umschalten setzt ausgeblendeten Ort zurueck', async t => {
    t.mock.method(console, 'warn', () => {});
    const list = [
        { url: 'http://free.example/', loc: 'Berlin Germany', gps: [52.5, 13.4] },
        { url: 'http://busy.example/', loc: 'Hamburg Germany', gps: [53.5, 10] },
        { url: 'http://gone.example/', loc: 'Bonn Germany', gps: [50.7, 7.1] }
    ];
    const f = setup(t, async value => {
        const receiver = getReceiver(value);
        if (!receiver) return json({ schema: 1, receivers: list });
        if (receiver.includes('gone.')) return json({ error: 'upstream_timeout' });
        return json({ status: 'active', users: receiver.includes('busy.') ? 4 : 0, users_max: 4, ext_api: 2 });
    }, { all: null, initialSelection: { continent: 'EU', country: 'DE', place: '' } });
    const control = f.dialog.querySelector('.kiwi-available'), place = f.dialog.querySelector('.kiwi-place');
    assert.equal(control.checked, true);
    f.picker.open(); await settle();
    assert.deepEqual(place.children.map(option => option.textContent), ['Alle', 'Berlin']);
    assert.equal(f.dialog.querySelector('tbody').children.length, 1);
    control.checked = false; control.fire('change'); await settle();
    assert.deepEqual(place.children.map(option => option.textContent), ['Alle', 'Berlin', 'Hamburg']);
    place.value = 'hamburg'; place.fire('change'); await settle();
    assert.equal(f.picker.selection().place, 'Hamburg Germany');
    control.checked = true; control.fire('change'); await settle();
    assert.equal(place.value, ''); assert.equal(f.selections.at(-1).place, '');
    assert.deepEqual(place.children.map(option => option.textContent), ['Alle', 'Berlin']);
    assert.equal(f.dialog.querySelector('tbody').children.length, 1); f.picker.close();
});

test('Gespeicherter Ort bleibt waehrend Pruefung erhalten; ohne verfuegbaren Empfaenger werden weitere Orte geprueft', async t => {
    let resolve;
    const f = setup(t, async value => {
        const receiver = getReceiver(value);
        if (!receiver) return json({ schema: 1, receivers: [
            { url: 'http://busy.example/', loc: 'Berlin Germany', gps: [52.5, 13.4] },
            { url: 'http://free.example/', loc: 'Hamburg Germany', gps: [53.5, 10] }
        ] });
        if (receiver.includes('busy.')) await new Promise(r => { resolve = r; });
        return json({ status: 'active', users: receiver.includes('busy.') ? 4 : 0, users_max: 4, ext_api: 2 });
    }, { all: null, initialSelection: { continent: 'EU', country: 'DE', place: 'Berlin Germany' } });
    f.picker.open(); await settle();
    const place = f.dialog.querySelector('.kiwi-place');
    assert.equal(place.value, 'berlin'); assert.equal(place.children[1].disabled, true);
    resolve(); await settle();
    assert.equal(f.picker.selection().place, '');
    assert.deepEqual(place.children.map(option => option.textContent), ['Alle', 'Hamburg']);
    assert.equal(f.dialog.querySelector('tbody').children.length, 1); f.picker.close();
});

test('Browserregion belegt Kontinent und Land vor; Auswahl bleibt ueber Schliessen und Oeffnen erhalten', async t => {
    const checked = [], list = [
        { url: 'http://de.example/', name: 'Germany', gps: [48, 8] },
        { url: 'http://fr.example/', name: 'France', gps: [48.86, 2.35] },
        { url: 'http://us.example/', name: 'USA', gps: [40.7, -74] }
    ];
    const f = setup(t, async value => {
        const receiver = getReceiver(value);
        if (!receiver) return json({ schema: 1, receivers: list });
        checked.push(receiver); return json({ status: 'active', users: 0, users_max: 4, ext_api: 4 });
    }, { languages: ['de-DE'] });
    f.picker.open(); await settle();
    assert.deepEqual(f.picker.selection(), { continent: 'EU', country: 'DE', place: '' });
    assert.deepEqual(checked, ['http://de.example/']);
    assert.equal(f.dialog.querySelector('.kiwi-country').children[0].textContent, 'Alle');
    const country = f.dialog.querySelector('.kiwi-country'); country.value = 'FR'; country.fire('change'); await settle();
    assert.deepEqual(checked, ['http://de.example/', 'http://fr.example/']);
    assert.deepEqual(f.selections.at(-1), { continent: 'EU', country: 'FR', place: '' });
    f.picker.close(); f.picker.open(); await settle();
    assert.equal(country.value, 'FR'); assert.equal(checked.at(-1), 'http://fr.example/');
    country.value = ''; country.fire('change'); await settle();
    assert.equal(f.dialog.querySelector('tbody').children.length, 2);
    assert.ok(!checked.includes('http://us.example/')); f.picker.close();
});

test('Ortsauswahl aus Verbindungen gruppiert Standorte, filtert Pruefung und Liste und bleibt gespeichert', async t => {
    const checked = [], list = [
        { url: 'http://freiburg1.example/', name: 'Freiburg 1', loc: 'Freiburg im Breisgau', gps: [48, 8] },
        { url: 'http://freiburg2.example/', name: 'Freiburg 2', loc: '  freiburg   im breisgau ', gps: [48, 8] },
        { url: 'http://berlin.example/', name: 'Berlin', loc: 'Berlin', gps: [52.5, 13.4] },
        { url: 'http://missing-place.example/', name: 'Ohne Ort', gps: [48, 8] },
        { url: 'http://paris.example/', name: 'Paris', loc: 'Paris, France', gps: [48.86, 2.35] },
        { url: 'http://ny.example/', name: 'NY', loc: 'New York', gps: [40.7, -74] }
    ];
    const f = setup(t, async value => {
        const receiver = getReceiver(value);
        if (!receiver) return json({ schema: 1, receivers: list });
        checked.push(receiver); return json({ status: 'active', users: 0, users_max: 4, ext_api: 4 });
    }, { initialSelection: { continent: 'EU', country: 'DE', place: 'Freiburg im Breisgau' } });
    const place = f.dialog.querySelector('.kiwi-place'), country = f.dialog.querySelector('.kiwi-country'), continent = f.dialog.querySelector('.kiwi-continent');
    const options = () => place.children.map(option => option.textContent);
    const select = async (control, value) => { control.value = value; control.fire('change'); await settle(); };
    f.picker.open(); await settle();
    assert.deepEqual(options(), ['Alle', 'Berlin', 'Freiburg im Breisgau']);
    assert.deepEqual(checked.sort(), ['http://freiburg1.example/', 'http://freiburg2.example/']);
    assert.equal(f.dialog.querySelector('tbody').children.length, 2);
    assert.match(f.dialog.querySelector('.kiwi-count').textContent, /^2 Verfügbar · 2 geprüft · 2 /);
    await select(place, 'berlin');
    assert.equal(f.dialog.querySelector('tbody').children.length, 1);
    assert.equal(f.selections.at(-1).place, 'Berlin');
    f.picker.close(); f.picker.open(); await settle();
    assert.equal(place.value, 'berlin'); assert.equal(checked.at(-1), 'http://berlin.example/');
    await select(place, '');
    assert.equal(f.dialog.querySelector('tbody').children.length, 4, 'Alle schliesst Empfaenger ohne Standorttext ein');
    await select(country, 'FR');
    assert.equal(f.picker.selection().place, ''); assert.deepEqual(options(), ['Alle', 'Paris']);
    await select(place, 'paris');
    await select(continent, 'NA');
    assert.deepEqual(f.picker.selection(), { continent: 'NA', country: '', place: '' });
    assert.deepEqual(options(), ['Alle', 'New York']);
    await select(continent, 'manual');
    assert.equal(place.disabled, true); assert.equal(place.value, ''); f.picker.close();
});

test('Gekuerzte Ortsnamen gruppieren Schreibweisen; gespeicherte Originalnamen filtern weiterhin richtig', async t => {
    const checked = [], list = [
        { url: 'http://first.example/', name: 'A', loc: 'Berlin, Germany', gps: [52.5, 13.4] },
        { url: 'http://second.example/', name: 'B', loc: 'Berlin, Deutschland', gps: [52.5, 13.4] },
        { url: 'http://third.example/', name: 'C', loc: 'Berlin', gps: [52.5, 13.4] },
        { url: 'http://other.example/', name: 'D', loc: 'Hamburg, Germany', gps: [53.5, 10] }
    ];
    const f = setup(t, async value => {
        const receiver = getReceiver(value);
        if (!receiver) return json({ schema: 1, receivers: list });
        checked.push(receiver); return json({ status: 'active', users: 0, users_max: 4, ext_api: 4 });
    }, { initialSelection: { continent: 'EU', country: 'DE', place: 'Berlin, Germany' } });
    f.picker.open(); await settle();
    const place = f.dialog.querySelector('.kiwi-place'), country = f.dialog.querySelector('.kiwi-country');
    assert.deepEqual(place.children.map(option => option.textContent), ['Alle', 'Berlin', 'Hamburg']);
    assert.equal(place.value, 'berlin'); assert.equal(checked.length, 3);
    assert.equal(f.picker.selection().place, 'Berlin, Germany');
    assert.equal(f.dialog.querySelector('tbody').children.length, 3);
    place.value = 'hamburg'; place.fire('change'); await settle();
    assert.equal(f.picker.selection().place, 'Hamburg, Germany');
    f.picker.close(); f.picker.open(); await settle(); assert.equal(place.value, 'hamburg');
    country.value = ''; country.fire('change'); await settle();
    assert.deepEqual(place.children.map(option => option.textContent), ['Alle', 'Berlin', 'Berlin, Deutschland', 'Berlin, Germany', 'Hamburg, Germany']);
    f.picker.close();
});

test('Ortswechsel bricht laufende Pruefungen ab und verwirft spaete Ergebnisse des alten Orts', async t => {
    const pending = [], list = [
        ...Array.from({ length: 4 }, (_, i) => ({ url: `http://old-${i}.example/`, loc: 'Berlin', gps: [52.5, 13.4] })),
        { url: 'http://new.example/', name: 'Freiburg', loc: 'Freiburg', gps: [48, 8] }
    ];
    const f = setup(t, async (value, options) => {
        const receiver = getReceiver(value);
        if (!receiver) return json({ schema: 1, receivers: list });
        const result = () => json({ status: 'active', users: 0, users_max: 4, ext_api: 4 });
        if (receiver.includes('new.')) return result();
        return new Promise(resolve => pending.push({ signal: options.signal, resolve: () => resolve(result()) }));
    }, { initialSelection: { continent: 'EU', country: 'DE', place: 'Berlin' } });
    f.picker.open(); await settle(); assert.equal(pending.length, 4);
    const place = f.dialog.querySelector('.kiwi-place'); place.value = 'freiburg'; place.fire('change'); await settle();
    assert.ok(pending.every(item => item.signal.aborted));
    pending.forEach(item => item.resolve()); await settle();
    assert.equal(pending.length, 4); assert.equal(f.picker.checking, false);
    assert.equal(f.dialog.querySelector('tbody').children[0].children[0].textContent, 'Freiburg\nFreiburg');
    assert.match(f.dialog.querySelector('.kiwi-count').textContent, /^1 Verfügbar · 1 geprüft · 1 /);
    f.picker.close();
});

test('Gespeichertes Alle ueberschreibt Browserland; Schliessen bricht laufende Statuspruefungen ab', async t => {
    const signals = [];
    const f = setup(t, async (value, options) => {
        if (!getReceiver(value)) return json({ schema: 1, receivers: Array.from({ length: 10 }, (_, i) => ({ url: `http://rx-${i}.example/`, gps: [48, 8] })) });
        signals.push(options.signal);
        return new Promise((resolve, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true }));
    }, { initialSelection: { continent: 'EU', country: '', place: '' }, languages: ['en-US'] });
    f.picker.open(); await settle();
    assert.deepEqual(f.picker.selection(), { continent: 'EU', country: '', place: '' });
    assert.equal(signals.length, 10); f.picker.close(); await settle();
    assert.ok(signals.every(signal => signal.aborted)); assert.equal(signals.length, 10); assert.equal(f.picker.checking, false);
});


test('Reine Laender entfallen nur aus der Ortsauswahl; fehlende Laufzeiten bleiben beim Sortieren am Ende', async t => {
    const list = [
        { url: 'http://slow.example/', name: 'Slow', loc: 'Germany', gps: [52.5, 13.4] },
        { url: 'http://fast.example/', name: 'Fast', loc: 'Berlin Deutschland', gps: [52.5, 13.4] },
        { url: 'http://old.example/', name: 'Old relay', loc: 'Deutschland', gps: [52.5, 13.4] }
    ];
    const f = setup(t, async value => {
        const receiver = getReceiver(value);
        if (!receiver) return json({ schema: 1, receivers: list });
        return json({ status: 'active', users: 0, users_max: 4, ext_api: 2,
            latencyMs: receiver.includes('slow.') ? 100 : receiver.includes('fast.') ? 9 : undefined });
    }, { initialSelection: { continent: 'EU', country: 'DE', place: 'Germany' } });
    f.picker.open(); await settle();
    const place = f.dialog.querySelector('.kiwi-place'), body = f.dialog.querySelector('tbody');
    assert.equal(f.picker.selection().place, '');
    assert.deepEqual(place.children.map(option => option.textContent), ['Alle', 'Berlin']);
    f.dialog.querySelector('th5').firstChild.fire('click');
    assert.deepEqual(body.children.map(row => row.children[5].textContent), ['9 ms', '100 ms', '—']);
    f.dialog.querySelector('th5').firstChild.fire('click');
    assert.deepEqual(body.children.map(row => row.children[5].textContent), ['100 ms', '9 ms', '—']);
    const country = f.dialog.querySelector('.kiwi-country'); country.value = ''; country.fire('change'); await settle();
    assert.deepEqual(place.children.map(option => option.textContent), ['Alle', 'Berlin Deutschland']);
    assert.equal(body.children.length, 3); f.picker.close();
});

test('Jede Datenspalte sortiert auf- und absteigend; Zeilen werden beim Umsortieren wiederverwendet', async t => {
    const list = [
        { url: 'http://receiver10.example/', name: 'Zulu', bands: [2000000, 10000000] },
        { url: 'http://receiver2.example/', name: 'Alpha', bands: [1000000, 30000000] },
        { url: 'http://receiver1.example/', name: 'Mitte', bands: [1000000, 20000000] }
    ];
    const f = setup(t, async value => {
        const receiver = getReceiver(value);
        if (!receiver) return json({ schema: 1, receivers: list });
        return json({ status: 'active', users: receiver.includes('receiver10.') ? 4 : receiver.includes('receiver2.') ? 1 : 0,
            users_max: 4, latencyMs: receiver.includes('receiver10.') ? 100 : receiver.includes('receiver2.') ? 9 : 50, ext_api: receiver.includes('receiver1.') ? 0 : 4 });
    });
    f.open(); await settle();
    const body = f.dialog.querySelector('tbody'), original = new Set(body.children);
    const names = () => body.children.map(row => row.children[0].textContent);
    const sort = index => f.dialog.querySelector('th' + index).firstChild.fire('click');
    assert.deepEqual(names(), ['Alpha', 'Mitte', 'Zulu']);
    assert.deepEqual(body.children.map(row => row.children[5].textContent), ['9 ms', '50 ms', '100 ms']);
    sort(0); assert.deepEqual(names(), ['Zulu', 'Mitte', 'Alpha']);
    sort(0); assert.deepEqual(names(), ['Alpha', 'Mitte', 'Zulu']);
    for (const [index, ascending] of [[1, ['Mitte', 'Alpha', 'Zulu']], [2, ['Mitte', 'Alpha', 'Zulu']],
        [3, ['Zulu', 'Alpha', 'Mitte']], [4, ['Zulu', 'Mitte', 'Alpha']], [5, ['Alpha', 'Mitte', 'Zulu']]]) {
        sort(index); assert.deepEqual(names(), ascending); assert.equal(f.dialog.querySelector('th' + index).attributes['aria-sort'], 'ascending');
        sort(index); assert.deepEqual(names(), ascending.toReversed()); assert.equal(f.dialog.querySelector('th' + index).attributes['aria-sort'], 'descending');
    }
    assert.ok(body.children.every(row => original.has(row)), 'Status/Sortierung ersetzt keine Zeilenelemente');
    f.picker.close();
});

test('Einzelne Fehler trotz lesbarem HTTP-Status und fehlende API-Freigabe melden keine Browsersperre', async t => {
    t.mock.method(console, 'warn', () => {});
    const list = Array.from({ length: 5 }, (_, i) => ({ url: 'http://rx-' + i + '.example/' }));
    const f = setup(t, async url => {
        if (!getReceiver(url)) return json({ receivers: list });
        if (String(url).includes('rx-4')) return new Response('status=active\nusers=0\nusers_max=4\next_api=0');
        throw new TypeError('Failed to fetch');
    }, { secure: true, direct: true });
    f.open(); await settle();
    assert.equal(f.dialog.querySelector('.kiwi-access').hidden, true);
    f.picker.close();
});

test('Nur eine durchgesetzte CSP fuer einen geprueften Empfaenger zeigt eine rote Warnung', async t => {
    t.mock.method(console, 'warn', () => {});
    const f = setup(t, async url => {
        if (!getReceiver(url)) return json({ receivers: rows });
        throw new TypeError('Failed to fetch');
    }, { secure: true, direct: true });
    f.open(); await settle();
    const warn = f.dialog.querySelector('.kiwi-access');
    const event = { effectiveDirective: 'connect-src', blockedURI: rows[0].url, disposition: 'enforce' };
    document.fire('securitypolicyviolation', { ...event, disposition: 'report' });
    document.fire('securitypolicyviolation', { ...event, blockedURI: 'http://unrelated.example/' });
    assert.equal(warn.dataset.level, 'possible');
    document.fire('securitypolicyviolation', event);
    assert.equal(warn.dataset.level, 'blocked');
    warn.fire('click'); assert.match(f.help.querySelector('.kiwi-access-reason').textContent, /CSP/);
    assert.equal(f.help.querySelector('section').hidden, true);
    f.picker.close(); assert.equal(f.help.open, false);
    assert.equal(document.listeners.securitypolicyviolation.length, 0);
});

test('SecurityError und gesperrte WebSockets unterscheiden sich von einem blossen Verbindungsfehler', async t => {
    t.mock.method(console, 'warn', () => {});
    const f = setup(t, async url => {
        if (!getReceiver(url)) return json({ receivers: rows });
        throw new DOMException('Denied', 'SecurityError');
    }, { secure: true, direct: true });
    f.open(); await settle();
    const warning = f.dialog.querySelector('.kiwi-access');
    assert.equal(warning.hidden, false); assert.equal(warning.dataset.level, 'blocked');
    assert.match(f.help.querySelector('.kiwi-access-reason').textContent, /Sicherheitsgründen/);
    f.picker.close(); f.picker.setSocketBlocked(true);
    f.open(); await settle();
    assert.match(f.help.querySelector('.kiwi-access-reason').textContent, /WebSocket/);
    f.picker.close();
});

test('Drei Sekunden fuer Listen, zehn fuer manuelle Pruefung, Zeitablauf ist keine Browsersperre', async t => {
    t.mock.method(console, 'warn', () => {});
    const limits = [];
    t.mock.method(AbortSignal, 'timeout', limit => {
        limits.push(limit);
        return limit === 3000 ? AbortSignal.abort(new DOMException('Time', 'TimeoutError')) : new AbortController().signal;
    });
    const f = setup(t, async url => {
        if (!getReceiver(url)) return json({ receivers: rows });
        return new Response('status=active\nusers=0\nusers_max=4\next_api=1');
    }, { secure: true, direct: true });
    f.open(); await settle();
    assert.ok(limits.includes(3000)); assert.equal(f.dialog.querySelector('.kiwi-access').hidden, true);
    f.dialog.querySelector('.kiwi-manual input').value = 'http://receiver.example/';
    f.dialog.querySelector('.kiwi-manual').fire('submit'); await settle();
    assert.ok(limits.includes(10000)); assert.equal(f.dialog.querySelector('tbody').children[0].children[4].textContent, 'Verfügbar');
    f.picker.close();
});
