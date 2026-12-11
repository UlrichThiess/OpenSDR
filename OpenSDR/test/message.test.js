import test from 'node:test';
import assert from 'node:assert/strict';
import { initMessage } from '../src/message.js';

function fixture() {
    const classes = new Set(), timers = new Map(); let id = 0;
    const element = { hidden: true, classList: { contains: name => classes.has(name), toggle: (name, value) => value ? classes.add(name) : classes.delete(name) } };
    const text = { textContent: '' };
    const show = initMessage(element, text, { setTimer: (fn, ms) => { timers.set(++id, { fn, ms }); return id; }, clearTimer: key => timers.delete(key) });
    return { element, text, timers, show };
}

test('Hinweise verschwinden automatisch; identische Meldungen verlaengern ihre Anzeige nicht', () => {
    const f = fixture(); f.show('Hinweis');
    const [key, timer] = [...f.timers][0]; assert.equal(timer.ms, 6000); assert.equal(f.element.hidden, false);
    f.show('Hinweis'); assert.deepEqual([...f.timers.keys()], [key]);
    timer.fn(); assert.equal(f.element.hidden, true); assert.equal(f.text.textContent, '');
});

test('Fehler haben mehr Lesezeit; neue Meldungen ersetzen alte Timer und blenden automatisch aus', () => {
    const f = fixture(); f.show('Hinweis'); f.show('Fehler', true);
    assert.equal(f.timers.size, 1); assert.equal([...f.timers.values()][0].ms, 12000); assert.equal(f.text.textContent, 'Fehler');
    assert.equal(f.text.title, 'Fehler');
    [...f.timers.values()][0].fn(); assert.equal(f.element.hidden, true); assert.equal(f.timers.size, 0); assert.equal(f.text.title, '');
    f.show('Neuer Hinweis'); assert.equal(f.element.hidden, false); f.show(''); assert.equal(f.element.hidden, true);
});

test('Beendeter Empfang haelt den letzten Fehler bis zum erfolgreichen Neustart', () => {
    const f = fixture(); f.show.hold('Empfangsfehler');
    assert.equal(f.timers.size, 0);
    f.show('Nicht verbunden'); f.show(''); f.show('Speichern fehlgeschlagen', true);
    assert.equal(f.text.textContent, 'Empfangsfehler'); assert.equal(f.element.hidden, false);
    f.show.hold('Erneute Verbindung fehlgeschlagen'); assert.equal(f.text.textContent, 'Erneute Verbindung fehlgeschlagen');
    f.show.release(); f.show('Empfang aktiv');
    assert.equal(f.text.textContent, 'Empfang aktiv'); assert.equal(f.timers.size, 1);
});
