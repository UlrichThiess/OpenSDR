import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../../', import.meta.url);
const website = readFileSync(new URL('index.html', root), 'utf8');
const app = readFileSync(new URL('OpenSDR/index.html', root), 'utf8');
const scripts = [...website.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(match => match[1]);

test('Alle Startbuttons oeffnen das Programm relativ zur Webseite', () => {
    const buttons = [...website.matchAll(/<a\b[^>]*\bdata-app-launch\b[^>]*>/g)];
    assert.equal(buttons.length, 3);
    for (const [tag] of buttons) {
        const href = tag.match(/\bhref="([^"]+)"/)[1];
        assert.equal(href, './OpenSDR/index.html');
        for (const base of ['https://opensdr.io/index.html', 'https://example.org/radio/index.html', 'file:///Users/example/OpenSDR/index.html']) {
            assert.equal(new URL(href, base).href, base.replace(/index\.html$/, 'OpenSDR/index.html'));
        }
    }
});

test('Webseite, Programm und Lizenzseite finden ihre lokalen Dateien', () => {
    for (const [path, html] of [['index.html', website], ['OpenSDR/index.html', app], ['OpenSDR/licenses.html', readFileSync(new URL('OpenSDR/licenses.html', root), 'utf8')]]) {
        const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, tag => tag.slice(0, tag.indexOf('>') + 1));
        for (const [, href] of markup.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
            if (/^(?:[a-z][a-z\d+.-]*:|#|\/\/)/i.test(href)) continue;
            assert.ok(!href.startsWith('/'), `${path}: ${href} muss relativ bleiben`);
            const target = new URL(href, new URL(path, root));
            assert.ok(statSync(fileURLToPath(target)).isFile(), `${path}: ${href}`);
        }
    }
    assert.match(app, /src="\.\/assets\/app\.js"/);
    assert.ok(!website.includes('src="./assets/app.js"'));
});

test('Die eingebetteten Website-Skripte sind gueltiges JavaScript', () => {
    assert.equal(scripts.length, 3);
    scripts.forEach(script => new vm.Script(script));
});

test('Browsersprache und Texte sind fuer DE, EN, FR und IT vorhanden', () => {
    const context = vm.createContext({ window: {} });
    vm.runInContext(scripts.find(script => script.includes('window.OpenSDRCopy =')), context);
    const { OpenSDRCopy: copy, OpenSDRLanguage: language } = context.window;
    const keys = [...website.matchAll(/data-i18n(?:-aria)?="([^"]+)"/g)].map(match => match[1]);
    for (const code of ['de', 'en', 'fr', 'it']) {
        assert.equal(language([`${code}-CH`]), code);
        for (const key of keys) assert.equal(typeof copy[code][key], 'string', `${code}: ${key}`);
    }
    assert.equal(language(['es', 'fr-CH', 'de']), 'fr');
    assert.equal(language(['es']), 'en');
});

test('Browserpruefung erkennt WebUSB und sperrt keine Geraete auf', () => {
    const source = scripts.find(script => script.includes('function detectBrowser'));
    const detector = source.slice(source.indexOf('function detectBrowser'), source.indexOf('    function renderBrowserStatus'));
    const detect = vm.runInNewContext(`(${detector})`);
    const env = {
        AudioContext() {}, Worker() {}, WebAssembly: { compile() {} }, isSecureContext: true,
        navigator: { usb: { requestDevice() { assert.fail('Keine USB-Freigabe auf der Webseite'); } } },
    };
    assert.equal(detect(env), 'ready');
    assert.equal(detect({ ...env, navigator: {} }), 'noUsb');
    assert.equal(detect({ ...env, isSecureContext: false }), 'insecure');
    assert.equal(detect({ ...env, AudioContext: undefined }), 'unsupported');
    assert.equal(detect({ ...env, document: { permissionsPolicy: { allowsFeature: () => false } } }), 'blocked');
});
