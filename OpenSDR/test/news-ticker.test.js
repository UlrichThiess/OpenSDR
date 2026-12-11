import test from 'node:test';
import assert from 'node:assert/strict';
import { initNewsTicker } from '../src/news-ticker.js';

test('Neue Nachrichten laufen von rechts nach links, Wiederholungen und leere Texte bleiben aus', () => {
    const saved = { window: globalThis.window, ResizeObserver: globalThis.ResizeObserver };
    const animations = []; let resized;
    const text = { textContent: '', getBoundingClientRect: () => ({ width: 400 }), animate(frames, options) {
        const animation = { frames, options, cancel() { this.cancelled = true; }, effect: { getComputedTiming: () => ({ progress: .5 }) } };
        animations.push(animation); return animation;
    } };
    const viewport = { clientWidth: 280 };
    const element = { clientWidth: 302, hidden: true, querySelector: selector => selector === 'span' ? text : viewport };
    globalThis.window = { matchMedia: () => ({ matches: false }) };
    globalThis.ResizeObserver = class { constructor(callback) { resized = callback; } observe() {} };
    try {
        const ticker = initNewsTicker(element);
        ticker.add('RDS', ' '); assert.equal(animations.length, 0);
        ticker.add('RDS', 'Hallo'); assert.equal(text.textContent, 'Hallo'); assert.equal(element.hidden, false);
        assert.deepEqual(animations[0].frames, [{ transform: 'translateX(280px)' }, { transform: 'translateX(-400px)' }]);
        ticker.add('RDS', 'Hallo'); ticker.add('TMC', 'A5: Stau'); assert.equal(animations.length, 1);
        animations.at(-1).onfinish(); assert.equal(text.textContent, 'A5: Stau');
        resized(); assert.equal(animations.at(-1).frames[0].transform, 'translateX(-60px)');
        resized(); assert.equal(animations.at(-1).frames[0].transform, 'translateX(-230px)');
        ticker.reset(); assert.equal(element.hidden, true); assert.equal(text.textContent, '');
        const length = animations.length; animations.at(-1).onfinish(); assert.equal(animations.length, length);
        ticker.add('DLS', 'Hallo'); assert.equal(animations.length, length, 'Senderwechsel und Quellenwechsel wiederholen keine angezeigte Nachricht');
        for (let i = 0; i < 140; i++) { ticker.add('TMC', `Meldung ${i}`); animations.at(-1).onfinish(); }
        const after = animations.length; ticker.add('RDS', 'Hallo'); assert.equal(animations.length, after, 'Auch nach mehr als 128 Meldungen keine Wiederholung');
        ticker.add('RDS', 'Hallo  Welt'); animations.at(-1).onfinish();
        const count = animations.length; ticker.add('DLS', ' Hallo\nWelt '); assert.equal(animations.length, count);
        assert.equal(element.hidden, true);
        window.matchMedia = () => ({ matches: true }); ticker.add('DLS', '<b>Text bleibt Text</b>');
        assert.equal(text.textContent, '<b>Text bleibt Text</b>');
        assert.ok(animations.at(-1).frames.every(frame => frame.transform === 'none'));
    } finally { Object.assign(globalThis, saved); }
});
