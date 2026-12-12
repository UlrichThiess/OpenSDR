import test from 'node:test';
import assert from 'node:assert/strict';
import { RdsPlus } from '../src/rds-plus.js';
import { RdsDecoder } from '../src/rds.js';
import { RdsRadioText, rdsCharacter } from '../src/rds-text.js';
import { initRdsView } from '../src/rds-view.js';
import { normalizePreferences } from '../src/preferences.js';
import { createBackup, parseBackup } from '../src/settings-backup.js';
import { fakeClock } from './helpers/clock.js';
import { AdMute } from '../src/ad-mute.js';
import { element } from './helpers/element.js';

// Eigene Gruppenvektoren, getrennt von den Bitmasken des Decoders.
function tags(first, second = [0, 0, 1], { group = 11, toggle = 0, running = true } = {}) {
    const bits = [toggle, Number(running)].join('') + [first[0], first[1], first[2] - 1, second[0], second[1], second[2] - 1]
        .map((value, i) => value.toString(2).padStart(i === 5 ? 5 : 6, '0')).join('');
    return [group * 4096 + parseInt(bits.slice(0, 5), 2), parseInt(bits.slice(5, 21), 2), parseInt(bits.slice(21), 2)];
}
function textGroups(text, flag = 0, versionB = false, terminated = true) {
    const bytes = typeof text === 'string' ? [...text].map(char => char.charCodeAt(0)) : [...text];
    if (terminated) bytes.push(13);
    const size = versionB ? 2 : 4;
    while (bytes.length % size) bytes.push(32);
    const groups = [];
    for (let i = 0; i < bytes.length; i += size) groups.push([0x2000 + (versionB ? 0x800 : 0) + flag * 16 + i / size,
        versionB ? 0 : bytes[i] * 256 + bytes[i + 1], versionB ? bytes[i] * 256 + bytes[i + 1] : bytes[i + 2] * 256 + bytes[i + 3]]);
    return groups;
}
const textInto = (decoder, text, flag = 0, versionB = false) => textGroups(text, flag, versionB).forEach(group => decoder.receive(...group));
const announce = (decoder, group = 11, aid = 0x4bd7) => decoder.receive(0x3000 + group * 2, 0, aid);

test('RT+ liest Titel/Interpret mit unverkuerzten Zeichenpositionen und Laenge plus eins', () => {
    const decoder = new RdsPlus();
    announce(decoder);
    // Titel ab Position 2 mit vier Zeichen; Interpret ab 9 mit sechs Zeichen.
    decoder.receive(0xb008, 0x2106, 0x2125);
    const groups = textGroups('  Song / Artist');
    decoder.receive(...groups.at(-1));
    assert.equal(decoder.read(), null);
    for (const group of groups.slice(0, -1)) decoder.receive(...group);
    assert.equal(decoder.read().title, 'Song');
    assert.equal(decoder.read().artist, 'Artist');
    assert.deepEqual(tags([1, 2, 4], [4, 9, 6]), [0xb008, 0x2106, 0x2125]);
});

test('RT+ braucht eine ODA-Ankuendigung und folgt dynamischer Neuzuordnung und Abmeldung', () => {
    for (const group of [5, 6, 7, 8, 9, 11, 12, 13]) {
        const decoder = new RdsPlus(), frame = tags([25, 0, 5], undefined, { group, running: false });
        decoder.receive(...frame); textInto(decoder, 'Sonne');
        assert.equal(decoder.read(), null);
        announce(decoder, group, 0x1234);
        decoder.receive(...frame); textInto(decoder, 'Sonne');
        assert.equal(decoder.read(), null);
        announce(decoder, group);
        decoder.receive(...frame); textInto(decoder, 'Sonne');
        assert.equal(decoder.read().weather, 'Sonne');
        announce(decoder, group);
        assert.equal(decoder.read().weather, 'Sonne', 'Wiederholung loescht nichts');
        announce(decoder, group, 0x1234);
        assert.equal(decoder.read(), null);
    }
    const decoder = new RdsPlus();
    announce(decoder, 11); decoder.receive(...tags([1, 0, 4])); textInto(decoder, 'Song');
    announce(decoder, 12);
    decoder.receive(...tags([1, 0, 4])); textInto(decoder, 'Song');
    assert.equal(decoder.read(), null);
    decoder.receive(...tags([1, 0, 4], undefined, { group: 12 })); textInto(decoder, 'Song');
    assert.equal(decoder.read().title, 'Song');
    decoder.receive(0x3019, 0, 0x4bd7); // Version B ist fuer RT+ unzulaessig.
    assert.equal(decoder.read(), null);
    announce(decoder, 0);
    assert.equal(decoder.group, null);
});

test('Wetter und Verkehr gelten auch ohne laufenden Musiktitel; unbekannte Tags werden ignoriert', () => {
    const decoder = new RdsPlus(); announce(decoder);
    decoder.receive(...tags([25, 0, 5], [26, 6, 4], { running: false }));
    textInto(decoder, 'Sonne Stau');
    assert.equal(decoder.read().weather, 'Sonne');
    assert.equal(decoder.read().traffic, 'Stau');
    assert.equal(decoder.read().running, false);
    decoder.receive(...tags([1, 0, 5], [4, 6, 4], { running: false })); textInto(decoder, 'Sonne Stau');
    assert.equal(decoder.read().title, undefined);
    assert.equal(decoder.read().artist, undefined);
    decoder.receive(...tags([12, 0, 5], [35, 6, 4])); textInto(decoder, 'News! Test');
    assert.deepEqual(Object.keys(decoder.read()).sort(), ['classifiedTexts', 'itemId', 'running']);
    assert.deepEqual(decoder.read().classifiedTexts, ['News! Test']);
});

test('Geaenderte Tags, A/B-Wechsel und neue Texte ohne A/B-Wechsel verwenden keine alten Zuordnungen', () => {
    const decoder = new RdsPlus(); announce(decoder);
    const frame = tags([25, 0, 5]);
    decoder.receive(...frame); textInto(decoder, 'Sonne');
    assert.equal(decoder.read().weather, 'Sonne');
    for (const [text, flag] of [['Regen', 1], ['Wolke', 1]]) {
        textInto(decoder, text, flag);
        assert.equal(decoder.read(), null);
        decoder.receive(...frame);
        assert.equal(decoder.read().weather, text);
    }
    decoder.receive(...tags([26, 0, 5]));
    assert.equal(decoder.read()?.traffic, undefined, 'Neue Kategorie darf nicht den vorherigen Text uebernehmen');
    const groups = textGroups('Staus', 0);
    decoder.receive(...groups[0]);
    decoder.receive(...tags([26, 0, 5]));
    assert.equal(decoder.read()?.traffic, undefined, 'Wiederholte Tags warten weiter auf alle Zeichen');
    decoder.receive(...groups[1]);
    assert.equal(decoder.read().traffic, 'Staus');
});

test('Abwechselnde Titel- und Interpret-Tags setzen die Textsammlung nicht gegenseitig zurueck', () => {
    const decoder = new RdsPlus(); announce(decoder);
    const title = tags([1, 0, 4]), artist = tags([4, 5, 6]);
    const groups = textGroups('Song Artist');
    decoder.receive(...title); decoder.receive(...groups[0]);
    decoder.receive(...artist); decoder.receive(...groups[1]);
    decoder.receive(...title); decoder.receive(...groups[2]);
    assert.equal(decoder.read().title, 'Song');
    assert.equal(decoder.read().artist, undefined);
    decoder.receive(...artist); decoder.receive(...groups[0]);
    assert.equal(decoder.read().title, 'Song');
    assert.equal(decoder.read().artist, 'Artist');
    for (let start = 0; start < 64; start++) decoder.receive(...tags([25, start, 1]));
    assert.equal(decoder.contexts.size, 16, 'Begrenzter Speicher bei fehlerhaften oder haeufig geaenderten Tags');
});

test('Item-Toggle und Item-Running trennen Musikstuecke; Tags vor und nach Text funktionieren', () => {
    const decoder = new RdsPlus(); announce(decoder);
    textInto(decoder, 'Alt!');
    decoder.receive(...tags([1, 0, 4]));
    assert.equal(decoder.read(), null);
    textInto(decoder, 'Alt!');
    const old = decoder.read().itemId;
    decoder.receive(...tags([1, 0, 4], undefined, { toggle: 1 }));
    assert.equal(decoder.read(), null);
    textInto(decoder, 'Neu!');
    assert.notEqual(decoder.read().itemId, old);
    assert.equal(decoder.read().title, 'Neu!');
    decoder.receive(...tags([1, 0, 4], undefined, { toggle: 1, running: false }));
    textInto(decoder, 'Ende');
    assert.equal(decoder.read().title, undefined);
});

test('RT+-Grenzen gelten vor CR sowie bei 2B/32 und 2A/64 Zeichen; RDS-Umlaute bleiben lesbar', () => {
    const decoder = new RdsPlus(); announce(decoder);
    decoder.receive(...tags([25, 0, 6], [26, 0, 5])); textInto(decoder, 'Sonne');
    assert.equal(decoder.read().weather, undefined);
    assert.equal(decoder.read().traffic, 'Sonne');
    decoder.receive(...tags([1, 0, 3], [4, 4, 6]));
    textInto(decoder, [70, 0x99, 114, 32, 77, 0x99, 108, 108, 101, 114], 1, true);
    assert.equal(decoder.read().title, 'Für');
    assert.equal(decoder.read().artist, 'Müller');
    for (const versionB of [false, true]) {
        const size = versionB ? 32 : 64;
        decoder.receive(...tags([1, size - 1, 1], [4, size - 1, 2]));
        for (const group of textGroups('A'.repeat(size), 0, versionB, false)) decoder.receive(...group);
        assert.equal(decoder.read().title, 'A');
        assert.equal(decoder.read().artist, undefined);
        assert.equal(decoder.read().classifiedTexts, undefined, 'Ungueltige Tags geben keinen unklassifizierten Text frei');
    }
    const rt = new RdsRadioText();
    textInto(rt, [0x80, 0x8f, 0x91, 0xc1, 0xe3]);
    assert.equal(rt.read().text, 'áĲäÀŒ');
    assert.equal(rt.slice(1, 3), 'ĲäÀ');
    assert.equal(rdsCharacter(null), ' ');
});

test('RDS-Gesamtdecoder liefert RT+ und normalen Text; PI-Wechsel und Neustart loeschen ODA', () => {
    let data;
    const decoder = new RdsDecoder(value => { data = value; });
    const feed = group => decoder.decodeGroup([0x1234, ...group]);
    feed([0x3016, 0, 0x4bd7]); feed(tags([1, 0, 4]));
    textGroups('Song').forEach(feed);
    assert.equal(data.text, 'Song'); assert.equal(data.rtPlus.title, 'Song');
    assert.equal(data.rtPlusDetected, true);
    decoder.decodeGroup([0x5678, 0, 0, 0]);
    assert.equal(data.rtPlus, null); assert.equal(data.text, '');
    assert.equal(data.rtPlusDetected, false);
    textGroups('News').forEach(group => decoder.decodeGroup([0x5678, ...group]));
    assert.equal(data.text, 'News'); assert.equal(data.rtPlus, null);
    decoder.reset(); assert.equal(decoder.radioTextPlus.group, null);
});

function listFixture() {
    const list = {
        children: [], scrollTop: 0,
        ownerDocument: { createElement: element },
        replaceChildren(...items) { this.children = items; }, prepend(item) { this.children.unshift(item); },
        get lastElementChild() { return this.children.at(-1); }
    };
    return list;
}
function viewFixture(options = {}) {
    const lists = Object.fromEntries(['current', 'music', 'weather', 'traffic', 'tmc'].map(key => [key, listFixture()]));
    let clock = 0;
    const view = initRdsView(lists, { limit: 2, radioTextDelay: 0, now: () => ++clock, formatTime: value => `Zeit ${value}`, ...options });
    const update = (text, rtPlus = null, extra = {}) => view.update({ pi: '1234', text, textComplete: true, rtPlus, ...extra });
    return { lists, view, update };
}

test('Anzeige behaelt aktuellen Text oben und sortiert nur explizite RT+-Kategorien mit Zeitstempel', () => {
    const { lists, update } = viewFixture();
    update('Wetter: Sonne');
    assert.equal(lists.current.children[0].textContent, 'Wetter: Sonne');
    assert.equal(lists.weather.children[0].textContent, '—', 'Keine Textheuristik');
    update('Sonne und Stau', { weather: 'Sonne', traffic: 'Stau' });
    const time = lists.weather.children[0].dataset.help;
    update('Nachrichten', null);
    update('Nachrichten', { weather: 'Sonne' });
    assert.equal(lists.current.children.length, 2);
    assert.equal(lists.current.children[0].textContent, 'Nachrichten');
    assert.equal(lists.weather.children[0].dataset.help, time);
    update('Regen', { weather: 'Regen' }); update('Wolken', { weather: 'Wolken' });
    assert.deepEqual(lists.weather.children.map(item => item.textContent), ['Wolken', 'Regen']);
    assert.equal(lists.traffic.children[0].textContent, 'Stau');
    update('Fragment', null, { textComplete: false });
    assert.equal(lists.current.children[0].textContent, 'Wolken');
});

test('Musikverlauf ergaenzt dasselbe Stueck, trennt neue Titel/Interpreten und leert bei Senderwechsel', () => {
    const { lists, update, view } = viewFixture();
    update('A', { itemId: 1, running: true, title: 'Titel A' });
    const first = lists.music.children[0], timestamp = first.dataset.help;
    update('A', { itemId: 1, running: true, artist: 'Interpret A' });
    assert.equal(lists.music.children.length, 1);
    assert.equal(first.dataset.help, timestamp);
    assert.equal(first.textContent, 'Titel A / Interpret A');
    update('B', { itemId: 2, running: true, artist: 'Interpret B' });
    assert.equal(lists.music.children[0].textContent, '— / Interpret B');
    update('B', { itemId: 2, running: true, title: '<script>Text</script>' });
    assert.equal(lists.music.children[0].textContent, '<script>Text</script> / Interpret B');
    assert.equal(lists.music.children[1], first);
    update('Ende', { itemId: 3, running: false, title: 'Ignorieren' });
    assert.equal(lists.music.children.length, 2);
    update('', null, { pi: '5678', textComplete: false });
    for (const list of Object.values(lists)) assert.deepEqual(list.children.map(item => item.textContent), ['—']);
    view.clear();
    for (const list of Object.values(lists)) assert.equal(list.children[0].dataset.help, '');
});

test('Spaete RT+-Musikkennung entfernt genau den zugehoerigen Radiotext auch nach Textwechsel', () => {
    const decoder = new RdsPlus(); announce(decoder);
    const { lists, update } = viewFixture();
    const song = 'Song / Artist';
    update(song); update('Nachrichten');
    decoder.receive(...tags([1, 0, 4], [4, 7, 6])); textInto(decoder, song);
    assert.deepEqual(decoder.read().musicTexts, [song]);
    update('Nachrichten', decoder.read());
    assert.deepEqual(lists.current.children.map(item => item.textContent), ['Nachrichten']);
    assert.equal(lists.music.children[0].textContent, song);
    update(song);
    assert.deepEqual(lists.current.children.map(item => item.textContent), ['Nachrichten']);
    update('Neue Nachricht', decoder.read());
    assert.equal(lists.current.children[0].textContent, 'Neue Nachricht');
    update(song, null, { pi: '5678' });
    assert.equal(lists.current.children[0].textContent, song, 'Senderwechsel loescht die alte Zuordnung');
});

test('RT+-Bereiche starten zugeklappt; geoeffnete Bereiche ueberstehen Sicherung und Teilimport', () => {
    const defaults = normalizePreferences(null);
    for (const key of ['rdsMusic', 'rdsWeather', 'rdsTraffic']) assert.equal(defaults.details[key], false);
    const backup = createBackup({ preferences: { details: { rdsMusic: true, rdsWeather: true, rdsTraffic: true } } });
    const restored = parseBackup(JSON.stringify(backup), {});
    assert.deepEqual(restored.preferences.details, backup.preferences.details);
    assert.deepEqual(parseBackup('{"preferences":{"controls":{"volume":42}}}', backup).preferences.details, backup.preferences.details);
});

test('Gesamtdecoder zeigt neue Musik auch bei stark verspaeteten Tags niemals als allgemeinen Text', () => {
    const clock = fakeClock(), displays = [];
    const { lists, view } = viewFixture({ radioTextDelay: 3000, ...clock });
    const decoder = new RdsDecoder(data => {
        view.update(data);
        displays.push(lists.current.children.map(item => item.textContent));
    });
    const feed = group => decoder.decodeGroup([0x1234, ...group]);
    feed([0x3016, 0, 0x4bd7]);
    feed(tags([12, 0, 11])); textGroups('Nachrichten').forEach(feed);
    assert.equal(lists.current.children[0].textContent, 'Nachrichten');
    const previous = lists.current.children[0];
    textGroups('Song / Artist', 1).forEach(feed);
    clock.advance(60000);
    assert.equal(lists.current.children[0], previous);
    feed(tags([1, 0, 4], [4, 7, 6], { toggle: 1 }));
    textGroups('Song / Artist', 1).forEach(feed);
    assert.equal(lists.music.children[0].textContent, 'Song / Artist');
    assert.equal(lists.current.children[0], previous);
    assert.ok(displays.every(rows => !rows.includes('Song / Artist')));
    feed(tags([0, 0, 1], undefined, { running: false }));
    textGroups('Guten Morgen').forEach(feed);
    assert.deepEqual(lists.current.children.map(item => item.textContent), ['Guten Morgen', 'Nachrichten']);
});

test('Werbung wird vor der RT+-Anzeige erkannt; Wiederholung und Senderwechsel sind getrennt', () => {
    const clock = fakeClock(new Date(2026, 11, 8, 10, 28).getTime());
    const mute = new AdMute({ enabled: true, ...clock });
    const { lists, view } = viewFixture({ radioTextDelay: 3000, ...clock,
        onRadioText: text => mute.receive(text), onReceptionReset: () => mute.reset() });
    const decoder = new RdsDecoder(data => view.update(data));
    const feed = group => decoder.decodeGroup([0x1234, ...group]);
    feed([0x3016, 0, 0x4bd7]);
    textGroups('Jetzt Werbung').forEach(feed);
    assert.equal(mute.active, true);
    assert.equal(lists.current.children[0].textContent, '—', 'Anzeige wartet auf die Kategorie');
    clock.advance(120000);
    assert.equal(mute.active, false);
    textGroups('Jetzt Werbung').forEach(feed);
    assert.equal(mute.active, false, 'Wiederholung nach :30 schaltet nicht nochmals stumm');
    textGroups('Neue Werbung', 1).forEach(feed);
    assert.equal(mute.active, true);
    view.beginFrequency(101000000);
    assert.equal(mute.active, false);
    clock.advance(60000);
    assert.equal(lists.current.children[0].textContent, '—', 'Keine alte Meldung erscheint nach Senderwechsel');
});

for (const rtPlusDetected of [false, true]) test(`RDS mit Browser-Timern empfaengt nach Werbung weiter (RT+: ${rtPlusDetected})`, t => {
    const clock = fakeClock(new Date(2026, 11, 8, 10, 29).getTime()), changes = [];
    // Browser-Timer lehnen fremde Empfaenger ab; Node-Timer tun dies nicht.
    for (const [name, callback] of [['setTimeout', clock.schedule], ['clearTimeout', clock.cancel]]) {
        t.mock.method(globalThis, name, function (...args) {
            if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation');
            return callback(...args);
        });
    }
    const mute = new AdMute({ enabled: true, now: clock.now, onChange: () => changes.push(mute.active) });
    const { lists, view, update } = viewFixture({ radioTextDelay: 3000, now: clock.now,
        onRadioText: text => mute.receive(text), onReceptionReset: () => mute.reset() });
    const receive = text => update(text, null, { rtPlusDetected });
    receive('Nachrichten'); receive('Jetzt Werbung');
    assert.equal(mute.active, true);
    clock.fireEarly(); // Vorzeitiges Ausloesen darf auch beim erneuten Start nicht abbrechen.
    clock.advance(3000);
    if (!rtPlusDetected) assert.equal(lists.current.children[0].textContent, 'Jetzt Werbung');
    clock.advance(57000);
    assert.equal(mute.active, false); assert.deepEqual(changes, [true, false]);
    receive('Jetzt Werbung'); assert.equal(mute.active, false);
    receive('Wieder Musik'); receive('Neue Werbung'); assert.equal(mute.active, true);
    mute.setEnabled(false); assert.equal(mute.active, false);
    mute.setEnabled(true); receive('Noch mehr Werbung'); assert.equal(mute.active, true);
    view.beginFrequency(101000000);
    assert.equal(mute.active, false); assert.equal(clock.pending(), 0);
    receive('Neuer Sender'); clock.advance(3000);
    if (!rtPlusDetected) assert.equal(lists.current.children[0].textContent, 'Neuer Sender');
});
