import test from 'node:test';
import assert from 'node:assert/strict';
import { initAudioFilterFavorites } from '../src/audio-filter-favorites.js';
import { normalizeAudioFilter } from '../src/audio-filter.js';
import { createFilterPreset } from '../src/audio-filter-presets.js';

const filter = normalizeAudioFilter({ bypass: false, gain: -18, highpass: { frequency: 300, slope: 'vertical' },
    bands: [{ id: 1, type: 'filter', frequency: 1000, gain: 18, bandwidth: 40 }] });
async function fixture(run, initial = [], initialHeight = 580) {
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
        matches(selector) { return this.classList.contains(selector.slice(1)); }
        closest(selector) { for (let node = this; node; node = node.parentElement) if (node.matches(selector)) return node; return null; }
        querySelector(selector) { for (const child of this.children) { const found = child.matches(selector) ? child : child.querySelector(selector); if (found) return found; } return null; }
        setAttribute(name, value) { this[name] = value; }
        addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
        focus() { document.activeElement = this; }
        select() {}
        setCustomValidity(value) { this.validity = value; }
        reportValidity() {}
        showModal() { this.open = true; }
        close() { this.open = false; fire(this, 'close'); }
        click() { this.clicked = true; return fire(this, 'click'); }
        getBoundingClientRect() { return { height: this === panel ? panelHeight : this === region ? this.hidden ? 0 : 8 + Math.ceil(list.children.length / 2) * 32 : 30 }; }
    }
    const ids = ['presets', 'favorites', 'favorite-dialog', 'favorite-form', 'favorite-name', 'favorite-title', 'file', 'load', 'save', 'button'];
    const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
    const list = elements.presets, region = elements.favorites, panel = new Element(), win = new Element(), body = new Element();
    panel.className = 'dock-panel'; region.append(list); panel.append(region); body.append(panel);
    elements['favorite-dialog'].append(elements['favorite-form']); elements['favorite-form'].append(elements['favorite-name']);
    const before = { document: globalThis.document, window: globalThis.window, ResizeObserver: globalThis.ResizeObserver };
    const callbacks = [], grows = [], reports = []; let panelHeight = initialHeight, current = filter, writes = 0;
    globalThis.document = { body, createElement: () => new Element(), getElementById: id => elements[id.replace('audio-filter-', '')] };
    globalThis.window = win; globalThis.ResizeObserver = class { constructor(fn) { callbacks.push(fn); } observe() {} };
    function fire(target, name, changes = {}) {
        const event = { target, button: 0, detail: 0, preventDefault() {}, stopImmediatePropagation() {}, ...changes }, results = [];
        for (const fn of win.listeners[name] ?? []) results.push(fn(event));
        for (let node = target; node; node = node.parentElement) for (const fn of node.listeners[name] ?? []) results.push(fn(event));
        return Promise.all(results);
    }
    try {
        const view = initAudioFilterFavorites({ initial, snapshotFilter: () => current, restoreFilter: value => { current = normalizeAudioFilter(value); },
            close() {}, onChange: () => writes++, onGrow: extra => { grows.push(extra); panelHeight += extra; }, report: (text, error) => reports.push({ text, error }) });
        const save = async name => { await elements.save.click(); elements['favorite-name'].value = name; await fire(elements['favorite-form'], 'submit', { submitter: { value: 'save' } }); };
        await run({ ...elements, panel, view, grows, reports, fire, save, notify: () => callbacks.forEach(fn => fn()), writes: () => writes,
            current: () => current, change: value => { current = normalizeAudioFilter(value); view.refreshActive(); }, button: index => list.children[index]?.querySelector('.preset'), height: () => panelHeight });
    } finally { Object.assign(globalThis, before); }
}

test('Sichern legt anklickbare Filterfavoriten an, markiert passende gruen und vergroessert nur neue Zeilen', async () => fixture(async ui => {
    assert.equal(ui.favorites.hidden, true);
    await ui.save('RTTY'); assert.equal(ui.view.snapshot()[0].name, 'RTTY'); assert.deepEqual(ui.view.snapshot()[0].filter, filter);
    assert.equal(ui.favorites.hidden, false); assert.deepEqual(ui.grows, [47]); assert.equal(ui.height(), 627);
    assert.equal(ui.button(0).classList.contains('active'), true);
    ui.change({ ...filter, gain: -30 }); assert.equal(ui.button(0).classList.contains('active'), false);
    await ui.save('Sprache'); assert.deepEqual(ui.grows, [47]);
    await ui.save('Daten'); assert.deepEqual(ui.grows, [47, 32]); ui.notify(); assert.deepEqual(ui.grows, [47, 32]);
    await ui.fire(ui.button(0), 'click'); assert.deepEqual(ui.current(), filter); assert.equal(ui.button(0).classList.contains('active'), true);
    assert.equal(ui.writes(), 3); assert.equal(ui['favorite-dialog'].open, false);
}));

test('Wiederhergestellte Favoriten vergroessern ein bereits gespeichertes Audiofenster nicht erneut', async () => {
    const initial = [{ name: 'RTTY', filter }, { name: 'Sprache', filter }, { name: 'Daten', filter }];
    await fixture(async ui => { ui.notify(); assert.deepEqual(ui.grows, []); assert.equal(ui.height(), 659); assert.deepEqual(ui.view.snapshot(), initial); }, initial, 659);
    await fixture(async ui => { assert.deepEqual(ui.grows, [79]); ui.notify(); assert.equal(ui.height(), 659); }, initial);
});

test('Filterfavoriten lassen sich umbenennen, aktualisieren, per Tastatur sortieren und entfernen', async () => fixture(async ui => {
    await ui.save('RTTY'); await ui.save('Sprache');
    ui.change({ ...filter, gain: -24 }); await ui.save('RTTY'); assert.equal(ui.view.snapshot().length, 2); assert.equal(ui.view.snapshot()[0].filter.gain, -24);
    await ui.fire(ui.button(0), 'contextmenu'); ui['favorite-name'].value = 'Daten';
    await ui.fire(ui['favorite-form'], 'submit', { submitter: { value: 'save' } }); assert.equal(ui.view.snapshot()[0].name, 'Daten'); assert.equal(ui.view.snapshot()[0].filter.gain, -24);
    await ui.fire(ui.button(0), 'keydown', { key: 'ArrowRight', altKey: true }); assert.deepEqual(ui.view.snapshot().map(row => row.name), ['Sprache', 'Daten']);
    await ui.fire(ui.button(0), 'keydown', { key: 'Delete' }); await ui.fire(ui.button(0), 'keydown', { key: 'Delete' });
    assert.equal(ui.favorites.hidden, true); assert.deepEqual(ui.view.snapshot(), []); assert.equal(document.activeElement, document.getElementById('audio-filter-button'));
}));

test('Dialogabbruch und leere Namen veraendern keine Filterfavoriten', async () => fixture(async ui => {
    await ui.save('   '); assert.equal(ui.view.snapshot().length, 0); assert.match(ui['favorite-name'].validity, /Namen/);
    await ui.fire(ui['favorite-form'], 'submit', { submitter: { value: 'cancel' } }); assert.equal(ui['favorite-dialog'].open, false); assert.equal(ui.writes(), 0);
}));

test('Vorhandene Filterdateien lassen sich als Favorit laden; ungueltige Dateien veraendern nichts', async () => fixture(async ui => {
    const next = normalizeAudioFilter({ ...filter, gain: -48 });
    await ui.load.click(); assert.equal(ui.file.clicked, true);
    ui.file.files = [{ name: 'RTTY.json', size: 1000, text: async () => JSON.stringify(createFilterPreset(next)) }];
    await ui.fire(ui.file, 'change'); assert.deepEqual(ui.current(), next); assert.equal(ui.view.snapshot()[0].name, 'RTTY'); assert.equal(ui.load.disabled, false);
    ui.file.files = [{ size: 2, text: async () => '{}' }]; await ui.fire(ui.file, 'change');
    assert.deepEqual(ui.current(), next); assert.equal(ui.view.snapshot().length, 1); assert.equal(ui.reports.at(-1).error, true);
}));
