import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const script = html.match(/<script id="startup-script">([\s\S]*?)<\/script>/)[1];

test('Alle Element-IDs sind eindeutig; Filterfrequenz ist ein eigenes Eingabefeld neben der X-Achse', () => {
    const elements = [...html.matchAll(/<([a-z][\w-]*)\b[^>]*\bid="([^"]+)"[^>]*>/gi)];
    const ids = elements.map(match => match[2]);
    assert.deepEqual(ids.filter((id, index) => ids.indexOf(id) !== index), []);
    const field = elements.find(match => match[2] === 'audio-filter-frequency');
    const axis = elements.find(match => match[2] === 'audio-filter-frequency-axis');
    assert.equal(field?.[1], 'input'); assert.match(field[0], /type="number"/);
    assert.equal(axis?.[1], 'div'); assert.match(axis[0], /class="frequency-axis"/);
});

function startup(languages = ['de-DE']) {
    const root = { dataset: { startup: 'loading' } }, frames = [], listeners = new Map(), listenerOptions = new Map();
    const shell = { attributes: new Set(['inert', 'aria-busy']), removeAttribute(name) { this.attributes.delete(name); } };
    const elements = Object.fromEntries(['overlay', 'message', 'spinner', 'progress', 'reload'].map(name => ['startup-' + name, {
        hidden: name === 'reload', textContent: '', handlers: {}, addEventListener(type, fn) { this.handlers[type] = fn; }
    }]));
    const scripts = [...html.matchAll(/<script defer src="[^"]+"><\/script>/g)].map(() => new EventTarget());
    Object.assign(elements['startup-progress'], { value: 0, max: 1 });
    const document = new EventTarget();
    let mounted = false, reloads = 0;
    const errors = [];
    const context = vm.createContext({ console: { error: (...args) => errors.push(args) }, navigator: { languages }, document: Object.assign(document, {
        documentElement: root,
        getElementById: id => mounted ? elements[id] : null,
        querySelector: () => shell,
        querySelectorAll: selector => selector === 'script[defer][src]' ? scripts : []
    }) });
    context.window = context;
    Object.assign(context, {
        requestAnimationFrame: callback => frames.push(callback),
        addEventListener: (type, handler, options) => { listeners.set(type, handler); listenerOptions.set(type, options); },
        removeEventListener: type => listeners.delete(type),
        location: { reload() { reloads++; } }
    });
    vm.runInContext(script, context);
    return { errors, root, shell, elements, frames, listeners, listenerOptions, api: context.OpenSDRStartup, window: vm.runInContext('window', context),
        scripts,
        mount() {
            mounted = true;
            context.OpenSDRStartup.mount();
            document.dispatchEvent(new Event('readystatechange'));
        },
        error(target) { listeners.get('error')?.({ target }); },
        frame() { frames.shift()?.(); },
        get reloads() { return reloads; }
    };
}

test('Startanzeige verdeckt den Zwischenstand bis Bereitschaft und Layoutdurchlauf', () => {
    const ui = startup(); ui.mount();
    assert.equal(ui.root.dataset.startup, 'loading');
    assert.equal(ui.elements['startup-overlay'].hidden, false);
    assert.equal(ui.elements['startup-message'].textContent, 'OpenSDR wird geladen …');
    assert.equal(ui.frames.length, 0); // Kein Zeitlimit gibt eine unfertige Seite frei.
    ui.api.ready(); ui.api.ready();
    assert.equal(ui.frames.length, 1);
    ui.frame();
    assert.equal(ui.root.dataset.startup, 'loading');
    assert.equal(ui.shell.attributes.has('inert'), true);
    ui.frame();
    assert.equal(ui.root.dataset.startup, undefined);
    assert.equal(ui.elements['startup-overlay'].hidden, true);
    assert.equal(ui.shell.attributes.size, 0);
    assert.deepEqual([...ui.listeners.keys()], ['contextmenu', 'error', 'unhandledrejection']);
    ui.api.fail();
    assert.equal(ui.elements['startup-overlay'].hidden, true);
});

test('Der Balken zaehlt Seitenaufbau, jedes Startskript einmal und zuletzt die Bereitschaft', () => {
    const ui = startup(); ui.mount();
    const progress = ui.elements['startup-progress'];
    assert.equal(ui.scripts.length, 5);
    assert.equal(progress.max, ui.scripts.length + 2);
    assert.equal(progress.hidden, false);
    assert.equal(progress.value, 1);
    for (const [index, script] of ui.scripts.entries()) {
        script.dispatchEvent(new Event('load'));
        script.dispatchEvent(new Event('load'));
        assert.equal(progress.value, index + 2);
    }
    assert.ok(progress.value < progress.max);
    ui.api.ready();
    assert.equal(progress.value, progress.max);
    ui.frame();
    assert.equal(ui.elements['startup-overlay'].hidden, false);
    ui.frame();
    assert.equal(ui.elements['startup-overlay'].hidden, true);
});

test('Verspaetete Skripte aendern nach Bereitschaft oder Startfehler den Fortschritt nicht mehr', () => {
    for (const failed of [false, true]) {
        const ui = startup(); ui.mount();
        const progress = ui.elements['startup-progress'];
        if (failed) ui.error({ tagName: 'SCRIPT' });
        else ui.api.ready();
        ui.scripts.at(-1).dispatchEvent(new Event('load'));
        assert.equal(progress.value, failed ? 1 : progress.max);
        assert.equal(progress.hidden, failed);
    }
});

test('Laufzeitfehler bleiben nach dem Laden mit Stack und Quellposition sichtbar', () => {
    const ui = startup(), entries = [];
    ui.api.setDiagnostics({ error: (...args) => entries.push(args) });
    ui.mount(); ui.api.ready(); ui.frame(); ui.frame();
    const error = new Error('Zeichnen fehlgeschlagen');
    const event = { target: ui.window, error, message: error.message, filename: 'app.js', lineno: 12, colno: 4,
        preventDefault() { assert.fail('Die native Fehlerausgabe darf nicht unterdrueckt werden'); } };
    ui.listeners.get('error')(event);
    assert.equal(entries.length, 1);
    assert.match(entries[0][1], /Unbehandelter JavaScript-Fehler: Zeichnen fehlgeschlagen/);
    assert.equal(entries[0][2].error, error); assert.equal(entries[0][2].stack, error.stack);
    assert.equal(entries[0][2].file, 'app.js'); assert.equal(entries[0][2].line, 12); assert.equal(entries[0][2].column, 4);
    assert.equal(ui.errors.length, 0);
    assert.equal(ui.root.dataset.startup, undefined); assert.equal(ui.elements['startup-overlay'].hidden, true);
});

test('Asynchrone Fehler mit und ohne Error-Objekt sowie spaete Dateifehler werden protokolliert', () => {
    const ui = startup(); ui.mount(); ui.api.ready(); ui.frame(); ui.frame();
    for (const reason of [new Error('Audio unterbrochen'), 'USB-Fehler', null, { code: 123 }]) {
        ui.listeners.get('unhandledrejection')({ reason });
        assert.match(ui.errors.at(-1)[0], /Unbehandelter asynchroner Fehler/);
        // Auch nicht standardisierte Ablehnungsgruende bleiben untersuchbar.
        if (reason !== null) assert.equal(ui.errors.at(-1)[1].error, reason);
    }
    ui.error({ tagName: 'SCRIPT', src: 'worker.js' });
    assert.match(ui.errors.at(-1)[0], /Datei konnte nicht geladen werden/);
    assert.equal(ui.errors.at(-1)[1].resource, 'worker.js');
    assert.equal(ui.elements['startup-overlay'].hidden, true);
});

test('Weitere Fehler nach gescheitertem Start und defekte Konsole blockieren die Fehleranzeige nicht', () => {
    const ui = startup(); ui.mount(); ui.error({ tagName: 'SCRIPT', src: 'vendor.js' });
    ui.error({ tagName: 'SCRIPT', src: 'app.js' });
    assert.equal(ui.errors.length, 2); assert.equal(ui.errors[1][1].resource, 'app.js');
    const broken = startup(); broken.mount();
    broken.api.setDiagnostics({ error() { throw new Error('Konsole gesperrt'); } });
    assert.doesNotThrow(() => broken.error({ tagName: 'SCRIPT' }));
    assert.equal(broken.root.dataset.startup, 'error'); assert.equal(broken.elements['startup-reload'].hidden, false);
});

test('Browser-Kontextmenue ist vor und nach dem Laden gesperrt; eigene Handler bleiben erreichbar', () => {
    const ui = startup();
    assert.equal(ui.listenerOptions.get('contextmenu').capture, true);
    for (const ready of [false, true]) {
        if (ready) { ui.mount(); ui.api.ready(); ui.frame(); ui.frame(); }
        const event = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
            stopPropagation() { assert.fail('Eigene Menues muessen das Ereignis erhalten'); },
            stopImmediatePropagation() { assert.fail('Eigene Menues muessen das Ereignis erhalten'); } };
        ui.listeners.get('contextmenu')(event);
        assert.equal(event.defaultPrevented, true);
    }
});

test('Fehlende Startdateien erlauben Neuladen und verhindern spaetes Freigeben', () => {
    for (const target of [{ tagName: 'SCRIPT' }, { tagName: 'LINK', rel: 'stylesheet' }]) {
        const ui = startup();
        ui.error(target); // Auch ein CSS-Fehler vor dem Body bleibt sichtbar.
        ui.mount(); ui.api.ready();
        assert.equal(ui.errors.length, 1); assert.match(ui.errors[0][0], /OpenSDR konnte nicht vollständig geladen werden/);
        assert.equal(ui.root.dataset.startup, 'error');
        assert.equal(ui.elements['startup-spinner'].hidden, true);
        assert.equal(ui.elements['startup-progress'].hidden, true);
        assert.equal(ui.elements['startup-reload'].hidden, false);
        assert.equal(ui.elements['startup-message'].textContent, 'OpenSDR konnte nicht vollständig geladen werden.');
        assert.equal(ui.frames.length, 0);
        ui.elements['startup-reload'].handlers.click();
        assert.equal(ui.reloads, 1);
    }
    const ui = startup(); ui.mount(); ui.api.ready(); ui.frame();
    ui.listeners.get('unhandledrejection')(); ui.frame();
    assert.equal(ui.root.dataset.startup, 'error');
    assert.equal(ui.shell.attributes.has('inert'), true);
});

test('Startanzeige nutzt Browsersprache und ignoriert unkritische Bildfehler', () => {
    for (const [languages, text] of [[['fr-CH'], 'Chargement d’OpenSDR …'], [['it-IT'], 'Caricamento di OpenSDR …'],
        [['ja-JP', 'en-GB'], 'Loading OpenSDR …'], [['ja-JP'], 'Loading OpenSDR …']]) {
        const ui = startup(languages); ui.mount();
        assert.equal(ui.elements['startup-message'].textContent, text);
        ui.error({ tagName: 'IMG' });
        assert.equal(ui.root.dataset.startup, 'loading');
    }
});
