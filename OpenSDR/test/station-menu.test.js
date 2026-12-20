import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initStationMenu } from '../src/station-menu.js';
import { stationMatches } from '../src/stations.js';

function setup() {
    const doc = new EventTarget();
    doc.defaultView = Object.assign(new EventTarget(), {innerWidth:640,innerHeight:480});
    const list = Object.assign(new EventTarget(), {ownerDocument:doc});
    const [action,favorite] = [0,1].map(()=>Object.assign(new EventTarget(), {focus(){doc.activeElement=this;}}));
    const menu = Object.assign(new EventTarget(), {style:{},hidden:true,offsetWidth:150,offsetHeight:42,
        contains:el=>el===action||el===favorite, querySelectorAll:()=>[action,favorite]});
    const search = Object.assign(new EventTarget(), {value:'BBC English',select(){},focus(){doc.activeElement=this;}});
    const cell = {textContent:'Radio Gold'};
    const row = {querySelector:()=>cell, getBoundingClientRect:()=>({left:30,top:50}),
        isConnected:true, focus(){doc.activeElement=this;}};
    const target = {closest:()=>row};
    function open(type='contextmenu') {
        const event = Object.assign(new Event(type,{cancelable:true}), {clientX:638,clientY:478,shiftKey:true,key:'F10'});
        Object.defineProperty(event,'target',{value:target});
        list.dispatchEvent(event);
        return event;
    }
    const saved = [];
    initStationMenu(list,menu,search,el=>el===row && {station:cell.textContent,khz:3975,mode:'AM'},item=>saved.push(item));
    return {action,favorite,saved,menu,search,open,doc,cell,row};
}

test('Alternativen durchsucht erst nach Auswahl den vollstaendigen Sendernamen aus der angeklickten Zeile', () => {
    const html = readFileSync(new URL('../src/index.html',import.meta.url),'utf8');
    assert.match(html,/id="station-menu"[^>]+hidden>\s*<button [^>]*role="menuitem">Alternativen…/);
    const {action,menu,search,open,doc,cell} = setup();
    const rows = [{station:'Radio Gold',khz:3975},{station:'Radio Gold',khz:6005},{station:'Radio ABC',khz:6005}];
    let results;
    search.addEventListener('input',()=>{results=rows.filter(row=>stationMatches(row,search.value));});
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
