import { byId, cancelWorkspaceFrame, moveOverlay, workspaceFrame, workspaceOn, workspaceVisible } from '../src/workspace.js';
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
            add: name => this.classList.toggle(name, true), remove: (...names) => names.forEach(name => this.classList.toggle(name, false))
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
    removeAttribute(name) { delete this.attributes[name]; }
    removeEventListener(name, callback) { this.listeners[name] = (this.listeners[name] || []).filter(fn=>fn!==callback); }
    addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
    fire(name, event = {}) {
        const current = { target: this, preventDefault() {}, ...event };
        for (const callback of this.listeners[name] ?? []) callback(current);
        if (current.bubbles !== false) this.parentElement?.fire(name, current);
    }
    dispatchEvent(event) { this.fire(event.type, { bubbles: event.bubbles }); return true; }
    closest(selector) {
        const tags = selector.split(',').map(tag => tag.trim());
        for (let node = this; node; node = node.parentElement) if (tags.includes(node.tagName)) return node;
        return null;
    }
    setPointerCapture(id) { this.pointerCapture = id; }
    hasPointerCapture(id) { return this.pointerCapture === id; }
    releasePointerCapture(id) { this.pointerCapture = null; this.fire('lostpointercapture', { pointerId: id }); }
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
function fixture(storage, run, migrateRtty = false) {
    storage = { ...storage }; // Ein neues Storage-Objekt wie in einer neu geladenen Seite.
    const root = new Element('document'), main = new Element('main'), workspace = new Element(); workspace.className = 'workspace'; main.append(workspace); root.append(main);
    const make = (cls, parent = workspace) => { const el = new Element(); el.className = cls; parent.append(el); return el; };
    const tuning = make('tuning-card'); make('frequency-block', tuning); make('mode-block', tuning);
    for (const cls of ['controls-card', 'presets-card', 'spectrum-card', 'rds-card', 'rtty-card', 'cw-card', 'sstv-card', 'wfax-card', 'stanag-card', 'drm-card', 'dmr-card', 'navtex-card', 'dcf77-card', 'dgnss-card', 'adsb-card', 'ais-card', 'aprs-card', 'ft8-card', 'tmc-card', 'dab-card', 'dvb-card', 'video-card', 'audio-card', 'stations-card']) make(cls);
    const receiver = root.querySelector('.controls-card');
    make('panel-caption', receiver).id = 'receiver-rate';
    make('panel-count', receiver).id = 'receiver-kind';
    const preset = make(''); preset.id = 'save-preset';
    root.body = root;
    make('topbar', root).style.height = '60px'; const message = make('', root); message.id = 'message';
    root.createElement = tag => new Element(tag); root.getElementById = id => root.querySelector('#' + id);
    const window = new Element(); Object.assign(window, { innerWidth: 1280, innerHeight: 900, scrollY: 0, matchMedia: () => ({ matches: true }) });
    // Kein Frame laeuft von selbst: sofortiges Ablegen darf darauf nicht warten.
    const frames = new Map(); let frameId = 0;
    const globals = { document: root, window, localStorage: storage, ResizeObserver: class { observe() {} },
        requestAnimationFrame: callback => { frames.set(++frameId, callback); return frameId; }, cancelAnimationFrame: id => frames.delete(id) };
    const previous = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    let layout, deferred;
    function cleanup() {
        try { layout?.desktop.closeAll(); }
        finally { for (const [key,descriptor] of Object.entries(previous)) {
            if (descriptor) Object.defineProperty(globalThis,key,descriptor); else delete globalThis[key];
        }}
    }
    try {
        let errors = 0;
        layout = initLayout({ migrateRtty, onStorageError: () => errors++ });
        const panels = Object.fromEntries(root.querySelectorAll('.dock-panel').map(panel => [panel.dataset.panel, panel]));
        const result = run({ layout, panels, window, root, frames, errors: () => errors });
        if (result instanceof Promise) {
            deferred = true;
            return result.finally(cleanup);
        }
    } finally { if (!deferred) cleanup(); }
}

test('Die maximierte Weltkarte erhaelt auch nach einem Umbruch die aktuelle Kopfzeilenhoehe', () => {
    fixture(memory(), ({root, window}) => {
        assert.equal(root.body.style['--topbar-height'], '60px');
        root.querySelector('.topbar').style.height = '104px';
        window.fire('resize');
        assert.equal(root.body.style['--topbar-height'], '104px');
    });
});

test('Die Datenrate und der Empfaengertyp bleiben im eingeklappten Fenstertitel sichtbar', () => {
    fixture(memory(), ({ panels }) => {
        const bar = panels.receiver.querySelector('.panel-bar');
        assert.equal(panels.receiver.querySelector('.panel-content').hidden, true);
        assert.equal(bar.children[1].id, 'receiver-rate');
        assert.equal(bar.children[2].id, 'receiver-kind');
    });
});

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

test('DAB und RDS nutzen auch nach alten Hoehensicherungen automatische Groesse ohne Hoehengriffe', () => {
    const storage = memory();
    storage.setItem(layoutKey, JSON.stringify({ top: ['dab'], bottom: ['rds'], heights: { dab: 800, rds: 900 }, collapsed: { dab: false, rds: false } }));
    fixture(storage, ({ layout, panels, window }) => {
        for (const id of ['dab', 'rds']) {
            const panel = panels[id];
            assert.equal(panel.classList.contains('fixed-content'), true);
            assert.equal(panel.querySelector('.panel-resize'), null);
            assert.equal(panel.style.height, undefined); assert.equal(layout.snapshot().heights[id], undefined);
            const toggle = panel.querySelector('.panel-toggle'); toggle.fire('click');
            assert.equal(panel.querySelector('.panel-content').hidden, true);
            toggle.fire('click'); assert.equal(panel.querySelector('.panel-content').hidden, false);
            assert.equal(panel.style.height, undefined);
        }
        window.fire('pagehide');
        assert.equal(readLocal(layoutKey, null, storage).heights.dab, undefined);
        assert.equal(readLocal(layoutKey, null, storage).heights.rds, undefined);
    });
    fixture(storage, ({ layout, panels }) => {
        for (const id of ['dab', 'rds']) {
            assert.equal(panels[id].querySelector('.panel-resize'), null);
            assert.equal(panels[id].style.height, undefined); assert.equal(layout.snapshot().collapsed[id], false);
        }
    });
});

test('Laden wird nicht vom alten Fensterzustand beim Neuladen ueberschrieben', () => {
    const storage = memory(); let expected;
    fixture(storage, ({ layout, panels, window }) => {
        for (const panel of Object.values(panels)) if (!panel.classList.contains('is-collapsed')) panel.querySelector('.panel-toggle').fire('click');
        const current = createBackup({ layout: layout.snapshot() });
        const target = createBackup({ layout: { heights: { tmc: 330 }, collapsed: { stations: true, tmc: false } } });
        const imported = parseBackup(JSON.stringify(target), current); expected = imported.layout;
        layout.setSavingEnabled(false); storeBackup(imported, storage); window.fire('pagehide');
        assert.deepEqual(readLocal(layoutKey, null, storage), expected);
    });
    fixture(storage, ({ layout, panels }) => {
        assert.deepEqual(layout.snapshot(), expected);
        assert.equal(panels.rds.querySelector('.panel-content').hidden, false);
        assert.equal(panels.tmc.style.height, '330px');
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

function mouseDrag({ root, panels, window }, zone = 'main', panelId = 'rds', pointerType='mouse') {
    const area = root.querySelector('.dock-layout');
    const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
    area.getBoundingClientRect = () => rect(10, 100, 1260, 700);
    for (const [name, box] of Object.entries({ top: [10, 100, 1260, 0], left: [10, 100, 250, 700], main: [268, 100, 744, 700], side: [1020, 100, 250, 700], bottom: [10, 800, 1260, 0] })) {
        root.querySelector('.dock-' + name).getBoundingClientRect = () => rect(...box);
    }
    const event = { pointerId: 1, pointerType, button: 0, buttons: 1, clientX: 100, clientY: 400 };
    // Globale Capture-Listener laufen vor den lokalen Layout-Listenern.
    const fire = (type, changes = {}, target = area) => {
        const next = { ...event, ...changes, target };
        window.fire(type, next); target.fire(type, next);
    };
    panels[panelId].querySelector('.panel-grip').fire('pointerdown', event);
    const [clientX, clientY] = { top: [640, 110], main: [640, 400], side: [1100, 400], bottom: [640, 790] }[zone];
    Object.assign(event, { clientX, clientY });
    fire('pointermove');
    assert.equal(root.querySelector('.dock-placeholder')?.parentElement.dataset.zone, zone);
    return { area, fire, panel: panels[panelId] };
}

for (const zone of ['top', 'main', 'side', 'bottom']) {
    test(`Maus legt ${zone} sofort ab und speichert ohne Timer oder Animationsframe`, () => {
        const storage = memory();
        fixture(storage, state => {
            const { fire, area, panel } = mouseDrag(state, zone);
            fire('pointerup', { buttons: 0 });
            assert.equal(panel.parentElement.dataset.zone, zone);
            assert.ok(readLocal(layoutKey, null, storage)[zone].includes('rds'));
            assert.equal(state.frames.size, 0);
            assert.equal(state.root.querySelector('.dock-placeholder'), null);
            assert.equal(area.hasPointerCapture(1), false);
            // Nachlaufende Ereignisse duerfen die erfolgreiche Ablage nicht aendern.
            fire('mouseup', { buttons: 0 }); fire('pointercancel'); state.window.fire('blur');
            assert.equal(panel.parentElement.dataset.zone, zone);
        });
    });
}

for (const release of ['pointerup', 'mouseup', 'pointermove']) {
    test(`Verlorene Maus-Erfassung laesst die Vorschau stehen; ${release} uebernimmt sie sofort`, () => {
        const storage = memory();
        fixture(storage, state => {
            const { area, fire, panel } = mouseDrag(state);
            area.releasePointerCapture(1);
            assert.ok(state.root.querySelector('.dock-placeholder'), 'Capture-Verlust ist kein Abbruch');
            assert.equal(panel.classList.contains('is-dragging'), true);
            // Nach dem Capture-Verlust kann das Ereignis auch ausserhalb des Layout-DOM eintreffen.
            fire(release, { buttons: 0 }, state.root.querySelector('.topbar'));
            assert.equal(panel.parentElement.dataset.zone, 'main');
            assert.ok(readLocal(layoutKey, null, storage).main.includes('rds'));
            assert.equal(state.frames.size, 0);
        });
    });
}

test('Weiterziehen nach Capture-Verlust aktualisiert weiterhin die sichtbare Zielposition', () => {
    fixture(memory(), state => {
        const { area, fire, panel } = mouseDrag(state);
        area.releasePointerCapture(1);
        fire('pointermove', { clientX: 1100, clientY: 400 }, state.root.querySelector('.topbar'));
        assert.equal(state.root.querySelector('.dock-placeholder').parentElement.dataset.zone, 'side');
        fire('pointerup', { buttons: 0, clientX: 1100, clientY: 400 });
        assert.equal(panel.parentElement.dataset.zone, 'side');
    });
});

for (const cancel of ['Escape', 'pointercancel', 'blur', 'outside']) {
    test(`Echter Abbruch durch ${cancel} stellt weiterhin die Ausgangsposition her`, () => {
        const storage = memory();
        fixture(storage, state => {
            const before = state.layout.snapshot();
            const { area, fire } = mouseDrag(state);
            area.releasePointerCapture(1);
            if (cancel === 'Escape') state.root.fire('keydown', { key: 'Escape' });
            else if (cancel === 'blur') state.window.fire('blur');
            else if (cancel === 'outside') fire('pointerup', { buttons: 0, clientX: 0 });
            else fire('pointercancel');
            fire('mouseup', { buttons: 0 });
            assert.deepEqual(state.layout.snapshot(), before);
            assert.deepEqual(readLocal(layoutKey, null, storage), before);
            assert.equal(state.frames.size, 0);
            assert.equal(state.root.querySelector('.dock-placeholder'), null);
        });
    });
}

test('Andere Zeiger und Maustasten beenden einen laufenden Fensterzug nicht', () => {
    fixture(memory(), state => {
        const { fire, panel } = mouseDrag(state);
        fire('pointerup', { pointerId: 2, buttons: 0 });
        fire('mouseup', { button: 2 });
        assert.equal(panel.classList.contains('is-dragging'), true);
        fire('pointerup', { buttons: 0 });
        assert.equal(panel.parentElement.dataset.zone, 'main');
    });
});

test('Platz fuer neue Filterfavoriten erweitert das Audiofenster und bleibt beim Neustart erhalten', () => {
    const storage = memory();
    fixture(storage, ({ layout, panels }) => {
        panels.audio.style.height = '547px';
        layout.growPanel('audio', 47);
        assert.equal(panels.audio.style.height, '594px'); assert.equal(layout.snapshot().heights.audio, 594);
        assert.equal(readLocal(layoutKey, null, storage).heights.audio, 594);
        for (const extra of [0, NaN, Infinity]) layout.growPanel('audio', extra);
        assert.equal(layout.snapshot().heights.audio, 594);
        layout.growPanel('audio', 32); assert.equal(layout.snapshot().heights.audio, 626);
    });
    fixture(storage, ({ layout, panels }) => {
        assert.equal(panels.audio.style.height, '626px'); assert.equal(layout.snapshot().heights.audio, 626);
    });
});

test('Zuklappen der Filterfavoriten gibt Fensterhoehe frei und speichert die kleinere Hoehe', () => {
    const storage = memory();
    fixture(storage, ({ layout, panels }) => {
        panels.audio.style.height = '580px';
        layout.growPanel('audio', 224); layout.setPanelMinimum('audio', 804);
        assert.equal(layout.snapshot().heights.audio, 804);
        layout.setPanelMinimum('audio', 580); layout.growPanel('audio', -224);
        assert.equal(layout.snapshot().heights.audio, 580);
        assert.equal(readLocal(layoutKey, null, storage).heights.audio, 580);
        layout.growPanel('audio', -1000); assert.equal(layout.snapshot().heights.audio, 580);
    });
    fixture(storage, ({ layout, panels }) => {
        assert.equal(panels.audio.style.height, '580px'); assert.equal(layout.snapshot().heights.audio, 580);
    });
});


test('Audio-Mindesthoehe schuetzt alle Favoriten beim Verkleinern, Zuklappen und Wiederherstellen', () => {
    const storage = memory();
    fixture(storage, ({ layout, panels, window }) => {
        const panel = panels.audio, resize = panel.querySelector('.panel-resize');
        layout.setPanelMinimum('audio', 800);
        assert.equal(panel.style.minHeight, '800px'); assert.equal(resize.attributes['aria-valuemin'], '800');
        resize.fire('pointerdown', { button: 0, pointerId: 7, clientY: 100 });
        window.fire('pointermove', { pointerId: 7, clientY: -1000, buttons: 1 }); window.fire('pointerup', { pointerId: 7 });
        assert.equal(layout.snapshot().heights.audio, 800);
        resize.fire('keydown', { key: 'ArrowUp' }); assert.equal(layout.snapshot().heights.audio, 800);
        panel.querySelector('.panel-toggle').fire('click'); panel.querySelector('.panel-toggle').fire('click');
        assert.equal(panel.style.minHeight, '800px'); assert.equal(panel.style.height, '800px');
        layout.setPanelMinimum('audio', 700); resize.fire('keydown', { key: 'ArrowUp' });
        assert.equal(layout.snapshot().heights.audio, 780);
    });
    fixture(storage, ({ layout, panels }) => {
        layout.setPanelMinimum('audio', 700); assert.equal(panels.audio.style.height, '780px');
        layout.setPanelMinimum('audio', 2100); assert.equal(panels.audio.style.height, '2100px');
        assert.equal(panels.audio.querySelector('.panel-resize').attributes['aria-valuemax'], '2100');
    });
});

test('Fensterhoehe endet bei globalem Loslassen ohne Capture; Escape und Blur brechen ab', () => {
    for (const release of ['pointerup', 'mouseup', 'pointermove']) fixture(memory(), ({ layout, panels, window }) => {
        const resize = panels.spectrum.querySelector('.panel-resize');
        resize.fire('keydown', { key: 'ArrowDown' }); const original = layout.snapshot().heights.spectrum;
        resize.fire('pointerdown', { button: 0, pointerId: 7, pointerType: 'mouse', clientY: 100 }); resize.releasePointerCapture(7);
        window.fire(release, { button: 0, pointerId: 7, clientY: 180, buttons: 0 });
        assert.equal(layout.snapshot().heights.spectrum, original + 80);
        window.fire('pointercancel', { pointerId: 7 }); assert.equal(layout.snapshot().heights.spectrum, original + 80);
        for (const cancel of ['Escape', 'blur']) {
            resize.fire('pointerdown', { button: 0, pointerId: 8, pointerType: 'mouse', clientY: 100 });
            window.fire('pointermove', { pointerId: 8, clientY: 200, buttons: 1 });
            if (cancel === 'Escape') resize.fire('keydown', { key: cancel }); else window.fire(cancel);
            assert.equal(layout.snapshot().heights.spectrum, original + 80);
        }
    });
});

test('Wiederholtes Ziehen behaelt die volle Fensterhoehe und friert alle inneren Bereiche bis zur Ablage ein', () => {
    fixture(memory(), state => {
        const events = [];
        for (const [id, panel] of Object.entries(state.panels)) for (const name of ['paneldockstart', 'paneldockend']) {
            panel.addEventListener(name, () => events.push([id, name, state.root.querySelector('.dock-layout').classList.contains('dragging')]));
        }
        const panel = state.panels.spectrum; panel.style.height = '700px';
        for (const zone of ['side', 'main', 'side', 'main']) {
            events.length = 0;
            const { fire } = mouseDrag(state, zone, 'spectrum');
            assert.equal(panel.style.height, '700px');
            assert.equal(events.length, Object.keys(state.panels).length);
            assert.ok(events.every(([, name, dragging]) => name === 'paneldockstart' && !dragging));
            fire('pointerup', { buttons: 0 });
            assert.equal(panel.style.height, '700px'); assert.equal(panel.parentElement.dataset.zone, zone);
            assert.equal(events.filter(([, name]) => name === 'paneldockend').length, Object.keys(state.panels).length);
            assert.ok(events.every(([, , dragging]) => !dragging));
        }
    });
});

test('Leertaste ueber Titeln speichert den Klappzustand; Greifcursor gilt schon vor der Ziehschwelle', () => {
    const storage = memory();
    fixture(storage, ({ panels, root, window }) => {
        const panel = panels.audio, bar = panel.querySelector('.panel-bar'), grip = panel.querySelector('.panel-grip');
        assert.equal(grip.title, undefined);
        bar.fire('pointerenter', { pointerType: 'mouse', bubbles: false });
        root.fire('keydown', { key: ' ' });
        assert.equal(readLocal(layoutKey, null, storage).collapsed.audio, true);
        root.fire('keydown', { key: ' ' });
        assert.equal(readLocal(layoutKey, null, storage).collapsed.audio, false);
        const layout = root.querySelector('.dock-layout');
        bar.fire('pointerdown', { target: grip, button: 0, pointerType: 'mouse', pointerId: 7, clientX: 100, clientY: 100 });
        assert.equal(layout.classList.contains('panel-grabbing'), true);
        assert.equal(panel.classList.contains('is-dragging'), false);
        window.fire('pointerup', { button: 0, pointerType: 'mouse', pointerId: 7, clientX: 100, clientY: 100 });
        assert.equal(layout.classList.contains('panel-grabbing'), false);
    });
});

test('SSTV und DVB-Video folgen dem Bildformat und ignorieren gespeicherte Hoehen', () => {
    const storage = memory();
    storage.setItem(layoutKey, JSON.stringify({heights:{video:414,sstv:326}}));
    fixture(storage, ({layout, panels}) => {
        for (const id of ['video','sstv']) {
            assert.ok(panels[id].classList.contains('fixed-content'));
            assert.equal(panels[id].querySelector('.panel-resize'),null);
            assert.equal(layout.snapshot().heights[id],undefined);
        }
    });
});

test('Alle Fenster zeigt bei Ja auch im Stillstand alle Fenster, bei Nein nur passende',()=>{
    const storage = memory();
    storage.setItem(layoutKey, JSON.stringify({top:['rtty'],bottom:['rds','tmc'], heights:{rtty:407,tmc:280},
        collapsed:{tmc:false,dab:true,rtty:false}}));
    fixture(storage,({layout,panels,root})=>{
        const original = layout.snapshot();
        const dynamic = ['receiver','rtty','cw','sstv','wfax','stanag','dmr','navtex','dcf77','dgnss','adsb','ais','aprs','ft8','dab','drm','dvb','video','rds','tmc'];
        const visible = () => dynamic.filter(id=>!panels[id].hidden);
        for (const [mode,ids] of [
            ['WBFM',['receiver','rds','tmc']], ['DAB',['receiver','dab','rds','tmc']], ['DRM',['receiver','drm']],
            ['DVB',['receiver','dvb','video']], ['RTTY',['receiver','rtty']], ['SSTV',['receiver','sstv']], ['WFAX',['receiver','wfax']], ['STANAG',['receiver','stanag']], ['DMR',['receiver','dmr']], ['NAVTEX',['receiver','navtex']], ['DCF77',['receiver','dcf77']], ['DGNSS',['receiver','dgnss']], ['ADS-B',['receiver','adsb']], ['HFDL',['receiver','adsb']], ['AIS',['receiver','ais']], ['APRS',['receiver','aprs']],
            ...['FT4/FT8','FT4','FT8'].map(mode=>[mode,['receiver','ft8']]),
            ['CW',['receiver','cw']],
            ...['AM','NBFM','LSB','USB'].map(mode=>[mode,['receiver']])
        ]) {
            for (const playing of [true,false]) {
                layout.setReception(mode,playing,false);
                assert.deepEqual(visible(),playing ? ids : [],mode);
                for (const id of ['mode','settings','stations','presets','audio','spectrum']) assert.ok(!panels[id].hidden,id);
                const dock = root.querySelector('.dock-layout');
                assert.equal(dock.classList.contains('has-top'),playing && ['RTTY','CW','SSTV','WFAX','STANAG','DMR','NAVTEX','DCF77','DGNSS','ADS-B','HFDL','AIS','APRS'].includes(mode));
                assert.equal(dock.classList.contains('has-bottom'),playing && ids.includes('tmc'));
                assert.deepEqual(layout.snapshot(),original);
                layout.setReception(mode,playing,true);
                assert.deepEqual(visible(),dynamic);
                assert.equal(panels.rtty.style.height,'407px');
                assert.deepEqual(layout.snapshot(),original);
            }
        }
        layout.setReception('AM',true,false,true);
        assert.deepEqual(visible(),['receiver','cw']);
        layout.setReception('AM',true,false,false);
        assert.deepEqual(visible(),['receiver']);
        layout.setReception('AM',false,false,true);
        assert.deepEqual(visible(),[]);
        layout.setReception('RTTY',false,false);
        layout.showPanel('rtty',true);
        assert.equal(panels.rtty.hidden,true);
        layout.setReception('RTTY',true,false);
        assert.equal(panels.rtty.hidden,false);
        layout.setReception('AM',false,false);
        layout.reset();
        assert.equal(panels.receiver.hidden,true);
        assert.deepEqual(layout.snapshot().side,['audio','stations','ft8','rtty','cw','sstv','wfax','stanag','dmr','navtex','dcf77','dgnss','adsb','ais','aprs','video']);
    });
});

test('RTTY folgt bei alten Standardpositionen der Bandwahl, individuelle Anordnungen bleiben erhalten',()=>{
    const previous = ['settings','presets','mode','dab','dvb','rtty','rds','tmc','receiver'];
    const last = ['settings','presets','mode','dab','dvb','rds','tmc','receiver','rtty'];
    const old = {left:last,main:['spectrum'],side:['audio','stations','video'],collapsed:{rtty:false},heights:{rtty:401}};
    for (const [config, migrate, zone] of [
        [{left:previous},true,'side'], [{left:previous},false,'left'],
        [{main:['dvb'],side:['stations']},true,'side'], [{main:['stations']},false,'main'],
        [old,false,'side'], [{...old,side:['stations','audio','video']},false,'left'],
        [{top:['rtty']},true,'top']
    ]) {
        const storage = memory();
        storage.setItem(layoutKey,JSON.stringify(config));
        fixture(storage,({layout})=>{
            const saved = layout.snapshot();
            assert.ok(saved[zone].includes('rtty'));
            assert.equal(saved[zone].indexOf('cw'),saved[zone].indexOf('rtty')+1);
            assert.equal(saved[zone].indexOf('sstv'),saved[zone].indexOf('cw')+1);
            if (zone==='side' || zone==='main') assert.equal(saved[zone].indexOf('rtty'),saved[zone].indexOf('stations')+1);
            if (config.heights) {
                assert.equal(saved.heights.rtty,401);
                assert.equal(saved.collapsed.rtty,false);
            }
        },migrate);
    }
    const storage = memory();
    fixture(storage,({layout})=>storage.setItem(layoutKey,JSON.stringify({...layout.snapshot(),...old})));
    fixture(storage,({layout})=>assert.deepEqual(layout.snapshot().left,[...last.slice(0,4),'drm',...last.slice(4),'cw','sstv','wfax','stanag','dmr','navtex','dcf77','dgnss','adsb','ais','aprs']));
});

function desktopFixture(state) {
    const {window, root} = state;
    root.documentElement = {lang:'de'};
    const opened = [];
    function popup() {
        const win = new Element(), doc = new Element();
        doc.head = new Element('head');
        doc.body = new Element('body');
        doc.documentElement = new Element('html');
        doc.getElementById = id=>doc.body.querySelector('#'+id);
        doc.defaultView = win;
        Object.assign(win,{document:doc,opener:window,screenX:1500,screenY:70,innerWidth:652,innerHeight:501,
            outerWidth:656,outerHeight:545,moves:[],
            moveTo(left,top) { this.moves.push([left,top]); this.screenX=left; this.screenY=top; },
            close() { this.closed = true; this.fire('pagehide'); }});
        return win;
    }
    window.open = (url,target,features)=>{
        const child = popup();
        opened.push({url,target,features,child});
        return child;
    };
    return opened;
}

test('Am Innenrand andocken, erst ausserhalb auskoppeln, Original samt Zustand zurueckholen',()=>{
    const storage=memory();
    fixture(storage,state=>{
        const opened=desktopFixture(state);
        const {layout,panels,root}=state;
        const before=layout.snapshot();
        const {fire,panel}=mouseDrag(state,'side','sstv');
        fire('pointerup',{buttons:0,clientX:1290,screenX:1500,screenY:250});
        assert.equal(opened.length,1);
        const {child,features}=opened[0];
        assert.equal(opened[0].url,'about:blank');
        assert.match(features,/popup=yes/);
        assert.equal(panel.parentElement,child.document.body);
        assert.equal(panel.querySelector('.panel-content').hidden,false);
        assert.equal(root.getElementById('panel-content-sstv'),null);
        assert.equal(byId('panel-content-sstv'),panel.querySelector('.panel-content'));
        assert.deepEqual(layout.snapshot(),before);
        // Mehrere Fenster nebeneinander. Die uebrigen Plaetze duerfen
        // sich beim Schliessen in anderer Reihenfolge nicht verschieben.
        mouseDrag(state,'main','rtty').fire('pointerup',{buttons:0,clientY:-2,screenX:450,screenY:50});
        assert.equal(opened.length,2);
        child.fire('resize');
        child.close();
        assert.equal(panel.parentElement,root.querySelector('.dock-side'));
        assert.ok(panel.classList.contains('is-collapsed'));
        assert.equal(panels.rtty.parentElement,opened[1].child.document.body);
        assert.deepEqual(layout.snapshot(),before);
        opened[1].child.close();
        mouseDrag(state,'main','sstv').fire('pointerup',{buttons:0,clientX:-50,screenX:-250,screenY:400});
        assert.match(opened[2].features,/width=652,height=501,left=-350,top=316/);
        layout.reset();
        assert.ok(opened[2].child.closed);
        assert.equal(byId('panel-content-sstv'),panel.querySelector('.panel-content'));
        assert.deepEqual(layout.snapshot(),before);
    });
});

test('Popupblocker, Abbruch, Touch und ein Ablagepunkt in der Kopfzeile verlieren kein Fenster',()=>{
    fixture(memory(),state=>{
        const {layout,root,window}=state, before=layout.snapshot();
        let attempts=0;
        window.open=()=>{attempts++;return null;};
        mouseDrag(state).fire('pointerup',{buttons:0,clientX:10,clientY:45});
        mouseDrag(state).fire('pointercancel',{clientX:-4});
        const drag=mouseDrag(state);
        root.fire('keydown',{key:'Escape'});
        drag.fire('pointerup',{buttons:0,clientX:1350});
        mouseDrag(state,'main','rds','touch').fire('pointerup',{buttons:0,clientX:1300});
        assert.equal(attempts,0);
        mouseDrag(state).fire('pointerup',{buttons:0,clientY:903});
        assert.equal(attempts,1);
        assert.deepEqual(layout.snapshot(),before);
        assert.equal(root.querySelector('.dock-placeholder'),null);
    });
});

test('Empfangsstopp und Schliessen des Haupttabs holen die ausgekoppelten Fenster zurueck',()=>{
    fixture(memory(),state=>{
        const opened=desktopFixture(state);
        state.layout.setReception('SSTV',true,false);
        const {panel,fire}=mouseDrag(state,'main','sstv');
        fire('pointerup',{buttons:0,clientX:1310});
        state.layout.setReception('SSTV',false,false);
        assert.equal(opened[0].child.closed,true);
        assert.ok(panel.hidden);
        mouseDrag(state,'side','stations').fire('pointerup',{buttons:0,clientY:961});
        state.window.fire('pagehide');
        assert.equal(opened[1].child.closed,true);
        assert.equal(state.panels.stations.parentElement,state.root.querySelector('.dock-side'));
    });
});

test('Die Senderliste behaelt Tastatur und Kontextmenue auch bei verdecktem Haupttab',()=>{
    fixture(memory(),state=>{
        const opened=desktopFixture(state), {root,frames}=state;
        const menu=new Element();
        menu.ownerDocument=root;
        root.body.append(menu);
        let calls=0;
        workspaceOn(root,'keydown',()=>calls++);
        mouseDrag(state,'main','stations').fire('pointerup',{buttons:0,clientX:-7});
        const {child}=opened[0], doc=child.document;
        doc.fire('keydown',{key:'M'});
        assert.equal(calls,1);
        moveOverlay(menu,{ownerDocument:doc});
        assert.equal(menu.parentElement,doc.body);
        const childFrames=new Map();
        child.performance={timeOrigin:performance.timeOrigin+1000};
        child.requestAnimationFrame=fn=>{childFrames.set(1,fn);return 1;};
        child.cancelAnimationFrame=id=>childFrames.delete(id);
        const times=[];
        workspaceFrame(t=>times.push(t));
        assert.equal(frames.size,1);
        root.hidden=true;
        root.fire('visibilitychange');
        assert.equal(workspaceVisible(),true);
        assert.equal(frames.size,0);
        childFrames.get(1)(25);
        assert.deepEqual(times,[1025]);
        const pending=workspaceFrame(()=>assert.fail('abgebrochener Frame'));
        child.close();
        assert.equal(workspaceVisible(),false);
        assert.equal(menu.parentElement,root.body);
        assert.equal(menu.hidden,true);
        doc.fire('keydown',{key:'M'});
        assert.equal(calls,1);
        assert.equal(frames.size,1);
        cancelWorkspaceFrame(pending);
        assert.equal(frames.size,0);
    });
});

test('Beim Zuruecksetzen entfaellt auch ein noch ausstehendes Vordergrundfenster',async()=>{
    let requested, resolve;
    const pending=new Promise(done=>{resolve=done;});
    fixture(memory(),state=>{
        state.window.documentPictureInPicture={requestWindow(options){requested=options;return pending;}};
        mouseDrag(state,'main','rtty').fire('pointerup',{buttons:0,clientY:-1,shiftKey:true});
        assert.ok(requested.width>=320 && requested.height>=315);
        state.layout.reset();
    });
    let closed=false;
    resolve({close(){closed=true;}});
    await pending;
    assert.ok(closed);
});

test('Schliessen des Kartenfensters versteckt auch den Dialog im Tab',()=>{
    fixture(memory(),state=>{
        const opened=desktopFixture(state);
        const dialog=new Element('dialog'), parent=state.root.body;
        parent.append(dialog);
        dialog.open=true;
        dialog.close=()=>{dialog.open=false;};
        dialog.showModal=()=>{dialog.open=true;};
        const changes=[];
        state.layout.desktop.open('map',dialog,'Weltkarte',{},{width:960,height:540},320,detached=>changes.push(detached));
        assert.equal(dialog.parentElement,opened[0].child.document.body);
        assert.equal(dialog.open,true);
        opened[0].child.close();
        assert.equal(dialog.parentElement,parent);
        assert.equal(dialog.open,false);
        assert.deepEqual(changes,[true,false]);
    });
});

test('Links auskoppeln, weiterziehen, schliessen und rechts an der Maus neu oeffnen',t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const storage=memory(), key='opensdr-desktop-v1';
    storage.setItem(key,JSON.stringify({sstv:{width:520,height:380,left:1500,top:70}}));
    fixture(storage,state=>{
        const opened=desktopFixture(state), {panels,root,layout}=state;
        panels.sstv.getBoundingClientRect=()=>({left:20,top:384,width:300,height:210});
        const before=layout.snapshot();
        const {fire,panel}=mouseDrag(state,'side','sstv');
        fire('pointermove',{clientX:-1,screenX:-180,screenY:550});
        assert.equal(opened.length,1);
        const {child,features}=opened[0];
        assert.match(features,/width=520,height=380,left=-260,top=498/);
        assert.equal(panel.parentElement,child.document.body);
        assert.equal(root.hasPointerCapture(1),true);
        assert.deepEqual(child.moves,[[-262,492]]);
        fire('pointermove',{pointerId:2,clientX:-80,screenX:-280,screenY:570});
        fire('pointermove',{clientX:-100,screenX:-300,screenY:610});
        child.fire('pointermove',{pointerId:1,buttons:1,screenX:-350,screenY:620});
        fire('pointerup',{buttons:0,clientX:-160,screenX:-400,screenY:640});
        assert.deepEqual(child.moves,[[-262,492],[-382,552],[-432,562],[-482,582]]);
        assert.equal(root.hasPointerCapture(1),false);
        fire('pointermove',{clientX:-320,screenX:-560,screenY:680});
        assert.equal(child.moves.length,4);
        child.fire('resize');
        child.close();
        t.mock.timers.tick(401);
        assert.deepEqual(JSON.parse(storage.getItem(key)),{sstv:{width:652,height:501}});
        const again=mouseDrag(state,'main','sstv');
        again.fire('pointermove',{clientX:1280,screenX:1800,screenY:510});
        assert.equal(opened.length,2);
        assert.match(opened[1].features,/width=652,height=501,left=1720,top=458/);
        opened[1].child.fire('mouseup',{button:0,screenX:1980,screenY:640});
        assert.deepEqual(opened[1].child.moves.at(-1),[1898,582]);
        assert.equal(root.hasPointerCapture(1),false);
        assert.deepEqual(layout.snapshot(),before);
    });
});

test('Esc, Schliessen und blockierte Pop-ups beenden die Bewegung und geben die Maus frei',()=>{
    fixture(memory(),state=>{
        const opened=desktopFixture(state), {root,layout,window}=state, before=layout.snapshot();
        for (const action of ['escape','close','blocked']) {
            if (action==='blocked') window.open=()=>null;
            const {fire,panel}=mouseDrag(state,'main','video');
            fire('pointermove',{clientY:-2,screenX:410,screenY:60});
            if (action==='escape') opened.at(-1).child.fire('keydown',{key:'Escape'});
            if (action==='close') opened.at(-1).child.close();
            fire('pointerup',{buttons:0,clientY:-20,screenX:600,screenY:40});
            assert.equal(root.hasPointerCapture(1),false);
            assert.equal(layout.desktop.has('video'),false);
            assert.equal(panel.parentElement,root.querySelector('.dock-side'));
            assert.deepEqual(layout.snapshot(),before);
        }
        assert.equal(opened.length,2);
        assert.ok(opened.every(entry=>entry.child.closed));
    });
});

test('Umschalt oeffnet das Vordergrundfenster schon am Tab-Rand, Touch bleibt im Layout',()=>{
    fixture(memory(),state=>{
        const opened=desktopFixture(state);
        let requests=0;
        state.window.documentPictureInPicture={requestWindow(){requests++;return new Promise(()=>{});}};
        mouseDrag(state,'main','rtty','touch').fire('pointermove',{clientX:-5});
        state.window.fire('pointercancel',{pointerId:1});
        const {fire}=mouseDrag(state,'main','rtty');
        fire('pointermove',{clientX:1300,shiftKey:true});
        assert.equal(requests,1);
        assert.equal(state.root.querySelector('.dock-placeholder'),null);
        fire('pointermove',{clientX:1320,shiftKey:true});
        fire('pointerup',{buttons:0,clientX:1350,shiftKey:false});
        assert.equal(requests,1);
        assert.equal(opened.length,0);
    });
});

function sizedDesktop(state, screen) {
    const opened = desktopFixture(state), open = state.window.open;
    state.window.screen = screen;
    state.window.open = (...args) => {
        const child = open(...args);
        return Object.assign(child, {
            screen, sizes: [],
            requestAnimationFrame(fn) { this.fit = fn; return 1; },
            resizeTo(width,height) {
                this.sizes.push([width,height]);
                this.innerWidth += width-this.outerWidth;
                this.outerWidth = width;
                this.innerHeight += height-this.outerHeight;
                this.outerHeight = height;
            }
        });
    };
    return opened;
}

test('Beim Auskoppeln zaehlt der aufgeklappte Inhalt bei Zielbreite, auch nach einer manuellen Groessenaenderung', () => {
    const storage = memory();
    storage.setItem('opensdr-desktop-v1',JSON.stringify({receiver:{width:520,height:790}}));
    fixture(storage,state=>{
        const opened = sizedDesktop(state,{availHeight:900,availTop:25,availWidth:1600});
        const panel = state.panels.receiver, before = state.layout.snapshot();
        assert.equal(panel.querySelector('.panel-content').hidden,true);
        const widths = [];
        let required = 236;
        Object.defineProperty(panel,'scrollHeight',{ get() {
            if (!panel.classList.contains('desktop-sizing')) return 32;
            widths.push(panel.style['--desktop-width']);
            return required;
        } });
        const drop = () => mouseDrag(state,'side','receiver').fire('pointerup',{buttons:0,clientX:1300,screenX:1300,screenY:880});
        drop();
        const {child,features} = opened[0];
        assert.match(features,/width=520,height=236,.*top=649/);
        required = 274;
        child.fit();
        assert.deepEqual(widths,['520px','652px']);
        assert.deepEqual(child.sizes,[[656,318]]);
        assert.equal(child.screenY,607);
        assert.equal(child.screenY+child.outerHeight,925);
        assert.equal(panel.classList.contains('desktop-sizing'),false);
        assert.equal(panel.style['--desktop-width'],undefined);
        child.innerHeight = 620;
        child.fire('resize');
        assert.equal(child.sizes.length,1);
        child.close();
        assert.equal(panel.querySelector('.panel-content').hidden,true);
        required = 126;
        drop();
        assert.match(opened[1].features,/width=652,height=126,/);
        assert.deepEqual(state.layout.snapshot(),before);
    });
});

test('Senderliste nutzt beim Auskoppeln und beim Monitorwechsel sofort die volle Hoehe', () => {
    fixture(memory(),state=>{
        const opened = sizedDesktop(state,{availHeight:920,availTop:28,availWidth:1600});
        const panel = state.panels.stations;
        panel.scrollHeight = 244;
        const list = new Element();
        Object.assign(list,{className:'station-list',scrollHeight:1890,scrollTop:87});
        panel.querySelector('.panel-content').append(list);
        const drag = mouseDrag(state,'side','stations');
        drag.fire('pointermove',{clientX:-50,screenX:850,screenY:400});
        const {child,features} = opened[0];
        assert.match(features,/width=300,height=920,left=750,top=28/);
        child.fit();
        assert.deepEqual(child.sizes,[[656,920]]);
        assert.equal(child.screenY,28);
        drag.fire('pointermove',{clientX:-100,screenX:-70,screenY:-90});
        assert.ok(child.screenX<0);
        child.screen = {availLeft:-1280,availWidth:1280,availTop:-800,availHeight:750};
        drag.fire('pointermove',{clientX:-260,screenX:-780,screenY:-400});
        assert.deepEqual(child.sizes,[[656,920],[656,750]]);
        assert.equal(child.screenY,-800);
        drag.fire('pointerup',{buttons:0,screenX:-340,screenY:-400});
        child.fit();
        assert.deepEqual(child.sizes,[[656,920],[656,750]]);
        assert.deepEqual([child.screenX,child.screenY],[-656,-800]);
        assert.equal(list.scrollTop,87);
        child.fire('resize');
        child.close();
        // Auch wenige Treffer behalten die zuvor gespeicherte Breite.
        list.scrollHeight = 40;
        mouseDrag(state,'side','stations').fire('pointerup',{buttons:0,clientX:-2,screenX:110,screenY:170});
        const other = opened[1].child;
        other.fit();
        assert.match(opened[1].features,/width=652,/);
        assert.deepEqual(other.sizes,[[656,920]]);
        assert.equal(other.screenY,28);
        assert.ok(other.screenX >= 0 && other.screenX+other.outerWidth<=1600);
    });
});

test('Die alte automatische Monitorbreite wird beim ersten Auskoppeln verworfen',()=>{
    const storage = memory();
    storage.setItem('opensdr-desktop-v1',JSON.stringify({stations:{width:3840,height:1500}}));
    fixture(storage,state=>{
        const opened = sizedDesktop(state,{availHeight:1570,availTop:30,availWidth:3840});
        const detach = ()=>mouseDrag(state,'side','stations').fire('pointerup',{buttons:0,clientX:-7,screenX:1300,screenY:500});
        detach();
        assert.match(opened[0].features,/width=300,/);
        const child = opened[0].child;
        child.innerWidth=474; child.outerWidth=478;
        child.fit();
        assert.deepEqual(child.sizes,[[478,1570]]);
        assert.deepEqual([child.screenX,child.screenY],[1198,30]);
        child.fire('resize');
        child.close();
        detach();
        assert.match(opened[1].features,/width=474,/);
    });
});

test('Auch beim Verlust der Maus-Erfassung nutzt die Senderliste die volle Hoehe',()=>{
    fixture(memory(),state=>{
        const opened = sizedDesktop(state,{availHeight:790,availTop:10,availWidth:1400});
        mouseDrag(state,'side','stations').fire('pointermove',{clientX:-50,screenX:120,screenY:70});
        const {child} = opened[0];
        child.fire('blur');
        child.fit();
        assert.deepEqual(child.sizes,[[656,790]]);
        assert.equal(child.screenY,10);
    });
});

test('Auch ohne vorherige Anmeldung der Erweiterung verwendet HTTP die eigene Fensterseite',()=>
    fixture(memory(),async state=>{
        const opened = sizedDesktop(state,{availHeight:900,availTop:36,availWidth:1500});
        state.window.location=new URL('http://127.0.0.1:4173/OpenSDR/index.html');
        const drag = mouseDrag(state,'side','stations');
        drag.fire('pointermove',{clientX:-50,screenX:-70,screenY:-90});
        const {child,url} = opened[0];
        assert.equal(url,'desktop.html');
        assert.match(opened[0].features,/width=300,height=900,/);
        const origin=state.window.location.origin;
        const data='opensdr-desktop-ready';
        state.window.fire('message',{source:child,origin:'https://example.net',data});
        state.window.fire('message',{source:state.window,origin,data});
        await Promise.resolve();
        assert.equal(state.layout.desktop.has('stations'),false);
        drag.fire('pointerup',{buttons:0,screenX:210,screenY:125});
        state.window.fire('message',{source:child,origin,data});
        await Promise.resolve();
        assert.equal(state.panels.stations.parentElement,child.document.body);
        child.fit();
        assert.deepEqual(child.sizes,[[656,900]]);
    })
);

test('Beim direkten Dateistart bleibt die Senderliste im gleichurspruenglichen Fenster',()=>{
    fixture(memory(),state=>{
        const opened = desktopFixture(state);
        state.window.location=new URL('file:///OpenSDR/index.html');
        mouseDrag(state,'side','stations').fire('pointerup',{buttons:0,clientX:-3});
        assert.equal(opened[0].url,'about:blank');
        assert.equal(state.panels.stations.parentElement,opened[0].child.document.body);
    });
});

test('Shift fordert die maximale Hoehe mit unveraenderter Listenbreite an',()=>{
    fixture(memory(),state=>{
        let requested;
        state.window.screen={availTop:23,availHeight:840,availWidth:1320};
        state.window.documentPictureInPicture={requestWindow(options){requested=options;return new Promise(()=>{});}};
        mouseDrag(state,'side','stations').fire('pointermove',{clientY:-2,shiftKey:true});
        assert.deepEqual(requested,{width:300,height:840,preferInitialWindowPlacement:true});
    });
});

test('Vordergrundfenster fordert die Inhaltshoehe schon bei der ersten Mausgeste an',()=>{
    fixture(memory(),state=>{
        let requested;
        state.window.screen = {availTop:25,availHeight:840};
        state.window.documentPictureInPicture = {requestWindow(options) { requested = options; return new Promise(()=>{}); }};
        state.panels.presets.scrollHeight = 137;
        mouseDrag(state,'side','presets').fire('pointermove',{clientY:-2,shiftKey:true});
        assert.equal(requested.height,137);
        assert.equal(requested.preferInitialWindowPlacement,true);
    });
});

test('Maus aktiviert nur beim Eintritt in Tab und Popup das betreffende Fenster',()=>{
    fixture(memory(),state=>{
        const opened = desktopFixture(state);
        mouseDrag(state,'main','rtty').fire('pointerup',{buttons:0,clientX:-7});
        for (const [win,doc] of [[state.window,state.root],[opened[0].child,opened[0].child.document]]) {
            let count = 0;
            win.focus = ()=>count++;
            doc.hasFocus = ()=>false;
            const enter = extra=>win.fire('pointerover',{type:'pointerover',currentTarget:win,pointerType:'mouse',...extra});
            win.document = doc;
            for (const extra of [{relatedTarget:doc.body},{pointerType:'touch'},{buttons:1}]) enter(extra);
            assert.equal(count,0);
            enter({});
            assert.equal(count,1);
            const move = ()=>win.fire('pointermove',{currentTarget:win,pointerType:'mouse'});
            move();
            assert.equal(count,1,'Kein erneuter Versuch bei jeder Bewegung');
            win.fire('pointerout',{currentTarget:win,pointerType:'mouse'});
            move();
            assert.equal(count,2,'Auch bei fehlendem pointerover');
            doc.hasFocus = ()=>true;
            win.fire('pointerout',{currentTarget:win,pointerType:'mouse'});
            enter({});
            assert.equal(count,2);
        }
    });
});

test('Bei verbundener Chrome-Erweiterung erfolgt kein doppelter Fokuswechsel',()=>{
    fixture(memory(),state=>{
        const opened = desktopFixture(state);
        mouseDrag(state,'main','spectrum').fire('pointerup',{buttons:0,clientX:-7});
        const win = opened[0].child;
        let calls = 0;
        win.document.hasFocus = ()=>false;
        win.focus = ()=>calls++;
        win.document.documentElement.dataset.opensdrFocus = 'extension';
        const event = {type:'pointerover',currentTarget:win,pointerType:'mouse',buttons:0};
        win.fire('pointerover',event);
        assert.equal(calls,0);
        win.fire('pointerout',{...event,relatedTarget:null});
        delete win.document.documentElement.dataset.opensdrFocus;
        win.fire('pointerover',event);
        assert.equal(calls,1);
    });
});

test('Neuladen der Erweiterung verbindet beide offenen Fenster ohne Neuladen des Empfaengers',()=>{
    fixture(memory(),state=>{
        const opened=desktopFixture(state);
        mouseDrag(state,'main','spectrum').fire('pointerup',{buttons:0,clientX:-7});
        const child=opened[0].child;
        state.window.document=state.root;
        const windows=[state.window,child];
        for (const win of windows) {
            win.location={href:'http://127.0.0.1:4173/OpenSDR/'+(win===child?'desktop':'index')+'.html'};
            const doc=win.document;
            doc.documentElement.dataset={opensdrFocus:'extension'};
            doc.createElement=tag=>new Element(tag);
            doc.dispatchEvent=event=>{
                assert.equal(event.type,'opensdr-focus-check');
                assert.equal(event.cancelable,true);
                return false;
            };
        }
        // 1.2.0 antwortet nur im Hauptfenster.
        child.document.dispatchEvent=()=>true;
        state.window.fire('focus');
        for (const win of windows) {
            assert.equal(win.document.documentElement.dataset.opensdrFocus,'extension');
            assert.equal(win.document.getElementById('opensdr-focus-frame'),null);
            win.document.dispatchEvent=()=>true;
        }
        child.fire('focus');
        for (const win of windows) {
            const doc=win.document;
            const frame=doc.getElementById('opensdr-focus-frame');
            assert.equal(frame.src,'http://127.0.0.1:4173/OpenSDR/focus.html');
            assert.equal(frame.hidden,true);
            assert.equal(doc.documentElement.dataset.opensdrFocus,undefined);
            win.fire('focus');
            assert.equal(doc.getElementById('opensdr-focus-frame'),frame);
        }
    });
});

test('Nach dem Schliessen der separaten Karte verwendet W die aktuelle Mausposition',()=>{
    const storage = memory();
    fixture(storage,({layout})=>{
        assert.equal(layout.desktop.mapDetached,false);
        layout.desktop.mapDetached = true;
    });
    fixture(storage,({layout,window})=>{
        assert.equal(layout.desktop.mapDetached,true);
        window.fire('pointermove',{pointerType:'mouse',screenX:-165,screenY:240});
        assert.deepEqual(layout.desktop.mapPointer(),{screenX:-165,screenY:240});
        layout.reset();
        assert.equal(layout.desktop.mapDetached,false);
    });
    fixture(storage,({layout})=>assert.equal(layout.desktop.mapDetached,false));
});

test('DVB und SSTV passen Bild und Rahmen bei Breiten-, Hoehen- und Formatwechsel an',()=>{
    for (const id of ['video','sstv']) fixture(memory(),state=>{
        const opened = sizedDesktop(state,{availHeight:820,availWidth:1600,availTop:20});
        const panel = state.panels[id], canvas = new Element('canvas');
        Object.assign(canvas,{id:id==='video'?'dvb-video':'sstv-image',width:320,height:180});
        panel.querySelector('.panel-content').append(canvas);
        Object.defineProperty(panel,'scrollHeight',{get(){
            return Math.round(parseFloat(panel.style['--desktop-width'])*canvas.height/canvas.width)+80;
        }});
        let changed;
        const open = state.window.open;
        state.window.open = (...args)=>Object.assign(open(...args),{MutationObserver:class {
            constructor(callback){changed=callback;}
            observe(node,options){assert.equal(node,canvas);assert.ok(options.attributeFilter.includes('height'));}
            disconnect(){changed=null;}
        }});
        mouseDrag(state,'side',id).fire('pointerup',{buttons:0,clientX:1300,screenX:1300,screenY:300});
        const {child} = opened[0];
        child.fit();
        assert.deepEqual(child.sizes,[[656,491]]);
        child.screenX = 105;
        child.screenY = 75;
        canvas.height = 256;
        changed();
        child.fit();
        assert.deepEqual(child.sizes.at(-1),[656,646]);
        assert.equal(child.screenX,105);
        assert.equal(child.screenY,75);
        child.innerWidth=500; child.outerWidth=504;
        child.fire('resize'); child.fit();
        assert.deepEqual(child.sizes.at(-1),[504,524]);
        child.innerHeight=400; child.outerHeight=444;
        child.fire('resize'); child.fit();
        assert.deepEqual(child.sizes.at(-1),[404,444]);
        child.innerWidth=1280; child.outerWidth=1284;
        child.fire('resize'); child.fit();
        assert.deepEqual(child.sizes.at(-1),[874,820]);
        assert.equal(child.screenY,20);
        child.close();
        assert.equal(changed,null);
    });
});

test('Nach dem Stopp erscheinen nur automatisch geschlossene Fenster an ihrer letzten Desktopposition',()=>{
    fixture(memory(),state=>{
        const opened = desktopFixture(state), {layout,panels} = state;
        layout.setReception('SSTV',true,false);
        const before = layout.snapshot();
        for (const id of ['sstv','receiver']) {
            mouseDrag(state,'main',id).fire('pointerup',{buttons:0,clientX:-7,screenX:100,screenY:140});
        }
        assert.equal(opened.length,2);
        Object.assign(opened[0].child,{screenX:-871,screenY:250,innerWidth:460,innerHeight:440});
        Object.assign(opened[1].child,{screenX:105,screenY:-670,innerWidth:505,innerHeight:610});
        layout.setReception('SSTV',false,false);
        layout.setReception('SSTV',false,false);
        assert.ok(opened.every(entry=>entry.child.closed));
        assert.ok(panels.sstv.hidden && panels.receiver.hidden);
        layout.setReception('SSTV',true,false);
        layout.setReception('SSTV',true,false);
        assert.equal(opened.length,4);
        const receiver = opened[2], sstv = opened[3];
        assert.match(receiver.features,/width=505,height=610,left=105,top=-670/);
        assert.match(sstv.features,/width=460,height=440,left=-871,top=250/);
        assert.deepEqual(sstv.child.moves,[[-871,250]]);
        assert.equal(panels.receiver.parentElement,receiver.child.document.body);
        assert.equal(panels.sstv.parentElement,sstv.child.document.body);
        assert.deepEqual(layout.snapshot(),before);
        sstv.child.close();
        layout.setReception('SSTV',false,false);
        layout.setReception('SSTV',true,false);
        assert.equal(opened.length,5);
        assert.equal(layout.desktop.has('sstv'),false);
        assert.equal(layout.desktop.has('receiver'),true);
        layout.setReception('SSTV',false,false);
        layout.reset();
        layout.setReception('SSTV',true,false);
        assert.equal(opened.length,5);
    });
});

test('Alle Fenster behaelt Bildfenster, nach automatischem Ausblenden bleibt die Position auch beim Anpassen des Bildes erhalten',()=>{
    for (const [mode,id] of [['SSTV','sstv'],['DVB','video']]) fixture(memory(),state=>{
        const opened = sizedDesktop(state,{availHeight:900,availWidth:1600,availTop:20});
        const {layout,panels} = state, panel = panels[id], canvas = new Element('canvas');
        Object.assign(canvas,{id:id==='video'?'dvb-video':'sstv-image',width:320,height:180});
        panel.querySelector('.panel-content').append(canvas);
        Object.defineProperty(panel,'scrollHeight',{get(){
            return Math.round(parseFloat(panel.style['--desktop-width'])*canvas.height/canvas.width)+80;
        }});
        layout.setReception(mode,true,true);
        mouseDrag(state,'side',id).fire('pointerup',{buttons:0,clientX:1300,screenX:1300,screenY:300});
        const original = opened[0].child;
        original.fit();
        original.moveTo(163,120);
        layout.setReception(mode,false,true);
        assert.equal(panel.parentElement,original.document.body);
        layout.setReception(mode,false,false);
        assert.ok(original.closed);
        layout.setReception(mode,true,false);
        const child = opened[1].child;
        child.fit();
        assert.deepEqual(child.sizes,[[656,491]]);
        assert.deepEqual([child.screenX,child.screenY],[163,120]);
        assert.equal(panel.parentElement,child.document.body);
    });
});

test('Keine unpassenden Fenster beim Start, bei gesperrtem Popup bleibt das Original im Tab',()=>{
    fixture(memory(),state=>{
        const opened = desktopFixture(state), {layout,panels,window} = state;
        layout.setReception('RTTY',true,false);
        mouseDrag(state,'main','rtty').fire('pointerup',{buttons:0,clientX:-7});
        layout.setReception('RTTY',false,false);
        layout.setReception('USB',true,false);
        assert.equal(opened.length,1);
        assert.ok(panels.rtty.hidden);
        let requests=0;
        const open = window.open;
        window.open=()=>{requests++;return null;};
        layout.setReception('RTTY',true,false);
        assert.equal(requests,1);
        assert.ok(!panels.rtty.hidden && !layout.desktop.has('rtty'));
        assert.equal(panels.rtty.parentElement,state.root.querySelector('.dock-side'));
        window.open = open;
        layout.setReception('RTTY',false,false);
        layout.setReception('RTTY',true,false);
        assert.equal(panels.rtty.parentElement,opened[1].child.document.body);
    });
});

test('Bei abgelehntem Fensterfokus erreicht die erste Pfeiltaste das Diagramm unter der Maus',()=>{
    fixture(memory(),state=>{
        const opened=desktopFixture(state), {window,root,layout}=state;
        mouseDrag(state,'main','spectrum').fire('pointerup',{buttons:0,clientX:-7});
        const win = opened[0].child;
        assert.equal(win.opener,window);
        window.document = root;
        let requests = 0, forwarded = 0, prevented = 0;
        win.focus = ()=>requests++;
        win.document.hasFocus = ()=>false;
        win.KeyboardEvent = class { constructor(type,values) {Object.assign(this,values,{type});} };
        win.document.querySelector = selector=>selector.includes('#spectrum:hover') ? {
            focus(){}, dispatchEvent(event) { assert.equal(event.key,'ArrowRight'); forwarded++; return false; }
        } : null;
        win.fire('pointermove',{currentTarget:win,pointerType:'mouse'});
        const press = extra=>window.fire('keydown',{currentTarget:window,isTrusted:true,key:'ArrowRight',
            preventDefault(){prevented++;},stopImmediatePropagation(){},...extra});
        press({});
        assert.equal(requests,2);
        assert.equal(forwarded,1);
        assert.equal(prevented,1);
        press({ctrlKey:true});
        press({target:new Element('input')});
        press({isTrusted:false});
        layout.desktop.dock('spectrum');
        assert.equal(win.opener,null);
        press({});
        assert.equal(forwarded,1);
    });
});

test('Sitzungsstart stellt die Senderliste mit Inhalt wieder her, auch wenn Chrome das Popup zuerst schliesst',async()=>{
    for (const childFirst of [true,false]) {
        const storage=memory(), key='opensdr-desktop-v1';
        let size;
        fixture(storage,state=>{
            const opened=desktopFixture(state);
            mouseDrag(state,'side','stations').fire('pointerup',{buttons:0,clientX:1400});
            const child=opened[0].child;
            child.screenX=-730; child.screenY=28;
            child.fire('resize');
            size=JSON.parse(storage.getItem(key)).stations;
            assert.match(size.target,/^opensdr-stations-/);
            if (childFirst) child.close();
            state.window.fire('pagehide');
            assert.deepEqual(JSON.parse(storage.getItem(key)).stations,size);
        });
        await fixture(storage,async state=>{
            const opened=sizedDesktop(state,{availHeight:960,availTop:32,availLeft:-1500,availWidth:1500});
            const {window,layout,panels,root}=state;
            window.location=new URL('http://127.0.0.1:4173/OpenSDR/index.html');
            const restoring=layout.restoreWindows();
            assert.equal(opened.length,1);
            const {target,features,child}=opened[0];
            assert.equal(target,size.target);
            assert.match(features,/width=652,height=501,left=-730,top=28/);
            let hash;
            child.history={replaceState(_,title,url){hash=url;}};
            window.fire('message',{source:child,origin:window.location.origin,data:'opensdr-desktop-ready'});
            await restoring;
            assert.equal(hash,'#'+size.target);
            assert.equal(panels.stations.parentElement,child.document.body);
            assert.equal(root.querySelector('.stations-card'),null);
            assert.equal(panels.stations.querySelector('.panel-content').hidden,false);
            child.fit();
            assert.equal(child.outerHeight,960);
            await layout.restoreWindows();
            assert.equal(opened.length,1);
            if (!childFirst) {
                let waiting = false;
                child.addEventListener('opensdr-desktop-wait',()=>{ waiting = true; });
                window.fire('pagehide');
                assert.ok(waiting && !child.closed);
                assert.equal(child.opener,window);
                assert.equal(JSON.parse(storage.getItem(key)).stations.target,size.target);
                return;
            }
            layout.desktop.dock('stations');
            assert.equal(JSON.parse(storage.getItem(key)).stations.target,undefined);
            assert.ok(root.querySelector('.stations-card'));
        });
    }
});

test('Popup-Sperre laesst Senderliste bedienbar, expliziter Klick oeffnet das gemerkte Fenster',async()=>{
    const storage=memory();
    storage.setItem('opensdr-desktop-v1',JSON.stringify({stations:{target:'opensdr-stations-0123456789',keepWidth:true,width:485,height:840,left:22,top:25}}));
    await fixture(storage,async state=>{
        state.window.open=()=>null;
        let channel;
        state.window.BroadcastChannel=class {
            constructor(token) { channel=this; assert.equal(token,'opensdr-stations-0123456789'); }
            postMessage(data) { this.reply=data; }
            close() { this.closed=true; }
        };
        await state.layout.restoreWindows();
        assert.match(channel.reply.blocked,/↗/);
        channel.reply=null;
        channel.onmessage({data:'restored'});
        assert.match(channel.reply.blocked,/↗/);
        const bar=state.panels.stations.querySelector('.panel-bar');
        assert.ok(state.root.querySelector('.stations-card'));
        const button=bar.querySelector('.icon-button');
        assert.equal(button.textContent,'↗');
        const opened=desktopFixture(state);
        button.fire('click');
        assert.equal(opened.length,1);
        assert.equal(state.panels.stations.parentElement,opened[0].child.document.body);
        assert.equal(bar.querySelector('.icon-button'),null);
        state.layout.reset();
        assert.equal(channel.closed,true);
        assert.equal(JSON.parse(storage.getItem('opensdr-desktop-v1')).stations,undefined);
    });
});

test('Audio laesst sich neben laufendem WFAX per Titel und Pfeil oeffnen und bleibt sichtbar', () => {
    const storage = memory();
    storage.setItem(layoutKey, JSON.stringify({ collapsed: { audio: true } }));
    fixture(storage, ({ layout, panels, window }) => {
        const panel = panels.audio, body = panel.querySelector('.panel-content');
        const grip = panel.querySelector('.panel-grip'), toggle = panel.querySelector('.panel-toggle');
        const pointer = { button: 0, pointerType: 'mouse', pointerId: 7, clientX: 100, clientY: 100 };
        layout.setReception('WFAX', true, false);
        layout.showPanel('wfax', true);
        assert.equal(body.hidden, true);
        panel.parentElement.scrollTop = panel.offsetTop + 12;
        grip.fire('pointerdown', pointer);
        window.fire('pointerup', { ...pointer, clientX: 102 });
        window.fire('mouseup', pointer);
        assert.equal(body.hidden, false);
        assert.equal(panel.parentElement.scrollTop, panel.offsetTop);
        assert.equal(toggle.attributes['aria-expanded'], 'true');
        assert.equal(readLocal(layoutKey, null, storage).collapsed.audio, false);
        toggle.fire('click');
        assert.equal(body.hidden, true);
        panel.parentElement.scrollTop = panel.offsetTop + 10;
        toggle.fire('click');
        layout.setReception('WFAX', true, true);
        layout.setReception('WFAX', true, false);
        assert.equal(panel.parentElement.scrollTop, panel.offsetTop);
        assert.equal(body.hidden, false);
        assert.equal(panels.wfax.querySelector('.panel-content').hidden, false);
    });
    fixture(storage, ({ panels }) => assert.equal(panels.audio.querySelector('.panel-content').hidden, false));
});

test('Verschieben oder Abbrechen oeffnet das eingeklappte Audiofenster nicht', () => {
    fixture(memory(), state => {
        const { panels, window } = state;
        const panel = panels.audio, grip = panel.querySelector('.panel-grip');
        const pointer = { pointerId: 2, button: 0, pointerType: 'mouse', clientX: 100, clientY: 400 };
        panel.querySelector('.panel-toggle').fire('click');
        grip.fire('pointerdown', pointer);
        window.fire('pointercancel', pointer);
        assert.equal(panel.querySelector('.panel-content').hidden, true);
        grip.fire('pointerdown', pointer);
        window.fire('pointerup', { ...pointer, clientX: 140 });
        assert.equal(panel.querySelector('.panel-content').hidden, true);
        mouseDrag(state, 'main', 'audio').fire('pointerup', { buttons: 0, clientX: 100, clientY: 400 });
        assert.equal(panel.querySelector('.panel-content').hidden, true);
    });
});

const beforeAudioFilter = ['ADS-B','AIS','DAB','DVB','DMR','DRM'];

test('Decoder vor dem Audiofilter klappen Audio bei Auswahl und Start zu und erhalten das Layout',()=>{
    for (const folded of [false,true]) fixture(memory(),({layout,panels})=>{
        const audio = panels.audio.querySelector('.panel-content');
        if (folded) panels.audio.querySelector('.panel-toggle').fire('click');
        layout.setReception('ADS-B',false,true);
        assert.equal(audio.hidden,folded);
        for (const mode of beforeAudioFilter) {
            layout.setReception('AM',false,true);
            layout.setReception(mode,false,true);
            assert.equal(audio.hidden,true,mode);
            assert.equal(layout.snapshot().collapsed.audio,folded);
            layout.showPanel('audio');
            layout.setReception(mode,false,false);
            assert.equal(audio.hidden,false);
            layout.setReception(mode,true,false);
            assert.equal(audio.hidden,true,mode);
            layout.setReception(mode,false,false);
            assert.equal(audio.hidden,folded);
            layout.setReception(mode,true,true);
            assert.equal(audio.hidden,true);
            layout.setReception('USB',true,true);
            assert.equal(audio.hidden,folded);
        }
    });
});

test('Audio bleibt von Hand aufklappbar und wird erst beim naechsten Decoderwechsel erneut zugeklappt',()=>{
    fixture(memory(),({layout,panels})=>{
        const audio = panels.audio.querySelector('.panel-content');
        layout.setReception('AM',true,true);
        for (const mode of beforeAudioFilter) {
            layout.setReception(mode,true,true);
            assert.equal(audio.hidden,true,mode);
            assert.equal(layout.snapshot().collapsed.audio,false);
            panels.audio.querySelector('.panel-toggle').fire('click');
            layout.setReception(mode,true,false);
            layout.setReception(mode,true,true);
            assert.equal(audio.hidden,false,mode);
        }
        layout.setReception('DAB',true,true);
        layout.setReception('DRM',true,true);
        assert.equal(audio.hidden,true);
        assert.equal(layout.snapshot().collapsed.audio,false);
        for (const mode of ['AM','NBFM','WBFM','USB','LSB','CW','RTTY','SSTV','WFAX','FT4','FT8',
            'DCF77','DGNSS','APRS','NAVTEX','HFDL','STANAG']) {
            layout.setReception(mode,true,true);
            assert.equal(audio.hidden,false,mode);
        }
    });
});

test('Separiertes Audiofenster kehrt nach mehreren Decoderwechseln an seinen Platz zurueck',()=>{
    fixture(memory(),state=>{
        const opened = desktopFixture(state), {layout,panels} = state;
        layout.setReception('AM',true,false);
        mouseDrag(state,'side','audio').fire('pointerup',{buttons:0,clientX:-7});
        assert.equal(panels.audio.parentElement,opened[0].child.document.body);
        for (const mode of beforeAudioFilter) {
            layout.setReception(mode,true,false);
            assert.ok(opened[0].child.closed);
            assert.ok(panels.audio.querySelector('.panel-content').hidden);
            assert.equal(opened.length,1);
        }
        layout.setReception('AM',true,false);
        assert.equal(panels.audio.parentElement,opened[1].child.document.body);
    });
});

test('Start stellt alle separaten Fenster wieder her, auch wenn Popup oder Haupttab zuerst schliessen',async()=>{
    for (const childFirst of [true,false]) {
        const storage=memory();
        let ids;
        fixture(storage,state=>{
            const opened=desktopFixture(state);
            state.layout.setReception('AM',false,true);
            ids=Object.keys(state.panels);
            for (const [i,id] of ids.entries()) {
                mouseDrag(state,'main',id).fire('pointerup',{buttons:0,clientX:-7,screenX:100,screenY:140});
                const win=opened[i].child;
                Object.assign(win,{screenX:i-800,screenY:70+i,innerWidth:405+i,innerHeight:301+i});
                win.fire('resize');
                if (childFirst) win.close();
            }
            state.window.fire('pagehide');
        });
        await fixture(storage,async state=>{
            const opened=desktopFixture(state);
            state.layout.setReception('AM',false,true);
            await state.layout.restoreWindows();
            await state.layout.restoreWindows();
            assert.equal(opened.length,ids.length);
            for (const [i,id] of ids.entries()) {
                const child=opened.find(item=>item.target.startsWith('opensdr-'+id+'-'));
                assert.ok(child,id);
                assert.ok(child.features.includes('width='+(405+i)+',height='+(301+i)+',left='+(i-800)+',top='+(70+i)),id);
                assert.equal(state.panels[id].parentElement,child.child.document.body,id);
            }
            state.layout.reset();
        });
        await fixture(storage,async state=>{
            const opened=desktopFixture(state);
            await state.layout.restoreWindows();
            assert.equal(opened.length,0);
        });
    }
});

test('Neustart nach Empfangsstopp merkt Empfaenger und Decoder getrennt bis zur passenden Betriebsart',async()=>{
    const storage=memory();
    fixture(storage,state=>{
        const opened=desktopFixture(state);
        state.layout.setReception('RTTY',true,false);
        for (const id of ['receiver','rtty','audio']) {
            mouseDrag(state,'main',id).fire('pointerup',{buttons:0,clientX:-10,screenX:50,screenY:100});
            Object.assign(opened.at(-1).child,{screenX:-671,screenY:37,innerWidth:450,innerHeight:380});
        }
        state.layout.setReception('AM',true,false);
        assert.ok(opened[1].child.closed);
        state.layout.setReception('AM',false,false);
        assert.ok(opened[0].child.closed);
        state.window.fire('pagehide');
    });
    await fixture(storage,async state=>{
        const opened=desktopFixture(state), {layout,panels}=state;
        layout.setReception('AM',false,false);
        await layout.restoreWindows();
        assert.equal(opened.length,1);
        assert.equal(panels.audio.parentElement,opened[0].child.document.body);
        layout.setReception('AM',true,false);
        assert.equal(opened.length,2);
        assert.equal(panels.receiver.parentElement,opened[1].child.document.body);
        assert.match(opened[1].features,/width=450,height=380,left=-671,top=37/);
        layout.setReception('RTTY',true,false);
        assert.equal(panels.rtty.parentElement,opened[2].child.document.body);
        layout.setReception('USB',true,false);
        layout.setReception('RTTY',true,false);
        assert.equal(panels.rtty.parentElement,opened[3].child.document.body);
        assert.equal(opened.length,4);
        layout.desktop.dock('receiver');
        state.window.fire('pagehide');
    });
    fixture(storage,state=>{
        desktopFixture(state);
        state.layout.setReception('RTTY',true,false);
        assert.ok(!state.layout.desktop.has('receiver'));
        assert.ok(state.layout.desktop.has('rtty'));
    });
});

test('Separierte Weltkarte behaelt eigene Groesse und Position unabhaengig vom Maximieren im Tab',async()=>{
    const storage=memory();
    function map(state) {
        const dialog=new Element('dialog');
        state.root.append(dialog);
        dialog.id='muf-dialog';
        dialog.open=true;
        dialog.close=()=>{dialog.open=false;};
        dialog.showModal=()=>{dialog.open=true;};
        return dialog;
    }
    fixture(storage,state=>{
        const opened=desktopFixture(state), desktop=state.layout.desktop;
        desktop.mapMaximized=true;
        assert.equal(desktop.mapLayer,'muf');
        desktop.mapLayer='off';
        desktop.mapDetails={marine:false,water:true,regions:true,cities:false,stations:true,daylight:false,opacity:65};
        desktop.open('map',map(state),'Weltkarte',{},{width:960,height:540},320,()=>{});
        desktop.mapDetached=true;
        Object.assign(opened[0].child,{innerWidth:1110,innerHeight:700,screenX:-90,screenY:45});
        state.window.fire('pagehide');
    });
    await fixture(storage,async state=>{
        const opened=desktopFixture(state), desktop=state.layout.desktop;
        assert.ok(desktop.mapMaximized && desktop.mapDetached && desktop.shouldRestore('map'));
        assert.equal(desktop.mapLayer,'off');
        assert.deepEqual(desktop.mapDetails,{marine:false,water:true,regions:true,cities:false,stations:true,daylight:false,opacity:65});
        const dialog=map(state);
        await desktop.resume('map',dialog,'Weltkarte',()=>{});
        assert.match(opened[0].features,/width=1110,height=700,left=-90,top=45/);
        assert.equal(dialog.parentElement,opened[0].child.document.body);
        Object.assign(opened[0].child,{innerWidth:990,innerHeight:650});
        desktop.dock('map');
        assert.ok(!desktop.shouldRestore('map'));
        dialog.scrollHeight=380;
        await desktop.open('map',dialog,'Weltkarte',{screenX:90,screenY:100},{width:640,height:420},320,()=>{});
        assert.match(opened[1].features,/width=990,height=650,/);
        state.layout.reset();
        assert.ok(!desktop.mapDetached && !desktop.mapMaximized);
        assert.deepEqual(desktop.mapDetails,{});
        assert.equal(desktop.mapLayer,'muf');
    });
});

test('Gesperrte Fenster behalten eigene Wiederholungsknoepfe und oeffnen einzeln oder beim Empfangsstart',async()=>{
    const storage=memory(), saved={};
    for (const id of ['audio','spectrum','receiver']) {
        saved[id]={target:'opensdr-'+id+'-0123456789',width:400,height:270,left:37,top:82};
    }
    storage.setItem('opensdr-desktop-v1',JSON.stringify(saved));
    await fixture(storage,async state=>{
        const {layout,panels,window}=state, notices=new Map();
        window.open=()=>null;
        window.BroadcastChannel=class {
            constructor(target) { this.target=target; }
            postMessage(data) { notices.set(this.target,data); }
            close() {}
        };
        layout.setReception('AM',false,false);
        await layout.restoreWindows();
        assert.equal(notices.get(saved.receiver.target),'hidden');
        const retry=id=>panels[id].querySelector('.panel-bar').querySelector('.icon-button');
        assert.equal(retry('receiver'),null);
        for (const id of ['audio','spectrum']) {
            assert.equal(retry(id).textContent,'↗');
            assert.match(notices.get(saved[id].target).blocked,/↗/);
        }
        const opened=desktopFixture(state);
        retry('audio').fire('click');
        assert.equal(opened.length,1);
        assert.equal(retry('audio'),null);
        assert.ok(retry('spectrum'));
        layout.setReception('AM',true,false);
        assert.equal(opened.length,3);
        for (const id of Object.keys(saved)) {
            assert.equal(retry(id),null);
            assert.ok(layout.desktop.has(id));
        }
    });
});
