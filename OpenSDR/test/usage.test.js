import test from 'node:test';
import assert from 'node:assert/strict';
import { trackAppWindow } from '../src/usage.js';

function setup(url = 'https://opensdr.io/OpenSDR/index.html') {
    const win = new EventTarget(), document = new EventTarget();
    const timers = new Set(), calls = [];
    document.body = { dataset: {} };
    document.documentElement = { hasAttribute: () => false };
    Object.assign(win, {
        document, location: new URL(url), top: win, crypto: globalThis.crypto,
        setInterval(fn,ms) { assert.equal(ms,45000); timers.add(fn); return fn; },
        clearInterval(fn) { timers.delete(fn); },
        async fetch(endpoint, options) {
            assert.equal(endpoint.href,'https://opensdr.io/usage.php');
            calls.push({ options, ...JSON.parse(options.body) });
            return Response.json({active:1,total:1});
        }
    });
    return { win, timers, calls };
}

test('Nur das Hauptfenster registriert einen App-Start, Rueckkehr aus dem Cache erzeugt keinen zweiten', async () => {
    const { win, timers, calls } = setup();
    trackAppWindow(win);
    await Promise.resolve();
    win.dispatchEvent(new Event('pageshow'));
    assert.equal(calls.length,1);
    assert.equal(timers.size,1);
    [...timers][0]();
    win.dispatchEvent(new Event('pagehide'));
    assert.equal(timers.size,0);
    win.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true}));
    assert.deepEqual(calls.map(c=>c.action),['start','live','end','live']);
    assert.deepEqual(calls.map(c=>c.seq),[1,2,3,4]);
    assert.equal(new Set(calls.map(c=>c.id)).size,1);
    assert.match(calls[0].id,/^[a-f0-9]{32}$/);
    assert.ok(calls[2].options.keepalive);
    for (const {options} of calls) {
        assert.equal(options.credentials,'omit');
        assert.equal(options.referrerPolicy,'no-referrer');
        assert.deepEqual(Object.keys(JSON.parse(options.body)).sort(),['action','id','seq']);
    }
    const second = setup();
    trackAppWindow(second.win);
    assert.notEqual(second.calls[0].id,calls[0].id);
});

test('Ausgekoppelte Fenster, lokale Dateien und eingebettete Ansichten melden keinen App-Start', () => {
    for (const kind of ['popup','kiwi','file','iframe']) {
        const { win,timers,calls } = setup(kind==='file'?'file:///local/OpenSDR/index.html':undefined);
        if (kind==='popup') win.document.body.dataset.opensdrWindow='popup';
        if (kind==='kiwi') win.document.documentElement.hasAttribute=()=>true;
        if (kind==='iframe') win.top={};
        trackAppWindow(win);
        assert.equal(calls.length,0);
        assert.equal(timers.size,0);
    }
});

test('Eine statische Installation stoppt weitere Anfragen nach dem ersten Versuch', async () => {
    const { win,timers } = setup();
    win.fetch = async () => new Response('', {status:404});
    trackAppWindow(win);
    await Promise.resolve();
    assert.equal(timers.size,0);
});
