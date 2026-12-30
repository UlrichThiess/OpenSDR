import test from 'node:test';
import assert from 'node:assert/strict';
import { initFavorites } from '../src/favorites.js';

function fixture(run, { grouped = false, isSelectable } = {}) {
    class Element {
        constructor() {
            this.children = []; this.parentElement = null; this.className = ''; this.dataset = {}; this.style = {}; this.listeners = {};
            this.classList = {
                contains: name => this.className.split(' ').includes(name),
                toggle: (name, enabled) => { const classes = new Set(this.className.split(' ').filter(Boolean)); if (enabled) classes.add(name); else classes.delete(name); this.className = [...classes].join(' '); },
                add: name => this.classList.toggle(name, true), remove: name => this.classList.toggle(name, false)
            };
        }
        append(...nodes) { for (const node of nodes) { node.remove(); node.parentElement = this; this.children.push(node); } }
        remove() { if (this.parentElement) { const list = this.parentElement.children; list.splice(list.indexOf(this), 1); this.parentElement = null; } }
        insertBefore(node, next) { node.remove(); node.parentElement = this; this.children.splice(next ? this.children.indexOf(next) : this.children.length, 0, node); }
        after(node) { const next = this.parentElement.children[this.parentElement.children.indexOf(this) + 1]; this.parentElement.insertBefore(node, next); }
        replaceChildren(...nodes) { for (const child of [...this.children]) child.remove(); this.append(...nodes); }
        matches(selector) { return this.classList.contains(selector.slice(1)); }
        closest(selector) { for (let node = this; node; node = node.parentElement) if (node.matches(selector)) return node; return null; }
        querySelector(selector) { for (const child of this.children) { const found = child.matches(selector) ? child : child.querySelector(selector); if (found) return found; } return null; }
        cloneNode(deep) { const copy = new Element(); copy.className = this.className; copy.dataset = { ...this.dataset }; copy.textContent = this.textContent; if (deep) copy.append(...this.children.map(child => child.cloneNode(true))); return copy; }
        setAttribute(name, value) { this[name] = value; }
        addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
        setPointerCapture(id) { this.pointer = id; }
        hasPointerCapture(id) { return this.pointer === id; }
        releasePointerCapture(id) { this.pointer = null; fire('lostpointercapture', { pointerId: id }, this); }
        focus() { document.activeElement = this; }
        getBoundingClientRect() {
            if (this.classList.contains('preset-wrapper')) {
                const index = this.parentElement.children.indexOf(this), left = 10 + index % 2 * 110, top = 40 + Math.floor(index / 2) * 40;
                return { left, top, right: left + 100, bottom: top + 30, width: 100, height: 30 };
            }
            return { left: 0, top: 0, right: 300, bottom: 200, width: 300, height: 200 };
        }
    }
    const window = new Element(), body = new Element(), panel = new Element(), list = new Element(), add = new Element();
    panel.className = 'dock-panel'; panel.append(list); body.append(panel);
    const previous = { document: globalThis.document, window: globalThis.window };
    globalThis.document = { body, createElement: () => new Element(), getElementById: () => add }; globalThis.window = window;
    const original = ['A', 'B', 'C'].map((name, i) => ({ name, hz: grouped ? [6000000, 9500000, 99500000][i] : 99500000 + i * 100000, mode: grouped && i < 2 ? 'AM' : 'WBFM' }));
    let items = original, sorting = grouped ? 'band-frequency' : 'manual', writes = 0, selections = 0, edits = 0, editedIndex;
    function fire(name, changes = {}, target = list) {
        let stopped = false;
        const event = { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0,
            buttons: name === 'pointerup' || name === 'mouseup' ? 0 : 1, clientX: 185, clientY: 95, target,
            preventDefault() {}, stopImmediatePropagation() { stopped = true; }, ...changes };
        // Globale Capture-Listener laufen zuerst, danach die lokalen Listener.
        for (const callback of window.listeners[name] ?? []) { callback(event); if (stopped) return; }
        for (let node = target; node && node !== window; node = node.parentElement) {
            for (const callback of node.listeners[name] ?? []) { callback(event); if (stopped) return; }
        }
    }
    try {
        const render = initFavorites(list, { isSelectable, getItems: () => items, getSort: () => sorting,
            onChange: (value, reordered) => { items = value; writes++; if (reordered) sorting = 'manual'; },
            onSelect: () => selections++, onEdit: index => { edits++; editedIndex = index; }, label: item => item.name });
        render();
        const names = () => items.map(item => item.name);
        const visible = () => list.children.filter(child => child.classList.contains('preset-wrapper')).map(child => child.querySelector('.preset').textContent);
        const begin = () => { fire('pointerdown', { clientX: 50, clientY: 55 }, list.children[0].children[0]); fire('pointermove'); assert.deepEqual(visible(), ['B', 'C', 'A']); };
        run({ list, body, panel, fire, begin, names, visible, render, writes: () => writes, selections: () => selections, edits: () => edits,
            editedIndex: () => editedIndex, sorting: () => sorting, sort: value => { sorting = value; render(); } });
    } finally { Object.assign(globalThis, previous); }
}

for (const loseCapture of [false, true]) for (const release of ['pointerup', 'mouseup', 'pointermove']) {
    test(`Favorit bleibt sofort an der Vorschauposition: ${release}, Capture-Verlust ${loseCapture}`, () => {
        fixture(({ list, body, fire, begin, names, visible, writes, selections }) => {
            begin();
            if (loseCapture) list.releasePointerCapture(1);
            assert.deepEqual(visible(), ['B', 'C', 'A']); assert.equal(writes(), 0);
            fire(release, { buttons: 0 });
            assert.deepEqual(names(), ['B', 'C', 'A']); assert.equal(writes(), 1);
            assert.equal(list.hasPointerCapture(1), false); assert.equal(body.querySelector('.preset-ghost'), null);
            fire('lostpointercapture'); fire('pointercancel'); fire('mouseup');
            assert.equal(writes(), 1); assert.deepEqual(names(), ['B', 'C', 'A']);
            fire('click', { detail: 1 }, list.children[2].children[0]); assert.equal(selections(), 0);
        });
    });
}

test('Loslassen berechnet die sichtbare Favoritenreihenfolge nach Umbruch nicht erneut', () => {
    fixture(({ fire, begin, names }) => {
        begin(); fire('pointerup', { clientX: 20, clientY: 55 });
        assert.deepEqual(names(), ['B', 'C', 'A']);
    });
});

test('Bandtrenner bleiben Dekoration: Bearbeiten und Loeschen treffen den richtigen Favoriten', () => {
    fixture(({ list, fire, names, editedIndex, sorting, sort }) => {
        assert.equal(list.children.length, 5);
        assert.equal(list.children[1].role, 'separator'); assert.equal(list.children[3].role, 'separator');
        const second = list.children[2].children[0];
        fire('contextmenu', {}, second); assert.equal(editedIndex(), 1); assert.equal(document.activeElement, second);
        fire('keydown', { key: 'Delete' }, second);
        assert.deepEqual(names(), ['A', 'C']); assert.equal(sorting(), 'band-frequency');
        assert.equal(list.children.length, 3); assert.equal(document.activeElement.textContent, 'C');
        sort('name'); assert.equal(list.children.length, 2);
        sort('frequency'); assert.equal(list.children.length, 2);
        sort('band-name'); assert.equal(list.children.length, 3);
        sort('band-frequency'); assert.equal(list.children.length, 3);
    }, { grouped: true });
});

test('Ziehen ueber Bandgrenzen bleibt sofort wirksam; Abbruch stellt die Trennlinien wieder her', () => {
    fixture(({ list, fire, begin, names, sorting }) => {
        begin(); assert.equal(list.children.length, 3);
        list.releasePointerCapture(1); fire('mouseup');
        assert.deepEqual(names(), ['B', 'C', 'A']); assert.equal(sorting(), 'manual'); assert.equal(list.children.length, 3);
    }, { grouped: true });
    fixture(({ list, fire, begin, names, sorting }) => {
        begin(); fire('keydown', { key: 'Escape' });
        assert.deepEqual(names(), ['A', 'B', 'C']); assert.equal(sorting(), 'band-frequency'); assert.equal(list.children.length, 5);
        fire('keydown', { key: 'ArrowRight', altKey: true }, list.children[0].children[0]);
        assert.deepEqual(names(), ['B', 'A', 'C']); assert.equal(sorting(), 'manual'); assert.equal(list.children.length, 3);
    }, { grouped: true });
});

test('Favoriten lassen sich nach Capture-Verlust weiterziehen oder bewusst abbrechen', () => {
    fixture(({ list, fire, begin, names, visible }) => {
        begin(); list.releasePointerCapture(1);
        fire('pointermove', { clientX: 20, clientY: 55 }); assert.deepEqual(visible(), ['A', 'B', 'C']);
        fire('pointerup', { clientX: 20, clientY: 55 }); assert.deepEqual(names(), ['A', 'B', 'C']);
    });
    for (const cancel of ['pointercancel', 'blur', 'Escape']) fixture(({ list, fire, begin, names, visible, writes }) => {
        begin(); list.releasePointerCapture(1);
        if (cancel === 'Escape') fire('keydown', { key: 'Escape' }); else fire(cancel);
        fire('pointerup'); assert.deepEqual(names(), ['A', 'B', 'C']); assert.deepEqual(visible(), ['A', 'B', 'C']); assert.equal(writes(), 0);
    });
});

test('Entfernen ausserhalb, Rueckkehr ins Fenster und normaler Klick behalten ihre Funktion', () => {
    fixture(({ fire, begin, names }) => { begin(); fire('pointerup', { clientX: 400 }); assert.deepEqual(names(), ['B', 'C']); });
    fixture(({ fire, begin, names }) => { begin(); fire('pointermove', { clientX: 400 }); fire('pointerup'); assert.deepEqual(names(), ['B', 'C', 'A']); });
    fixture(({ list, fire, names, writes, selections, edits }) => {
        const button = list.children[0].children[0];
        fire('pointerdown', { clientX: 50, clientY: 55 }, button); fire('pointerup', { clientX: 50, clientY: 55 });
        fire('click', { detail: 1 }, button); assert.equal(selections(), 1); assert.equal(writes(), 0);
        fire('contextmenu', {}, button); assert.equal(edits(), 1); assert.deepEqual(names(), ['A', 'B', 'C']);
    });
});

test('Gesperrte Favoriten bleiben bearbeitbar und werden beim Empfaengerwechsel wieder aktiv', () => {
    let high = 30000000;
    fixture(({ list, fire, render, selections, editedIndex, names }) => {
        const fm = list.children.at(-1).children[0];
        assert.equal(fm['aria-disabled'], 'true');
        fire('click', { detail: 1 }, fm);
        fire('click', { detail: 0 }, fm);
        assert.equal(selections(), 0);
        fire('keydown', { key: 'F2' }, fm);
        assert.equal(editedIndex(), 2);
        fire('click', { detail: 1 }, list.children[0].children[0]);
        assert.equal(selections(), 1);
        high = 108000000;
        render();
        const enabled = list.children.at(-1).children[0];
        assert.equal(enabled['aria-disabled'], 'false');
        fire('click', { detail: 0 }, enabled);
        assert.equal(selections(), 2);
        assert.deepEqual(names(), ['A', 'B', 'C']);
    }, { grouped: true, isSelectable: preset => preset.hz <= high });
});
