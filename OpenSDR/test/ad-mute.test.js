import test from 'node:test';
import assert from 'node:assert/strict';
import { AdMute, containsAdvertisement, nextHalfHour } from '../src/ad-mute.js';
import { fakeClock } from './helpers/clock.js';

const local = (hour, minute, second = 0, ms = 0) => new Date(2026, 11, 8, hour, minute, second, ms).getTime();

test('Werbeerkennung findet das ganze Wort ohne Gross-/Kleinschreibung', () => {
    for (const text of ['Werbung', 'Jetzt WERBUNG!', '+++ werbung +++', '(Werbung)', 'Musik / Werbung / Nachrichten']) assert.equal(containsAdvertisement(text), true, text);
    for (const text of ['', 'Dauerwerbung', 'Werbungskosten', 'Werbungen', 'Schleichwerbung', 'ÄWerbung', 'Werbungö', null]) assert.equal(containsAdvertisement(text), false, String(text));
});

test('Stumm endet an der naechsten lokalen vollen oder halben Stunde', () => {
    for (const [input, expected] of [
        [local(10, 12, 42, 123), local(10, 30)], [local(10, 29, 59, 999), local(10, 30)],
        [local(10, 30), local(11, 0)], [local(10, 0), local(10, 30)],
        [local(23, 55), local(24, 0)]
    ]) assert.equal(nextHalfHour(input), expected);
});

test('Neue Werbung schaltet sofort stumm; Wiederholungen verlaengern nicht und starten nach Ablauf nicht neu', () => {
    const clock = fakeClock(local(10, 29)), changes = [];
    const mute = new AdMute({ enabled: true, ...clock, onChange: () => changes.push(mute.active) });
    mute.receive('Jetzt Werbung');
    assert.equal(mute.active, true); assert.equal(mute.until, local(10, 30));
    clock.advance(20000); mute.receive('Jetzt Werbung');
    clock.advance(20000); mute.receive('Werbung: unser Partner');
    assert.equal(mute.until, local(10, 30));
    clock.advance(19999); assert.equal(mute.active, true);
    clock.advance(1); assert.equal(mute.active, false);
    assert.deepEqual(changes, [true, false]); assert.equal(clock.pending(), 0);
    mute.receive('Werbung: unser Partner'); assert.equal(mute.active, false);
    mute.receive('Nachrichten'); mute.receive('Werbung: unser Partner');
    assert.equal(mute.active, true); assert.equal(mute.until, local(11, 0));
});

test('Einschalten verarbeitet keine alte Werbung; Ausschalten, manuelle Freigabe und Senderwechsel loesen den Timer', () => {
    const clock = fakeClock(local(10, 25));
    const mute = new AdMute({ ...clock });
    mute.receive('Werbung'); mute.setEnabled(true); mute.receive('Werbung');
    assert.equal(mute.active, false);
    mute.receive('Neue Werbung'); assert.equal(mute.active, true);
    mute.setEnabled(false); assert.equal(mute.active, false); assert.equal(clock.pending(), 0);
    mute.setEnabled(true); mute.receive('Neue Werbung'); assert.equal(mute.active, false);
    mute.receive('Werbung'); mute.release(); assert.equal(mute.enabled, true);
    mute.receive('Werbung'); assert.equal(mute.active, false);
    mute.reset(); mute.receive('Werbung'); assert.equal(mute.active, true);
    mute.reset(); assert.equal(mute.active, false); assert.equal(clock.pending(), 0);
});

test('Verfruehter Timer und Wiederaufnahme nach Hintergrundpause beachten die feste Frist', () => {
    const clock = fakeClock(local(10, 29));
    const mute = new AdMute({ enabled: true, ...clock });
    mute.receive('Werbung'); clock.fireEarly();
    assert.equal(mute.active, true); assert.equal(clock.pending(), 1);
    clock.jump(local(10, 34)); mute.checkDeadline();
    assert.equal(mute.active, false); assert.equal(clock.pending(), 0);
    mute.receive('Werbung'); assert.equal(mute.active, false);
});
