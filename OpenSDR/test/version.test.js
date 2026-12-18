import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_VERSION, APP_VERSION_URL, RELEASE_API, RELEASES_URL, compareVersions, versionParts, versionUrl, checkForUpdate } from '../src/version.js';
import { initVersionCheck } from '../src/version-view.js';

const release = (tag_name, extra = {}) => ({ tag_name, draft: false, prerelease: false, published_at: '2026-12-06T18:00:00Z', ...extra });
const response = (body, status = 200) => ({ status, ok: status === 200, json: async () => body });

test('Release-Versionen werden numerisch verglichen, auch zweistellige und alte kurze Nummern', () => {
    assert.equal(compareVersions('v2.10.0', '2.9.9'), 1);
    assert.equal(compareVersions('2.1', 'v2.1.0'), 0);
    assert.equal(compareVersions('2.1.1', '2.1.0'), 1);
    assert.equal(compareVersions('2.9.9', '3.0.0'), -1);
    for (const value of ['2.1.0-rc.1', '2.1.0+build', '2.01.0', '2.1.0.01', '2.1.0.1.1', 'latest', '2', null, '2.1.0/../../', '9007199254740992.1.0']) {
        assert.equal(versionParts(value), null);
    }
});

test('Vierstellige Zwischenstaende werden numerisch verglichen und erkennen das naechste Release', async () => {
    assert.deepEqual(versionParts('v2.2.6.1'), [2, 2, 6, 1]);
    assert.equal(compareVersions('2.2.6.10', '2.2.6.9'), 1);
    assert.equal(compareVersions('2.2.6.1', '2.2.6'), 1);
    assert.equal(compareVersions('2.2.7', '2.2.6.99'), 1);
    for (const [tag, status] of [['v2.2.6', 'ahead'], ['v2.2.7', 'available'], ['v3.0.0', 'available']]) {
        assert.equal((await checkForUpdate({ currentVersion: '2.2.6.1', fetchImpl: async () => response(release(tag)) })).status, status);
    }
    assert.equal(APP_VERSION_URL, APP_VERSION.split('.').length === 4
        ? 'https://github.com/UlrichThiess/OpenSDR/tree/develop' : `${RELEASES_URL}/tag/v${APP_VERSION}`);
});

test('Entwicklungsstaende verlinken develop, stabile Versionen den passenden Release-Tag', () => {
    assert.equal(versionUrl('2.3.0.1'), 'https://github.com/UlrichThiess/OpenSDR/tree/develop');
    assert.equal(versionUrl('2.3.0'), RELEASES_URL + '/tag/v2.3.0');
});

test('Nur ein neueres veroeffentlichtes Release liefert einen sicheren Update-Link', async () => {
    let request;
    const result = await checkForUpdate({ currentVersion: '2.1.0', fetchImpl: async (url, options) => {
        request = { url, options };
        return response(release('v3.0.0', { html_url: 'https://untrusted.example/' }));
    } });
    assert.deepEqual(result, { status: 'available', version: '3.0.0', url: `${RELEASES_URL}/tag/v3.0.0` });
    assert.equal(request.url, RELEASE_API);
    assert.equal(request.options.credentials, 'omit');
    assert.equal(request.options.referrerPolicy, 'no-referrer');
    assert.equal(request.options.cache, 'no-cache');
    for (const [tag, status] of [['v2.1.0', 'current'], ['v2.0.0', 'ahead']]) {
        assert.equal((await checkForUpdate({ currentVersion: '2.1.0', fetchImpl: async () => response(release(tag)) })).status, status);
    }
});

test('Entwuerfe, Vorabversionen und ungueltige Antworten sind keine Updates', async () => {
    for (const data of [null, {}, release('v3.0.0', { draft: true }), release('v3.0.0', { prerelease: true }),
        release('v3.0.0-rc.1'), release('v3.0.0.1'), release('v3.0.0', { published_at: null }), release('https://untrusted.example/')]) {
        assert.deepEqual(await checkForUpdate({ fetchImpl: async () => response(data) }), { status: 'unavailable' });
    }
});

test('Fehlendes Release, API-Limit, Offline und kaputtes JSON werden nicht als aktuell gemeldet', async () => {
    for (const [status, expected] of [[404, 'unreleased'], [403, 'unavailable'], [429, 'unavailable'], [500, 'unavailable']]) {
        assert.equal((await checkForUpdate({ fetchImpl: async () => response(null, status) })).status, expected);
    }
    for (const fetchImpl of [async () => { throw new TypeError('offline'); }, async () => ({ ok: true, json: async () => { throw new SyntaxError('json'); } })]) {
        assert.deepEqual(await checkForUpdate({ fetchImpl }), { status: 'unavailable' });
    }
});

test('Eine haengende Versionsabfrage wird nach dem Zeitlimit abgebrochen', async () => {
    let signal;
    const result = await checkForUpdate({ timeoutMs: 5, fetchImpl: (_, options) => new Promise((resolve, reject) => {
        signal = options.signal;
        signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }) });
    assert.equal(signal.aborted, true);
    assert.deepEqual(result, { status: 'unavailable' });
});

function element() {
    return { hidden: true, textContent: '', attributes: {}, handlers: {},
        setAttribute(name, value) { this.attributes[name] = value; },
        removeAttribute(name) { delete this[name]; delete this.attributes[name]; },
        addEventListener(name, handler) { this.handlers[name] = handler; }
    };
}

test('Kopfzeile zeigt die lokale Version und erlaubt nach automatischer Pruefung einen neuen Versuch', async () => {
    const version = element(), button = element(), update = element();
    let finish, calls = 0;
    const refresh = initVersionCheck({ version, button, update, check: () => { calls++; return new Promise(resolve => { finish = resolve; }); } });
    assert.equal(version.textContent, `v${APP_VERSION}`);
    assert.equal(version.href, APP_VERSION_URL);
    assert.equal(button.disabled, true);
    assert.equal(button.hidden, false);
    await refresh();
    assert.equal(calls, 1);
    finish({ status: 'available', version: '3.0.0', url: `${RELEASES_URL}/tag/v3.0.0` });
    await Promise.resolve();
    assert.equal(update.hidden, false);
    assert.equal(update.textContent, 'Version 3.0.0 verfügbar');
    assert.equal(update.href, `${RELEASES_URL}/tag/v3.0.0`);
    assert.equal(button.disabled, false);
    assert.equal(button.hidden, true);
    const retry = refresh();
    finish({ status: 'unavailable' }); await retry;
    assert.equal(button.textContent, 'Prüfung nicht möglich');
    assert.equal(button.hidden, false);
    assert.equal(update.hidden, true);
    assert.equal(update.href, undefined);
    assert.equal(calls, 2);
    const retryAgain = button.handlers.click();
    finish({ status: 'current' }); await retryAgain;
    assert.equal(button.textContent, 'Aktuell');
    assert.equal(button.disabled, false);
});
