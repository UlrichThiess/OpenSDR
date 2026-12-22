import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initBrandLinks } from '../src/brand-links.js';

const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

class Target {
    listeners = {};
    addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
    fire(name, event = {}) { for (const fn of this.listeners[name] || []) fn({ target: this, ...event }); }
}
function fixture(t, { enabled = true, protocol = 'https:', href = '/' } = {}) {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const doc = new Target(), group = new Target(), button = new Target(), help = new Target();
    const panel = new Target(), link = new Target();
    const home = { href, getAttribute() { return this.href; } };
    doc.defaultView = new Target(); doc.location = { protocol }; doc.activeElement = null;
    doc.getElementById = id => ({ 'brand-home': home, 'brand-button': button, 'brand-links': panel, 'help-enabled': help })[id];
    help.checked = enabled; panel.hidden = true; button.parentElement = group;
    button.setAttribute = (key, value) => { button[key] = value; };
    button.focus = () => { doc.activeElement = button; };
    panel.contains = el => el === link || el === panel;
    group.contains = el => el === button || el === group || panel.contains(el);
    initBrandLinks(doc);
    return { doc, home, group, button, help, panel, link, tick: ms => t.mock.timers.tick(ms) };
}

test('Logo oeffnet die aktuelle Root mit Protokoll und Port, die drei bisherigen Links liegen unter dem Schriftzug', () => {
    const home = html.match(/<a id="brand-home" href="([^"]+)"[^>]*><img class="brand-mark"/)[1];
    for (const url of ['https://www.opensdr.io/OpenSDR/index.html#kiwisdr', 'http://127.0.0.1:4173/radio/app/?test=1']) {
        assert.equal(new URL(home, url).href, new URL(url).origin + '/');
    }
    const bar = html.match(/<header class="topbar">([\s\S]*?)<\/header>/)[1];
    const links = bar.match(/<nav id="brand-links"[^>]* hidden>([\s\S]*?)<\/nav>/)[1];
    assert.deepEqual([...links.matchAll(/<a href="([^"]+)" target="_blank" rel="noopener noreferrer">/g)].map(m => m[1]),
        ['https://opensdr.io', './licenses.html', 'https://github.com/UlrichThiess/opensdr']);
    assert.ok(links.includes('afu.tools · repeatermap.de · FM-Funknetz · HamnetDB'));
    assert.ok(links.includes('Quellen und Lizenzen'));
    assert.ok(links.includes('SpottedHam'));
    assert.doesNotMatch(html, /<footer\b/);
    assert.match(css, /\.brand-info \{ position: relative;/);
    assert.match(css, /#brand-links \{\s*position: absolute; top: 100%;/);
});

test('Beim Weg zu den Links bleibt das Fenster stehen und toleriert kurzes Verlassen', t => {
    const f = fixture(t);
    f.group.fire('pointerenter', { pointerType: 'mouse' });
    assert.equal(f.panel.hidden, false); assert.equal(f.button['aria-expanded'], 'true');
    assert.equal(f.group.listeners.pointermove, undefined);
    f.group.fire('pointerleave'); f.tick(180);
    f.group.fire('pointerenter'); f.doc.fire('pointerdown', { target: f.link });
    f.tick(1000); assert.equal(f.panel.hidden, false);
    f.group.fire('pointerleave'); f.tick(250); assert.equal(f.panel.hidden, true);
    assert.equal(f.button['aria-expanded'], 'false');
});

test('Touch und Klick funktionieren auch bei ausgeschalteten Erklaerungen', t => {
    const f = fixture(t, { enabled: false });
    f.group.fire('pointerenter', { pointerType: 'mouse' }); assert.equal(f.panel.hidden, true);
    f.help.checked = true;
    f.group.fire('pointerenter', { pointerType: 'touch' }); assert.equal(f.panel.hidden, true);
    f.help.checked = false; f.button.fire('click'); f.group.fire('pointerleave'); f.tick(500);
    assert.equal(f.panel.hidden, false);
    f.doc.fire('pointerdown', { target: f.home }); assert.equal(f.panel.hidden, true);
    f.button.fire('click'); f.button.fire('click'); assert.equal(f.panel.hidden, true);
});

test('Tastaturfokus bleibt auf Links erhalten, Escape stellt ihn am Schriftzug wieder her', t => {
    const f = fixture(t);
    f.button.fire('click'); f.doc.activeElement = f.link;
    f.group.fire('focusout', { relatedTarget: f.link });
    assert.equal(f.panel.hidden, false);
    f.doc.fire('keydown', { key: 'Escape' });
    assert.equal(f.doc.activeElement, f.button); assert.equal(f.panel.hidden, true);
    f.button.fire('click'); f.group.fire('focusout', { relatedTarget: f.home });
    assert.equal(f.panel.hidden, true);
    f.group.fire('pointerenter'); f.doc.defaultView.fire('blur'); assert.equal(f.panel.hidden, true);
});

test('Entpackte Dateien verwenden die lokale Projektseite', t => {
    const f = fixture(t, { protocol: 'file:' });
    assert.equal(f.home.href, '../index.html');
});
test('Die einzelne KiwiSDR-Datei behaelt die Webadresse', t => {
    const f = fixture(t, { protocol: 'file:', href: 'https://www.opensdr.io/' });
    assert.equal(f.home.href, 'https://www.opensdr.io/');
});
