import test from 'node:test';
import assert from 'node:assert/strict';
import { initMessage } from '../src/message.js';
import { initErrorDialog } from '../src/error-dialog.js';

function fixture(writeClipboard = async () => {}) {
    const timers = new Map(); let id = 0;
    const element = { hidden: true }, text = { textContent: '', dataset: {} };
    const dialog = new EventTarget(); dialog.open = false; dialog.dataset = {};
    dialog.showModal = () => { dialog.open = true; }; dialog.close = () => { dialog.open = false; };
    const close = new EventTarget(), errorText = { textContent: '' };
    const reportError = initErrorDialog({ dialog, text: errorText, close, writeClipboard });
    const show = initMessage(element, text, { reportError, setTimer: (fn, ms) => { timers.set(++id, { fn, ms }); return id; }, clearTimer: key => timers.delete(key) });
    return { element, text, timers, show, dialog, close, errorText };
}
const click = element => element.dispatchEvent(new Event('click'));
const settle = () => new Promise(resolve => setImmediate(resolve));

test('Hinweise verschwinden automatisch; identische Meldungen verlaengern ihre Anzeige nicht', () => {
    const f = fixture(); f.show('Hinweis');
    const [key, timer] = [...f.timers][0]; assert.equal(timer.ms, 6000); assert.equal(f.element.hidden, false);
    f.show('Hinweis'); assert.deepEqual([...f.timers.keys()], [key]);
    timer.fn(); assert.equal(f.element.hidden, true); assert.equal(f.text.textContent, '');
});

test('Fehler bleiben im eigenen Fenster, werden kopiert und lassen sich mit Escape und X schliessen', async () => {
    const copied = [], f = fixture(async value => copied.push(value));
    f.show('Hinweis'); f.show.hold('Empfangsfehler'); await settle();
    assert.equal(f.timers.size, 0); assert.equal(f.element.hidden, true); assert.equal(f.dialog.open, true);
    assert.deepEqual(copied, ['Empfangsfehler']);
    const cancel = new Event('cancel', { cancelable: true });
    if (f.dialog.dispatchEvent(cancel)) f.dialog.close();
    assert.equal(f.dialog.open, false);
    f.show.hold('Empfangsfehler'); await settle();
    f.show(''); f.show.release(); f.show('Empfang aktiv');
    [...f.timers.values()][0].fn(); assert.equal(f.dialog.open, true); assert.equal(f.errorText.textContent, 'Empfangsfehler');
    click(f.close); assert.equal(f.dialog.open, false);
    f.show('Neuer Fehler', true); await settle(); assert.equal(f.errorText.textContent, 'Neuer Fehler');
    assert.equal(f.dialog.open, true); assert.equal(copied.at(-1), 'Neuer Fehler');
});

test('Technische Hilfe gehoert nur zur aktuellen Fehlermeldung', () => {
    const f = fixture();
    f.show.hold('Nicht erreichbar', 'TimeoutError: signal timed out');
    assert.equal(f.dialog.dataset.help, 'TimeoutError: signal timed out');
    assert.equal(f.errorText.textContent, 'Nicht erreichbar');
    click(f.close);
    f.show.hold('Anderer Fehler');
    assert.equal(f.dialog.dataset.help, undefined);
});

test('Mehrere Fehler bleiben lesbar und kopierbar; doppelte Ereignisse werden zusammengefasst', async () => {
    let release; const copied = [], f = fixture(value => { copied.push(value); return copied.length === 1 ? new Promise(resolve => { release = resolve; }) : Promise.resolve(); });
    f.show('Fehler eins', true); f.show.hold('Fehler eins'); f.show('Fehler zwei', true);
    assert.equal(f.errorText.textContent, 'Fehler eins\n\nFehler zwei');
    release(); await settle(); assert.equal(copied.at(-1), f.errorText.textContent);
    assert.equal(copied.length, 2);
});

test('Gesperrte Zwischenablage wird bei Klick im Fenster erneut versucht, ohne Zusatzmeldungen', async () => {
    let allowed = false; const copied = [], f = fixture(async value => { if (!allowed) throw new Error('NotAllowedError'); copied.push(value); });
    f.show('USB-Fehler', true); await settle();
    assert.equal(f.errorText.textContent, 'USB-Fehler'); assert.equal(f.dialog.open, true);
    allowed = true; click(f.dialog); await settle(); assert.deepEqual(copied, ['USB-Fehler']);
    allowed = false; f.show('Neuer Fehler', true); await settle(); click(f.close); await settle(); assert.equal(f.dialog.open, false);
});
