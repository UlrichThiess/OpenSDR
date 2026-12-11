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
    const element = { clientWidth: 300, hidden: true, querySelector: () => text };
    globalThis.window = { matchMedia: () => ({ matches: false }) };
    globalThis.ResizeObserver = class { constructor(callback) { resized = callback; } observe() {} };
    try {
        const ticker = initNewsTicker(element);
        ticker.add('RDS', ' '); assert.equal(animations.length, 0);
        ticker.add('RDS', 'Hallo'); assert.equal(text.textContent, 'RDS · Hallo'); assert.equal(element.hidden, false);
        assert.deepEqual(animations[0].frames, [{ transform: 'translateX(300px)' }, { transform: 'translateX(-400px)' }]);
        ticker.add('RDS', 'Hallo'); ticker.add('TMC', 'A5: Stau'); assert.equal(animations.length, 1);
        animations.at(-1).onfinish(); assert.equal(text.textContent, 'TMC · A5: Stau');
        resized(); assert.equal(animations.at(-1).frames[0].transform, 'translateX(-50px)');
        resized(); assert.equal(animations.at(-1).frames[0].transform, 'translateX(-225px)');
        ticker.reset(); assert.equal(element.hidden, true); assert.equal(text.textContent, '');
        const length = animations.length; animations.at(-1).onfinish(); assert.equal(animations.length, length);
        ticker.add('RDS', 'Hallo'); assert.equal(animations.length, length + 1, 'Senderwechsel loescht Wiederholungsschutz');
        animations.at(-1).onfinish(); assert.equal(element.hidden, true);
        window.matchMedia = () => ({ matches: true }); ticker.add('DLS', '<b>Text bleibt Text</b>');
        assert.equal(text.textContent, 'DLS · <b>Text bleibt Text</b>');
        assert.ok(animations.at(-1).frames.every(frame => frame.transform === 'none'));
    } finally { Object.assign(globalThis, saved); }
});
