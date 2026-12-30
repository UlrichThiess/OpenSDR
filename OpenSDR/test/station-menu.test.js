import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initStationMenu } from '../src/station-menu.js';
import { stationMatches } from '../src/stations.js';

function setup(station, canTune) {
    const doc = new EventTarget();
    doc.defaultView = Object.assign(new EventTarget(), {innerWidth:640,innerHeight:480});
    const list = Object.assign(new EventTarget(), {ownerDocument:doc});
    const buttons = [];
    doc.createElement = () => Object.assign(new EventTarget(), {
        setAttribute(k,v){this[k]=v;}, focus(){doc.activeElement=this;},
        remove(){buttons.splice(buttons.indexOf(this),1);}
    });
    const [action,favorite] = [doc.createElement(),doc.createElement()];
    buttons.push(action,favorite);
    const menu = Object.assign(new EventTarget(), {style:{},hidden:true,offsetWidth:150,offsetHeight:42,
        contains:el=>el===menu || buttons.includes(el), querySelectorAll:()=>buttons, append:button=>buttons.push(button)});
    const search = Object.assign(new EventTarget(), {value:'BBC English',select(){},focus(){doc.activeElement=this;}});
    const cell = {textContent:'Radio Gold'};
    const row = {contains:el=>el===row || el===cell,querySelector:()=>cell, getBoundingClientRect:()=>({left:30,top:50}),
        isConnected:true, focus(){doc.activeElement=this;}};
    const target = {closest:()=>row};
    function open(type='contextmenu') {
        const event = Object.assign(new Event(type,{cancelable:true}), {clientX:638,clientY:478,shiftKey:true,key:'F10'});
        Object.defineProperty(event,'target',{value:target});
        list.dispatchEvent(event);
        return event;
    }
    const saved = [];
    const tuned = [];
    initStationMenu(list,menu,search,el=>el===row && (station || {station:cell.textContent,khz:3975,mode:'AM'}),
        item=>saved.push(item), preset=>tuned.push(preset), ()=>tuned.at(-1)?.station,canTune);
    return {action,favorite,saved,menu,search,open,doc,cell,row,buttons,tuned};
}

test('Alternativen durchsucht erst nach Auswahl den vollstaendigen Sendernamen aus der angeklickten Zeile', () => {
    const html = readFileSync(new URL('../src/index.html',import.meta.url),'utf8');
    assert.match(html,/id="station-menu"[^>]+hidden>\s*<button [^>]*role="menuitem">Alternativen…/);
    const {action,menu,search,open,doc,cell} = setup();
    const rows = [{station:'Radio Gold',khz:3975},{station:'Radio Gold',khz:6005},{station:'Radio ABC',khz:6005}];
    let results;
    search.addEventListener('input',event=>{
        assert.equal(event.detail.alternatives,true);
        results=rows.filter(row=>stationMatches(row,search.value));
    });
    assert.ok(open().defaultPrevented);
    assert.equal(menu.hidden,false);
    assert.deepEqual(menu.style,{left:'482px',top:'430px'});
    assert.equal(doc.activeElement,action);
    assert.equal(search.value,'BBC English');
    assert.equal(results,undefined);
    cell.textContent = 'Radio ABC';
    action.dispatchEvent(new Event('click'));
    assert.equal(menu.hidden,true);
    assert.equal(search.value,'Radio Gold');
    assert.deepEqual(results,rows.slice(0,2));
    assert.equal(doc.activeElement,search);
});

test('Tastaturmenue, Escape, Scrollen und Aussenklick lassen die vorige Suche bestehen', () => {
    const {open,menu,doc,row,search} = setup();
    assert.ok(open('keydown').defaultPrevented);
    assert.deepEqual(menu.style,{left:'42px',top:'62px'});
    menu.dispatchEvent(Object.assign(new Event('keydown'),{key:'Escape'}));
    assert.equal(doc.activeElement,row);
    assert.equal(menu.hidden,true);
    for (const type of ['scroll','pointerdown']) {
        open();
        doc.dispatchEvent(new Event(type));
        assert.equal(menu.hidden,true);
    }
    assert.equal(search.value,'BBC English');
});

test('Sendermenue schliesst sofort ausserhalb der Zeile und des Menues, ohne Layoutmessung', () => {
    const {open,doc,menu,cell,row,action,buttons,tuned} = setup({
        station:'DM0DOS',repeater:true,country:'DE',khz:439187.5,inputs:[431587500,29560000],mode:'NBFM'
    });
    function point(type,target,relatedTarget,pointerType='mouse') {
        const event = Object.assign(new Event(type), {relatedTarget,pointerType});
        Object.defineProperty(event,'target',{value:target});
        doc.dispatchEvent(event);
    }
    const other = {};
    for (const target of [row,cell,menu,action]) {
        open();
        point('pointermove',other,null,'touch');
        point('pointerout',cell,row);
        point('pointerout',row,action);
        point('pointermove',buttons[2]);
        point('pointerout',action,cell);
        assert.equal(menu.hidden,false);
        point('pointerout',target,other);
        assert.equal(menu.hidden,true);
        assert.equal(buttons.length,2);
        assert.equal(tuned.length,0);
    }
    open();
    point('pointermove',other);
    assert.equal(menu.hidden,true);
    open();
    point('pointerout',cell,null);
    assert.equal(menu.hidden,true);
});

test('Ein Komma im Programmnamen findet auch andere Sendefrequenzen', () => {
    const row = {station:'NDR 90,3',khz:98700};
    assert.ok(stationMatches(row,'NDR 90,3'));
    assert.ok(stationMatches(row,'NDR 90.3'));
    assert.ok(!stationMatches(row,'NDR 90,4'));
    assert.ok(stationMatches({station:'Samara Volmet x15,45',khz:12345},'Samara Volmet x15,45'));
});

test('Favorit uebernimmt genau die angeklickte Zeile und aendert die Suche nicht', () => {
    const {open,favorite,menu,doc,cell,saved,search} = setup();
    open();
    menu.dispatchEvent(Object.assign(new Event('keydown'),{key:'ArrowDown'}));
    assert.equal(doc.activeElement,favorite);
    cell.textContent = 'Anderer Sender';
    favorite.dispatchEvent(new Event('click'));
    assert.equal(menu.hidden,true);
    assert.deepEqual(saved,[{station:'Radio Gold',khz:3975,mode:'AM'}]);
    assert.equal(search.value,'BBC English');
});

test('Relaismenue bietet alle Eingaben, schaltet zur Ausgabe und entfernt dynamische Eintraege', () => {
    const row = {station:'DM0DOS',repeater:true,country:'DE',khz:439187.5,inputs:[431587500,29560000],mode:'NBFM'};
    const {open,menu,buttons,tuned,doc,search} = setup(row);
    open();
    assert.deepEqual(buttons.slice(2).map(b=>b.textContent),['-7.6 MHz : 431.5875 MHz','-409.6275 MHz : 29.560 MHz']);
    const key = key=>menu.dispatchEvent(Object.assign(new Event('keydown'),{key}));
    key('End');
    assert.equal(doc.activeElement,buttons[3]);
    key('ArrowDown');
    assert.equal(doc.activeElement,buttons[0]);
    key('ArrowUp');
    doc.activeElement.dispatchEvent(new Event('click'));
    assert.equal(tuned[0].hz,29560000);
    assert.equal(buttons.length,2);
    open('keydown');
    assert.equal(buttons[2].textContent,'Ausgabe 439,1875 MHz');
    buttons[2].dispatchEvent(new Event('click'));
    assert.equal(tuned[1].hz,439187500);
    assert.equal(tuned[1].station.inputHz,29560000);
    assert.equal(search.value,'BBC English');
    open();
    assert.equal(buttons.length,4);
    key('Escape');
    assert.equal(buttons.length,2);
    const unknown=setup({...row,inputs:undefined});
    unknown.open();
    assert.equal(unknown.buttons.length,2);
});

test('Relaismenue kennzeichnet historische und unbestaetigte Angaben vor der Auswahl', () => {
    const base = {station:'DB0PR',repeater:true,country:'DE',khz:438287.5,mode:'NBFM'};
    const hint = setup({...base,inputStatus:'unconfirmed',suggestedInput:430687500});
    hint.open();
    assert.equal(hint.buttons[2].textContent,'-7.6 MHz : 430.6875 MHz · Unbestätigt');
    hint.buttons[2].dispatchEvent(new Event('click'));
    assert.equal(hint.tuned[0].hz,430687500);
    hint.open();
    hint.buttons[2].dispatchEvent(new Event('click'));
    assert.equal(hint.tuned[1].hz,438287500);
    const old = setup({...base,inputStatus:'historical',inputs:[430687500]});
    old.open();
    assert.equal(old.buttons[2].textContent,'-7.6 MHz : 430.6875 MHz · Historische Angabe');
});

test('Crossband-Relais bietet am KiwiSDR nur die erreichbare Eingabe an', () => {
    const row = {station:'DM0DOS',repeater:true,country:'DE',khz:439187.5,inputs:[431587500,29560000],mode:'NBFM'};
    const {open,buttons,tuned} = setup(row, hz=>hz<=30000000);
    open();
    assert.deepEqual(buttons.slice(2).map(b=>b.textContent),['-409.6275 MHz : 29.560 MHz']);
    buttons[2].dispatchEvent(new Event('click'));
    assert.equal(tuned[0].hz,29560000);
    open();
    assert.equal(buttons.length,3);
});
