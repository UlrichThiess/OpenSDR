import test from 'node:test';
import assert from 'node:assert/strict';
import { RdsDecoder } from '../src/rds.js';
import { RdsRadioText } from '../src/rds-text.js';
import { initRadioTextHistory } from '../src/rds-view.js';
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

function historyFixture(limit = 100) {
    let clock = 0;
    const list = {
        children: [], scrollTop: 0,
        ownerDocument: { createElement: () => ({ textContent: '', title: '', remove() { list.children.splice(list.children.indexOf(this), 1); } }) },
        replaceChildren(...items) { this.children = items; },
        prepend(item) { this.children.unshift(item); },
        get lastElementChild() { return this.children.at(-1); }
    };
    const history = initRadioTextHistory(list, { limit, now: () => ++clock, formatTime: value => `12:00:0${value}` });
    const update = (text, textComplete = true, pi = '1234') => history.update({ text, textComplete, pi });
    return { list, history, update };
}

test('Verlauf zeigt neue Texte oben; Fragmente und Wiederholungen aendern weder Eintrag noch Uhrzeit', () => {
    const f = historyFixture();
    f.update('Noch unvollstaendig', false);
    assert.deepEqual(f.list.children.map(item => item.textContent), ['—']);
    f.update('Alter Titel');
    const old = f.list.children[0];
    f.list.scrollTop = 90;
    f.update('Alter Titel');
    assert.equal(f.list.scrollTop, 90);
    assert.equal(old.title, '12:00:01');
    f.update('Neuer Titel');
    assert.equal(f.list.scrollTop, 0);
    assert.deepEqual(f.list.children.map(item => item.textContent), ['Neuer Titel', 'Alter Titel']);
    assert.equal(f.list.children[1], old);
    assert.equal(f.list.children[0].title, '12:00:02');
    f.update('Alter Titel');
    assert.equal(f.list.children.length, 3);
    assert.equal(f.list.children[0].title, '12:00:03');
});

test('Verlauf ist begrenzt, behandelt Sendertext als Text und wird bei Senderwechsel geleert', () => {
    const f = historyFixture(2);
    for (const text of ['A', 'B', '<img src=x onerror=alert(1)>']) f.update(text);
    assert.deepEqual(f.list.children.map(item => item.textContent), ['<img src=x onerror=alert(1)>', 'B']);
    f.update('', false, '5678');
    assert.deepEqual(f.list.children.map(item => item.textContent), ['—']);
    f.update('C', true, '5678');
    assert.equal(f.list.children.length, 1);
    f.history.clear();
    assert.deepEqual(f.list.children.map(item => item.textContent), ['—']);
});

test('Zeigerskala nutzt schmale und breite Fenster; Skala, Zeigerende und Beschriftung bleiben sichtbar', () => {
    for (const width of [160, 240, 320, 600, 1200, 1700]) {
        const { cx, cy, radius, angle } = needleGeometry(width, 86);
        assert.ok(cy > 86, 'Drehpunkt liegt unter dem sichtbaren Ausschnitt');
        const left = cx + Math.cos(angle(-60)) * radius, right = cx + Math.cos(angle(0)) * radius;
        assert.ok(right - left > width * .8, `Skala nutzt die Breite ${width}`);
        for (const db of [-60, -40, -20, -10, 0]) {
            const x = cx + Math.cos(angle(db)) * (radius + 13), y = cy + Math.sin(angle(db)) * (radius + 13) + 3;
            assert.ok(x > 0 && x < width && y >= 9 && y <= 86, `Beschriftung ${db} bei ${width}: ${x}, ${y}`);
        }
        assert.ok(Math.abs((angle(-60) + angle(0)) / 2 + Math.PI / 2) < 1e-10);
    }
});
