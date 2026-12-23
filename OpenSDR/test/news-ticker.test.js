import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import { initNewsTicker } from '../src/news-ticker.js';

function fixture(t, enabled = true) {
    const saved = { window: globalThis.window, ResizeObserver: globalThis.ResizeObserver };
    t.after(() => Object.assign(globalThis, saved));
    const animations = [], nodes = []; let resized, reduced = false;
    const track = { classList: { toggle() {} }, append(node) { nodes.push(node); }, replaceChildren() { nodes.length = 0; }, animate(frames, options) {
        const animation = { frames, options, currentTime: 0, cancel() { this.cancelled = true; },
            get progress() { return this.currentTime/this.options.duration; },
            set progress(value) { this.currentTime = value*this.options.duration; },
            effect: {
                getComputedTiming: () => ({ progress: animation.progress }),
                setKeyframes: frames => { animation.frames = frames; },
                updateTiming: timing => Object.assign(animation.options,timing)
            } };
        animations.push(animation); return animation;
    } };
    const viewport = { clientWidth: 1000 };
    const element = { hidden: true, querySelector: selector => selector === '.news-ticker-viewport' ? viewport : track,
        ownerDocument: { createElement: () => {
            const node = { textContent: '', style: {}, getBoundingClientRect: () => ({ width: node.style.width === '10ch' ? 100 : node.textContent.length * 10 }), remove() { nodes.splice(nodes.indexOf(node), 1); } };
            return node;
        } } };
    globalThis.window = { matchMedia: () => ({ matches: reduced }) };
    globalThis.ResizeObserver = class { constructor(callback) { resized = callback; } observe() {} };
    const ticker = initNewsTicker(element, enabled), active = () => animations.at(-1), coordinate = frame => Number(frame.transform.match(/[-\d.]+/)[0]);
    const x = () => coordinate(active().frames[0]) + (coordinate(active().frames[1]) - coordinate(active().frames[0])) * active().progress;
    return { ticker, element, viewport, animations, nodes, active, x,
        finish() { active().progress = 1; active().onfinish(); }, resize: () => resized(),
        at(left) { const a = active(); a.progress = (left - coordinate(a.frames[0])) / (coordinate(a.frames[1]) - coordinate(a.frames[0])); },
        reduced() { reduced = true; }
    };
}

test('Anstehende Meldungen folgen mit 96 Pixeln Abstand, waehrend die vorige noch sichtbar ist', t => {
    const f = fixture(t), first = 'A'.repeat(40), second = 'B'.repeat(30);
    f.ticker.add('RDS', first); const before = f.active();
    f.ticker.add('TMC', second);
    assert.equal(f.element.title, undefined, 'Keine native Nachrichtenliste als Tooltip');
    assert.equal(before.cancelled, true); assert.equal(f.nodes.length, 2);
    assert.equal(f.nodes[0].textContent, first); assert.equal(f.nodes[1].style.marginLeft, '96px');
    assert.deepEqual(f.active().frames, [{ transform: 'translateX(1000px)' }, { transform: 'translateX(-796px)' }]);
    assert.equal(f.active().options.duration, 1796 / 55 * 1000);
    f.at(200);
    const secondLeft = f.x() + 400 + 96;
    assert.ok(secondLeft < f.viewport.clientWidth && f.x() + 400 > 0, 'Beide Nachrichten laufen gleichzeitig im Sichtbereich');
    f.ticker.add('DLS', 'C'.repeat(20)); assert.ok(Math.abs(f.x() - 200) < 1e-8, 'Anhaengen bewegt den laufenden Text nicht');
    assert.equal(f.nodes[2].style.marginLeft, '96px');
    f.viewport.clientWidth = 700; f.resize(); assert.ok(Math.abs(f.x() - 200) < 1e-8, 'Fenstergroesse startet den Lauf nicht neu');
});

test('Spaet eintreffende Texte beginnen rechts; verschwundene Texte werden ohne Sprung entfernt', t => {
    const f = fixture(t);
    f.ticker.add('RDS', 'A'.repeat(40)); f.at(100); f.ticker.add('TMC', 'B'.repeat(30));
    assert.ok(Math.abs(parseFloat(f.nodes[1].style.marginLeft) - 500) < 1e-8, 'Neue Meldung erscheint nicht mitten im Rahmen');
    f.at(-450); const secondBefore = f.x() + 400 + 500;
    f.ticker.add('DLS', 'C'.repeat(20));
    assert.equal(f.nodes.length, 2); assert.equal(f.nodes[0].textContent, 'B'.repeat(30));
    assert.ok(Math.abs(f.x() - secondBefore) < 1e-8); assert.equal(f.nodes[0].style.marginLeft, '0px');
    f.finish(); assert.equal(f.nodes.length, 0); assert.equal(f.element.hidden, false);
});

test('Wiederholungsschutz gilt fuer laufende, wartende und erledigte Texte sowie Senderwechsel', t => {
    const f = fixture(t);
    f.ticker.add('RDS', ' '); assert.equal(f.animations.length, 0);
    f.ticker.add('RDS', 'Hallo Welt'); f.ticker.add('TMC', 'Wartend');
    const count = f.animations.length;
    f.ticker.add('DLS', ' Hallo\nWelt '); f.ticker.add('TPEG', 'Wartend'); assert.equal(f.animations.length, count);
    f.at(950); const stale = f.active(); f.ticker.reset();
    assert.equal(f.element.hidden, false); stale.onfinish(); assert.equal(f.nodes.length, 0);
    f.ticker.add('DLS', 'Hallo Welt'); assert.equal(f.animations.length, count, 'Bereits sichtbarer Text wird nicht wiederholt');
    f.ticker.add('TMC', 'Wartend'); assert.equal(f.nodes.length, 1, 'Noch nicht sichtbare Meldung darf spaeter empfangen werden'); f.finish();
    for (let i = 0; i < 140; i++) { f.ticker.add('TMC', `Meldung ${i}`); f.finish(); }
    const after = f.animations.length; f.ticker.add('RDS', 'Hallo Welt'); f.ticker.add('TMC', 'Wartend'); assert.equal(f.animations.length, after);
    f.ticker.add('DLS', '<b>Text bleibt Text</b>'); assert.equal(f.nodes[0].textContent, '<b>Text bleibt Text</b>');
});

test('Reduzierte Bewegung behaelt ruhende Texte und die volle Lesezeit trotz neuer Meldungen', t => {
    const f = fixture(t); f.reduced();
    f.ticker.add('RDS', 'Erste Nachricht'); const first = f.active();
    f.ticker.add('TMC', 'Zweite Nachricht'); assert.equal(f.active(), first);
    assert.deepEqual(first.frames, [{ transform: 'translateX(0px)' }, { transform: 'translateX(0px)' }]); assert.equal(first.options.duration, 10000);
    f.finish(); assert.equal(f.nodes[0].textContent, 'Zweite Nachricht'); assert.equal(f.nodes[0].style.marginLeft, '0px');
    f.finish(); assert.equal(f.element.hidden, false);
});

test('Ausschalten entfernt Rahmen, laufende Texte und Animation sofort; Einschalten zeigt nur neue Meldungen', t => {
    const f = fixture(t);
    f.ticker.add('RDS', 'Laufend'); f.ticker.add('TMC', 'Wartend'); const stale = f.active();
    f.ticker.setEnabled(false);
    assert.equal(stale.cancelled, true); assert.equal(f.element.hidden, true); assert.equal(f.nodes.length, 0); assert.equal(f.element.title, undefined);
    const count = f.animations.length;
    f.ticker.add('DLS', 'Ausgeblendet'); f.resize(); stale.onfinish(); f.ticker.reset();
    assert.equal(f.animations.length, count); assert.equal(f.element.hidden, true);
    f.ticker.setEnabled(true);
    for (const text of ['Laufend', 'Wartend', 'Ausgeblendet']) f.ticker.add('TPEG', text);
    assert.equal(f.element.hidden, false); assert.equal(f.animations.length, count);
    f.ticker.add('RDS', 'Neue Meldung'); assert.equal(f.element.hidden, false); assert.equal(f.nodes[0].textContent, 'Neue Meldung');
});

test('Gespeichertes Aus verhindert schon die erste Animation', t => {
    const f = fixture(t, false); f.ticker.add('RDS', 'Erste Meldung'); f.resize();
    assert.equal(f.element.hidden, true); assert.equal(f.animations.length, 0);
});

test('Aktivierter Rahmen bleibt ohne Meldung, nach Ende und nach Senderwechsel sichtbar', t => {
    const f = fixture(t);
    assert.equal(f.element.hidden, false); assert.equal(f.animations.length, 0);
    f.ticker.reset(); assert.equal(f.element.hidden, false);
    f.ticker.setEnabled(false); assert.equal(f.element.hidden, true);
    f.ticker.setEnabled(true); assert.equal(f.element.hidden, false); assert.equal(f.animations.length, 0);
});

test('RTTY verwirft vorgemerkte Abschnitte beim Abschalten und Senderwechsel', t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const f = fixture(t);
    f.ticker.addRtty('DWD 2');
    f.ticker.addRtty(' PINNEBERG\r\n\nDDH');
    assert.deepEqual(f.nodes.map(n=>n.textContent),['DWD 2 PINNEBERG']);
    f.ticker.addRtty('47');
    t.mock.timers.tick(1200);
    assert.deepEqual(f.nodes.map(n=>n.textContent),['DWD 2 PINNEBERG',' '.repeat(8)+'DDH47']);
    f.ticker.addRtty('ALT');
    f.ticker.setEnabled(false);
    f.ticker.addRtty('AUS\n');
    f.ticker.setEnabled(true);
    t.mock.timers.tick(2000);
    assert.equal(f.nodes.length,0);
    f.ticker.addRtty('HALBE ZEILE');
    f.ticker.reset();
    f.ticker.addRtty('NEU\n');
    assert.deepEqual(f.nodes.map(n=>n.textContent),['NEU']);
    f.ticker.addRtty('X'.repeat(80));
    assert.equal(f.nodes.at(-1).textContent,' '.repeat(8)+'X'.repeat(80));
});

test('RTTY startet vor dem Zeilenende rechts und schliesst nach Pausen direkt an',t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const f = fixture(t);
    for (const char of 'DWD') {
        f.ticker.addRtty(char);
        t.mock.timers.tick(150);
    }
    assert.equal(f.nodes[0].textContent,'DWD');
    assert.ok(f.x() > f.viewport.clientWidth);
    f.at(1020);
    f.ticker.addRtty(' 2');
    t.mock.timers.tick(400);
    assert.equal(f.nodes[1].textContent,' 2');
    assert.equal(f.nodes[1].style.marginLeft,'0px');
    assert.ok(Math.abs(f.x()-1020)<1e-8);
    f.at(450);
    f.ticker.addRtty(' PINNEBERG\n');
    assert.ok(Math.abs(f.x()-450)<1e-8);
    assert.equal(f.nodes[2].textContent,' PINNEBERG');
    assert.equal(f.nodes[2].style.marginLeft,'0px');
    f.ticker.addRtty('DDH');
    t.mock.timers.tick(400);
    assert.equal(f.nodes[3].textContent,' '.repeat(8)+'DDH');
    assert.equal(f.nodes[3].style.marginLeft,'0px');
    f.finish();
    f.ticker.addRtty('\nNEU\n');
    assert.equal(f.nodes[0].textContent,'NEU');
    assert.ok(f.x() > f.viewport.clientWidth);
    f.ticker.reset();
});

test('RTTY behaelt nach aufgebrauchtem Vorlauf exakt 0, 1, 4 oder 8 Leerzeichen ohne Zusatzabstand',t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const f = fixture(t);
    f.ticker.addRtty('A');
    t.mock.timers.tick(400);
    const animation = f.active();
    animation.currentTime = 3500;
    assert.ok(f.x()+10 < f.viewport.clientWidth);
    for (const part of ['B',' ','C ','   D   \r','\n   \n ','  E']) {
        const x = f.x();
        f.ticker.addRtty(part);
        t.mock.timers.tick(400);
        assert.equal(f.active(),animation);
        assert.ok(Math.abs(f.x()-x)<1e-8);
        animation.currentTime += 400;
    }
    assert.equal(f.nodes.map(node=>node.textContent).join(''),'AB C    D'+' '.repeat(8)+'E');
    assert.deepEqual(f.nodes.map(node=>node.style.marginLeft),Array(5).fill('0px'));
    f.ticker.reset();
});

test('RTTY behaelt bei Paketstoessen, Pausen und Groessenaenderungen dasselbe Tempo',t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    for (const baud of [500/11,50,75]) {
        const f = fixture(t);
        const speed = 10*baud/7.5;
        const near = (a,b) => assert.ok(Math.abs(a-b)<1e-7,a+' statt '+b);
        const add = text => { f.ticker.addRtty(text,baud); t.mock.timers.tick(400); };
        add('A');
        const animation = f.active();
        assert.equal(animation.options.easing,'linear');
        near(f.x()-f.viewport.clientWidth,2.5*speed);
        for (const [ms,part] of [[720,'BC'],[1150,'DE'.repeat(30)],[550,'FG'],[2450,'H'],[1000,'I  J\n']]) {
            const x = f.x();
            animation.currentTime += ms;
            const expected = x-speed*ms/1000;
            near(f.x(),expected);
            add(part);
            near(f.x(),expected);
            f.viewport.clientWidth = 850;
            f.resize();
            near(f.x(),expected);
            assert.equal(f.active(),animation);
            assert.ok(!animation.cancelled);
        }
        f.ticker.reset();
    }
});

test('Schneller RTTY-Dauertext laeuft mit begrenztem Vorlauf und unveraenderter Zeichenfolge',t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const f = fixture(t);
    let incoming = '';
    for (let i=0;i<300;i++) {
        const part = String(i).padStart(4,'0');
        incoming += part;
        f.ticker.addRtty(part,75);
        t.mock.timers.tick(400);
        const shown = f.nodes.map(node=>node.textContent).join('');
        assert.ok(incoming.endsWith(shown));
        const ahead = f.x()+shown.length*10-f.viewport.clientWidth;
        assert.ok(ahead >= 0 && ahead < 300,String(ahead));
        assert.ok(f.nodes.every(node=>node.style.marginLeft==='0px'));
        f.active().currentTime += 400;
    }
    assert.equal(f.animations.length,1);
    assert.ok(f.nodes.length<35);
    f.ticker.reset();
});

test('RTTY mit reduzierter Bewegung zeigt ganze Zeilen statt einzelner Zeichen',t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const f = fixture(t);
    f.reduced();
    for (const char of 'PINNEBERG') {
        f.ticker.addRtty(char);
        t.mock.timers.tick(150);
    }
    assert.equal(f.nodes.length,0);
    f.ticker.addRtty('\n');
    assert.equal(f.nodes[0].textContent,'PINNEBERG');
    assert.equal(f.x(),0);
    f.ticker.reset();
});

test('RTTY zeigt einzelne Leerzeichen, Mehrfachabstaende mit vier und Zeilenwechsel mit acht Leerzeichen', t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const f = fixture(t);
    const text = () => f.nodes.map(node=>node.textContent).join('');
    const gap = ' '.repeat(8);
    const wide = ' '.repeat(4);
    const first = ['A B','C','D','E'].join(wide);
    f.ticker.addRtty('A B  C   D ');
    f.ticker.addRtty('     E  \r\r');
    f.ticker.addRtty('\n  E\nE\n');
    assert.equal(text(),first+gap+'E'+gap+'E');
    assert.equal(f.nodes[1].style.marginLeft,'0px');
    f.ticker.addRtty('X'.repeat(80)+'Y   ');
    t.mock.timers.tick(1300);
    f.ticker.addRtty('    Z\n');
    assert.equal(text(),first+gap+'E'+gap+'E'+gap+'X'.repeat(80)+'Y'+wide+'Z');
    for (const [source, spaces, width] of [['RTTY',4,8],['DLS',2,6]]) {
        f.ticker.reset();
        f.ticker.add(source,'A  B              C   \r\n  D');
        assert.equal(text(),['A','B','C'].join(' '.repeat(spaces))+' '.repeat(width)+'D');
    }
});

test('RTTY erkennt zwei Leerzeichen auch beiderseits einer Ausgabepause',t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const f = fixture(t);
    f.ticker.addRtty('CQ ');
    t.mock.timers.tick(450);
    f.ticker.addRtty(' DE DL1ABC  \r');
    t.mock.timers.tick(450);
    f.ticker.addRtty('\n   599\n');
    assert.equal(f.nodes.map(node=>node.textContent).join(''),'CQ    DE DL1ABC'+' '.repeat(8)+'599');
});

test('RTTY fasst Leerzeilen auch ueber Paketgrenzen zu genau acht Leerzeichen zusammen',t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const f = fixture(t);
    const parts = ['A  \r','\n\n  ','\r   \r\n',' '.repeat(60),'\n   B\n'];
    const expected = 'A'+' '.repeat(8)+'B';
    for (const part of parts) {
        f.ticker.addRtty(part);
        t.mock.timers.tick(450);
    }
    assert.equal(f.nodes.map(node=>node.textContent).join(''),expected);
    f.ticker.reset();
    f.ticker.add('RTTY',parts.join(''));
    assert.equal(f.nodes[0].textContent,expected);
});

test('RTTY zeigt bei beliebiger Paketaufteilung hoechstens acht Leerzeichen am Stueck',t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const f = fixture(t);
    const input = 'A B  C'+' '.repeat(70)+'D  \r\n   \n  E\n';
    for (let split=1;split<input.length;split++) {
        f.ticker.reset();
        f.ticker.addRtty(input.slice(0,split));
        t.mock.timers.tick(450);
        f.ticker.addRtty(input.slice(split));
        const text = f.nodes.map(node=>node.textContent).join('');
        assert.equal(text,'A B    C    D'+' '.repeat(8)+'E','Paketgrenze bei '+split);
    }
});

test('Laufband fuer WFM, DAB und RTTY, Werbung nur fuer WFM und DAB, Schalterwerte bleiben erhalten', () => {
    const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    const control = () => ({ checked: true, label: {}, closest() { return this.label; } });
    const ticker = control(), ads = control(), state = {};
    let enabled;
    const update = runInNewContext(main.slice(main.indexOf('function updateModeSettings('), main.indexOf('function status(')) + 'updateModeSettings', {
        state, $: id => ({ 'news-ticker-enabled': ticker, 'ad-mute': ads })[id],
        newsTicker: { setEnabled(value) { enabled = value; } }, adMute: { reset() {} }
    });
    for (const mode of ['WBFM', 'RTTY', 'DVB', 'USB', 'CW', 'AM', 'NBFM', 'DAB', 'RTTY']) {
        state.mode = mode;
        update();
        assert.equal(!ticker.label.hidden, ['WBFM', 'DAB', 'RTTY'].includes(mode), mode);
        assert.equal(!ads.label.hidden, ['WBFM', 'DAB'].includes(mode), mode);
        assert.equal(enabled, !ticker.label.hidden);
        assert.ok(ticker.checked && ads.checked);
    }
    ticker.checked = false;
    update();
    assert.equal(enabled, false);
    assert.equal(ticker.label.hidden, false);
});
