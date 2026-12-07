import { readLocal } from '../src/settings-storage.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { initLayout, layoutKey } from '../src/layout.js';
import { createBackup, parseBackup, storeBackup } from '../src/settings-backup.js';

// Kleine DOM-Attrappe fuer die echten Layout-Listener, ohne Browser oder Hardware.
class Element {
    constructor(tag = 'div') {
        this.tagName = tag; this.children = []; this.parentElement = null; this.className = ''; this.dataset = {}; this.attributes = {}; this.listeners = {}; this.scrollTop = 0;
        this.style = { setProperty(key, value) { this[key] = value; }, removeProperty(key) { delete this[key]; } };
        this.classList = {
            contains: name => this.className.split(' ').includes(name),
            toggle: (name, value) => { const classes = new Set(this.className.split(' ').filter(Boolean)); const add = value ?? !classes.has(name); if (add) classes.add(name); else classes.delete(name); this.className = [...classes].join(' '); return add; },
            add: name => this.classList.toggle(name, true), remove: name => this.classList.toggle(name, false)
        };
    }
    append(...nodes) { for (const node of nodes) { node.remove(); node.parentElement = this; this.children.push(node); } }
    prepend(node) { node.remove(); node.parentElement = this; this.children.unshift(node); }
    remove() { if (this.parentElement) { const siblings = this.parentElement.children; siblings.splice(siblings.indexOf(this), 1); this.parentElement = null; } }
    insertBefore(node, next) { node.remove(); node.parentElement = this; this.children.splice(next ? this.children.indexOf(next) : this.children.length, 0, node); }
    replaceWith(...nodes) { const parent = this.parentElement; for (const node of nodes) parent.insertBefore(node, this); this.remove(); }
    before(node) { this.parentElement.insertBefore(node, this); }
    after(node) { this.parentElement.insertBefore(node, this.nextElementSibling); }
    get nextElementSibling() { const siblings = this.parentElement?.children ?? []; return siblings[siblings.indexOf(this) + 1] ?? null; }
    get previousElementSibling() { const siblings = this.parentElement?.children ?? []; return siblings[siblings.indexOf(this) - 1] ?? null; }
    get offsetTop() { return Math.max(0, this.parentElement?.children.indexOf(this) ?? 0) * 40; }
    get offsetHeight() { return this.classList.contains('is-collapsed') ? 32 : parseFloat(this.style.height) || 350; }
    get clientHeight() { return 800; }
    get clientWidth() { return this.classList.contains('dock-layout') ? 1280 : 300; }
    getBoundingClientRect() { return { left: 0, right: this.clientWidth, top: 0, bottom: this.offsetHeight, width: this.clientWidth, height: this.offsetHeight }; }
    setAttribute(name, value) { this.attributes[name] = value; }
    addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
    fire(name, event = {}) { for (const callback of this.listeners[name] ?? []) callback({ target: this, preventDefault() {}, ...event }); }
    focus() {}
    getAnimations() { return []; }
    animate() {}
    contains(node) { return node === this || this.children.some(child => child.contains(node)); }
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
    querySelectorAll(selector) {
        const descend = node => node.children.flatMap(child => [child, ...descend(child)]);
        const all = descend(this);
        const matches = (node, query) => {
            const excluded = query.match(/:not\(\.([\w-]+)\)/)?.[1]; query = query.replace(/:not\([^)]+\)/g, '');
            if (excluded && node.classList.contains(excluded)) return false;
            if (query.startsWith('.')) return node.classList.contains(query.slice(1));
            if (query.startsWith('#')) return node.id === query.slice(1);
            return node.tagName === query;
        };
        return all.filter(node => selector.split(',').some(query => {
            query = query.trim(); const direct = query.startsWith(':scope > '); query = query.replace(/^:scope > /, '');
            return (!direct || node.parentElement === this) && matches(node, query);
        }));
    }
}
function memory() { const data = new Map(); return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) }; }
function fixture(storage, run) {
    storage = { ...storage }; // Ein neues Storage-Objekt wie in einer neu geladenen Seite.
    const root = new Element('document'), main = new Element('main'), workspace = new Element(); workspace.className = 'workspace'; main.append(workspace); root.append(main);
    const make = (cls, parent = workspace) => { const el = new Element(); el.className = cls; parent.append(el); return el; };
    const tuning = make('tuning-card'); make('frequency-block', tuning); make('mode-block', tuning);
    for (const cls of ['controls-card', 'presets-card', 'bands-card', 'spectrum-card', 'waterfall-card', 'rds-card', 'tmc-card', 'dab-card', 'audio-card', 'stations-card']) make(cls);
    const preset = make(''); preset.id = 'save-preset';
    make('topbar', root); const message = make('', root); message.id = 'message'; root.append(new Element('footer'));
    root.createElement = tag => new Element(tag); root.getElementById = id => root.querySelector('#' + id);
    const window = new Element(); Object.assign(window, { innerWidth: 1280, innerHeight: 900, scrollY: 0, matchMedia: () => ({ matches: true }) });
    const globals = { document: root, window, localStorage: storage, ResizeObserver: class { observe() {} } };
    const previous = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    try {
        let errors = 0; const layout = initLayout({ onStorageError: () => errors++ });
        const panels = Object.fromEntries(root.querySelectorAll('.dock-panel').map(panel => [panel.dataset.panel, panel]));
        run({ layout, panels, window, root, errors: () => errors });
    } finally { for (const [key, descriptor] of Object.entries(previous)) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; } }
}

test('Echte Fensterbedienung speichert alle Zustaende sofort und stellt sie beim Neustart wieder her', () => {
    const storage = memory(); let saved;
    fixture(storage, ({ layout, panels, root, window }) => {
        Object.entries(panels).forEach(([id, panel], i) => {
            const grip = panel.querySelector('.panel-grip'); grip.fire('keydown', { altKey: true, key: 'Home' });
            const moves = [[], ['End'], ['ArrowLeft'], ['ArrowRight'], ['ArrowRight', 'ArrowRight']][i % 5];
            for (const key of moves) grip.fire('keydown', { altKey: true, key });
            const toggle = panel.querySelector('.panel-toggle');
            if (panel.classList.contains('is-collapsed')) toggle.fire('click');
            const resize = panel.querySelector('.panel-resize');
            resize?.fire('keydown', { key: 'ArrowDown' });
            if (i % 2) { resize?.fire('keydown', { key: 'Home' }); toggle.fire('click'); }
            assert.equal(readLocal(layoutKey, null, storage).collapsed[id], !!(i % 2), id);
        });
        root.querySelector('.dock-splitter-left').fire('keydown', { key: 'ArrowRight' });
        root.querySelector('.dock-splitter-side').fire('keydown', { key: 'End' });
        saved = layout.snapshot(); window.fire('pagehide');
        assert.deepEqual(readLocal(layoutKey, null, storage), saved);
    });
    fixture(storage, ({ layout, panels }) => {
        assert.deepEqual(layout.snapshot(), saved);
        for (const [id, panel] of Object.entries(panels)) {
            assert.equal(panel.querySelector('.panel-content').hidden, saved.collapsed[id], id);
            assert.equal(panel.querySelector('.panel-toggle').attributes['aria-expanded'], String(!saved.collapsed[id]), id);
            if (saved.collapsed[id]) panel.querySelector('.panel-toggle').fire('click');
            assert.equal(panel.style.height ?? '', saved.heights[id] ? `${saved.heights[id]}px` : '', id);
        }
    });
});

test('Laden wird nicht vom alten Fensterzustand beim Neuladen ueberschrieben', () => {
    const storage = memory(); let expected;
    fixture(storage, ({ layout, panels, window }) => {
        for (const panel of Object.values(panels)) if (!panel.classList.contains('is-collapsed')) panel.querySelector('.panel-toggle').fire('click');
        const current = createBackup({ layout: layout.snapshot() });
        const target = createBackup({ layout: { heights: { rds: 330 }, collapsed: { stations: true } } });
        const imported = parseBackup(JSON.stringify(target), current); expected = imported.layout;
        layout.setSavingEnabled(false); storeBackup(imported, storage); window.fire('pagehide');
        assert.deepEqual(readLocal(layoutKey, null, storage), expected);
    });
    fixture(storage, ({ layout, panels }) => {
        assert.deepEqual(layout.snapshot(), expected);
        assert.equal(panels.rds.querySelector('.panel-content').hidden, false);
        assert.equal(panels.rds.style.height, '330px');
    });
});

test('Gesperrter Speicher meldet Layoutfehler einmal; das aktuelle Layout bleibt sicherbar', () => {
    fixture({ getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); } }, ({ layout, panels, errors }) => {
        panels.rds.querySelector('.panel-toggle').fire('click');
        panels.dab.querySelector('.panel-toggle').fire('click');
        assert.equal(errors(), 1);
        assert.equal(layout.snapshot().collapsed.rds, false);
        assert.equal(layout.snapshot().collapsed.dab, false);
    });
});
