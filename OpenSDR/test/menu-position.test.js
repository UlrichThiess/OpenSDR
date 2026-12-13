import test from 'node:test';
import assert from 'node:assert/strict';
import { menuPosition, fitSettingsMenu } from '../src/menu-position.js';

test('Menue bleibt an allen Fensterrandern sichtbar, auch bei schmalem oder gezoomtem Ausschnitt', () => {
    for (const viewport of [{ width: 1200, height: 800 }, { width: 320, height: 240 }, { left: 200, top: 100, width: 400, height: 300 }]) {
        for (const anchor of [{ left: -20, bottom: 40 }, { left: 1180, bottom: 790 }, { left: 400, bottom: 160 }]) {
            const size = { width: 360, height: 440 }, point = menuPosition(anchor, size, viewport);
            const x = viewport.left || 0, y = viewport.top || 0;
            assert.ok(point.left >= x + 8); assert.ok(point.top >= y + 8);
            assert.ok(point.left + Math.min(size.width, viewport.width - 16) <= x + viewport.width - 8);
            assert.ok(point.top + Math.min(size.height, viewport.height - 16) <= y + viewport.height - 8);
        }
    }
    assert.equal(menuPosition({ left: 1140, bottom: 60 }, { width: 320, height: 400 }, { width: 1200, height: 800 }).left, 872);
});

test('Position folgt Fenster, Zoom, Scrollen und nachtraeglich verlaengerten Kiwi-Namen', () => {
    const listeners = {}, visualListeners = {}; let observer, size = { width: 280, height: 400 };
    const view = { innerWidth: 1200, innerHeight: 800, addEventListener: (key, fn) => { listeners[key] = fn; },
        visualViewport: { width: 1200, height: 800, addEventListener: (key, fn) => { visualListeners[key] = fn; } },
        ResizeObserver: class { constructor(fn) { observer = fn; } observe() {} } };
    const menu = { hidden: false, style: {}, getBoundingClientRect: () => size };
    const position = fitSettingsMenu({ getBoundingClientRect: () => ({ left: 1100, bottom: 60 }) }, menu, view);
    position(); assert.equal(menu.style.left, '912px');
    size = { width: 350, height: 700 }; observer(); assert.equal(menu.style.left, '842px');
    view.visualViewport.width = 500; visualListeners.resize(); assert.equal(menu.style.left, '142px');
    view.visualViewport.height = 300; listeners.resize(); assert.equal(menu.style.top, '8px'); assert.equal(menu.style.maxHeight, '284px');
    menu.hidden = true; view.visualViewport.width = 400; listeners.scroll(); assert.equal(menu.style.left, '142px');
});
