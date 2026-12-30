import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { receiverHelp, settingsHelp, interfaceHelp, modeHelp } from '../src/receiver-help-text.js';
import { initReceiverHelp, explanationText } from '../src/receiver-help.js';

import { receiverBandwidths } from '../src/receiver-profiles.js';

const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
for (const [name, entries, start, end] of [
    ['Empfaenger', receiverHelp, '<aside class="controls-card"', '</aside>'],
    ['Einstellungsmenue', settingsHelp, '<div id="settings-menu"', '<input id="settings-file"']
]) test(name + ': jedes Bedienelement hat eine Erklaerung in allen acht Sprachen', () => {
    const controls = html.slice(html.indexOf(start), html.indexOf(end, html.indexOf(start)));
    const ids = [...controls.matchAll(/<(?:input|select|button)\b[^>]*>/g)].filter(([tag]) => !tag.includes('type="hidden"') && !tag.includes(' hidden')).map(([tag]) => /id="([^"]+)"/.exec(tag)[1]);
    assert.deepEqual(entries.map(row => row.id).sort(), ids.sort());
    for (const row of entries) for (const language of ['de', 'en', 'fr', 'it', 'es', 'nl', 'pl', 'pt']) assert.ok(row.text[language]?.length > 30, row.id + ':' + language);
});

test('Empfaenger gruppiert die Regler je Quelle und schliesst mit den Signalparametern ab', () => {
    const card = html.split('<aside class="controls-card"')[1].split('</aside>')[0];
    const groups = [...card.matchAll(/<fieldset class="receiver-group"[^>]*>\s*<legend>([^<]+)<\/legend>(.*?)<\/fieldset>/gs)];
    const controls = group => [...group.matchAll(/<(?:input|select)\b[^>]*?id="([^"]+)"[^>]*>/g)]
        .filter(([tag]) => !tag.includes('type="hidden"')).map(([,id])=>id);
    assert.deepEqual(groups.map(([,title,fields])=>[title,...controls(fields)]), [
        ['Verstärkung','kiwi-agc','kiwi-gain','kiwi-threshold','kiwi-slope','kiwi-decay','kiwi-hang'],
        ['Störunterdrückung','kiwi-blanker','kiwi-reduction','kiwi-notch','kiwi-squelch'],
        ['Verbindung','kiwi-compression'],
        ['Eingang','rsp-tuner','rsp-antenna','rsp-bias'],
        ['Verstärkung','rsp-lna','rsp-agc','rsp-gr'],
        ['Sperrfilter','rsp-am-notch','rsp-fm-notch','rsp-dab-notch'],
        ['Eingang','direct-sampling','bias-tee'],
        ['Verstärkung','agc','gain'],
        ['Audio','volume','squelch','cw-tone','stereo','deemphasis'],
        ['Signal','ppm','sample-rate-choice','hardware-bandwidth','buffers-per-second']
    ]);
    const body = card.split('<div id="receiver-controls" hidden>')[1].trim();
    assert.ok(body.endsWith('</fieldset>\n          </div>'));
    assert.equal(body.match(/<fieldset /g).length,groups.length);
    assert.ok(card.indexOf('id="usb-device-row"') < groups[0].index);
    assert.ok(card.indexOf('id="kiwi-receiver-info"') < groups[0].index);
});

class Element {
    constructor(kind = '') { this.kind = kind; this.isConnected = true; this.listeners = {}; this.attributes = {}; this.children = []; this.style = {}; this.dataset = {}; this.offsetWidth = 300; this.offsetHeight = 120; }
    addEventListener(name, callback) { (this.listeners[name] ??= []).push(callback); }
    removeEventListener(name, callback) { this.listeners[name] = this.listeners[name].filter(fn => fn !== callback); }
    get firstElementChild() { return this.children[0]; }
    replaceChildren(...children) { this.children = children; }
    setAttribute(name, value) { this.attributes[name] = value; }
    getAttribute(name) { return this.attributes[name] ?? null; }
    removeAttribute(name) { delete this.attributes[name]; }
    contains(target) { return target === this || this.children.some(child => child.contains(target)); }
    append(...children) {
        for (const child of children) {
            if (typeof child==='string') { this.children.push(child); continue; }
            if (child.parentElement) child.parentElement.children = child.parentElement.children.filter(item => item !== child);
            child.parentElement = this; this.children.push(child);
        }
    }
    closest(selector) {
        if ((selector === '[data-help]' && this.dataset.help !== undefined) ||
            (selector === 'dialog[open]' && this.kind === 'dialog') ||
            (selector === 'label' && this.kind === 'label') ||
            (selector.includes('.control-row') && this.kind === 'row')) return this;
        return this.parentElement?.closest(selector) || null;
    }
    getClientRects() { return this.hidden ? [] : [this.getBoundingClientRect()]; }
    getBoundingClientRect() { return { left: 10, top: 20, right: 28, bottom: 38 }; }
    fire(name, data = {}) {
        const event = { preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...data };
        for (const listener of this.listeners[name] || []) listener(event);
        return event;
    }
}

function fixture(enabled = true, filterCapacity, onShow) {
    const window = new Element(); window.innerWidth = 800; window.innerHeight = 500;
    let now = 0, id = 0; const timers = new Map();
    window.setTimeout = (fn, delay) => { timers.set(++id, { fn, time: now + delay }); return id; };
    window.clearTimeout = id => timers.delete(id);
    const tick = ms => { now += ms; for (const [id, timer] of timers) if (timer.time <= now) { timers.delete(id); timer.fn(); } };
    const document = new Element(); document.defaultView = window; document.body = new Element(); document.createElement = () => Object.assign(new Element(),{ownerDocument:document});
    const stationMenu = new Element(); stationMenu.hidden = true;
    const am = new Element(); am.dataset.mode = 'AM';
    document.querySelector = selector => selector === '#station-menu' ? stationMenu : selector === '.mode[data-mode="AM"]' ? am : null;
    const setting = new Element('row'), label = new Element('label'), control = new Element(); control.value = '7'; control.disabled = true;
    setting.append(label); label.append(control); document.body.append(setting);
    control.setAttribute('aria-describedby', 'existing-description');
    const menuItem = new Element();
    const root = { ownerDocument: document, querySelector: selector => selector === '#ppm' ? control : null };
    const menu = { querySelector: selector => selector === '#ad-mute' ? menuItem : null };
    const help = initReceiverHelp(root, menu, { enabled, filterCapacity, onShow });
    const popup = document.body.children.at(-1);
    const hover = (target = setting, name = 'pointerover', data = {}) => {
        const event = { target, clientX: 760, clientY: 480, pointerType: 'mouse', buttons: 0, ...data };
        document.fire(name, event);
    };
    return { window, document, stationMenu, setting, label, control, menuItem, popup, tick, hover, help, am };
}

test('Ruhender Zeiger oeffnet ohne Icon, Klick oder Ueberschrift, auch bei deaktiviertem Feld', () => {
    const { setting, control, popup, tick, hover } = fixture();
    hover(); tick(399); assert.equal(popup.hidden, true);
    tick(1); assert.equal(popup.hidden, false);
    assert.equal(popup.textContent, receiverHelp.find(row => row.id === 'ppm').text.de);
    assert.equal(setting.children.length, 1); assert.equal(control.value, '7');
    assert.equal(control.attributes['aria-describedby'], 'existing-description ' + popup.id);
    assert.equal(popup.style.left, '492px'); assert.equal(popup.style.top, '372px');
});

test('Geoeffnete Hilfe folgt innerhalb des Feldes; nur Verlassen oder Scrollen schliesst', () => {
    const { window, document, setting, control, popup, tick, hover } = fixture();
    hover(); tick(300); hover(setting, 'pointermove', { clientX: 400, clientY: 200 }); tick(100);
    assert.equal(popup.hidden, true);
    tick(300); assert.equal(popup.hidden, false);
    const text = popup.textContent;
    hover(setting, 'pointermove', { clientX: 410, clientY: 220 });
    assert.equal(popup.hidden, false); assert.equal(popup.textContent, text);
    assert.equal(popup.style.left, '424px'); assert.equal(popup.style.top, '236px');
    assert.equal(control.attributes['aria-describedby'], 'existing-description ' + popup.id);
    const child = new Element(); setting.append(child);
    hover(setting, 'pointermove', { target: child, clientX: 415, clientY: 222 });
    assert.equal(popup.hidden, false); assert.equal(popup.style.left, '429px');
    document.fire('pointerout', { target: setting, relatedTarget: null }); tick(1000); assert.equal(popup.hidden, true);
    assert.equal(control.attributes['aria-describedby'], 'existing-description');
    hover(); window.fire('scroll'); tick(1000); assert.equal(popup.hidden, true);
    hover(); tick(400); document.fire('pointermove', { target: null, clientX: 1, clientY: 2 }); assert.equal(popup.hidden, true);
});

test('Ausschalten schliesst sofort und verhindert Maus-, Tastatur- und ausstehende Hilfe', () => {
    const { document, setting, control, popup, tick, hover, help } = fixture(false);
    hover(); tick(500); assert.equal(popup.hidden, true);
    document.fire('keydown', { key: 'Tab' }); document.fire('focusin', { target: control }); assert.equal(popup.hidden, true);
    help.setEnabled(true); hover(); tick(400); assert.equal(popup.hidden, false);
    help.setEnabled(false); assert.equal(popup.hidden, true);
    help.setEnabled(true); hover(); help.setEnabled(false); tick(500); assert.equal(popup.hidden, true);
    help.setEnabled(true); hover(); tick(400); assert.equal(popup.hidden, false);
});

test('Keine Hilfe beim Ziehen, Beruehren oder Klicken; verborgene Menuepunkte erscheinen nicht verspaetet', () => {
    const { document, setting, control, menuItem, popup, tick, hover } = fixture();
    hover(setting, 'pointerover', { buttons: 1 }); tick(500); assert.equal(popup.hidden, true);
    hover(setting, 'pointerover', { pointerType: 'touch' }); tick(500); assert.equal(popup.hidden, true);
    hover(); document.fire('pointerdown'); document.fire('focusin', { target: control }); tick(500); assert.equal(popup.hidden, true);
    hover(menuItem); menuItem.hidden = true; tick(500); assert.equal(popup.hidden, true);
});

test('Das Sendermenue unterdrueckt sichtbare, verzoegerte und per Tastatur ausgeloeste Hilfen', () => {
    const { document, stationMenu, setting, control, popup, tick, hover } = fixture();
    hover(); tick(400);
    assert.equal(popup.hidden, false);
    document.fire('contextmenu', { target: setting });
    assert.equal(popup.hidden, true);
    assert.equal(control.attributes['aria-describedby'], 'existing-description');
    hover(); tick(300);
    stationMenu.hidden = false;
    tick(100);
    assert.equal(popup.hidden, true);
    hover(setting, 'pointermove'); tick(500);
    assert.equal(popup.hidden, true);
    document.fire('keydown', { key: 'ArrowDown' });
    document.fire('focusin', { target: control });
    assert.equal(popup.hidden, true);
    stationMenu.hidden = true;
    hover(); tick(400);
    assert.equal(popup.hidden, false);
});

test('Einstellungsmenue verwendet dasselbe Fenster und erhaelt den aktuellen Stummschaltzeitpunkt', () => {
    const { document, setting, label, control, menuItem, popup, tick, hover } = fixture();
    hover(); tick(400); document.fire('pointerout', { target: setting, relatedTarget: null });
    menuItem.dataset.helpDetail = 'Werbung stumm bis 11:30';
    hover(menuItem); tick(400);
    assert.equal(popup.textContent, settingsHelp.find(row => row.id === 'ad-mute').text.de + '\n\nWerbung stumm bis 11:30');
    assert.equal(control.attributes['aria-describedby'], 'existing-description');
    assert.equal(menuItem.attributes['aria-describedby'], popup.id);
});

test('Tastaturfokus zeigt ebenfalls Hilfe; Escape und Fokusverlust schliessen', () => {
    const { document, setting, control, popup, tick, hover } = fixture();
    document.fire('keydown', { key: 'Tab' }); document.fire('focusin', { target: control });
    assert.equal(popup.hidden, false); assert.equal(popup.style.left, '42px');
    document.fire('keydown', { key: 'Escape' }); assert.equal(popup.hidden, true);
    hover(); document.fire('keydown', { key: 'Escape' }); tick(1000); assert.equal(popup.hidden, true);
    document.fire('focusin', { target: control }); document.fire('focusout', { target: control }); assert.equal(popup.hidden, true);
});

test('AM-Hinweis nennt nach Empfaengerwechsel die aktuelle Filtergrenze', () => {
    let capacity = 11998;
    const { document, am, popup, tick, hover } = fixture(true,mode => {
        assert.equal(mode,'AM');
        return capacity;
    });
    hover(am); tick(400);
    assert.ok(popup.textContent.includes('1 Hz–11,998 kHz'));
    document.fire('pointerout',{target:am,relatedTarget:null});
    capacity = 200000;
    hover(am); tick(400);
    assert.ok(popup.textContent.includes('1 Hz–200 kHz'));
});

test('Betriebsarten erklaeren die tatsaechlich angebotenen Filterbandbreiten', () => {
    const buttons = [...html.matchAll(/data-mode="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(buttons.sort(), modeHelp.map(entry => entry.mode).sort());
    assert.deepEqual(buttons, Object.keys(receiverBandwidths).filter(m => !['FT4','FT8'].includes(m)).sort());
    assert.ok(explanationText(settingsHelp.find(entry => entry.id === 'settings-muf')).includes('[W]'));
    assert.ok(explanationText(modeHelp.find(entry => entry.mode === 'WBFM')).includes('[Shift+W]'));
    const ft = modeHelp.find(entry => entry.mode === 'FT4/FT8');
    assert.match(explanationText(ft), /\[4\] \[8\]/);
    const special = { AIS:'2,4 MHz', 'ADS-B':'2,4 MHz', DAB:'2,048 MHz', USB:'4 MHz', STANAG:'4 MHz', WFAX:'4 MHz', LSB:'4 MHz', 'FT4/FT8':'4 MHz' };
    for (const entry of modeHelp) {
        assert.ok(html.includes('data-mode="' + entry.mode + '"'));
        assert.ok(explanationText(entry).includes('1 Hz–' + (special[entry.mode] || '8 MHz')), entry.mode);
        assert.ok(!explanationText(entry).includes('{bandwidth}'));
        for (const language of ['de', 'en', 'fr', 'it', 'es', 'nl', 'pl', 'pt']) assert.ok(entry.text[language].includes('{bandwidth}'));
    }
});

test('Bandwahl, TMC-Region und Kopfbuttons haben mehrsprachige Erklaerungen', () => {
    assert.deepEqual(interfaceHelp.map(entry => entry.id).sort(), ['bandwidth', 'kiwi-receiver-info', 'news-ticker', 'traffic-region', 'band-search', 'audio-mute', 'settings-button',
        'station-search', 'station-spectrum', 'station-radius', 'station-now'].sort());
    assert.doesNotMatch(html, /id="(kiwi-analysis|itu-region|band-country)"/);
    for (const entry of interfaceHelp) {
        assert.ok(html.includes('id="' + entry.id + '"'));
        for (const language of ['de', 'en', 'fr', 'it', 'es', 'nl', 'pl', 'pt']) assert.ok(entry.text[language]?.length > 30, entry.id + ':' + language);
    }
});


test('Die gesamte Empfaengerzeile einschliesslich innerem Schalter nutzt dieselbe Hilfe', () => {
    const { document, setting, label, control, popup, tick, hover } = fixture();
    assert.equal(label.dataset.help, undefined); assert.equal(control.dataset.help, undefined);
    hover(setting); tick(400); assert.equal(popup.hidden, false);
    document.fire('pointerout', { target: setting, relatedTarget: control });
    hover(control, 'pointerover', { clientX: 300, clientY: 100 });
    assert.equal(popup.hidden, false); assert.equal(popup.style.left, '314px');
});

test('Spaeter erzeugte Hinweise, geaenderte Texte und globale Abschaltung funktionieren ohne neue Registrierung', () => {
    const { document, popup, tick, hover, help } = fixture();
    const dynamic = new Element(); dynamic.dataset.help = 'Filter F1: 600 Hz'; document.body.append(dynamic);
    hover(dynamic); tick(400); assert.equal(popup.textContent, dynamic.dataset.help);
    dynamic.dataset.help = 'Filter F1: 700 Hz'; hover(dynamic, 'pointermove');
    assert.equal(popup.textContent, dynamic.dataset.help);
    help.setEnabled(false); hover(dynamic); tick(500); assert.equal(popup.hidden, true);
    help.setEnabled(true); hover(dynamic); dynamic.isConnected = false; tick(500); assert.equal(popup.hidden, true);
});

test('Fehlerdetails erscheinen sofort beim Ueberfahren des Meldungsfensters', () => {
    const { document, popup, hover } = fixture();
    const dialog = new Element('dialog'), field = new Element();
    dialog.id = 'error-dialog'; dialog.dataset.help = 'TimeoutError: signal timed out';
    dialog.append(field); document.body.append(dialog);
    hover(field);
    assert.equal(popup.parentElement, dialog);
    assert.equal(popup.textContent, dialog.dataset.help);
    assert.equal(popup.hidden, false);
});

test('Hilfe in einem modalen Dialog bleibt sichtbar und schliesst mit dem Dialog', () => {
    const { document, popup, tick, hover } = fixture();
    const dialog = new Element('dialog'), field = new Element(); field.dataset.help = 'Erklaerung';
    dialog.append(field); document.body.append(dialog);
    hover(field); tick(400); assert.equal(popup.parentElement, dialog); assert.equal(popup.hidden, false);
    document.fire('close', { target: dialog }); assert.equal(popup.hidden, true);
});

test('Keine nativen HTML-Hinweise und keine dauerhaften USB-Diagnosetexte', () => {
    assert.doesNotMatch(html, /\stitle=/);
    assert.doesNotMatch(html, /rsp-diagnostics|Bis 10 MS\/s/);
    assert.match(receiverHelp.find(entry => entry.id === 'sample-rate-choice').text.de, /bis 10 MS\/s.*bis 8 MHz/);
});

test('Dynamisch erzeugte Bedienelemente verwenden keine nativen title-Hinweise', () => {
    const dir = new URL('../src/', import.meta.url);
    for (const file of readdirSync(dir).filter(name => name.endsWith('.js'))) {
        const source = readFileSync(new URL(file, dir), 'utf8');
        assert.doesNotMatch(source, /(?:setAttribute\(\s*['"]title['"]|<[^<>\n]*\stitle=)/, file);
        // RDS speichert Musiktitel als Nutzdaten.
        const code = source.replace(/\b(?:song|latest)\.title\s*=(?!=)/g, '');
        assert.doesNotMatch(code, /\.title\s*=(?!=)/, file);
    }
});

test('Flugzeugdaten werden erst beim Oeffnen der Hilfe angefordert, auch per Tastatur',()=>{
    const seen=[];
    const { setting, hover, tick, help, document } = fixture(false,undefined,el=>seen.push(el.dataset.aircraft));
    setting.dataset.aircraft='3C4B26';
    hover(); tick(500);
    help.setEnabled(true);
    hover(); tick(399);
    assert.deepEqual(seen,[]);
    tick(1);
    hover(setting,'pointermove',{clientX:240});
    assert.deepEqual(seen,['3C4B26']);
    document.fire('keydown',{key:'Tab'});
    document.fire('focusin',{target:setting});
    assert.deepEqual(seen,['3C4B26','3C4B26']);
});

test('Flugzeughilfe gruppiert Klartext sicher, aktualisiert den Verlauf und scrollt nur in der Meldungsliste',()=>{
    const { setting, hover, tick, popup, window, help }=fixture();
    setting.dataset.aircraft='TST001';
    setting.dataset.help='TST001\n48°, 7°\n\n↑ 30.12.2026 01:02:03 UTC\nACARS H1 · Shannon\nGATE <A>';
    hover(); tick(400);
    const [summary,list]=popup.children;
    assert.equal(summary.textContent,'TST001\n48°, 7°');
    assert.equal(list.className,'flight-reports');
    assert.equal(list.children[0].firstElementChild.textContent,'↑ 30.12.2026 01:02:03 UTC');
    assert.equal(list.children[0].children[1],'\nACARS H1 · Shannon\nGATE <A>');
    Object.assign(list,{scrollTop:90,scrollHeight:180,clientHeight:90});
    const event=setting.fire('wheel',{deltaY:-30});
    assert.ok(event.prevented && event.stopped);
    assert.equal(list.scrollTop,60);
    window.fire('scroll',{target:list});
    assert.equal(popup.hidden,false);
    setting.dataset.help+='\n\n↓ 30.12.2026 01:05:00 UTC\nAnmelden · Frequenzbericht · Reykjavík';
    hover(setting,'pointermove');
    assert.equal(list.children.length,2);
    assert.equal(list.children[1].firstElementChild.textContent,'↓ 30.12.2026 01:05:00 UTC');
    assert.equal(list.children[1].children[1],'\nAnmelden · Frequenzbericht · Reykjavík');
    assert.equal(list.scrollTop,60);
    help.hide();
    assert.equal(setting.listeners.wheel.length,0);
});
