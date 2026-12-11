import test from 'node:test';
import assert from 'node:assert/strict';
import { RdsDecoder } from '../src/rds.js';
import { RdsRadioText } from '../src/rds-text.js';
import { needleGeometry } from '../src/audio-meter.js';

function groups(text, flag = 0, versionB = false, terminated = true) {
    const bytes = [...text].map(char => char.charCodeAt(0));
    if (terminated) bytes.push(13);
    const size = versionB ? 2 : 4;
    while (bytes.length % size) bytes.push(32);
    const result = [];
    for (let i = 0; i < bytes.length; i += size) {
        const [a, b, c, d] = bytes.slice(i, i + size);
        result.push([0x2000 | (versionB ? 0x800 : 0) | (flag << 4) | (i / size), versionB ? 0 : (a << 8) | b, versionB ? (a << 8) | b : (c << 8) | d]);
    }
    return result;
}

test('Radiotext wartet auch bei vertauschten Segmenten und fruehem Textende auf alle Zeichen', () => {
    for (const versionB of [false, true]) {
        const decoder = new RdsRadioText(), words = groups('Ein neuer Titel', 0, versionB);
        decoder.receive(...words.at(-1));
        assert.equal(decoder.read().textComplete, false);
        for (const word of words.slice(0, -2).reverse()) {
            decoder.receive(...word);
            assert.equal(decoder.read().textComplete, false);
        }
        decoder.receive(...words.at(-2));
        assert.deepEqual(decoder.read(), { text: 'Ein neuer Titel', textComplete: true });
        for (const word of words) decoder.receive(...word);
        assert.deepEqual(decoder.read(), { text: 'Ein neuer Titel', textComplete: true });
    }
});

test('A/B-Wechsel, Wechsel 2A/2B und geaenderte Segmente trennen Texte ohne alte Reste', () => {
    const decoder = new RdsRadioText();
    for (const word of groups('Vorheriger langer Text', 0)) decoder.receive(...word);
    const next = groups('Neu!', 1);
    decoder.receive(...next[1]);
    assert.equal(decoder.read().textComplete, false);
    decoder.receive(...next[0]);
    assert.deepEqual(decoder.read(), { text: 'Neu!', textComplete: true });
    for (const word of groups('Anderer Text', 1)) decoder.receive(...word);
    assert.deepEqual(decoder.read(), { text: 'Anderer Text', textComplete: true });
    for (const word of groups('Kurz', 1, true)) decoder.receive(...word);
    assert.deepEqual(decoder.read(), { text: 'Kurz', textComplete: true });
    decoder.reset();
    assert.deepEqual(decoder.read(), { text: '', textComplete: false });
});

test('Texte ohne Endzeichen werden erst nach allen 64 beziehungsweise 32 Zeichen vollstaendig', () => {
    for (const versionB of [false, true]) {
        const decoder = new RdsRadioText(), text = 'ABCD'.repeat(versionB ? 8 : 16);
        const words = groups(text, 0, versionB, false);
        for (const word of words.slice(0, -1)) decoder.receive(...word);
        assert.equal(decoder.read().textComplete, false);
        decoder.receive(...words.at(-1));
        assert.deepEqual(decoder.read(), { text, textComplete: true });
    }
});

test('RDS-Decoder meldet vollstaendige Texte und leert den Text bei anderem PI', () => {
    let data;
    const decoder = new RdsDecoder(value => { data = value; });
    const words = groups('Test-Radiotext');
    for (let i = 0; i < words.length; i++) {
        decoder.decodeGroup([0x1234, ...words[i]]);
        assert.equal(data.textComplete, i === words.length - 1);
    }
    assert.equal(data.text, 'Test-Radiotext');
    decoder.decodeGroup([0x5678, 0, 0, 0x4e45]);
    assert.equal(data.pi, '5678');
    assert.equal(data.text, '');
    assert.equal(data.textComplete, false);
});

test('Zeigerskala nutzt schmale und breite Fenster; Skala, Zeigerende und Beschriftung bleiben sichtbar', () => {
    for (const width of [160, 240, 320, 600, 1200, 1700]) {
        const { cx, cy, radius, angle, needleRadius, labelRadius } = needleGeometry(width, 86);
        if (width >= 240) assert.ok(cy > 86, 'Bei breiten Anzeigen liegt der Drehpunkt unter dem Ausschnitt');
        // Der laengere Zeiger braucht Platz jenseits des Farbbandes.
        const left = cx + Math.cos(angle(-60)) * needleRadius, right = cx + Math.cos(angle(0)) * needleRadius;
        assert.ok(left >= 0 && right <= width);
        assert.ok(right - left > width * .8, `Skala samt Zeiger nutzt die Breite ${width}`);
        for (const db of [-60, -40, -20, -10, 0]) {
            const x = cx + Math.cos(angle(db)) * labelRadius, y = cy + Math.sin(angle(db)) * labelRadius + 3;
            assert.ok(x > 0 && x < width && y >= 9 && y <= 86, `Beschriftung ${db} bei ${width}: ${x}, ${y}`);
        }
        assert.ok(Math.abs((angle(-60) + angle(0)) / 2 + Math.PI / 2) < 1e-10);
    }
});

test('Zeigergeometrie nutzt zusaetzliche Hoehe und verschiebt den Drehpunkt', () => {
    const shallow = needleGeometry(600, 86), tall = needleGeometry(600, 220);
    assert.ok(tall.cy < shallow.cy);
    const edge = g => g.cy + Math.sin(g.angle(0)) * g.radius;
    assert.ok(edge(tall) > edge(shallow) + 100);
    assert.ok(tall.bandWidth > shallow.bandWidth * 2);
    assert.ok(tall.cy - tall.needleRadius >= 4 && shallow.cy - shallow.needleRadius >= 4);
});
