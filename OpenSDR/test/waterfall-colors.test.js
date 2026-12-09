import test from 'node:test';
import assert from 'node:assert/strict';
import { waterfallColor, waterfallScheme, waterfallPaletteIds, recolorWaterfall, wireWaterfallPalette } from '../src/waterfall-colors.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';

test('Sieben gueltige Farbskalen enthalten 256 Stufen; monochrome Farben und Standard bleiben eindeutig', () => {
    assert.deepEqual(waterfallPaletteIds, ['classic', 'gray', 'red', 'green', 'blue', 'fire', 'viridis']);
    for (const id of waterfallPaletteIds) {
        const scheme = waterfallScheme(id);
        assert.equal(scheme.palette.length, 256);
        assert.ok(scheme.rgb.flat().every(value => Number.isInteger(value) && value >= 0 && value <= 255));
        assert.match(scheme.gradient, /^linear-gradient\(to top,/);
    }
    assert.deepEqual(waterfallColor(0), [0, 0, 18]); assert.deepEqual(waterfallColor(1), [255, 20, 15]);
    for (let i = 0; i < 256; i++) {
        assert.deepEqual(waterfallScheme('gray').rgb[i], [i, i, i]);
        assert.deepEqual(waterfallScheme('red').rgb[i], [i, 0, 0]);
        assert.deepEqual(waterfallScheme('green').rgb[i], [0, i, 0]);
    }
    assert.equal(waterfallScheme('invalid'), waterfallScheme('classic'));
});

function canvasFixture() {
    const indices = [0, 30, 128, 255], original = new Uint8ClampedArray([
        ...indices.flatMap(i => [...waterfallScheme('classic').rgb[i], 255]), 10, 20, 30, 0, 12, 23, 36, 255
    ]);
    let data = original.slice(), writes = 0;
    const canvas = { width: 3, height: 2, getContext: () => ({
        getImageData: () => ({ data: data.slice() }),
        putImageData: image => { data = image.data; writes++; }
    }) };
    return { canvas, original, indices, bytes: () => data, writes: () => writes };
}

test('Historie wird ohne Loeschen umgefaerbt; Transparenz und leere Flaechen bleiben erhalten', () => {
    for (const id of waterfallPaletteIds) {
        const f = canvasFixture(), before = waterfallScheme('classic'), after = waterfallScheme(id);
        recolorWaterfall(f.canvas, before, after);
        f.indices.forEach((value, i) => assert.deepEqual([...f.bytes().slice(i * 4, i * 4 + 4)], [...after.rgb[value], 255]));
        assert.deepEqual(f.bytes().slice(16), f.original.slice(16));
        recolorWaterfall(f.canvas, after, before);
        assert.deepEqual(f.bytes(), f.original);
        assert.equal(f.canvas.width, 3); assert.equal(f.canvas.height, 2);
    }
    let interpolated = { data: new Uint8ClampedArray([64, 1, 1, 128, 64, 1, 1, 255]) };
    recolorWaterfall({ width: 2, height: 1, getContext: () => ({ getImageData: () => interpolated, putImageData: frame => { interpolated = frame; } }) },
        waterfallScheme('red'), waterfallScheme('gray'));
    assert.deepEqual([...interpolated.data], [64, 64, 64, 128, 64, 64, 64, 255]);
});

test('Farbwechsel wirkt auch ohne Empfang sofort auf Historie und Farbbalken, getrennt je Wasserfall', () => {
    const views = ['classic', 'classic'].map(value => {
        const frame = canvasFixture(), bar = { style: {} }, control = { value, addEventListener(name, callback) { this.change = callback; } };
        let saved = 0;
        wireWaterfallPalette(frame.canvas, bar, control, () => saved++);
        return { ...frame, control, bar, saved: () => saved };
    });
    views[0].control.value = 'red'; views[0].control.change();
    assert.equal(views[0].bar.style.background, waterfallScheme('red').gradient);
    assert.deepEqual([...views[0].bytes().slice(8, 12)], [128, 0, 0, 255]);
    assert.equal(views[0].saved(), 1); assert.equal(views[0].writes(), 1);
    assert.equal(views[1].bar.style.background, waterfallScheme('classic').gradient);
    assert.deepEqual(views[1].bytes(), views[1].original); assert.equal(views[1].saved(), 0);
    views[0].control.change(); assert.equal(views[0].writes(), 1);
});

test('Beide Paletten bleiben in Einstellungen und Teilsicherungen getrennt erhalten', () => {
    const backup = createBackup({ preferences: { controls: { 'waterfall-palette': 'red', 'audio-waterfall-palette': 'green' } } });
    const restored = parseBackup(JSON.stringify(backup), createBackup({}));
    assert.equal(restored.preferences.controls['waterfall-palette'], 'red');
    assert.equal(restored.preferences.controls['audio-waterfall-palette'], 'green');
    const partial = parseBackup('{"preferences":{"controls":{"volume":20}}}', backup);
    assert.equal(partial.preferences.controls['waterfall-palette'], 'red');
    assert.equal(partial.preferences.controls['audio-waterfall-palette'], 'green');
    for (const value of [undefined, 'invalid', '__proto__']) {
        const controls = createBackup({ preferences: { controls: { 'waterfall-palette': value } } }).preferences.controls;
        assert.equal(controls['waterfall-palette'], 'classic');
    }
});
