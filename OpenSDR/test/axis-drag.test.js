import test from 'node:test';
import assert from 'node:assert/strict';
import { wireRfFrequency } from '../src/rf-frequency.js';
import { wireAudioFrequency } from '../src/audio-frequency.js';
import { wireLevelScale } from '../src/level-scale.js';
import { withAxisDom } from './helpers/axis-dom.js';

const cases = [
    { name: 'HF-X', direction: 'clientX', initial: { min: 95, max: 105 }, wire: (axis, options) => wireRfFrequency(axis, { ...options, limits: () => ({ min: 90, max: 110 }) }) },
    { name: 'Audio-X', direction: 'clientX', initial: { min: 100, max: 10000 }, wire: (axis, options) => wireAudioFrequency([axis], options) },
    { name: 'HF-Y', direction: 'clientY', initial: { min: -110, max: -10 }, wire: wireLevelScale },
    { name: 'Audio-Y', direction: 'clientY', initial: { min: -90, max: 0 }, wire: wireLevelScale }
];

for (const { name, direction, initial, wire } of cases) {
    const position = value => ({ clientX: 250, clientY: 250, [direction]: value });
    for (const release of ['pointerup', 'mouseup', 'pointermove']) {
        test(`${name}: Capture-Verlust behaelt Vorschau; ${release} speichert die letzte Position sofort`, () => {
            withAxisDom(({ Element, window }) => {
                const axis = new Element(); let bounds = initial;
                wire(axis, { get: () => bounds, set: value => { bounds = value; }, reset: () => { bounds = initial; } });
                axis.fire('pointerdown', position(250)); axis.fire('pointermove', position(265));
                assert.notDeepEqual(bounds, initial);
                const preview = { ...bounds };
                axis.releasePointerCapture(1);
                assert.deepEqual(bounds, preview);
                assert.equal(axis.dataset.activePart, 'middle');
                // Weiterziehen und Loslassen ausserhalb der Achse, ohne Timer oder Frame.
                window.fire('pointermove', position(280)); assert.notDeepEqual(bounds, preview);
                const beforeRelease = { ...bounds };
                window.fire(release, { ...position(295), buttons: 0 });
                assert.notDeepEqual(bounds, beforeRelease, 'Loslasskoordinate wird noch uebernommen');
                assert.equal(axis.dataset.activePart, undefined);
                const accepted = { ...bounds };
                axis.fire('lostpointercapture'); window.fire('pointercancel'); window.fire('blur');
                window.fire('mouseup', position(310)); window.fire('pointermove', { ...position(310), buttons: 0 });
                assert.deepEqual(bounds, accepted, 'Nachlaufende Ereignisse setzen nichts zurueck');
            });
        });
    }

    test(`${name}: Echte Abbrueche setzen auch nach Capture-Verlust zurueck`, () => {
        for (const cancel of ['pointercancel', 'blur', 'Escape']) withAxisDom(({ Element, window }) => {
            const axis = new Element(); let bounds = initial;
            wire(axis, { get: () => bounds, set: value => { bounds = value; }, reset: () => { bounds = initial; } });
            axis.fire('pointerdown', position(250)); axis.fire('pointermove', position(280));
            axis.releasePointerCapture(1);
            if (cancel === 'Escape') axis.fire('keydown', { key: 'Escape' }); else window.fire(cancel);
            assert.deepEqual(bounds, initial); assert.equal(axis.dataset.activePart, undefined);
            window.fire('pointerup', position(295)); assert.deepEqual(bounds, initial);
        });
    });

    test(`${name}: Touch und fremde Zeiger werden nicht als losgelassene Maus behandelt`, () => {
        withAxisDom(({ Element, window }) => {
            const axis = new Element(); let bounds = initial;
            wire(axis, { get: () => bounds, set: value => { bounds = value; }, reset: () => { bounds = initial; } });
            axis.fire('pointerdown', { ...position(250), pointerType: 'touch' });
            window.fire('pointermove', { ...position(280), pointerType: 'touch', buttons: 0 });
            assert.notDeepEqual(bounds, initial); assert.equal(axis.dataset.activePart, 'middle');
            const preview = { ...bounds };
            window.fire('pointermove', { ...position(300), pointerId: 2 });
            window.fire('pointerup', { ...position(300), pointerId: 2 });
            window.fire('mouseup', position(300));
            assert.deepEqual(bounds, preview); assert.equal(axis.dataset.activePart, 'middle');
            window.fire('pointerup', { ...position(280), pointerType: 'touch' });
            assert.deepEqual(bounds, preview); assert.equal(axis.dataset.activePart, undefined);
        });
    });

    test(`${name}: Rueckmeldung waehrend der letzten Wertuebernahme kann die Ablage nicht abbrechen`, () => {
        withAxisDom(({ Element, window }) => {
            const axis = new Element(); let bounds = initial, cancelOnWrite = false;
            wire(axis, { get: () => bounds, set: value => { bounds = value; if (cancelOnWrite) window.fire('pointercancel'); }, reset: () => { bounds = initial; } });
            axis.fire('pointerdown', position(250)); axis.fire('pointermove', position(265));
            cancelOnWrite = true;
            window.fire('pointerup', position(280));
            assert.notDeepEqual(bounds, initial); assert.equal(axis.dataset.activePart, undefined);
            assert.equal(axis.hasPointerCapture(1), false);
        });
    });
}
