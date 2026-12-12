import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpectrumContext } from '../src/graphics-capability.js';
import { initGraphicsWarning } from '../src/graphics-warning.js';

function context(renderer, { strict = true, available = true, privateInfo = false } = {}) {
    const calls = [];
    const gl = { RENDERER: 1, getExtension: () => privateInfo ? null : { UNMASKED_RENDERER_WEBGL: 2 }, getParameter: () => renderer };
    const canvas = { getContext(type, options) { calls.push({ type, options }); return available && (strict || !options.failIfMajorPerformanceCaveat) ? gl : null; } };
    return { canvas, gl, calls };
}

test('Bekannte Software-Renderer werden auch bei akzeptiertem Leistungstest erkannt', () => {
    for (const renderer of ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)', 'llvmpipe (LLVM 17)',
        'softpipe', 'Software Renderer', 'Microsoft Basic Render Driver', 'GDI Generic', 'OpenSWR']) {
        const f = context(renderer), result = createSpectrumContext(f.canvas);
        assert.strictEqual(result.gl, f.gl); assert.deepEqual(result.capability, { status: 'software', renderer });
        assert.equal(f.calls.length, 1);
    }
});

test('Hardware und verborgene Treiberinformationen loesen keine falsche Warnung aus', () => {
    for (const renderer of ['ANGLE (AMD Radeon Pro 5500M)', 'Intel(R) UHD Graphics 630', 'WebKit WebGL', '']) {
        const f = context(renderer, { privateInfo: true });
        assert.equal(createSpectrumContext(f.canvas).capability.status, 'webgl');
    }
    const f = context(''); f.gl.getExtension = () => { throw new Error('Privacy'); };
    assert.deepEqual(createSpectrumContext(f.canvas), { gl: f.gl, capability: { status: 'webgl', renderer: '' } });
});

test('Leistungseinschraenkung erhaelt den nutzbaren Kontext und behauptet keine fehlende Hardware', () => {
    const f = context('WebKit WebGL', { strict: false }), result = createSpectrumContext(f.canvas);
    assert.strictEqual(result.gl, f.gl); assert.equal(result.capability.status, 'caveat');
    assert.equal(f.calls.length, 2);
    assert.deepEqual(f.calls[0], { type: 'webgl', options: { ...f.calls[1].options, failIfMajorPerformanceCaveat: true } });
    assert.equal(f.calls[1].options.antialias, true); assert.equal(f.calls[1].options.preserveDrawingBuffer, true);
    const software = context('SwiftShader', { strict: false });
    assert.equal(createSpectrumContext(software.canvas).capability.status, 'software');
    const missing = context('', { available: false });
    assert.deepEqual(createSpectrumContext(missing.canvas), { gl: null, capability: { status: 'unavailable' } });
});

function dialogFixture() {
    const dialog = new EventTarget(), close = new EventTarget(), ok = new EventTarget(), text = { textContent: '' };
    dialog.open = false; dialog.opened = 0;
    dialog.showModal = () => { dialog.open = true; dialog.opened++; }; dialog.close = () => { dialog.open = false; };
    const warnings = initGraphicsWarning({ dialog, text, close, ok });
    return { dialog, text, close, ok, warnings };
}
const click = element => element.dispatchEvent(new Event('click'));

test('Warnung bleibt bis OK oder X offen; beide Spektren warnen je Ursache nur einmal', () => {
    const f = dialogFixture(), state = { status: 'software', renderer: 'SwiftShader' };
    f.warnings.update({ status: 'webgl', renderer: 'Intel' }, 'Signal-3D'); assert.equal(f.dialog.opened, 0);
    f.warnings.update(state, 'Signal-3D'); f.warnings.update(state, 'Audio-3D');
    assert.equal(f.dialog.opened, 1); assert.match(f.text.textContent, /Software-Rendering/);
    const cancel = new Event('cancel', { cancelable: true }); f.dialog.dispatchEvent(cancel);
    assert.equal(cancel.defaultPrevented, true); click(f.dialog); assert.equal(f.dialog.open, true);
    click(f.ok); assert.equal(f.dialog.open, false);
    f.warnings.update(state, 'Signal-3D'); assert.equal(f.dialog.opened, 1);
    f.warnings.update({ status: 'unavailable' }, 'Audio-3D');
    assert.equal(f.dialog.opened, 2); assert.doesNotMatch(f.text.textContent, /Software-Rendering/);
    assert.match(f.text.textContent, /WebGL ist nicht verfügbar/);
    click(f.close); assert.equal(f.dialog.open, false);
    assert.deepEqual(f.warnings.snapshot(), { 'Signal-3D': state, 'Audio-3D': { status: 'unavailable' } });
    f.warnings.snapshot()['Signal-3D'].status = 'changed'; assert.equal(f.warnings.snapshot()['Signal-3D'].status, 'software');
});

test('Weitere Gruende bleiben im offenen Fenster lesbar, spaetere Erholung aktualisiert Diagnose', () => {
    const f = dialogFixture();
    for (const status of ['unsupported', 'caveat', 'failed']) f.warnings.update({ status }, 'Audio-3D');
    assert.equal(f.dialog.opened, 1);
    assert.match(f.text.textContent, /ausgelagerte 3D-Darstellung/);
    assert.match(f.text.textContent, /eingeschränkte Grafikleistung/);
    assert.match(f.text.textContent, /ausgefallen/);
    f.warnings.update({ status: 'webgl', renderer: 'Intel' }, 'Audio-3D');
    assert.equal(f.dialog.open, true); assert.equal(f.warnings.snapshot()['Audio-3D'].status, 'webgl');
});
