import test from 'node:test';
import assert from 'node:assert/strict';
import { wireBandPicker } from '../src/band-picker.js';
import { matchingBands, bandForStation } from '../src/bands.js';
import { normalizePreferences } from '../src/preferences.js';

const plan = matchingBands('all', '', '1', 'DE');
test('Bandmenue filtert, zeigt Hinweise und ist mit Pfeilen, Enter und Escape bedienbar', () => {
    class Element extends EventTarget {
        dataset = {}; style = {}; children = []; value = '';
        setAttribute(name, value) { this[name] = value; }
        focus() { document.activeElement = this; }
        select() {}
        scrollIntoView() {}
        append(element) { this.children.push(element); }
        replaceChildren() { this.children = []; }
        click() { this.dispatchEvent(new Event('click')); }
        get childElementCount() { return this.children.length; }
        get firstElementChild() { return this.children[0]; }
        get lastElementChild() { return this.children.at(-1); }
        querySelector() { return this.children.find(e => e['aria-pressed'] === 'true'); }
    }
    const document = new EventTarget();
    document.createElement = () => new Element();
    document.defaultView = Object.assign(new EventTarget(), { innerWidth:900, innerHeight:720 });
    const trigger = new Element(), popup = new Element(), input = new Element(), list = new Element();
    trigger.ownerDocument = document;
    trigger.value = 'ham-80';
    trigger.getBoundingClientRect = () => ({ top:500,bottom:534,left:742,width:130 });
    popup.hidden = true;
    popup.querySelector = selector => selector === 'input' ? input : list;
    let selected = null, available = plan;
    popup.getBoundingClientRect = () => ({ height:Math.min(54 + 30 * list.childElementCount, parseFloat(popup.style.maxHeight)) });
    const open = wireBandPicker(trigger, popup, () => available, band => { selected = band; });
    const key = (node,key) => node.dispatchEvent(Object.assign(new Event('keydown'),{key}));
    key(trigger, 'ArrowDown');
    assert.equal(popup.hidden, false);
    assert.equal(document.activeElement.textContent, '80 m Amateurfunk');
    assert.equal(list.childElementCount, plan.length);
    assert.ok(!list.children.some(item=>item.textContent==='Alle'));
    assert.equal(popup.style.top,'8px');
    assert.equal(popup.style.maxHeight,'704px');
    assert.equal(popup.style.left,'602px');
    key(popup,'Escape');
    assert.equal(document.activeElement, trigger);
    assert.equal(popup.hidden,true);
    available = plan.filter(b=>b.group==='sw');
    open();
    assert.equal(popup.style.top,'22px');
    assert.equal(popup.getBoundingClientRect().height,474);
    assert.equal(list.childElementCount,14);
    trigger.click();
    assert.equal(popup.hidden,true);
    available = plan;
    trigger.click();
    assert.equal(document.activeElement,input);
    for (const value of ['7000 kHz','7 MHz','7.200 MHz','7,200 MHz']) {
        input.value=value;
        input.dispatchEvent(new Event('input'));
        assert.ok(list.children.some(item=>item.textContent==='40 m Amateurfunk'),value);
    }
    for (const value of ['3 GHz','3000 MHz','100 cm']) {
        input.value=value;
        input.dispatchEvent(new Event('input'));
        assert.ok(list.children.some(item=>item.textContent==='UHF'),value);
    }
    input.value = '40m Amateurfunk';
    input.dispatchEvent(new Event('input'));
    assert.equal(list.childElementCount, 1);
    assert.equal(popup.style.top,'538px');
    assert.equal(list.firstElementChild.dataset.help, '40 m Amateurfunk\n7,000 MHz - 7,200 MHz\n41,667 m – 42,857 m\nLSB');
    list.firstElementChild.click();
    assert.equal(selected.id, 'ham-40');
    assert.equal(trigger['aria-expanded'], 'false');
});

test('Bandtreffer unterscheiden Dienste auch bei ueberlagerten Bereichen, ohne Treffer bleibt die Bandwahl offen', () => {
    for (const [hz, mode, id] of [[7038500,'CW','ham-40'], [27065000,'AM','cb'], [446050000,'NBFM','pmr'],
        [161975000,null,'marine-ais'], [108000000,'WBFM','fm'], [108000000,'AM','air-nav'],
        [178352000,'DAB','dab'], [570000000,'DVB','tv'], [6925000,'AM','pirate-43'], [6700000,'AM',undefined]]) {
        assert.equal(bandForStation(plan, hz, mode)?.id, id, String(hz));
    }
    const controls = { 'station-area':'ham', 'station-band':'ham-40', 'station-search':'BBC English' };
    const saved = normalizePreferences({ controls });
    for (const [key,value] of Object.entries(controls)) assert.equal(saved.controls[key],value);
});
