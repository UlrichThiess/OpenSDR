import { stanagRows } from '../src/stanag/stations.js';
import { MIN_HZ, MAX_HZ, frequencyWarning } from '../src/frequency.js';
import { sstvScheme } from '../src/sstv/channels.js';
import { isFtMode } from '../src/ft8/modes.js';
import { catalogBands, isCatalog } from '../src/amateur.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createStationList, nearestStation } from '../src/station-list.js';
import { stationBandHelp, stationBandName, stationCount, sortStations } from '../src/station-view.js';
import { bandForStation, matchingBands, bandGroups } from '../src/bands.js';
import { defaultFilterWidth, filterWidth, selectBandwidth } from '../src/bandwidth.js';
import { digitalSources, stationMode, stationWidth, stationCovers, searchFrequency, matchingStations, mergeStations, parseEibi, pirateObservations, parseFm } from '../src/stations.js';
import { withLongwave } from '../src/longwave.js';
import { regionalStations } from '../src/repeaters.js';
import { locatorRange } from '../src/locator.js';
import { dialEntries, dialPlan, localStationRows, modeAtFrequency, stationIndex, stationWindow } from '../src/radio-dial-data.js';
import { t } from '../src/i18n.js';
import { element } from './helpers/element.js';

test('Nur der Sendername auf exakt derselben Frequenz ersetzt eine Favoritenzeile', () => {
    const station = parseEibi('header\n3975;1200-1300;;D;Shortwave Radio Gold;E;Eu;;1;;')[0];
    const repeater = { local:true, repeater:true, station:'DB0FRG', khz:438700, mode:'NBFM' };
    const favorites = [
        { name:'  WAVE   radio ', hz:3975000, mode:'USB' },
        { name:'Radio Gold', hz:3975001, mode:'AM' },
        { name:'Shortwave Radio Gold privat', hz:3975000, mode:'AM' },
        { name:'FRG', hz:438700000, mode:'NBFM' },
        { name:'Privat', hz:3975000, mode:'AM' }
    ];
    const local = localStationRows({ country:'DE', region:'1', favorites });
    const merged = mergeStations([station, repeater],local);
    const remaining = merged.filter(row => row.favorite).map(row => [row.station, Math.round(row.khz*1000)]);
    assert.deepEqual(new Set(remaining), new Set([
        ['Radio Gold',3975001], ['Shortwave Radio Gold privat',3975000], ['Privat',3975000]
    ]));
    assert.ok(merged.includes(station) && merged.includes(repeater));
    assert.equal(favorites.length,5);
    const date = new Date('2026-12-19T13:15:00Z');
    assert.deepEqual(matchingStations(merged,{query:'wave radio',date}).map(r=>r.station),['Shortwave Radio Gold privat']);
});

test('UKW-Ort und aehnliche Programmnamen verdecken keine eigenen Favoriten', () => {
    const hz = 97000000;
    const favorites = ['Eins','Freiburg','SWR3 Nord','Radio Eins'].map(name=>({name,hz,mode:'WBFM'}));
    const data = { fm:[[970,'Radio Eins · Freiburg'],[970,'SWR3 Süd · Blauen']] };
    const local = localStationRows({ country:'DE', region:'1', data, favorites });
    const merged = mergeStations([],local).filter(row=>row.khz===97000);
    assert.deepEqual(merged.filter(row=>row.favorite).map(row=>row.station),['Freiburg','SWR3 Nord']);
    assert.deepEqual(merged.filter(row=>!row.favorite).map(row=>row.station),['Radio Eins','SWR3 Süd']);
});

test('Live-Programme von DAB und DVB ersetzen passende Favoriten nur auf ihrem Kanal', () => {
    for (const [mode,khz] of [['DAB',220352],['DVB',570000]]) {
        const row = { local:true, favorite:true, mode, khz, station:'Kultur', service:12 };
        const other = { ...row, khz:khz+1000 };
        const services = [{ station:'Radio Kultur HD', khz, service:99 }];
        assert.deepEqual(matchingStations([row,other],{services}),[other]);
        assert.deepEqual(matchingStations([row,other],{}),[row,other]);
    }
});

test('Alle springt zur naechsten Frequenz und laesst das gesamte Verzeichnis in beiden Richtungen durchlaufen', () => {
    const rows = Array.from({ length: 20000 }, (_, i) => ({ khz: i, i }));
    for (const direction of [1,-1]) {
        const input = [{khz:3},{khz:5},{khz:5},{khz:9}].sort((a,b) => direction * (a.khz - b.khz));
        assert.equal(nearestStation(input, 5000, direction), 1);
        assert.equal(nearestStation(input, 5700, direction), 1);
        assert.equal(input[nearestStation(input, 0, direction)].khz, 3);
        assert.equal(input[nearestStation(input, 12000, direction)].khz, 9);
    }
    let resize;
    const scroll = { ownerDocument: {defaultView:{ResizeObserver:class {constructor(cb){resize=cb;} observe(){}}}},
        addEventListener(type, cb) {this[type]=cb;}, clientHeight:220, scrollTop:0 };
    const list = Object.assign(element(), {
        style: {setProperty(key, value) {this[key]=value;}},
        prepend(...items) {this.children.unshift(...items);},
        append(...items) {this.children.push(...items);}
    });
    Object.defineProperties(list, {
        firstElementChild:{get:()=>list.children[0]},lastElementChild:{get:()=>list.children.at(-1)}
    });
    const instance = createStationList(scroll, {offsetHeight:30}, list, row => ({
        ...row, getAttribute(key) {return this[key];}, setAttribute(key, value) {this[key]=value;}, remove() {list.children.splice(list.children.indexOf(this),1);}
    }));
    instance.show(rows,{hz:17715000,direction:1,tuned:{hz:17715000,mode:'AM'}});
    const height = parseInt(list.style['--station-height']);
    assert.equal(scroll.scrollTop, (17715-2)*height);
    instance.show(rows,{restoreTop:455*height+7,direction:1,reset:true,hz:17715000,tuned:{hz:17715000,mode:'AM'}});
    assert.equal(scroll.scrollTop,455*height+7,'Listenposition hat beim Wiederherstellen Vorrang');
    for (const i of [17715,17742,17710,19995,0,18,53,52,10,0,17715]) {
        scroll.scrollTop = i*height;
        scroll.scroll();
        const first = parseInt(list.style.paddingTop)/height;
        assert.equal(list.children[i-first].i, i);
        assert.equal(list.children[i+4-first].i, i+4);
        assert.ok(list.children.length < 100);
        for (const child of list.children) assert.equal(child['aria-current'], String(child.i === 17715));
        assert.equal(first + list.children.length + parseInt(list.style.paddingBottom)/height, rows.length);
    }
    const center = () => parseFloat(list.style.paddingTop) +
        (list.children.findIndex(node => node['aria-current'] === 'true') + .5) * height - scroll.scrollTop;
    for (const index of [0,1,2000,19998,19999,17711]) {
        instance.show(rows,{tuned:{hz:index*1000,mode:'AM'},direction:1});
        const top = Math.max(0, Math.min(index-2, rows.length-5));
        assert.equal(scroll.scrollTop, top*height);
        assert.equal(center(), (index-top+.5)*height);
        assert.equal(parseFloat(list.style.paddingTop) + list.children.length*height +
            parseFloat(list.style.paddingBottom), rows.length*height);
        assert.equal(list.children.find(node => node['aria-current'] === 'true').i,index);
        assert.ok(list.children.length < 100);
    }
    scroll.clientHeight=304;
    resize();
    assert.equal(center(),137);
    const sorted = rows.slice().reverse();
    instance.show(sorted,{tuned:{hz:17711000,mode:'AM'},direction:-1, reset:true});
    assert.equal(center(),137);
    assert.equal(scroll.scrollTop,(sorted.indexOf(rows[17711])+.5)*height-137);
    const alphabetical = [rows[1], rows[0], rows[11], rows[34], rows[17711], rows[155], rows[1001], rows[200], rows[41]];
    instance.show(alphabetical,{tuned:{hz:17711000,mode:'AM'},direction:0,reset:true});
    assert.equal(center(),137);
    assert.equal(scroll.scrollTop,4.5*height-137);
    scroll.scrollTop=0;
    instance.show(alphabetical,{tuned:{hz:17711000,mode:'AM'},direction:0});
    assert.equal(scroll.scrollTop,0);
    instance.show(alphabetical,{tuned:{hz:17711000,mode:'AM'},direction:0,focus:true});
    assert.equal(center(),137);
});

test('Listenklick haelt die Zeile fest, Karte und externe Abstimmung zentrieren wieder', () => {
    let resize;
    const scroll = { ownerDocument:{ defaultView:{ ResizeObserver:class {constructor(cb){resize=cb;} observe(){}} } },
        addEventListener(){}, clientHeight:190, scrollTop:0 };
    const list = Object.assign(element(), { style:{setProperty(){}} });
    const ui = createStationList(scroll, {offsetHeight:0}, list, row => ({
        ...element(),row,getAttribute(key){return this[key];}
    }));
    const rows = Array.from({length:24},(_,i)=>({khz:6100+i*10,station:'Radio '+i}));
    ui.show(rows,{tuned:{hz:6100000,mode:'AM'}});
    const top = 7*38+5;
    scroll.scrollTop = top;
    for (const i of [11,8,8,11]) {
        const row = rows[i], hz = row.khz*1000;
        const tuned = {hz,mode:'AM',station:row,pick:{row,fromList:true}};
        ui.show(rows,{hz,direction:1,tuned});
        assert.equal(scroll.scrollTop,top);
        assert.equal(list.children[i]['aria-current'],'true');
        ui.show(rows,{tuned:{...tuned,live:'RDS'}});
        assert.equal(scroll.scrollTop,top);
    }
    const row = rows[11], pick = {row,fromList:true};
    ui.show(rows,{reset:true,tuned:{hz:6210000,mode:'USB',pick}});
    const filtered = rows.slice(3).map(item=>({...item}));
    ui.show(filtered,{reset:true,tuned:{hz:6210000,mode:'USB',station:row,pick}});
    assert.equal(scroll.scrollTop,top-3*38);
    scroll.clientHeight += 38;
    resize();
    assert.equal(scroll.scrollTop,top-3*38);
    ui.show(rows,{direction:1,tuned:{hz:6250000,mode:'AM'}});
    assert.equal(scroll.scrollTop,(15-2.5)*38);
    const other = {...row,station:'Gleichwellensender'};
    const sorted = [other,...rows];
    ui.show(sorted,{tuned:{hz:6210000,station:row,pick:{row,fromList:false}}});
    assert.equal(scroll.scrollTop,(12-2.5)*38);
    assert.equal(list.children[0]['aria-current'],'true');
    assert.equal(list.children[12]['aria-current'],'true');
});

test('Die Mitte aller markierten Zeilen folgt der Abstimmung, kurze Listen bleiben oben', () => {
    let resize;
    const scroll = { ownerDocument:{ defaultView:{ ResizeObserver:class {constructor(cb){resize=cb;} observe(){}} } },
        addEventListener(){}, clientHeight:220, scrollTop:0 };
    const list = Object.assign(element(), { style:{setProperty(){}} });
    const instance = createStationList(scroll, {offsetHeight:30}, list, row => ({
        ...element(), row, getAttribute(key) { return this[key]; }
    }));
    const rows = Array.from({length:16}, (_,i) => ({station:'Radio '+i, khz:6000+Math.floor(i/4)}));
    for (const direction of [1,-1,0]) {
        const input = direction === 1 ? rows : direction === -1 ? rows.slice().reverse() : [...rows.slice(5), ...rows.slice(0,5)];
        for (const hz of [6000000,6001000,6003000]) {
            instance.show(input,{direction,reset:true,tuned:{hz,mode:'AM'}});
            const marked = list.children.flatMap((item,i) => item['aria-current']==='true' ? [i] : []);
            assert.equal(marked.length,4);
            const center = (marked[0]+marked.at(-1)+1)*19;
            assert.equal(scroll.scrollTop, Math.max(0,Math.min(center-95,16*38-190)));
            assert.equal(list.style.paddingTop,'0px');
            assert.equal(list.style.paddingBottom,'0px');
        }
    }
    const short = rows.slice(0,4);
    instance.show(short,{direction:1,tuned:{hz:6000000,mode:'AM',station:short[3]}});
    assert.equal(scroll.scrollTop,0);
    assert.equal(list.style.paddingBottom,'0px');
    scroll.clientHeight=106;
    resize();
    assert.equal(scroll.scrollTop,38);
    scroll.clientHeight=250;
    resize();
    assert.equal(scroll.scrollTop,0);
    assert.equal(list.style.paddingTop,'0px');
    assert.equal(list.style.paddingBottom,'0px');
});

test('40 m markiert ganze Bandabschnitte unabhaengig vom Modus und beachtet FT8 und beide Grenzen', () => {
    const rows = localStationRows({ region:'1', country:'DE' })
        .filter(row => row.intervals && row.khz >= 7000 && row.khz < 7200);
    // Der Sender bleibt neben dem Bandabschnitt ueber seine volle Breite markiert.
    rows.push({ station:'Einzelstation', local:true, width:9000, mode:'USB', khz:7090 });
    const scroll = { ownerDocument:{ defaultView:{ ResizeObserver:class {observe(){}} } },
        addEventListener(){}, clientHeight:114, scrollTop:0 };
    const list = Object.assign(element(), { style:{setProperty(){}} });
    const ui = createStationList(scroll, {offsetHeight:0}, list, row => ({
        ...element(), row, getAttribute(key) { return this[key]; }
    }));
    for (const direction of [1,-1,0]) {
        const input = direction ? rows.slice().sort((a,b) => direction * (a.khz-b.khz)) : rows;
        for (const [hz,name] of [[7039999,'CW'],[7040000,'Digital'],[7059999,'Digital'],[7060000,'SSB'],
            [7073999,'SSB'],[7074000,'FT8'],[7076999,'FT8'],[7077000,'SSB'],[7085499,'SSB'],[7094500,'SSB'],
            [7199999,'SSB'],[7200000,null]]) {
            ui.show(input,{hz,direction,tuned:{hz,mode:'USB'}});
            const marked = list.children.filter(child => child['aria-current'] === 'true');
            assert.deepEqual(marked.map(child => child.row.station), name ? [name] : [], String(hz));
            if (!name) continue;
            const y = parseFloat(list.style.paddingTop) + (list.children.indexOf(marked[0]) + .5) * 38;
            assert.equal(scroll.scrollTop,Math.max(0,Math.min(y-57,rows.length*38-114)));
        }
        for (const hz of [7085500,7090000,7090001,7094499]) {
            ui.show(input,{hz,direction,tuned:{hz,mode:'LSB'}});
            const marked = list.children.filter(child => child['aria-current'] === 'true');
            assert.deepEqual(marked.map(child => child.row.station).sort(), ['Einzelstation','SSB']);
            const station = list.children.findIndex(child => child.row.station === 'Einzelstation');
            assert.equal(scroll.scrollTop,Math.max(0,Math.min(station*38-38,rows.length*38-114)));
        }
    }
    const sorted = rows.slice().sort((a,b) => a.khz-b.khz);
    for (const [min, max, names] of [[7074100,7076900,['FT8']], [7077000,7078000,['SSB']],
        [7073900,7077100,['SSB','FT8']], [7059900,7060000,['Digital','SSB']]]) {
        const bounds = { min, max };
        assert.deepEqual(stationWindow(sorted,bounds).map(row => row.station), names);
        assert.deepEqual(matchingStations(sorted,{bounds}).map(row => row.station), names);
    }
    assert.equal(modeAtFrequency(7077500,sorted,dialPlan('1','DE')),'LSB');
});

test('Zeitplanwechsel behaelt die betrachtete Zeile bei, kurze Listen und letzte Seiten haben keine Leerzeilen', () => {
    let bottom = 200, resize;
    const header = { offsetHeight:30, getBoundingClientRect:()=>({bottom}) };
    const scroll = { ownerDocument:{ defaultView:{ ResizeObserver:class {constructor(cb){resize=cb;} observe(){}} } },
        addEventListener(){}, clientHeight:220, scrollTop:0 };
    const list = Object.assign(element(), { style:{setProperty(){}} });
    const ui = createStationList(scroll,header,list,row=>({
        ...element(),row,getAttribute(key){return this[key];}
    }));
    const rows = Array.from({length:24},(_,i)=>({khz:6100+i*10,station:'Radio '+i, country:'DE'}));
    const at = (index, input, saved) => ui.show(input,{saved, reset:true, direction:1, tuned:{hz:rows[index].khz*1000,mode:'AM'}});
    const y = row => bottom + list.children.findIndex(el=>el.row === row)*38 - scroll.scrollTop;
    at(18,rows);
    scroll.scrollTop=6*38;
    const watched = rows[8], screen = y(watched);
    const saved = ui.anchor();
    assert.equal(saved.row,watched);
    bottom+=38; scroll.clientHeight-=38;
    const filtered = rows.filter((_,i)=>i%2===0);
    at(18,filtered,saved);
    resize();
    assert.equal(y(watched),screen);
    const again = ui.anchor();
    bottom-=38; scroll.clientHeight+=38;
    at(18,rows,again);
    assert.equal(y(watched),screen);
    at(18,rows.slice(17,21),ui.anchor());
    assert.equal(scroll.scrollTop,0);
    assert.equal(list.style.paddingTop,'0px');
    assert.equal(list.style.paddingBottom,'0px');
    assert.equal(y(rows[17]),bottom);
    at(23,rows);
    assert.equal(y(rows[23])+38,bottom+190);
    at(23,rows.slice(-10),ui.anchor());
    assert.equal(y(rows[23])+38,bottom+190);
    assert.equal(list.style.paddingBottom,'0px');
});

test('Senderrahmen gelten von der Untergrenze bis unmittelbar vor die Obergrenze', () => {
    const scroll = { ownerDocument:{ defaultView:{ ResizeObserver:class {observe(){}} } },
        addEventListener(){}, clientHeight:190,scrollTop:0 };
    const list = Object.assign(element(),{style:{setProperty(){}}});
    const ui = createStationList(scroll,{offsetHeight:0},list,row=>({
        ...element(),row,getAttribute(key){return this[key];}
    }));
    const am = parseEibi('header\n6150;0000-2400;;D;Beispiel;E;Eu;;1;;')[0];
    const cw = parseEibi('header\n7039.1;0000-2400;;D;Channel Marker A;-CW;Eu;;1;;')[0];
    const cb = localStationRows({region:'1',country:'DE'}).find(row=>row.alias === 'CB 1');
    const fm = parseFm('header\nFreiburg,98.5,0.2,FM,Radio,,,1,,')[0];
    for (const [row,half] of [[am,4500],[cw,25],[cb,5000],[fm,75000]]) {
        const rows = [row];
        for (const [delta,on] of [[-half-1,false],[-half,true],[-1,true],[0,true],[half-1,true],[half,false]]) {
            ui.show(rows,{tuned:{hz:Math.round(row.khz*1000)+delta,mode:'USB'},direction:1});
            assert.equal(list.children[0]['aria-current'],String(on),row.station+' '+delta);
        }
    }
    const a = {...am, station:'A'}, b = {...am, station:'B'};
    const rows = [a,b,{...am,station:'C',khz:6155}];
    const active = (hz,station) => {
        ui.show(rows,{direction:1,tuned:{hz,station,mode:'AM'}});
        return list.children.filter(row=>row['aria-current']==='true').map(item=>item.row.station);
    };
    assert.deepEqual(active(6153000),['A','B','C']);
    assert.deepEqual(active(6153000,b),['A','B']);
    assert.deepEqual(active(6153000,{dialName:'B',khz:6150,width:9000}),active(6153000));
    assert.deepEqual(active(6154500),['C']);
    const ais = localStationRows({region:'1',country:'DE'}).filter(row=>row.mode==='AIS');
    ui.show([...ais,{station:'K28',khz:162000,mode:'NBFM',local:true}],{direction:1,tuned:{hz:162e6,station:ais[0],mode:'AIS'}});
    assert.deepEqual(list.children.filter(item=>item['aria-current']==='true').map(item=>item.row.station).sort(),['AIS 1','AIS 2']);
    for (const [khz, extra] of [[98500,{fm:true}], [220352,{dab:true}], [570000,{dvb:true}],
        [438700,{mode:'NBFM',width:12500}]]) {
        const channels = ['A','B'].map(station => ({station,khz,...extra}));
        for (const delta of [0,5000]) {
            ui.show(channels,{direction:1,tuned:{hz:khz*1000+delta,mode:'USB',live:'A'}});
            assert.deepEqual(list.children.map(el=>el['aria-current']),['true','true']);
        }
    }
});

test('Alle Sender gleicher Frequenz bleiben nach Listenklick, Filterung und Neuaufbau markiert', () => {
    const scroll = { ownerDocument:{ defaultView:{ ResizeObserver:class {observe(){}} } },
        addEventListener(){}, clientHeight:114, scrollTop:0 };
    const list = Object.assign(element(), { style:{setProperty(){}} });
    const instance = createStationList(scroll, {offsetHeight:0}, list, () => ({
        ...element(), getAttribute(key) { return this[key]; }
    }));
    const rows = ['A','B','C'].map(station => ({station, khz:6150, country:'DE'}));
    const show = (station, hz = 6150000, mode = 'AM', next = rows) => {
        instance.show(next, {tuned:{hz,mode,station},direction:1});
        return list.children.map(el => el['aria-current'] === 'true');
    };
    assert.deepEqual(show(rows[0]), [true,true,true]);
    assert.equal(instance.rowFor(list.children[1]),rows[1]);
    assert.equal(instance.rowFor(element()),undefined);
    assert.equal(list.style.paddingTop,'0px');
    assert.equal(scroll.scrollTop,0);
    assert.deepEqual(show(rows[1]), [true,true,true]);
    assert.equal(list.style.paddingTop,'0px');
    assert.deepEqual(show({dialName:'C',khz:6150}), [true,true,true]);
    assert.equal(scroll.scrollTop,0);
    assert.equal(list.style.paddingBottom,'0px');
    assert.deepEqual(show(rows[1],6150000,'AM',rows.map(r=>({...r}))), [true,true,true]);
    assert.deepEqual(show(rows[1],6150000,'AM',[rows[1],rows[2],{...rows[0],khz:6150.001,width:9000}]),[true,true,false]);
    assert.deepEqual(show(undefined,6150001), [false,false,false]);
    assert.deepEqual(show(undefined,6150000,'USB'), [true,true,true]);
    const otherSlot = {...rows[0], start:300};
    show(otherSlot,6150000,'AM',[rows[0],rows[1],otherSlot]);
    assert.equal(scroll.scrollTop,0);
    const empty = [];
    list.ownerDocument = {createElement:element};
    list.append = item => list.children.push(item);
    show(undefined,6150000,'AM',empty);
    show(undefined,6200000,'AM',empty);
    assert.equal(list.children[0].className,'empty-stations');
    assert.equal(list.style.paddingBottom,'0px');
});

test('Reine Frequenzeingabe unterscheidet Einheiten und Text und behaelt einzelne Hz', () => {
    for (const [text, hz] of [
        ['7,039101',7039101], ['7039.101',7039101], ['7039101 Hz',7039101], [' 7.039101 mhz ',7039101],
        ['648 kHz',648000], ['99,5',99500000], ['1000',1000000], ['1296MHz',1296000000], ['0,1 MHz',100000]
    ]) assert.equal(searchFrequency(text).hz, hz, text);
    const markers = [7039, 7039.1, 7039.2].map(khz => ({khz, local:true}));
    for (const query of ['7,0391','7039.1 kHz','7039100 Hz']) {
        assert.deepEqual(matchingStations(markers,{ query }), [markers[1]]);
    }
    for (const text of ['BBC 6150 kHz','5C','CB 19','7,','7.0.4','-1','1e7','']) assert.equal(searchFrequency(text),null);
});

test('Automatische Betriebsart folgt dem aktiven Sender und den Abschnitten des regionalen Bandplans', () => {
    const plan = dialPlan('1','DE');
    const station = parseEibi('header\n7100;0000-1200;;D;Test;-CW;Eu;;1;;\n7100;1200-2400;;D;Test;-USB;Eu;;1;;');
    assert.equal(modeAtFrequency(7100000, station, plan, new Date('2026-12-19T11:59:00Z')), 'CW');
    assert.equal(modeAtFrequency(7100000, station, plan, new Date('2026-12-19T12:00:00Z')), 'USB');
    assert.equal(modeAtFrequency(7100001, station, plan), 'LSB');
    for (const [hz, mode] of [[7039999,'CW'],[7040000,'USB'],[7060000,'LSB'],[7075999,'FT8'],[7077000,'LSB'],
        [14200000,'USB'],[29600000,'NBFM'],[99000000,'WBFM'],[144300000,'USB'],[145500000,'NBFM'],
        [223936000,'DAB'],[570000000,'DVB'],[6999123,null]]) assert.equal(modeAtFrequency(hz, [], plan),mode,String(hz));
    const broadcasts = parseEibi('header\n7250;0000-2400;;CHN;China Radio Int.;E;SAs;;1;;');
    assert.equal(modeAtFrequency(7250000, broadcasts, plan),'AM');
    assert.equal(modeAtFrequency(7250000, broadcasts, dialPlan('2','US')),'LSB');
});

test('Suche findet entfernte Relais und behaelt beide Filter beim Speichern und Loeschen', () => {
    const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    const section = (start, end) => main.slice(main.indexOf(start), main.indexOf(end, main.indexOf(start)));
    const fields = {}, $ = id => fields[id] ??= { value:'', checked:false };
    const stationRange = locatorRange('JN37TV', 30);
    const plan = dialPlan('1','DE'), state = { hz:438700000, stations:[], repeaters:[
        [438700000,'DB0FRG','DE','Schauinsland',47.95039,7.87548,'FM'],
        [438700000,'DB0TEST','DE','Fern',52,8,'FM']
    ] };
    const api = runInNewContext(
        section('function radioData()', 'function stationDirectory()') +
        section('let stationPlan,', 'function updateStationBands()') +
        section('function restoreSearchFilters()', 'function chooseStationBand(') +
        section('function updateStationSchedule()', 'async function tuneStationSearch(') +
        section('function currentReceiverControls()', '    controls.zoom = rfZoom.spectrum.getZoom()') +
        'return controls; } ({ radioData, searchStations, currentPreferences })', {
            isCatalog, $, state, regionalStations, stationRange, dabChannels:[], radioDial:{refresh(){}},
            dialCountries:()=>['DE'], bandRegion:()=>'1', bandCountry:()=>'DE',
            renderStations(){}, setStationBands(){}, rememberStationView(){}, controlDefaults:{'station-radius':true,'station-spectrum':false}
        });
    const radius = $('station-radius'), spectrum = $('station-spectrum'), search = $('station-search');
    const find = value => { search.value = value; api.searchStations(); };
    for (const previousRadius of [true,false]) for (const previousSpectrum of [true,false]) {
        radius.checked = previousRadius;
        spectrum.checked = previousSpectrum;
        assert.equal(api.radioData().stations.length, previousRadius ? 1 : 2);
        find('DB0');
        find('DB0TEST');
        assert.equal(radius.checked,false);
        assert.equal(spectrum.checked,false);
        const { stations, range } = api.radioData();
        assert.equal(range,null);
        const query = search.value;
        assert.equal(matchingStations(stations,{query})[0].station,query);
        const dial = dialEntries({min:state.hz,max:state.hz,country:'DE',plan,index:stations,query});
        assert.equal(dial[0].name,query);
        const saved = api.currentPreferences();
        assert.equal(saved['station-radius'],previousRadius);
        assert.equal(saved['station-spectrum'],previousSpectrum);
        find('  ');
        assert.equal(radius.checked,previousRadius);
        assert.equal(spectrum.checked,previousSpectrum);
        assert.equal(api.radioData().stations.length, previousRadius ? 1 : 2);
    }
});

test('Alle, Spektrum und regionale Einzelbaender mit den lokalen Senderdaten und UTC-Schalter', async () => {
    const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    const data = JSON.parse(read('public/radio-dial-de.json'));
    const local = localStationRows({ country:'DE', region:'1', data });
    const sources = [...pirateObservations(), ...withLongwave(parseEibi(read('public/eibi.csv'))), ...parseFm(read('public/fm-de.csv'))];
    const directory = mergeStations(sources, local).sort((a,b) => a.khz - b.khz);
    const fields = {}, $ = id => fields[id] ??= Object.assign(element(), {value:'',checked:false});
    const area = $('station-area'), selector = $('station-band');
    selector.parentElement = element();
    Object.assign(area, {options:[{value:'all'}],value:'all',add(item) {this.options.push(item);}});
    Object.assign(selector, {options:[{value:'all'}],value:'all',add(item) {this.options.push(item);}});
    let country = 'DE', view = {min:97000000, max:97100000}, result, options;
    const main = read('src/main.js');
    const code = main.slice(main.indexOf('const stationBands ='), main.indexOf('async function loadStations(')) +
        main.slice(main.indexOf('function wireStationBands('), main.indexOf('async function tuneStationBand('));
    const state = {hz:97000000, mode:'WBFM'};
    let refreshed = 0, mapped;
    const app = runInNewContext(code + 'bandMuf = map; ({ wireStationBands, updateStationBands, setStationBands, renderStations, updateStationSchedule, searchStations, tuneStationSearch, selectStationBand, followStationBand, stationBands, displayStationBand })', {
        map:{ setBand(){}, updateStations(rows){ mapped=rows; }, wantsStations:()=>true },
        MIN_HZ, wireBandPicker:()=>()=>{}, radioDial:{refresh(){refreshed++;}}, searchFrequency, dialPlan, modeAtFrequency,
        tune:async (hz, {mode,station}) => {
            if (hz < MIN_HZ || hz > MAX_HZ) return;
            state.hz = hz;
            state.tunedStation = station;
            if (mode) state.mode = mode;
        },
        $, state, t, catalogBands, isCatalog, bandGroups, stationBandName, stationBandHelp, bandForStation, persistPreferences() {}, stationCount, stationWindow, sortStations, matchingStations, digitalSources,
        bandRegion:()=>'1', bandCountry:()=>country, favoriteBandPlan:()=>matchingBands('all','','1',country),
        Option:class {constructor(text,value) {Object.assign(this,{text,value});}},
        stanagRows, stationDirectory:()=>directory, plotBounds:()=>view, selectedDate:()=>new Date('2026-12-19T13:00:00Z'),
        createStationList:()=>({show(rows,settings) {
            assert.equal(mapped,rows,'Weltkarte und Senderliste verwenden dieselben gefilterten Zeilen');
            result=rows;options=settings;
        }})
    });
    app.updateStationBands();
    let areaChanged;
    area.addEventListener = (name,listener) => { if (name==='change') areaChanged=listener; };
    app.wireStationBands();
    const resetArea = () => { area.value='all'; areaChanged(); };
    const choose = (group, id) => app.setStationBands(group, id);
    assert.deepEqual(area.options.map(o=>o.value), ['all','sw','frequency','ham','dx','sat','air','fax','drm','bos','personal','broadcast','marine','utility','pirate']);
    assert.equal(selector.value,'all');
    app.renderStations();
    const total = result.length;
    assert.ok(total > 10000 && total < directory.length);
    // Ein Quellenwechsel kann automatisch eine andere Frequenz und Betriebsart erfordern.
    state.stations = directory;
    $('station-scroll').scrollTop = 341;
    Object.assign(state,{switchingUsb:true,mode:'AM',hz:7100000});
    app.renderStations();
    assert.equal(options.restoreTop,341);
    Object.assign(state,{switchingUsb:false,mode:'WBFM',hz:97000000});
    app.renderStations({keepPosition:true});
    assert.equal(options.restoreTop,341);
    app.renderStations();
    assert.equal(options.restoreTop,undefined);
    choose('frequency','vlf');
    app.renderStations();
    assert.ok(result.some(row=>row.station==='SAQ Grimeton'));
    assert.ok(result.every(row=>row.khz>=3 && row.khz<=30));
    const vlfCount = result.length;
    choose('frequency','lf');
    app.renderStations();
    assert.ok(result.some(row=>row.mode==='DCF77'));
    assert.ok(result.some(row=>row.station==='ALS162 Allouis'));
    assert.ok(result.every(row=>row.khz>30 && row.khz<=300));
    const lfCount = result.length;
    assert.ok(vlfCount && lfCount);
    for (const [id,low,high] of [['mf',300,3000],['vhf',30000,300000],['uhf',300000,3000000]]) {
        choose('frequency',id);
        app.renderStations();
        assert.ok(result.length && result.every(row=>row.khz>=low && row.khz<=high),id);
        const found = matchingStations(directory,{query:id,currentOnly:false});
        assert.equal(result.length,found.length,id);
        assert.deepEqual([...result].map(row=>row.station),found.map(row=>row.station),id);
    }
    choose('broadcast','lw');
    app.renderStations();
    assert.ok(result.some(row=>row.station.includes('Jedynka')));
    assert.ok(!result.some(row=>row.lfUtility));
    resetArea();
    assert.equal(result.length,total,'Bereich Alle hebt das Langwellenband sofort auf');
    assert.equal(selector.value,'all');
    assert.equal(selector.parentElement.dataset.help,'');
    assert.equal(options.hz,state.hz);
    assert.equal(result[nearestStation(result,options.hz,options.direction)].khz,97000);
    state.hz = 6150000;
    const previous = result;
    app.renderStations();
    assert.equal(options.hz,state.hz);
    assert.equal(result,previous);
    $('station-spectrum').checked=true;
    app.renderStations();
    assert.ok(result.length > 0 && result.every(r=>r.khz>=97000 && r.khz<=97100));
    assert.match($('station-count').textContent,/· 97,000 MHz - 97,100 MHz/);
    view = {min:6150000,max:6150000};
    app.renderStations();
    assert.ok(result.length && result.every(r=>r.khz===6150));
    choose('ham');
    app.renderStations();
    assert.equal(result.length,0);
    view = { min:3500000, max:3570000 };
    app.renderStations();
    assert.ok(result.some(r=>r.khz===3570 && r.station==='Digital'));
    assert.ok(result.every(r=>r.khz>=3500 && r.khz<=3570));
    $('station-spectrum').checked=false;
    assert.ok(app.stationBands.has('ham-80'));
    choose('ham','ham-80');
    app.renderStations();
    assert.ok(result.length && result.every(r=>r.khz>=3500 && r.khz<=3800));
    assert.match($('station-count').textContent,/Einträge · 3,500 MHz - 3,800 MHz · 80 m Amateurfunk/);
    const previousHam = result;
    area.value = 'sw';
    app.displayStationBand();
    assert.equal(selector.textContent, 'Band wählen …');
    // Auch nach einer Aktualisierung bleibt der bisherige Filter aktiv.
    app.renderStations();
    assert.equal(result,previousHam);
    assert.match($('station-count').textContent,/80 m Amateurfunk/);
    area.value = 'ham';
    app.displayStationBand();
    assert.equal(selector.value,'ham-80');
    choose('sw');
    assert.equal(selector.value,'all');
    assert.ok(app.stationBands.has('sw-120'));
    app.renderStations();
    assert.ok(result.length && result.every(r=>r.khz>=2300 && r.khz<=26100));
    assert.ok(!result.some(r=>r.khz===3500));
    choose('utility','utility-stanag');
    app.renderStations();
    assert.equal(result.length,stanagRows.length);
    assert.ok(result.every(row=>row.mode==='STANAG'));
    choose('marine');
    app.renderStations();
    assert.equal(new Set(result).size,result.length);
    assert.equal(result.filter(row=>row.station==='AIS 1').length,1);
    choose('air','adsb');
    app.renderStations();
    assert.equal(selector.textContent,'ADS-B');
    assert.deepEqual([...result].map(r=>[r.khz,r.emission]),[[978000,'CPFSK'],[1090000,'PPM']]);
    choose('personal','cb');
    app.renderStations();
    assert.ok(result.some(r=>r.khz===26565));
    area.value='marine';
    country='FR';
    app.updateStationBands();
    assert.equal(area.value,'marine');
    assert.equal(selector.value,'');
    app.renderStations();
    assert.ok(result.every(r=>r.khz>=26965));
    choose('all');
    $('station-now').checked=true;
    app.updateStationSchedule();
    app.renderStations();
    assert.equal($('station-utc').hidden,false);
    assert.ok(result.length<total);
    $('station-now').checked=false;
    app.updateStationSchedule();
    app.renderStations();
    assert.equal($('station-utc').hidden,true);
    assert.equal(result.length,total);
    choose('ham','ham-40');
    app.renderStations();
    assert.equal(result.filter(row=>row.band==='beacons').length,4);
    state.dxSpots=[{band:'dx',khz:7120,station:'DX1ABC',local:true},{band:'dx',khz:14250,station:'DX2ABC',local:true}];
    choose('dx','dx-20');
    app.renderStations();
    assert.deepEqual(result.map(r=>r.station),['DX2ABC']);
    assert.doesNotMatch(read('src/index.html').match(/<div class="station-summary">.*?<\/div>/)[0],/SpottedHam|dx-credit/);
    assert.equal($('station-country-heading').textContent,'UTC');
    resetArea();
    assert.equal(result.length,total);
    assert.equal($('station-country-heading').textContent,'Land');
    choose('dx');
    app.renderStations();
    assert.equal(result.length,2);
    const radius = $('station-radius');
    choose('ham','ham-80');
    $('station-spectrum').checked = true;
    $('station-search').value=' sStV ';
    app.searchStations();
    const matches=result.map(r=>r.khz);
    assert.ok(matches.includes(3730) && matches.includes(14230));
    for (const hz of [14230000,3730000,144500000,144500125]) {
        state.hz=hz;
        app.followStationBand(null,{ keepSearch:hz!==144500125, fromList:hz!==144500125 });
        app.renderStations();
        assert.equal($('station-spectrum').checked,false);
        assert.ok(!$('station-spectrum').disabled);
        assert.deepEqual([area.value,selector.value],['all','all']);
        assert.deepEqual(result.map(r=>r.khz),matches);
    }
    $('station-search').value='';
    app.searchStations();
    assert.equal($('station-spectrum').checked,true);
    assert.ok(!$('station-spectrum').disabled);
    assert.deepEqual([area.value,selector.value],['ham','ham-2'],'Feinabstimmung folgt dem letzten Suchtreffer');
    state.hz=97000000;
    refreshed=0;
    radius.checked = $('station-now').checked = $('station-spectrum').checked = true;
    choose('ham','ham-80');
    $('station-search').value = 'BBC English';
    app.searchStations();
    assert.equal($('station-now').checked, false);
    assert.equal($('station-spectrum').checked, false);
    assert.equal($('station-utc').hidden,true);
    assert.equal(radius.checked,false);
    assert.equal(refreshed,1);
    assert.equal(area.value,'all');
    assert.equal(selector.value,'all');
    assert.ok(result.length && result.every(r=>r.station.includes('BBC') && r.language.includes('Englisch')));
    const english = result;
    area.value='ham';
    app.displayStationBand();
    app.renderStations();
    assert.equal($('station-search').value, 'BBC English');
    assert.equal(result,english);
    $('station-search').value = '  ENGLISCH   bbc  ';
    app.searchStations();
    assert.deepEqual(result, english);
    $('station-search').value = '';
    app.searchStations();
    assert.equal(area.value, 'ham');
    assert.equal(selector.value, 'ham-80');
    assert.equal(radius.checked,true);
    assert.equal($('station-spectrum').checked,true);
    $('station-search').value = 'BBC English';
    app.searchStations();
    assert.equal($('station-spectrum').checked,false);
    app.followStationBand(null,{ keepSearch:true, scanning:true });
    assert.equal(radius.checked,false);
    assert.equal($('station-spectrum').checked,false,'Suchlauf ist keine manuelle Auswahl');
    // Echte Klick- und Abstimmwege mit demselben Suchfeld und Bandplan pruefen.
    const section = (start, end) => main.slice(main.indexOf(start), main.indexOf(end, main.indexOf(start)));
    const noop = () => {};
    Object.assign($('bandwidth'),{id:'bandwidth', ownerDocument:{createElement:element}});
    const actions = runInNewContext(section('function limitKiwiFrequency(', 'function changeMode(') +
        section('async function tunePreset(', 'const favoriteBandPlan =') +
        section('function selectedDigitalService(', '// Skala und Senderliste') +
        '({stationElement, digitalStationElement, selectMapStation, tune, tunePreset})', {
        MIN_HZ, activeMaxHz:()=>MAX_HZ, frequencyWarning, isFtMode, $, state, stationMode, stationWidth, stationCovers,
        defaultFilterWidth, filterWidth, selectBandwidth, applyBandwidth:noop, stationTime:new Date(), stationFocusHz:null,
        document:{createElement:()=>({...element(),addEventListener(key,fn){this[key]=fn;}})},
        window:{scrollTo:noop}, stationCells:button=>button, locatorCenter:noop,
        sstvScheme, sstv:{sync:noop}, rtty:{sync:noop}, isKiwi:()=>false, showMessage:noop, t, receiverSource:()=>'demo', changeMode:(mode,width,hz,selection,preferred)=>{state.mode=mode; selectBandwidth($('bandwidth'),mode,hz,width,false,Infinity,preferred);},
        cancelDabSearch:noop, followStationBand:app.followStationBand, updateReceiverControls:noop,
        renderPresets:{refreshActive:noop}, dabView:null, dvb:{setFrequency:noop,station:noop,select:noop},
        dabScanner:{active:false}, selectDabService:noop, layout:{showPanel:noop},
        formatMHz:String, renderDigits:noop, setAxes:app.renderStations, renderStations:app.renderStations,
        persistPreferences:noop, dab:{reset:noop}, shiftHistory:noop, audioPlayer:{reset:noop},
        rds:{reset:noop}, clearRds:noop, tuner:{set:noop}
    });
    const first = result.find(r=>r.khz===7285), second = result.find(r=>r.khz===9410);
    view = { min:first.khz*1000, max:first.khz*1000 };
    await actions.stationElement(first).click();
    assert.deepEqual([area.value,selector.value],['all','all']);
    assert.equal(radius.checked,false);
    assert.equal($('station-spectrum').checked,false);
    assert.deepEqual(result,english);
    assert.equal($('station-search').value,'BBC English');
    for (const row of [second,second]) {
        assert.equal(radius.checked,false);
        await actions.stationElement(row).click();
        assert.equal($('station-spectrum').checked,false);
        assert.equal(state.hz,Math.round(row.khz*1000));
        assert.equal(options.tuned.station,row);
        assert.equal(options.tuned.pick.fromList,true);
        assert.equal($('station-search').value,'BBC English');
        assert.deepEqual([area.value,selector.value],['all','all'],'Auch weitere Treffer lassen beide Filter auf Alle');
        assert.deepEqual(result,english);
    }
    assert.equal(radius.checked,false);
    for (const dvb of [false,true]) {
        app.searchStations();
        assert.equal($('station-spectrum').checked,false);
        assert.equal(radius.checked,false);
        actions.digitalStationElement({dvb, service:1}).click();
        assert.equal(state.stationPick.fromList,true);
        assert.equal(radius.checked,false);
        assert.equal($('station-spectrum').checked,false);
        assert.deepEqual([area.value,selector.value],['all','all']);
        assert.deepEqual(result,english);
    }
    await actions.tune(state.hz);
    assert.equal($('station-search').value,'BBC English');
    // Abstimmen ausserhalb der HF-Diagramme erhaelt die normale Suche.
    await actions.tune(state.hz+1);
    assert.equal(options.tuned.pick,null);
    assert.equal($('station-search').value,'BBC English');
    await actions.tunePreset({hz:6050000,mode:'AM',dialName:'BBC'});
    assert.equal($('station-search').value,'BBC English');
    assert.equal($('station-spectrum').checked,false);
    assert.deepEqual([area.value,selector.value],['all','all']);
    $('station-search').value='';
    app.searchStations();
    assert.equal(radius.checked,true);
    assert.equal($('station-spectrum').checked,true);
    assert.deepEqual([area.value,selector.value],['sw','sw-49'],'Nach dem Listenklick gilt die zuletzt eingestellte Frequenz');
    assert.ok(!area.disabled && !selector.disabled && !$('station-spectrum').disabled);
    $('station-spectrum').checked = false;
    $('station-search').value = 'Fessenheim';
    app.searchStations();
    assert.deepEqual([area.value,selector.value],['all','all']);
    const locks = result;
    assert.deepEqual(Array.from(locks,r=>r.khz),[157000,161600]);
    for (const row of locks) {
        await actions.stationElement(row).click();
        assert.equal(state.hz,row.khz*1000);
        assert.equal(state.mode,'NBFM');
        assert.equal($('station-search').value,'Fessenheim');
        assert.deepEqual([area.value,selector.value],['all','all']);
        assert.equal(selector.textContent,'Alle');
        assert.equal(radius.checked,false);
        assert.deepEqual(result,locks);
    }
    assert.equal(actions.selectMapStation({...locks[0],khz:2000001}),false);
    assert.equal(actions.selectMapStation({...locks[0],dvb:true,locked:true}),false);
    assert.equal(actions.selectMapStation(locks[0]),true);
    assert.equal(state.hz,locks[0].khz*1000);
    assert.equal(state.mode,'NBFM');
    assert.equal(options.tuned.pick.fromList,false);
    assert.equal(options.tuned.station,locks[0]);
    assert.equal($('station-search').value,'Fessenheim');
    $('station-search').value = '';
    app.searchStations();
    assert.deepEqual([area.value,selector.value],['marine','marine-vhf']);
    assert.equal($('station-spectrum').checked,false);
    app.selectStationBand(157000000,'NBFM');
    assert.deepEqual([area.value,selector.value],['marine','marine-vhf']);
    assert.ok(result.length>locks.length && result.every(r=>r.khz>=156000 && r.khz<=162050));
    app.selectStationBand(4996000, 'CW', 'time');
    assert.equal(selector.value, 'sw-60');
    assert.equal(selector.textContent, '60 m Tropenband');
    assert.deepEqual(Array.from(result.filter(r=>r.khz>4995 && r.khz<5005), r=>r.station),
        ['RWM Taldom','BPM Pucheng','WWVH Hawaii','HLA Daejeon','WWV Colorado']);
    assert.ok(result.some(r=>r.khz<4995) && result.some(r=>r.khz>5005));
    app.selectStationBand(7038500, 'CW');
    assert.equal(selector.value, 'ham-40');
    assert.equal(area.value, 'ham');
    app.selectStationBand(123000000, 'AM');
    assert.equal(area.value, 'air');
    assert.equal(selector.value, 'air-vhf');
    app.selectStationBand(6905000, 'AM', 'pirate');
    assert.equal(area.value, 'pirate');
    assert.equal(selector.value, 'pirate-43');
    assert.equal(selector.parentElement.dataset.help, stationBandHelp(app.stationBands.get('pirate-43')));
    assert.ok(result.some(r => r.khz === 6935 && r.country === 'ARG'));
    assert.ok(result.every(r => r.band === 'pirate' && r.khz >= 6850 && r.khz <= 6990));
    choose('pirate');
    app.renderStations();
    assert.ok(result.some(r => r.khz === 9025));
    assert.ok(result.every(r => r.band === 'pirate'));
    for (const id of ['pirate-46', 'pirate-mw']) {
        choose('pirate',id);
        app.renderStations();
        assert.ok(result.length && result.every(r => r.observation && r.station === 'Pirat'));
        $('station-now').checked=true;
        app.renderStations();
        assert.equal(result.length,0);
        $('station-now').checked=false;
    }
    app.selectStationBand(6290000, 'AM', 'sw');
    assert.equal(area.value, 'all');
    assert.equal(selector.value, 'all');
    $('station-spectrum').checked = true;
    $('station-search').value = 'BBC English';
    app.searchStations();
    assert.equal($('station-spectrum').checked,false);
    country = 'DE';
    app.updateStationBands();
    const enter = async (value, extra = {}) => {
        $('station-search').value = value;
        app.searchStations();
        let handled = false;
        await app.tuneStationSearch({key:'Enter', preventDefault(){handled=true;}, ...extra});
        return handled;
    };
    const beforeEnter = state.hz;
    assert.equal(await enter('BBC English'),false);
    assert.equal(await enter('6150', {isComposing:true}),false);
    assert.equal(await enter('6150', {repeat:true}),false);
    assert.equal(await enter('6150', {key:'ArrowDown'}),false);
    assert.equal(await enter('3000 MHz'),true);
    assert.equal($('station-search').value, '3000 MHz');
    assert.equal(radius.checked,false);
    assert.equal($('station-spectrum').checked,false);
    assert.equal(state.hz,beforeEnter);
    for (const [value,hz,mode,group,band] of [
        ['7,0391 MHz',7039100,'CW','ham','ham-40'],
        ['7123',7123000,'LSB','ham','ham-40'],
        ['7074',7074000,'FT8','ham','ham-40'],
        ['7.100',7100000,'LSB','ham','ham-40'],
        ['27,185',27185000,'AM','personal','cb'],
        ['26.565 MHz',26565000,'NBFM','personal','cb'],
        ['121500000 Hz',121500000,'AM','air','air-vhf'],
        ['100,7',100700000,'WBFM','broadcast','fm'],
        ['6925 kHz',6925000,'AM','pirate','pirate-43'],
        ['5000 kHz',5000000,'AM','sw','sw-60'],
        ['6150 kHz',6150000,'AM','sw','sw-49']
    ]) {
        assert.equal(await enter(value),true);
        assert.deepEqual([state.hz,state.mode,area.value,selector.value], [hz,mode,group,band],value);
        assert.equal($('station-search').value,'');
        assert.equal(options.hz,hz);
        assert.equal(radius.checked,true);
        assert.equal($('station-spectrum').checked,true);
    }
    assert.equal(await enter('1 kHz'),true);
    assert.equal(state.hz,1000);
    assert.equal($('station-search').value,'');
    assert.equal(await enter('999 Hz'),true);
    assert.equal(state.hz,1000);
    assert.equal($('station-search').value,'999 Hz');
    $('station-search').value = '';
    app.searchStations();
    $('panel-content-stations').hidden = true;
    const follow = (hz, group, id, kind) => {
        state.hz = hz;
        app.followStationBand(kind);
        assert.deepEqual([area.value,selector.value], [group,id], String(hz));
    };
    $('station-spectrum').checked=true;
    area.value='air';
    app.displayStationBand();
    follow(7040000,'ham','ham-40');
    assert.equal($('station-spectrum').checked,true);
    $('station-spectrum').checked=false;
    $('band-status').textContent = 'OK';
    follow(7060000,'ham','ham-40');
    assert.equal($('band-status').textContent, 'OK');
    follow(7200001,'sw','sw-41');
    follow(7490000,'all','all');
    follow(6200000,'pirate','pirate-46','pirate-46');
    follow(6200000,'sw','sw-49');
    follow(3570000,'ham','ham-80');
    for (const hz of [4994999,4996000,5000000,5005001]) follow(hz,'sw','sw-60');
    follow(5357000,'ham','ham-60');
    $('panel-content-stations').hidden = false;
    app.renderStations();
    assert.equal(options.hz,5357000);
    assert.ok(result.length && result.every(r=>r.khz>=5351.5 && r.khz<=5366.5));
    $('station-search').value = 'BBC';
    app.searchStations();
    follow(7090000,'all','all');
    assert.equal($('station-spectrum').checked,false);
    assert.equal($('station-search').value,'BBC');
    $('station-search').value='';
    app.searchStations();
    assert.equal(selector.value,'ham-60');
    app.selectStationBand(7090000,'LSB');
    assert.equal(selector.value,'ham-40');
    assert.equal(options.hz,7090000);
    assert.ok(result.some(r=>r.station==='SSB'));

    // Auf der gemeinsamen Bandgrenze bleibt trotz Rundfunksender 40 m aktiv.
    choose('ham','ham-40');
    app.renderStations();
    const overlapping = result.find(r=>r.khz===7200 && !r.local);
    assert.ok(overlapping);
    await actions.stationElement(overlapping).click();
    assert.equal(state.hz,7200000);
    assert.deepEqual([area.value,selector.value],['ham','ham-40']);
    await actions.tune(7201000);
    assert.deepEqual([area.value,selector.value],['sw','sw-41'],'Manuelle Abstimmung folgt weiterhin der Frequenz');

    const query = $('station-search');
    const alternatives = name => {
        query.value = name;
        app.searchStations(new CustomEvent('input',{detail:{alternatives:true}}));
    };
    const manual = text => {
        query.value = text;
        app.searchStations(new Event('input'));
    };
    state.dxSpots = [7120,14250,18126].map(khz => ({band:'dx',khz,station:'DX1ABC',local:true,mode:'USB'}));
    choose('dx');
    app.renderStations();
    await actions.stationElement(result[0]).click();
    assert.equal(selector.value,'all','Ohne Suche bleibt die Gesamtliste erhalten');
    for (const [group,band] of [['dx','dx-17'],['frequency','vhf'],['ham','ham-40']]) {
        choose(group,band);
        manual('BBC');
        assert.deepEqual([area.value,selector.value,selector.textContent],['all','all','Alle']);
        assert.ok(result.some(r=>r.station==='BBC'));
        manual('');
        assert.deepEqual([area.value,selector.value],[group,band]);
    }

    // Normale Suche erst beim Leeren auf den letzten erfolgreichen Treffer einschraenken.
    for (const [spectrum,khz,expected] of [[true,14230,'ham-20'],[false,433400,'ham-70cm']]) {
        choose('sw','sw-49');
        $('station-spectrum').checked = spectrum;
        manual('SSTV');
        for (const freq of [3730,7170,khz]) {
            const row = result.find(r => r.station === 'SSTV' && r.khz === freq);
            assert.ok(row, String(freq));
            view = { min:freq*1000 - 500, max:freq*1000 + 500 };
            await actions.stationElement(row).click();
            assert.deepEqual([area.value,selector.value,query.value,$('station-spectrum').checked],['all','all','SSTV',false]);
        }
        manual('');
        assert.deepEqual([area.value,selector.value,$('station-spectrum').checked],['ham',expected,spectrum]);
        assert.equal(options.hz,khz*1000);
        assert.ok(result.some(r => r.station === 'SSTV' && r.khz === khz));
    }

    // Spektrum auch waehrend einer globalen Suche von Hand einschraenken.
    for (const previous of [true,false]) {
        choose('sw','sw-49');
        const spectrum = $('station-spectrum');
        spectrum.checked = previous;
        view = { min:14230000, max:14231000 };
        manual('SST');
        assert.equal(spectrum.checked,false);
        assert.ok(!spectrum.disabled && area.disabled && selector.disabled);
        assert.ok(result.some(r=>r.khz===3730));
        spectrum.checked = true;
        app.renderStations();
        assert.ok(result.length && result.every(r=>r.khz===14230));
        manual('SSTV');
        assert.equal(spectrum.checked,true);
        assert.ok(result.length && result.every(r=>r.khz===14230));
        await actions.stationElement(result.find(r=>r.station==='SSTV')).click();
        assert.deepEqual([query.value,area.value,selector.value,spectrum.checked],['SSTV','all','all',true]);
        view = { min:3729000, max:3731000 };
        app.renderStations();
        assert.ok(result.length && result.every(r=>r.khz===3730));
        spectrum.checked = false;
        app.renderStations();
        assert.ok(result.some(r=>r.khz===3730) && result.some(r=>r.khz===14230));
        spectrum.checked = !previous;
        manual('');
        assert.deepEqual([area.value,selector.value,spectrum.checked],['ham','ham-20',previous]);
    }

    // Abstimmen im Spektrum gilt erst ab einer tatsaechlichen Aenderung.
    for (const enabled of [true,false]) {
        choose('sw','sw-49');
        $('station-spectrum').checked = enabled;
        radius.checked = enabled;
        manual('SSTV');
        await actions.stationElement(result.find(row=>row.station==='SSTV' && row.khz===14230)).click();
        await actions.tune(state.hz,{fromChart:true});
        await actions.tune(2000000001,{fromChart:true});
        assert.equal(query.value,'SSTV');
        view = { min:7169000, max:7171000 };
        await actions.tune(7170123,{fromChart:true});
        assert.deepEqual([query.value,area.value,selector.value],['','ham','ham-40']);
        assert.deepEqual([$('station-spectrum').checked,radius.checked],[enabled,enabled]);
        assert.ok(!area.disabled && !selector.disabled && !$('station-spectrum').disabled);
        assert.equal(options.hz,7170123);
    }
    radius.checked = true;
    manual('BBC');
    await actions.tunePreset({hz:6050000,mode:'AM',dialName:'BBC',fromChart:true});
    assert.deepEqual([query.value,area.value,selector.value],['','sw','sw-49']);
    choose('dx','dx-17');
    alternatives('DX1ABC');
    await actions.tune(7074000,{fromChart:true});
    assert.deepEqual([query.value,area.value,selector.value],['','ham','ham-40']);
    assert.equal(radius.checked,true);

    // Dieselbe Rundfunkzeile liegt in zwei Baendern. Das vorherige Band gewinnt.
    for (const [group,band] of [['ham','ham-40'],['sw','sw-41']]) {
        choose(group,band);
        alternatives(overlapping.station);
        const row = result.find(r=>r.khz===7200 && r.station===overlapping.station);
        assert.ok(row);
        await actions.stationElement(row).click();
        assert.deepEqual([area.value,selector.value,query.value],[group,band,'']);
        assert.ok(result.some(r=>r.khz===7200 && r.station===overlapping.station));
    }

    // Bei einer Alternative ausserhalb des bisherigen Bandes folgt das Band der Frequenz.
    choose('dx','dx-17');
    alternatives('DX1ABC');
    assert.deepEqual([area.value,selector.value],['dx','all']);
    assert.equal(result.length,3);
    const target = result[1];
    await actions.stationElement(target).click();
    assert.equal(state.hz,14250000);
    assert.deepEqual([area.value,selector.value,query.value],['dx','dx-20','']);
    assert.equal(options.tuned.station,target);
    assert.deepEqual(result.map(r=>r.khz),[14250]);
    alternatives('DX1ABC');
    await actions.stationElement(result[1]).click();
    assert.deepEqual([area.value,selector.value,query.value],['dx','dx-20','']);
    choose('dx');
    alternatives('DX1ABC');
    await actions.stationElement(result[0]).click();
    assert.deepEqual([area.value,selector.value,query.value],['dx','dx-40','']);
    alternatives('DX1ABC');
    manual('BBC');
    assert.deepEqual([area.value,selector.value,selector.textContent],['all','all','Alle']);
    const bbc = result.find(r=>r.station==='BBC' && r.khz===9410);
    assert.ok(bbc);
    await actions.stationElement(bbc).click();
    assert.equal(query.value,'BBC');
    assert.deepEqual([area.value,selector.value],['all','all']);
    assert.equal($('station-spectrum').checked,false);
    radius.checked = true;
    alternatives('BBC');
    assert.equal(radius.checked,false);
    await actions.stationElement({...bbc,khz:2000001}).click();
    assert.equal(query.value,'BBC','Abgewiesene Abstimmung beendet die Suche nicht');
    await actions.stationElement(bbc).click();
    assert.equal(query.value,'','Auch bei unveraenderter Frequenz wird die Alternativsuche beendet');
    assert.equal(radius.checked,true);
    assert.deepEqual([area.value,selector.value],['sw','sw-31']);
    assert.ok(result.some(r=>!r.station.includes('BBC')));

    // Die explizite Rueckkehr zu Alle ersetzt auch die vor der Suche gemerkte Auswahl.
    choose('dx','dx-20');
    alternatives('BBC');
    resetArea();
    assert.equal(query.value,'BBC');
    assert.ok(result.some(r=>r.station==='BBC'));
    manual('');
    assert.deepEqual([area.value,selector.value],['all','all']);
    assert.equal(radius.checked,true);

    // Senderliste, Skala und Frequenzsuche muessen DDH47 auf der exakten Mitte belassen.
    manual('DDH47');
    const ddh = result.find(r=>r.khz===147.3);
    assert.ok(ddh);
    assert.equal(ddh.rtty.shiftHz,85);
    assert.equal(ddh.rtty.baud,50);
    assert.deepEqual(directory.filter(r=>r.rtty).map(r=>[r.khz,r.rtty.shiftHz]), [[147.3,85],[11039,450],[14467.3,450]]);
    await actions.stationElement(ddh).click();
    assert.deepEqual([state.hz,state.mode,$('bandwidth').value,filterWidth($('bandwidth'))],[147300,'RTTY','auto',250]);
    const dial = dialEntries({ min:147299, max:147301, hz:147300, country:'DE', plan:dialPlan('1','DE'),
        index:stationIndex([ddh]), currentOnly:false }).find(r=>r.hz===147300);
    assert.match(dial.help,/147,3 kHz · RTTY \(DDH47, F1B, 50 Bd, 85 Hz Shift\) · 20 kW/);
    $('bandwidth').value='50';
    await actions.tunePreset(dial.target);
    assert.equal(state.tunedStation.rtty.call,'DDH47');
    assert.deepEqual([state.hz,state.mode,$('bandwidth').value,filterWidth($('bandwidth'))],[147300,'RTTY','auto',250]);
    assert.ok(await enter('147,3 kHz'));
    assert.equal(state.tunedStation?.rtty.bandwidthHz,250);
    assert.deepEqual([state.hz,state.mode],[147300,'RTTY']);
});
