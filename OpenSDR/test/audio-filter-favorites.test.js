import test from 'node:test';
import assert from 'node:assert/strict';
import { initAudioFilterFavorites } from '../src/audio-filter-favorites.js';
import { normalizeAudioFilter } from '../src/audio-filter.js';
import { fixedAudioFilterFavorites, ft8Passband, sstvPassband, rttyPassband } from '../src/audio-filter-presets.js';

const fixedCount = fixedAudioFilterFavorites().length;
const summaryExtra = 34;
const initialExtra = summaryExtra + Math.ceil(fixedCount / 2) * 32;
const filter = normalizeAudioFilter({ bypass: false, gain: -18, highpass: { frequency: 300, slope: 'vertical' },
    bands: [{ id: 1, type: 'filter', frequency: 1000, gain: 18, bandwidth: 40 }] });
async function fixture(run, initial = [], initialHeight = 514, initialSort = 'manual', initialOpen = false) {
    class Element {
        constructor() {
            this.children = []; this.parentElement = null; this.className = ''; this.dataset = {}; this.style = {}; this.listeners = {}; this.value = ''; this.hidden = false;
            this.classList = { contains: name => this.className.split(' ').includes(name), toggle: (name, on) => { const set = new Set(this.className.split(' ').filter(Boolean)); if (on) set.add(name); else set.delete(name); this.className = [...set].join(' '); } };
            this.classList.add = name => this.classList.toggle(name, true); this.classList.remove = name => this.classList.toggle(name, false);
        }
        append(...nodes) { for (const node of nodes) { node.remove(); node.parentElement = this; this.children.push(node); } }
        remove() { if (this.parentElement) { const nodes = this.parentElement.children; nodes.splice(nodes.indexOf(this), 1); this.parentElement = null; } }
        after(node) { this.parentElement.append(node); }
        replaceChildren(...nodes) { for (const child of [...this.children]) child.remove(); this.append(...nodes); }
        matches(selector) { return selector.split(',').some(part => part.trim() === '[data-sort]' ? !!this.dataset.sort : part.trim().startsWith('.') && this.classList.contains(part.trim().slice(1))); }
        closest(selector) { for (let node = this; node; node = node.parentElement) if (node.matches(selector)) return node; return null; }
        querySelector(selector) { for (const child of this.children) { const found = child.matches(selector) ? child : child.querySelector(selector); if (found) return found; } return null; }
        querySelectorAll(selector) { return this.children.flatMap(child => [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)]); }
        contains(node) { return this === node || this.children.some(child => child.contains(node)); }
        setAttribute(name, value) { this[name] = value; }
        addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
        focus() { document.activeElement = this; }
        select() {}
        setCustomValidity(value) { this.validity = value; }
        reportValidity() {}
        showModal() { this.open = true; }
        close() { this.open = false; fire(this, 'close'); }
        click() { this.clicked = true; return fire(this, 'click'); }
        getBoundingClientRect() { return { height: this === panel ? panelHeight : this === region ? this.hidden ? 0 : summaryExtra - 7 + (this.open ? Math.ceil(list.children.length / columns) * 32 : 0) : 30 }; }
    }
    const ids = ['presets', 'favorites', 'favorite-dialog', 'favorite-form', 'favorite-name', 'favorite-title', 'sort-menu', 'save', 'graph'];
    const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
    const list = elements.presets, region = elements.favorites, panel = new Element(), win = new Element(), body = new Element();
    region.open = initialOpen; list.className = 'preset-list'; panel.className = 'dock-panel'; region.append(list); panel.append(region); body.append(panel);
    elements['favorite-dialog'].append(elements['favorite-form']); elements['favorite-form'].append(elements['favorite-name']);
    const sortMenu = elements['sort-menu'], sortName = new Element(), sortClose = new Element();
    sortMenu.hidden = true; sortMenu.offsetWidth = 290; sortMenu.offsetHeight = 100; sortName.dataset.sort = 'name'; sortClose.className = 'plot-menu-close'; sortMenu.append(sortClose, sortName);
    const before = { document: globalThis.document, window: globalThis.window, ResizeObserver: globalThis.ResizeObserver };
    const callbacks = [], grows = [], reports = []; let columns = 2, minimum = 514, panelHeight = initialHeight, current = filter, writes = 0;
    globalThis.document = { body, createElement: () => new Element(), getElementById: id => elements[id.replace('audio-filter-', '')], addEventListener() {} };
    win.innerWidth = 1000; win.innerHeight = 800; globalThis.window = win; globalThis.ResizeObserver = class { constructor(fn) { callbacks.push(fn); } observe() {} };
    function fire(target, name, changes = {}) {
        const event = { target, button: 0, detail: 0, clientX: 100, clientY: 100, stopPropagation() {}, preventDefault() {}, stopImmediatePropagation() {}, ...changes }, results = [];
        for (const fn of win.listeners[name] ?? []) results.push(fn(event));
        for (let node = target; node; node = node.parentElement) for (const fn of node.listeners[name] ?? []) results.push(fn(event));
        return Promise.all(results);
    }
    try {
        const view = initAudioFilterFavorites({ initial, initialSort, snapshotFilter: () => current, restoreFilter: value => { current = normalizeAudioFilter(value); },
            onMinimum: value => { minimum = value; panelHeight = Math.max(minimum, panelHeight); }, close() {}, onChange: () => writes++, onGrow: extra => { grows.push(extra); panelHeight = Math.max(minimum, panelHeight + extra); }, report: (text, error) => reports.push({ text, error }) });
        const save = async name => { await elements.save.click(); elements['favorite-name'].value = name; await fire(elements['favorite-form'], 'submit', { submitter: { value: 'save' } }); };
        await run({ ...elements, panel, view, grows, reports, fire, save, minimum: () => minimum, columns: value => { columns = value; callbacks.forEach(fn => fn()); }, sortMenu, sortName, sortClose, notify: () => callbacks.forEach(fn => fn()), writes: () => writes,
            expand: async (open, observeFirst = false) => { region.open = open; if (observeFirst) callbacks.forEach(fn => fn()); await fire(region, 'toggle'); callbacks.forEach(fn => fn()); },
            current: () => current, change: value => { current = normalizeAudioFilter(value); view.refreshActive(); }, button: index => list.children[index + fixedCount]?.querySelector('.preset'), fixed: index => list.children[index]?.querySelector('.preset'), names: () => list.children.map(row => row.querySelector('.preset').textContent), height: () => panelHeight });
    } finally { Object.assign(globalThis, before); }
}

test('FT8 wechselt vom RTTY-Filter auf Breitband und erhaelt den vorherigen Hoerfilter',async()=>fixture(async ui=>{
    const original = ui.current();
    ui.view.setRtty({baud:50,shiftHz:85,bandwidthHz:250});
    ui.view.setRtty(null);
    ui.view.setDecoder('FT4/FT8');
    assert.deepEqual(ui.current(),ft8Passband().filter);
    assert.deepEqual(ui.view.savedFilter(),original);
    ui.view.setDecoder('SSTV');
    assert.deepEqual(ui.current(),sstvPassband().filter);
    assert.deepEqual(ui.view.savedFilter(),original);
    ui.view.setDecoder(null);
    assert.deepEqual(ui.current(),original);
}));

test('RTTY-Favorit wechselt Filter auch bei gleicher Shift und behaelt den vorherigen Hoerfilter',async()=>fixture(async ui=>{
    const original = ui.current(), profile = {baud:50,shiftHz:85,bandwidthHz:250};
    ui.view.setRtty(profile);
    assert.deepEqual(ui.current(),rttyPassband(profile).filter);
    const custom = normalizeAudioFilter({ ...filter,bypass:true,gain:-8 });
    ui.view.setRtty(profile,custom);
    assert.deepEqual(ui.current(),custom);
    assert.deepEqual(ui.view.savedFilter(),original);
    ui.view.setRtty({baud:50,shiftHz:450,bandwidthHz:1000},filter);
    assert.deepEqual(ui.current(),filter);
    ui.view.setRtty(null);
    assert.deepEqual(ui.current(),original);
}));

test('Zugeklappte Favoriten brauchen nur die Titelzeile, auch beim Sichern und Zeilenumbruch', async () => fixture(async ui => {
    assert.equal(ui.favorites.open, false); assert.equal(ui.height(), 514 + summaryExtra);
    assert.deepEqual(ui.grows, [summaryExtra]);
    await ui.save('Neu'); ui.columns(1); ui.notify();
    assert.equal(ui.favorites.open, false); assert.equal(ui.view.snapshot()[0].name, 'Neu');
    assert.equal(ui.height(), 514 + summaryExtra); assert.equal(ui.minimum(), 514 + summaryExtra);
    assert.deepEqual(ui.grows, [summaryExtra]);
}));

test('Auf- und Zuklappen erhaelt die Diagrammhoehe ohne doppeltes Wachstum durch ResizeObserver', async () => {
    for (const observeFirst of [false, true]) await fixture(async ui => {
        const closedHeight = ui.height(), rowsHeight = initialExtra - summaryExtra;
        for (let i = 0; i < 3; i++) {
            await ui.expand(true, observeFirst);
            assert.equal(ui.height(), closedHeight + rowsHeight); assert.equal(ui.minimum(), 514 + initialExtra);
            await ui.expand(false, observeFirst);
            assert.equal(ui.height(), closedHeight); assert.equal(ui.minimum(), 514 + summaryExtra);
        }
        assert.equal(ui.writes(), 6);
    }, [], 900);
});

test('Sichern legt anklickbare Filterfavoriten an, markiert passende gruen und vergroessert nur neue Zeilen', async () => fixture(async ui => {
    assert.equal(ui.favorites.hidden, false);
    // In der letzten Zeile kann je nach Anzahl der Vorgaben ein Platz frei sein.
    const expectedGrowth = count => {
        const newRows = Math.ceil((fixedCount + count) / 2) - Math.ceil(fixedCount / 2);
        return [initialExtra, ...Array(newRows).fill(32)];
    };
    await ui.save('RTTY'); assert.equal(ui.view.snapshot()[0].name, 'RTTY'); assert.deepEqual(ui.view.snapshot()[0].filter, filter);
    assert.equal(ui.favorites.hidden, false); assert.deepEqual(ui.grows, expectedGrowth(1));
    assert.equal(ui.height(), 514 + summaryExtra + Math.ceil((fixedCount + 1) / 2) * 32);
    assert.equal(ui.button(0).classList.contains('active'), true);
    ui.change({ ...filter, gain: -30 }); assert.equal(ui.button(0).classList.contains('active'), false);
    await ui.save('Sprache'); assert.deepEqual(ui.grows, expectedGrowth(2));
    await ui.save('Daten'); assert.deepEqual(ui.grows, expectedGrowth(3)); ui.notify(); assert.deepEqual(ui.grows, expectedGrowth(3));
    await ui.fire(ui.button(0), 'click'); assert.deepEqual(ui.current(), filter); assert.equal(ui.button(0).classList.contains('active'), true);
    assert.equal(ui.writes(), 3); assert.equal(ui['favorite-dialog'].open, false);
    assert.equal(document.activeElement, ui.graph);
}, [], 514, 'manual', true));

test('Wiederhergestellte Favoriten vergroessern ein bereits gespeichertes Audiofenster nicht erneut', async () => {
    const initial = [{ name: 'RTTY', filter }, { name: 'Sprache', filter }, { name: 'Daten', filter }];
    const extra = summaryExtra + Math.ceil((fixedCount + initial.length) / 2) * 32, height = 514 + extra;
    await fixture(async ui => { ui.notify(); assert.deepEqual(ui.grows, []); assert.equal(ui.height(), height); assert.deepEqual(ui.view.snapshot(), initial); }, initial, height, 'manual', true);
    await fixture(async ui => { assert.deepEqual(ui.grows, [extra]); ui.notify(); assert.equal(ui.height(), height); }, initial, 514, 'manual', true);
});

test('Filterfavoriten lassen sich umbenennen, aktualisieren, per Tastatur sortieren und entfernen', async () => fixture(async ui => {
    await ui.save('RTTY'); await ui.save('Sprache');
    ui.change({ ...filter, gain: -24 }); await ui.save('RTTY'); assert.equal(ui.view.snapshot().length, 2); assert.equal(ui.view.snapshot()[0].filter.gain, -24);
    await ui.fire(ui.button(0), 'keydown', { key: 'F2' }); ui['favorite-name'].value = 'Daten';
    await ui.fire(ui['favorite-form'], 'submit', { submitter: { value: 'save' } }); assert.equal(ui.view.snapshot()[0].name, 'Daten'); assert.equal(ui.view.snapshot()[0].filter.gain, -24);
    await ui.fire(ui.button(0), 'keydown', { key: 'ArrowRight', altKey: true }); assert.deepEqual(ui.view.snapshot().map(row => row.name), ['Sprache', 'Daten']);
    await ui.fire(ui.button(0), 'keydown', { key: 'Delete' }); await ui.fire(ui.button(0), 'keydown', { key: 'Delete' });
    assert.equal(ui.favorites.hidden, false); assert.deepEqual(ui.view.snapshot(), []); assert.equal(document.activeElement, ui.fixed(fixedCount - 1));
}, [], 514, 'manual', true));

test('Dialogabbruch und leere Namen veraendern keine Filterfavoriten', async () => fixture(async ui => {
    await ui.save('   '); assert.equal(ui.view.snapshot().length, 0); assert.match(ui['favorite-name'].validity, /Namen/);
    await ui.fire(ui['favorite-form'], 'submit', { submitter: { value: 'cancel' } }); assert.equal(ui['favorite-dialog'].open, false); assert.equal(ui.writes(), 0);
}, [], 514, 'manual', true));

test('Ein zweiter Klick schaltet feste und eigene Filter aus, ein dritter wieder ein', async () => fixture(async ui => {
    const saved = ui.view.snapshot();
    const fixed = fixedAudioFilterFavorites();
    for (const [button, preset] of [[ui.fixed(0), fixed[0]], [ui.button(0), saved[0]], [ui.fixed(fixedCount - 1), fixed.at(-1)]]) {
        for (const active of [true, false, true]) {
            await button.click();
            assert.deepEqual(ui.current(), { ...preset.filter, bypass: !active });
            assert.equal(button.classList.contains('active'), active);
            assert.equal(button['aria-current'], String(active));
        }
    }
    assert.deepEqual(ui.view.snapshot(), saved);
    assert.deepEqual(fixedAudioFilterFavorites(), fixed);
}, [{ name: 'Eigener Filter', filter }], 514, 'manual', true));

test('Ein ausgeschaltet gespeicherter Filter ist erst nach der Auswahl aktiv', async () => fixture(async ui => {
    const saved = ui.view.snapshot();
    ui.change(saved[0].filter);
    assert.equal(ui.button(0).classList.contains('active'), false);
    await ui.button(0).click();
    assert.deepEqual(ui.current(), filter);
    assert.equal(ui.button(0).classList.contains('active'), true);
    await ui.button(0).click();
    assert.deepEqual(ui.current(), saved[0].filter);
    assert.equal(ui.button(0).classList.contains('active'), false);
    assert.deepEqual(ui.view.snapshot(), saved);
}, [{ name: 'Pause', filter: { ...filter, bypass: true } }], 514, 'manual', true));

test('Nur feste Vorgaben haben den Pfeil, auch nach Sortierung nach Namen', async () => fixture(async ui => {
    const check = () => ui.names().forEach((name, index) => {
        const button = ui.fixed(index);
        assert.equal(button.classList.contains('preset-fixed'), name !== 'Alpha');
        assert.equal(button['aria-haspopup'], name === 'Alpha' ? 'dialog' : undefined);
    });
    check();
    await ui.fire(ui.favorites, 'contextmenu');
    await ui.sortName.click();
    assert.equal(ui.names()[0], 'Alpha');
    check();
}, [{ name: 'Alpha', filter }], 514, 'manual', true));

test('Feste Favoriten bleiben erhalten und ihre geladenen Kurven lassen sich als eigene Kopie sichern', async () => fixture(async ui => {
    const fixed = fixedAudioFilterFavorites(); assert.deepEqual(ui.names(), fixed.map(row => row.name));
    for (let index = 0; index < fixed.length; index++) {
        await ui.fire(ui.fixed(index), 'click'); assert.deepEqual(ui.current(), fixed[index].filter);
        assert.equal(ui.fixed(index).classList.contains('active'), true);
        await ui.fire(ui.fixed(index), 'keydown', { key: 'Delete' });
        await ui.fire(ui.fixed(index), 'keydown', { key: 'F2' });
        await ui.fire(ui.fixed(index), 'keydown', { key: 'ArrowRight', altKey: true });
        await ui.fire(ui.fixed(index), 'pointerdown', { isPrimary: true, pointerId: 7 });
        assert.equal(ui['favorite-dialog'].open, undefined); assert.deepEqual(ui.view.snapshot(), []);
    }
    await ui.save(fixed[0].name); assert.match(ui['favorite-name'].validity, /bereits/); assert.equal(ui.view.snapshot().length, 0);
    await ui.save('SSB angepasst'); assert.deepEqual(ui.view.snapshot()[0].filter, fixed.at(-1).filter);
    assert.deepEqual(fixedAudioFilterFavorites(), fixed);
}, [], 514, 'manual', true));

test('Rechtsklick bearbeitet Filterfavoriten; Freiflaeche bietet Namenssortierung und F2 bearbeitet richtigen Eintrag', async () => fixture(async ui => {
    await ui.save('Zeta'); await ui.save('Alpha');
    const filters = ui.view.snapshot().map(row => row.filter);
    await ui.fire(ui.button(0), 'contextmenu'); assert.equal(ui.sortMenu.hidden, true); assert.equal(ui['favorite-dialog'].open, true);
    assert.equal(ui['favorite-name'].value, 'Zeta');
    ui['favorite-name'].value = 'Zed'; await ui.fire(ui['favorite-form'], 'submit', { submitter: { value: 'save' } });
    assert.deepEqual(ui.view.snapshot().map(row => row.filter), filters);
    await ui.fire(ui.favorites, 'contextmenu');
    await ui.fire(ui.sortName, 'click'); assert.equal(ui.sortMenu.hidden, true); assert.equal(ui.view.sort(), 'name');
    assert.equal(ui.names()[0], 'Alpha'); assert.equal(ui.names().at(-1), 'Zed');
    await ui.fire(ui.fixed(0), 'keydown', { key: 'F2' }); assert.equal(ui['favorite-name'].value, 'Alpha');
    ui['favorite-name'].value = 'Beta'; await ui.fire(ui['favorite-form'], 'submit', { submitter: { value: 'save' } });
    assert.equal(ui.names()[0], 'Beta'); assert.deepEqual(ui.view.snapshot().map(row => row.name), ['Zed', 'Beta']);
    await ui.fire(ui.favorites, 'contextmenu'); assert.equal(ui.sortMenu.hidden, false);
    await ui.fire(ui.sortMenu, 'keydown', { key: 'Escape' }); assert.equal(ui.sortMenu.hidden, true);
    await ui.fire(ui.fixed(0), 'keydown', { key: 'Delete' }); assert.equal(ui.view.snapshot().length, 1); assert.equal(ui.names().length, fixedCount + 1);
    await ui.fire(ui.presets, 'keydown', { key: 'F10', shiftKey: true }); assert.equal(ui.sortMenu.hidden, false);
}, [], 514, 'manual', true));

test('Namenssortierung gilt auch nach Neustart und fuer neu gespeicherte Favoriten', async () => fixture(async ui => {
    assert.equal(ui.names()[0], 'Alpha'); assert.equal(ui.names().at(-1), 'Zeta'); assert.equal(ui.view.sort(), 'name');
    await ui.save('Beta'); assert.deepEqual(ui.names().slice(0, 2), ['Alpha', 'Beta']);
}, [{ name: 'Zeta', filter }, { name: 'Alpha', filter }], 1000, 'name', true));


test('Auch viele oder umgebrochene Favoriten bestimmen die Mindesthoehe ohne Scrollkappung', async () => fixture(async ui => {
    const count = fixedCount + 30;
    assert.equal(ui.names().length, count); assert.equal(ui.minimum(), 514 + summaryExtra + Math.ceil(count / 2) * 32);
    ui.columns(1); assert.equal(ui.minimum(), 514 + summaryExtra + count * 32); assert.ok(ui.height() >= ui.minimum());
    ui.columns(3); assert.equal(ui.minimum(), 514 + summaryExtra + Math.ceil(count / 3) * 32);
    assert.match(ui.button(0).dataset.help, /Grundpegel: -18 dB/); assert.match(ui.button(0).dataset.help, /Filter 1 \(F1\):/);
}, Array.from({ length: 30 }, (_, i) => ({ name: `Favorit ${i}`, filter })), 514, 'manual', true));

test('Layout-Reset klappt Filterfavoriten ein und erhaelt gespeicherte Filter', async () => fixture(async ui => {
    const saved = ui.view.snapshot();
    assert.equal(ui.favorites.open, true);
    ui.view.collapse();
    await ui.fire(ui.favorites, 'toggle');
    assert.equal(ui.favorites.open, false);
    assert.deepEqual(ui.view.snapshot(), saved);
}, [{ name: 'Eigener Filter', filter }], 700, 'manual', true));
