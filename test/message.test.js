import test from 'node:test';
import assert from 'node:assert/strict';
import { initMessage } from '../src/message.js';

function fixture() {
    const classes = new Set(), timers = new Map(); let id = 0, dismiss;
    const element = { hidden: true, classList: { contains: name => classes.has(name), toggle: (name, value) => value ? classes.add(name) : classes.delete(name) } };
    const text = { textContent: '' }, close = { addEventListener: (event, fn) => { dismiss = fn; } };
    const show = initMessage(element, text, close, { setTimer: (fn, ms) => { timers.set(++id, { fn, ms }); return id; }, clearTimer: key => timers.delete(key) });
    return { element, text, timers, show, dismiss: () => dismiss() };
}

test('Hinweise verschwinden automatisch; identische Meldungen verlaengern ihre Anzeige nicht', () => {
    const f = fixture(); f.show('Hinweis');
    const [key, timer] = [...f.timers][0]; assert.equal(timer.ms, 6000); assert.equal(f.element.hidden, false);
    f.show('Hinweis'); assert.deepEqual([...f.timers.keys()], [key]);
    timer.fn(); assert.equal(f.element.hidden, true); assert.equal(f.text.textContent, '');
});

test('Fehler haben mehr Lesezeit und lassen sich schliessen; neue Meldungen ersetzen alte Timer', () => {
    const f = fixture(); f.show('Hinweis'); f.show('Fehler', true);
    assert.equal(f.timers.size, 1); assert.equal([...f.timers.values()][0].ms, 12000); assert.equal(f.text.textContent, 'Fehler');
    f.dismiss(); assert.equal(f.element.hidden, true); assert.equal(f.timers.size, 0);
    f.show('Neuer Hinweis'); assert.equal(f.element.hidden, false); f.show(''); assert.equal(f.element.hidden, true);
});
