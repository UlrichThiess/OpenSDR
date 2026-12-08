import test from 'node:test';
import assert from 'node:assert/strict';
import { RdsTextBuffer } from '../src/rds-text-buffer.js';
import { fakeClock } from './helpers/clock.js';

function fixture(options = {}) {
    const clock = fakeClock(), received = [], displays = [];
    const buffer = new RdsTextBuffer({ ...clock, onText: text => received.push(text), onChange: rows => displays.push(rows.map(row => row.text)), ...options });
    const update = (text, rtPlus = null, extra = {}) => buffer.update({ text, textComplete: true, rtPlus, ...extra });
    return { clock, buffer, received, displays, update, texts: () => buffer.rows.map(row => row.text) };
}

test('Ohne RT+ erscheint nur vollstaendiger Text nach der Wartezeit, auch ohne weitere Gruppen', () => {
    const f = fixture();
    f.update('Werb', null, { textComplete: false });
    assert.deepEqual(f.received, []); assert.equal(f.clock.pending(), 0);
    f.update('Werbung'); assert.deepEqual(f.received, ['Werbung']); assert.deepEqual(f.texts(), []);
    f.clock.advance(2999); f.update('Werbung'); assert.deepEqual(f.texts(), []);
    f.clock.advance(1); assert.deepEqual(f.texts(), ['Werbung']); assert.equal(f.buffer.rows[0].time, 0);
    assert.deepEqual(f.displays, [['Werbung']]);
    f.update('Werbung'); f.clock.advance(60000);
    assert.equal(f.clock.pending(), 0); assert.deepEqual(f.received, ['Werbung']);
    assert.equal(f.buffer.rows[0].time, 0);
});

test('Spaete ODA-Ankuendigung haelt den Text bis zur Musikklassifikation zurueck', () => {
    const f = fixture();
    f.update('Song / Artist'); f.clock.advance(2000);
    f.update('Song / Artist', null, { rtPlusDetected: true });
    f.clock.advance(60000); assert.deepEqual(f.texts(), []); assert.equal(f.clock.pending(), 0);
    f.update('Song / Artist', { musicTexts: ['Song / Artist'], classifiedTexts: ['Song / Artist'] });
    assert.deepEqual(f.texts(), []); assert.deepEqual(f.displays, []);
    f.update('Nachrichten', { classifiedTexts: ['Nachrichten'] });
    assert.deepEqual(f.texts(), ['Nachrichten']);
});

test('Verspaetete Kategorien behalten Empfangsreihenfolge und Zeitpunkt; doppelte Texte bleiben einmalig', () => {
    const f = fixture({ limit: 2 });
    f.update('Alt', null, { rtPlusDetected: true }); f.clock.advance(1000);
    f.update('Neu', { classifiedTexts: ['Neu'] });
    f.update('Neu', { classifiedTexts: ['Alt', 'Neu'] });
    assert.deepEqual(f.texts(), ['Neu', 'Alt']); assert.equal(f.buffer.rows[1].time, 0);
    f.clock.advance(1000); f.update('Alt');
    assert.deepEqual(f.texts(), ['Alt', 'Neu']); assert.equal(f.buffer.rows[0].time, 2000);
    f.update('Dritter', { classifiedTexts: ['Dritter'] });
    assert.deepEqual(f.texts(), ['Dritter', 'Alt']);
});

test('Abmeldung von RT+ gibt wartenden normalen Text frei', () => {
    const f = fixture();
    f.update('Nachrichten', null, { rtPlusDetected: true }); f.clock.advance(5000);
    f.update('Nachrichten', null, { rtPlusDetected: false });
    assert.deepEqual(f.texts(), ['Nachrichten']);
});

test('Senderwechsel und pausierte Einstellungsimporte verhindern nachtraegliche Anzeige', () => {
    const f = fixture();
    f.update('Sender A'); f.buffer.reset(); f.clock.advance(3000);
    assert.deepEqual(f.texts(), []); assert.deepEqual(f.displays, []);
    f.update('Sender B'); f.buffer.setEnabled(false); f.clock.advance(3000);
    f.update('Ignorieren'); assert.deepEqual(f.texts(), []);
    f.buffer.setEnabled(true); f.clock.advance(0);
    assert.deepEqual(f.texts(), ['Sender B']); assert.deepEqual(f.received, ['Sender A', 'Sender B']);
});
