import test from 'node:test';
import assert from 'node:assert/strict';
import { sortFavorites, normalizeFavorites, favoriteBand } from '../src/favorites.js';
import { initFavoriteSortMenu } from '../src/favorite-sort-menu.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';
import { matchingBands } from '../src/bands.js';

test('Favoriten sortieren numerisch nach Hz oder natuerlich nach Namen ohne Datenverlust', () => {
    const items = [
        { name: 'Radio 10', hz: 99500000, mode: 'WBFM' }, { name: 'Zeta', hz: 7100000, mode: 'AM' },
        { name: 'Radio 2', hz: 178352000, mode: 'DAB', service: 123 }, { name: 'Alpha', hz: 99500000, mode: 'WBFM' }
    ];
    const before = structuredClone(items);
    assert.deepEqual(sortFavorites(items, 'frequency').map(item => item.name), ['Zeta', 'Alpha', 'Radio 10', 'Radio 2']);
    const byName = sortFavorites(items, 'name');
    assert.deepEqual(byName.map(item => item.name), ['Alpha', 'Radio 2', 'Radio 10', 'Zeta']);
    assert.equal(byName[1], items[2]); assert.deepEqual(items, before);
    assert.deepEqual(normalizeFavorites(JSON.parse(JSON.stringify(byName))), byName);
    const backup = createBackup({ favorites: byName });
    assert.deepEqual(parseBackup(JSON.stringify(backup), createBackup({})).favorites, byName);
    assert.deepEqual(sortFavorites([], 'name'), []);
    const equal = [{ ...items[0], mode: 'AM' }, items[0]];
    assert.deepEqual(sortFavorites(equal, 'name'), equal);
});

test('Bandgruppen unterscheiden KW-Baender, UKW, DAB und Amateurfunk ohne Kanaltrennlinien', () => {
    const band = (hz, mode) => favoriteBand({ hz, mode }, matchingBands('all'));
    assert.equal(band(6000000, 'AM'), 'sw-49'); assert.equal(band(6100000, 'AM'), 'sw-49');
    assert.equal(band(9500000, 'AM'), 'sw-31'); assert.equal(band(3600000, 'LSB'), 'ham-80');
    assert.equal(band(99500000, 'WBFM'), 'fm'); assert.equal(band(107900000, 'WBFM'), 'fm');
    assert.equal(band(178352000, 'DAB'), 'dab'); assert.equal(band(225648000, 'DAB'), 'dab');
    assert.equal(band(225648000, 'AM'), 'air-uhf'); assert.equal(band(145500000, 'NBFM'), 'ham-2');
    assert.equal(band(60000000, 'AM'), band(61000000, 'AM'));
    assert.notEqual(band(60000000, 'AM'), band(72000000, 'AM'));
});

test('Sortierart bleibt lokal und in JSON erhalten; alte Sicherungen behalten manuelle Reihenfolge', () => {
    for (const favoriteSort of ['frequency', 'name', 'manual']) {
        const backup = createBackup({ preferences: { favoriteSort } });
        assert.equal(parseBackup(JSON.stringify(backup), createBackup({})).preferences.favoriteSort, favoriteSort);
        assert.equal(parseBackup('{"preferences":{"controls":{"volume":20}}}', backup).preferences.favoriteSort, favoriteSort);
    }
    assert.equal(createBackup({ preferences: { favoriteSort: 'invalid' } }).preferences.favoriteSort, 'manual');
    assert.equal(createBackup({}).preferences.favoriteSort, 'manual');
});

function fixture(run) {
    let document;
    class Element {
        constructor(tag = 'div', className = '') { this.tag = tag; this.className = className; this.listeners = {}; this.children = []; this.attributes = {}; this.style = {}; this.dataset = {}; this.parentElement = null; }
        append(...children) { for (const child of children) { this.children.push(child); child.parentElement = this; } }
        addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
        setAttribute(name, value) { this.attributes[name] = value; }
        contains(node) { return node === this || this.children.some(child => child.contains(node)); }
        closest(selector) { for (let node = this; node; node = node.parentElement) if (selector.split(',').some(part => part.trim() === node.tag || part.trim() === '.' + node.className)) return node; return null; }
        querySelector(selector) { for (const child of this.children) { const result = selector === '.' + child.className ? child : child.querySelector(selector); if (result) return result; } }
        querySelectorAll(selector) { return this.children.filter(child => selector === '[data-sort]' && child.dataset.sort); }
        getBoundingClientRect() { return { left: 30, top: 50 }; }
        focus() { document.activeElement = this; document.fire('focusin', { target: this }); }
        fire(name, input = {}) {
            const event = { target: this, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...input };
            for (const listener of this.listeners[name] ?? []) listener(event);
            return event;
        }
    }
    document = new Element(); const window = new Element(); window.innerWidth = 640; window.innerHeight = 480;
    const area = new Element('section'), list = new Element('div', 'preset-list'), favorite = new Element('button', 'preset');
    const menu = new Element(); menu.id = 'favorite-sort-menu'; menu.hidden = true; menu.offsetWidth = 290; menu.offsetHeight = 132;
    const heading = new Element('div', 'plot-menu-heading'), close = new Element('button', 'plot-menu-close'); heading.append(close);
    const frequency = new Element('button'), name = new Element('button'); frequency.dataset.sort = 'frequency'; name.dataset.sort = 'name';
    menu.append(heading, frequency, name); list.append(favorite); area.append(list);
    const previous = { document: globalThis.document, window: globalThis.window };
    Object.assign(globalThis, { document, window });
    try {
        const sorts = [];
        initFavoriteSortMenu(area, menu, value => sorts.push(value));
        run({ area, list, favorite, menu, close, frequency, name, document, window, sorts,
            open: () => area.fire('contextmenu', { target: list, clientX: 630, clientY: 470 }) });
    } finally { Object.assign(globalThis, previous); }
}

test('Rechtsklick auf freie Flaeche zeigt nur die beiden Sortieraktionen und bleibt im Fenster', () => {
    fixture(({ open, menu, frequency, name, document, sorts, list }) => {
        const event = open(); assert.equal(event.prevented, true); assert.equal(event.stopped, true);
        assert.equal(menu.hidden, false); assert.equal(menu.style.left, '342px'); assert.equal(menu.style.top, '340px');
        assert.equal(document.activeElement, frequency);
        frequency.fire('click'); assert.deepEqual(sorts, ['frequency']); assert.equal(menu.hidden, true); assert.equal(document.activeElement, list);
        open(); name.fire('click'); assert.deepEqual(sorts, ['frequency', 'name']); assert.equal(menu.hidden, true);
        frequency.fire('click'); assert.equal(sorts.length, 2);
    });
});

test('Favoriten-Rechtsklick bleibt Bearbeitung; Escape und Aussenklick sortieren nichts', () => {
    fixture(({ area, favorite, open, menu, close, document, sorts, list }) => {
        const event = area.fire('contextmenu', { target: favorite, clientX: 100, clientY: 100 });
        assert.equal(event.prevented, undefined); assert.equal(menu.hidden, true);
        open(); menu.fire('keydown', { key: 'Escape' }); assert.equal(menu.hidden, true); assert.equal(document.activeElement, list);
        open(); document.fire('pointerdown', { target: list }); assert.equal(menu.hidden, true);
        open(); close.fire('click'); assert.equal(menu.hidden, true); assert.equal(document.activeElement, list);
        assert.deepEqual(sorts, []);
    });
});

test('Sortiermenue ist per Tastatur bedienbar und schliesst bei Scrollen und Fensterwechsel', () => {
    fixture(({ area, list, open, menu, frequency, name, document, window, sorts }) => {
        area.fire('keydown', { target: list, key: 'F10', shiftKey: true });
        assert.equal(menu.hidden, false); assert.equal(menu.style.left, '42px'); assert.equal(menu.style.top, '62px');
        menu.fire('keydown', { key: 'ArrowDown' }); assert.equal(document.activeElement, name);
        menu.fire('keydown', { key: 'Home' }); assert.equal(document.activeElement, frequency);
        menu.fire('keydown', { key: 'End' }); assert.equal(document.activeElement, name);
        menu.fire('keydown', { key: 'Tab' }); assert.equal(menu.hidden, true); assert.equal(document.activeElement, list);
        for (const event of ['scroll', 'focusin']) { open(); document.fire(event, { target: list }); assert.equal(menu.hidden, true); }
        for (const event of ['resize', 'blur']) { open(); window.fire(event); assert.equal(menu.hidden, true); }
        assert.deepEqual(sorts, []);
    });
});
