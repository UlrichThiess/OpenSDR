import test from 'node:test';
import assert from 'node:assert/strict';
import { extendedSquitter, Aircraft, position } from '../src/adsb/messages.js';
import { uatMessage } from '../src/adsb/uat.js';
import { demoBurst } from '../src/adsb/demo.js';
import { AdsbDecoder } from '../src/adsb/decoder.js';
import { DemoSource } from '../src/demo.js';
import { initAis } from '../src/ais/view.js';
import { aircraftInfo, compareFlights, initAdsb } from '../src/adsb/view.js';
import { airlineLabel, airlineSearch, initDirectory } from '../src/adsb/directory.js';
import { SymbolQuality } from '../src/adsb/quality.js';
import { aircraftMarkers, mapAircraft } from '../src/adsb/map.js';
import { mapView } from '../src/muf-map.js';
import { normalizePreferences } from '../src/preferences.js';
import { defaultFilterWidth } from '../src/bandwidth.js';

// Empfangsbeispiele aus The 1090 Megahertz Riddle, Kap. 2, 3 und 5.
const id='8D4840D6202CC371C32CE0576098', speed='8D485020994409940838175B284F';
const even='8D40621D58C382D690C8AC2863A7',odd='8D40621D58C386435CC412692AD6';
// Eigenstaendig berechnete Codewoerter fuer die beiden UAT-Blocklaengen.
const basic='00abcdef442e6c0aec341b9801943c8000e564ce946783ece63aaaf52b5c';
const long='08abcdef442e6c0aec341b9801943c8000e596b3890cfc000000020000000000000044d110e1457bbc937ec6e8284ef3';
const bytes=hex=>Uint8Array.from(Buffer.from(hex,'hex'));
const es=hex=>extendedSquitter(bytes(hex));
const near=(x,y)=>assert.ok(Math.abs(x-y)<.0001,x+' vs '+y);

test('1090ES prueft CRC, Kennung, Geschwindigkeit und Kurs',()=>{
    assert.equal(es(id).call,'KLM1023');
    assert.equal(es(id).address,'4840D6');
    assert.equal(es(speed).speed,159);
    near(es(speed).track,182.88038);
    assert.equal(es(odd).altitude,38000);
    for(let b=0;b<112;b++) {
        const data=bytes(even);
        data[b>>3]^=1<<(b%8);
        assert.equal(extendedSquitter(data),undefined);
    }
});

test('CPR trennt Adressen, verweigert alte Paare und entfernt abgelaufene Positionen und Flugzeuge',()=>{
    const flights=new Aircraft();
    flights.receive(es(odd),1000);
    flights.receive({...es(even),address:'123456'},1100);
    assert.ok(flights.snapshot(1100).every(p=>p.lat==null));
    flights.receive(es(even),2000);
    const latest=flights.snapshot(2000)[0];
    near(latest.lat,52.257202);
    near(latest.lon,3.919373);
    assert.equal(latest.count,2);
    flights.receive(es(odd),3000);
    near(flights.snapshot(3000)[0].lat,52.26578);
    flights.receive(es(even),18000);
    assert.equal(flights.snapshot(18000)[0].fix,3000);
    assert.ok(flights.snapshot(34000).every(p=>p.lat==null));
    assert.deepEqual(flights.snapshot(110000),[]);
    const a={...es(even).cpr,at:0,ground:true},b={...es(odd).cpr,at:1,ground:true};
    assert.equal(position(a,b,b,null),undefined);
});

test('UAT dekodiert kurze und lange Bloecke und korrigiert bis zu sechs bzw. sieben Symbolfehler',()=>{
    for(const [hex,limit] of [[basic,6],[long,7]]) {
        const data=bytes(hex), row=uatMessage(data);
        near(row.lat,47.94); near(row.lon,7.68);
        assert.equal(row.address,'ABCDEF');
        assert.equal(row.altitude,10000);
        assert.equal(row.speed,156);
        assert.equal(row.call,limit===7?'TEST1234':undefined);
        for(let i=0;i<limit;i++) {
            data[i*4]^=41+i;
            assert.deepEqual(uatMessage(data),row);
        }
        data[limit*4]^=83;
        assert.equal(uatMessage(data),undefined);
    }
});

const rate=2400000;
function feed(hex,uat,delay=0,noise=.06) {
    const {I,Q}=demoBurst(hex,rate,uat,delay);
    const input=new Float32Array(2500),quad=new Float32Array(2500);
    input.set(I,53); quad.set(Q,53);
    let seed=5;
    const random=()=>noise*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2147483648-1);
    for(let i=0;i<input.length;i++) {
        const angle=.1*i+.7, x=input[i], y=quad[i];
        input[i]=x*Math.cos(angle)-y*Math.sin(angle)+random();
        quad[i]=x*Math.sin(angle)+y*Math.cos(angle)+random();
    }
    const rows=[],decoder=new AdsbDecoder(rate,uat);
    for(let i=0;i<input.length;i+=61)
        decoder.push(input.subarray(i,i+61),quad.subarray(i,i+61),msg=>rows.push(msg));
    return rows;
}
test('I/Q mit Traegerversatz und Rauschen ueber ungerade Blockgrenzen ergibt genau ein Telegramm',()=>{
    for (let delay=0;delay<10;delay++) {
        for(const hex of [id,even,odd,speed]) assert.deepEqual(feed(hex,false,delay/10),[es(hex)]);
        for(const hex of [basic,long]) assert.deepEqual(feed('eacdda4e2'+hex,true,delay/10),[uatMessage(bytes(hex))]);
    }
    assert.deepEqual(feed(id.slice(0,-1)+'1',false),[]);
    for (const isUat of [true,false]) assert.deepEqual(feed('',isUat,0,.8),[]);
});

test('Beide Testsender erreichen ueber DemoSource und den I/Q-Decoder die Weltkarte',async()=>{
    for (const hz of [1090e6,978e6]) {
        const source=new DemoSource(()=>'ADS-B'), traffic=new Aircraft();
        await source.setSampleRate(rate);
        await source.setCenterFrequency(hz);
        await source.startReceiving();
        const block=await source.readSamples(1500000);
        const decoder=new AdsbDecoder(rate,hz===978e6);
        decoder.push(block.I,block.Q,msg=>traffic.receive(msg,1000),defaultFilterWidth('ADS-B',hz));
        const rows=traffic.snapshot(1000);
        assert.equal(rows.length,1);
        assert.equal(rows[0].call,'TEST1234');
        assert.equal(rows[0].altitude,10000);
        assert.equal(rows[0].speed,156);
        near(rows[0].lat,47.94);
        near(rows[0].lon,7.68);
        const view=mapView(800,400,{lat:47.94,lon:7.68},32);
        const markers=aircraftMarkers([...rows,es(id),{lat:-10,lon:9}],view,'ABCDEF');
        assert.equal(markers.length,1);
        assert.ok(markers[0].selected);
        assert.ok(Math.abs(markers[0].x-400)<.01 && Math.abs(markers[0].y-200)<.01);
        const ctx=new Proxy({measureText:()=>({width:50})},{get:(target,key)=>target[key]||(()=>{})});
        const canvas={getContext:()=>ctx},tip={style:{}};
        const layer=mapAircraft(canvas,tip);
        layer.draw(view,2,rows,true);
        assert.ok(layer.inspect({x:400,y:200}));
        assert.match(tip.textContent,/^TEST1234 · ABCDEF\n/);
        layer.draw(view,2,rows,false);
        assert.ok(canvas.hidden && tip.hidden);
        assert.equal(layer.inspect({x:400,y:200}),false);
    }
});

test('ADS-B behält Betriebsart, deaktiviert Direct Sampling und nutzt 2,4 MS/s',()=>{
    for (const kind of ['rtl','sdrplay']) {
        const prefs=normalizePreferences({mode:'ADS-B',hz:1090e6,
            controls:{source:'usb','usb-receiver':kind,'sample-rate':'1024000','direct-sampling':'q'}});
        assert.equal(prefs.mode,'ADS-B');
        assert.equal(prefs.controls['sample-rate'],'2400000');
        assert.equal(prefs.controls['direct-sampling'],'off');
    }
});

test('Ein Burst direkt am Blockrand wird auch mit mehreren passenden Abtastphasen nur einmal gemeldet',()=>{
    for (const uat of [true,false]) {
        for (let delay=0;delay<10;delay++) {
            const burst=demoBurst(uat?'eacdda4e2'+basic:even,rate,uat,delay/10);
            const I=new Float32Array(2000),Q=new Float32Array(2000);
            I.set(burst.I,53);
            Q.set(burst.Q,53);
            for (let offset=50;offset<60;offset++) {
                const decoder=new AdsbDecoder(rate,uat);
                const k=offset+decoder.tail;
                const rows=[],emit=row=>rows.push(row);
                decoder.push(I.subarray(0,k),Q.subarray(0,k),emit);
                decoder.push(I.subarray(k),Q.subarray(k),emit);
                assert.deepEqual(rows,[uat ? uatMessage(bytes(basic)) : es(even)]);
            }
        }
    }
});

test('Bodenpositionen am Aequator brauchen einen nahen Standort, auch auf der anderen Seite',()=>{
    const even={at:0,ground:true,odd:false,y:.15*60/90,x:0};
    const odd={at:900,ground:true,odd:true,y:.15*59/90,x:0};
    assert.equal(position(even,odd,odd,{lat:1,lon:0}),undefined);
    const fix=position(even,odd,odd,{lat:-.1,lon:-90});
    near(fix.lat,.15); near(fix.lon,-90);
});

function adsbElements() {
    class Element extends EventTarget {
        dataset={};
        disabled=false;
        scrollTop=0;
        clientHeight=156;
        value='';
        focus() {}
        replaceChildren(...items) { this.children=items; }
        ownerDocument={createElement:()=>new Element()};
        children=[];
        classList={toggle(){}};
        style={setProperty(){}};
        get nextElementSibling() {
            return this.parent?.children[this.parent.children.indexOf(this)+1];
        }
        insertBefore(el,other) {
            el.remove();
            const i=other ? this.children.indexOf(other) : this.children.length;
            this.children.splice(i,0,el);
        }
        setAttribute(k,v) { this[k]=v; }
        get firstElementChild() { return this.children[0]; }
        append(el) {
            el.parent=this;
            this.children.push(el);
            el.remove=()=>{ this.children=this.children.filter(child=>child!==el); };
        }
    }
    const elements=new Map();
    function $(id) {
        if (!elements.has(id)) elements.set(id,new Element());
        return elements.get(id);
    }
    return $;
}

test('Fluggesellschaften scrollen ohne Seitengrenzen, filtern und bleiben auf wenige Zeilen begrenzt',()=>{
    const $=adsbElements();
    initDirectory($);
    const list=$('adsb-companies'), content=$('adsb-company-rows'), filter=$('adsb-filter');
    const rows=airlineSearch('');
    $('adsb-airlines').dispatchEvent(new Event('click'));
    const codes=()=>content.children.map(row=>row.children[0].textContent);
    const scroll=top=>{ list.scrollTop=top; list.dispatchEvent(new Event('scroll')); };
    const search=value=>{ filter.value=value; filter.dispatchEvent(new Event('input')); };
    const esc=()=> $('adsb-directory').dispatchEvent(Object.assign(new Event('keydown'),{key:'Escape'}));
    assert.equal(codes()[0],rows[0].icao);
    assert.ok(content.children.length<50);
    const height=parseInt(content.firstElementChild.style.height);
    assert.equal(parseInt(content.style.height),rows.length*height);
    scroll(48*height);
    const offset=parseInt(content.style.paddingTop)/height;
    assert.deepEqual(codes().slice(48-offset,54-offset),rows.slice(48,54).map(r=>r.icao));
    scroll(rows.length*height-list.clientHeight);
    assert.equal(codes().at(-1),rows.at(-1).icao);
    assert.ok(content.children.length<50);
    search('dlh deutschland');
    assert.equal(list.scrollTop,0);
    assert.deepEqual(codes(),['DLH']);
    assert.equal($('adsb-company-count').textContent,'1');
    search('dlh schweiz');
    assert.deepEqual(codes(),[]);
    assert.equal(content.style.height,'0px');
    esc();
    assert.equal(codes()[0],rows[0].icao);
    assert.equal($('adsb-directory').hidden,false);
    esc();
    assert.equal($('adsb-directory').hidden,true);
    assert.equal($('adsb-table').hidden,false);
});

test('Betreiberliste trennt Land, sortiert alle vier Spalten und behaelt die Reihenfolge beim Filtern',()=>{
    const $=adsbElements();
    initDirectory($);
    $('adsb-airlines').dispatchEvent(new Event('click'));
    const list=$('adsb-companies'), content=$('adsb-company-rows'), filter=$('adsb-filter');
    const cell=(i,k)=>content.children.at(i).children[k].textContent;
    const search=value=>{ filter.value=value; filter.dispatchEvent(new Event('input')); };
    const keys=['icao','iata','name','country'];
    const compare=new Intl.Collator('de',{sensitivity:'base',numeric:true}).compare;
    const rows=airlineSearch('');
    for (const [k,key] of keys.entries()) {
        const button=$('adsb-company-'+key);
        for (let i=0;i<2;i++) {
            button.dispatchEvent(new Event('click'));
            const sign=button.dataset.sort==='asc' ? 1 : -1;
            assert.equal(sign,(k===0 ? -1 : 1)*(i ? -1 : 1));
            const values=rows.map(row=>row[key]).filter(Boolean).sort(compare);
            assert.equal(cell(0,k),sign>0 ? values[0] : values.at(-1));
            list.scrollTop=parseInt(content.style.height)-list.clientHeight;
            list.dispatchEvent(new Event('scroll'));
            if (values.length<rows.length) assert.equal(cell(-1,k),'—');
            search('air');
            assert.equal(list.scrollTop,0);
            assert.ok(compare(cell(0,k),cell(1,k))*sign<=0);
            search('');
        }
    }
    search('dlh deutschland');
    assert.deepEqual(content.firstElementChild.children.map(span=>span.textContent),['DLH','LH','Lufthansa','Deutschland']);
    assert.equal($('adsb-company-country').textContent,'Land');
    assert.equal(airlineSearch('')[0].icao,rows[0].icao);
});

test('AIS und ADS-B oeffnen die Weltkarte auch mit leerer Liste und ohne Empfang',t=>{
    t.mock.timers.enable({apis:['setInterval','Date'],now:1000});
    for (const [mode,hz,id,init] of [['AIS',162e6,'ais-map',initAis],['ADS-B',1090e6,'adsb-map',initAdsb]]) {
        const $=adsbElements(), opened=[];
        const panel=init({$,sort:{},persist:()=>{},isDemo:()=>true,home:()=>null,reveal:()=>{},
            updateMap:()=>{},openMap:row=>opened.push(row),makeWorker:()=>({terminate(){}})});
        const button=$(id);
        for (const playing of [false,true,false]) {
            panel.sync({mode,hz,playing});
            t.mock.timers.tick(500);
            assert.equal(button.disabled,false);
            button.dispatchEvent(new Event('click'));
        }
        assert.deepEqual(opened,[undefined,undefined,undefined]);
    }
});

test('ADS-B-Fenster und Karte wechseln gemeinsam den Kanal und verwerfen verspaetete Meldungen',t=>{
    t.mock.timers.enable({apis:['setInterval','Date'],now:1000});
    const $=adsbElements(),workers=[],opened=[];
    let visible=0, layer, receiving;
    let demo=false, details;
    const queries=[];
    const metadata={lookup:id=>queries.push(id),peek:id=>id==='40621D' ? details : undefined};
    const panel=initAdsb({$,metadata,isDemo:()=>demo,home:()=>({lat:52,lon:4}),reveal:()=>visible++,updateMap:(rows,active)=>{layer=rows; receiving=active;},openMap:r=>opened.push(r),
        makeWorker:()=>{
            const worker={postMessage(block){this.block=block;},terminate(){this.closed=true;}};
            workers.push(worker);
            return worker;
        }});
    const state={mode:'ADS-B',playing:true,hz:1090e6};
    panel.sync(state);
    const [worker]=workers;
    assert.equal(receiving,true);
    assert.deepEqual(layer,[]);
    assert.equal(visible,1);
    const list=$('adsb-list'),jump=$('adsb-map');
    const samples={frequency:state.hz,I:new Float32Array(1),Q:new Float32Array(1),data:{rspGaps:0}};
    panel.receiveSamples(samples,rate);
    assert.notEqual(worker.block.I,samples.I);
    assert.equal(worker.block.uat,false);
    worker.onmessage({data:[es(even)]});
    t.mock.timers.tick(500);
    assert.equal(list.firstElementChild.children[0].textContent,'40621D');
    assert.equal(jump.disabled,false);
    list.firstElementChild.dispatchEvent(new Event('click'));
    assert.equal(opened.length,0);
    samples.data.rspGaps++;
    panel.receiveSamples(samples,rate);
    assert.ok(worker.block.gap);
    worker.onmessage({data:[es(odd)]});
    t.mock.timers.tick(500);
    assert.equal(jump.disabled,false);
    list.firstElementChild.dispatchEvent(new Event('click'));
    assert.equal(opened[0],layer[0]);
    near(opened[0].lat,52.26578);
    assert.ok(opened[0].distance>29 && opened[0].distance<31);
    assert.match(list.firstElementChild.dataset.help,/ km\n/);
    assert.deepEqual(queries,[]);
    panel.requestDetails('000001');
    const address=list.firstElementChild.dataset.aircraft;
    assert.equal(address,'40621D');
    panel.requestDetails(address);
    assert.deepEqual(queries,[address]);
    details={registration:'G-TEST',manufacturer:'Boeing',type:'747 830',code:'B748'};
    t.mock.timers.tick(500);
    assert.match(list.firstElementChild.dataset.help,/^40621D · G-TEST\n/);
    assert.match(list.firstElementChild.dataset.help,/\nBoeing 747 830 · B748$/);
    assert.equal(list.firstElementChild.dataset.help,aircraftInfo(layer[0]));
    panel.receiveSamples(samples,rate);
    worker.onmessage({data:[{...es(id),quality:54},{...es(speed),quality:80}]});
    t.mock.timers.tick(500);
    assert.equal($('adsb-quality').textContent,'67 %');
    const order=()=>list.children.map(el=>el.children[0].textContent);
    $('adsb-flight').dispatchEvent(new Event('click'));
    assert.deepEqual(order(),['40621D','485020','KLM1023']);
    $('adsb-flight').dispatchEvent(new Event('click'));
    assert.deepEqual(order(),['KLM1023','485020','40621D']);
    $('adsb-messages').dispatchEvent(new Event('click'));
    assert.equal($('adsb-messages').textContent,'Meldungen');
    assert.deepEqual(list.children.map(row=>row.children[4].textContent),['1','1','2']);
    $('adsb-messages').dispatchEvent(new Event('click'));
    assert.equal(order()[0],'40621D');
    assert.equal($('adsb-messages').dataset.sort,'desc');
    $('adsb-speed').dispatchEvent(new Event('click'));
    assert.equal(order()[0],'485020');
    t.mock.timers.tick(5000);
    assert.equal($('adsb-quality').textContent,'—');
    state.hz=978e6;
    demo=true;
    panel.sync(state);
    assert.ok(worker.closed);
    worker.onmessage({data:[es(id)]});
    panel.receiveSamples(samples,rate);
    assert.equal(workers[1].block,undefined);
    samples.frequency=state.hz;
    panel.receiveSamples(samples,rate);
    assert.ok(workers[1].block.uat);
    workers[1].onmessage({data:[uatMessage(bytes(long))]});
    t.mock.timers.tick(500);
    assert.equal(layer.length,1);
    assert.equal(layer[0].call,'TEST1234');
    panel.requestDetails(layer[0].id);
    assert.deepEqual(queries,[address]);
    assert.ok(!list.firstElementChild.dataset.help.includes('G-TEST'));
    panel.sync({...state,playing:false});
    assert.ok(workers[1].closed);
    assert.equal(receiving,false);
    assert.equal(jump.disabled,false);
    assert.deepEqual(list.children,[]);
    assert.deepEqual(layer,[]);
});

test('Flugdaten trennen Rufzeichen und Betreiber, Entfernung folgt dem Kurs',()=>{
    const row={call:'DLH123',id:'3C1234',altitude:10000,speed:156,track:50.1,lat:47.94,lon:7.68,distance:11.54};
    assert.deepEqual(aircraftInfo(row).split('\n'),[
        'DLH123 · 3C1234',
        'Lufthansa · Deutschland',
        '10000 ft · 3048 m',
        '156 kn · 289 km/h',
        '50° · 11,5 km',
        '47.94000°, 7.68000°'
    ]);
    assert.match(aircraftInfo({id:row.id}),/— · — km\n—$/);
    assert.ok(!aircraftInfo({id:row.id}).includes('NaN'));
    const missing=aircraftInfo({id:row.id,hfdl:true,altitude:null,track:null,speed:null});
    assert.deepEqual(missing.split('\n'),[row.id,'—','—','—','— · — km','—']);
    const registered=aircraftInfo({...row,details:{registration:'G-TEST',manufacturer:'Airbus',type:'A320'}});
    assert.deepEqual(registered.split('\n').slice(0,2),['DLH123 · 3C1234 · G-TEST','Lufthansa · Deutschland']);
    assert.equal(registered.split('\n').length,7);
    assert.equal(registered.split('G-TEST').length,2);
    assert.doesNotMatch(registered,/ICAO|Kennzeichen/);
    const tk={id:'TC-LGA',call:'TK021Y',registration:'TC-LGA',hfdl:true};
    assert.deepEqual(aircraftInfo(tk).split('\n').slice(0,2),['TK021Y · TC-LGA','Turkish Airlines · Türkei']);
    assert.equal(airlineLabel('TK021Y'),undefined);
    assert.equal(airlineLabel('ZP1234',true),undefined);
    assert.equal(airlineLabel('N123AB',true),undefined);
    assert.equal(airlineLabel('SWR31K'),'Swiss International Air Lines · Schweiz');
    assert.equal(airlineLabel('BAW 123'),'British Airways · Vereinigtes Königreich');
    assert.equal(airlineLabel('EJU123'),'easyJet Europe · Österreich');
    assert.equal(airlineLabel('EZY123'),'easyJet · Vereinigtes Königreich');
    assert.equal(airlineLabel('ABB123'),'Air Belgium','Bei neu vergebenem Code kein Land des frueheren Betreibers');
    assert.ok(aircraftInfo({id:'~ABCDEF'}).startsWith('~ABCDEF\n'));
    assert.ok(aircraftInfo({id:row.id}).startsWith('3C1234\n'));
    for (const call of ['DABCD','TEST1234','N123AB','123456','']) assert.equal(airlineLabel(call),undefined);
    const rows=airlineSearch('');
    assert.ok(rows.length>=5000);
    assert.equal(new Set(rows.map(r=>r.icao)).size,rows.length);
    assert.ok(rows.every(r=>/^[A-Z]{3}$/.test(r.icao) && r.name && (!r.iata || /^[A-Z0-9]{2}$/.test(r.iata))));
    assert.ok(rows.filter(r=>r.country).length>=5000);
    assert.deepEqual(airlineSearch('lufthansa dlh deutschland').map(r=>r.icao),['DLH']);
    assert.deepEqual(airlineSearch('swr schweiz').map(r=>r.icao),['SWR']);
    assert.deepEqual(airlineSearch('swr deutschland'),[]);
});

test('Sortierung aller Flugspalten ist numerisch oder alphabetisch, Unbekanntes bleibt unten',()=>{
    const a={id:'A',call:'DLH1',altitude:800,speed:9,track:5,count:9,last:1200};
    const b={id:'B',call:'SWR1',altitude:10000,speed:127,track:275,count:100,last:999};
    for (const key of ['flight','altitude','speed','track','messages','age']) {
        assert.ok(compareFlights(a,b,key,1)<0);
        assert.ok(compareFlights(a,b,key,-1)>0);
        if (key==='flight' || key==='age') continue;
        for (const direction of [1,-1]) assert.ok(compareFlights(a,{id:'C'},key,direction)<0);
    }
});

test('Signalqualitaet stammt aus den I/Q-Samples und verfaellt nach fuenf Sekunden',()=>{
    const meter=new SymbolQuality();
    assert.equal(meter.read(0).percent,null);
    for (const uat of [false,true]) {
        const {I,Q}=demoBurst(uat?'eacdda4e2'+long:even,rate,uat);
        const decoder=new AdsbDecoder(rate,uat);
        const x=new Float32Array(1500),y=new Float32Array(1500);
        x.set(I,42);
        y.set(Q,42);
        let quality;
        decoder.push(x,y,(_,k,score)=>quality=score);
        assert.ok(quality>0 && quality<=100);
        meter.add(quality,1000);
        if (!uat) {
            for(let i=42;i<42+I.length;i++) x[i]+=.08;
            let worse;
            decoder.push(x,y,(_,k,score)=>worse=score);
            assert.ok(worse<quality);
        }
    }
    assert.equal(meter.read(5999).count,2);
    assert.equal(meter.read(6000).percent,null);
});

test('Flugspur bleibt zeitlich begrenzt, trennt Spruenge und verbindet plausible Positionen nach Luecken',()=>{
    const traffic=new Aircraft(),address='ABCDEF';
    function sample(at,lon) {
        traffic.receive({address,lat:48,lon},at);
        return traffic.snapshot(at)[0].trail;
    }
    sample(0,7);
    sample(1000,7);
    assert.equal(sample(2000,7).length,1);
    let trail;
    for(let i=3;i<2000;i++) trail=sample(i*1000,7+i/1000);
    assert.ok(trail.length<=362 && trail.length>=350);
    assert.equal(trail.at(-1).at,1999000);
    assert.equal(sample(2000000,122).length,1);
    assert.equal(sample(2040000,122.001).length,2);
    assert.equal(sample(2041000,122.002).length,3);
    assert.equal(traffic.snapshot(2072000)[0].trail,undefined);
});

test('Nur Positionsmeldungen aendern die Spur, andere Meldungen halten nur die Liste aktuell',()=>{
    const traffic=new Aircraft(),address='ABCDEF';
    traffic.receive({address,lat:48,lon:7},0);
    traffic.receive({address,lat:48.01,lon:7.01},5000);
    traffic.receive({address,track:90,speed:450},25000);
    const [row]=traffic.snapshot(35000);
    assert.deepEqual(row.trail,[{lat:48,lon:7,at:0},{lat:48.01,lon:7.01,at:5000}]);
    assert.deepEqual([row.lat,row.lon,row.fix,row.last],[48.01,7.01,5000,25000]);
    const [expired]=traffic.snapshot(35001);
    assert.equal(expired.trail,undefined);
    assert.equal(expired.lat,undefined);
    assert.equal(expired.lon,undefined);
    assert.equal(traffic.snapshot(115000).length,1);
    assert.deepEqual(traffic.snapshot(115001),[]);
});

test('Die letzte Position vor einer Luecke bleibt erhalten, bis der Eintrag ablaeuft',()=>{
    const traffic=new Aircraft(),address='ABCDEF';
    const sample=(at,lon)=>traffic.receive({address,lat:48,lon},at);
    sample(0,7);
    sample(1000,7.001);
    assert.equal(traffic.snapshot(32000)[0].trail,undefined);
    traffic.receive({address,speed:370,track:90},40000);
    assert.equal(traffic.snapshot(40000)[0].lat,undefined);
    sample(50000,7.12);
    sample(51000,7.121);
    const [row]=traffic.snapshot(51000);
    assert.deepEqual(row.trail.map(p=>[p.at,p.lon]),[[0,7],[1000,7.001],[50000,7.12],[51000,7.121]]);
    assert.equal(row.lon,7.121);
    assert.deepEqual(traffic.snapshot(141001),[]);
    sample(145000,7.32);
    assert.equal(traffic.snapshot(145000)[0].trail.length,1);
});

function flightDrawing(trail,view,selected) {
    const path=[],symbols=[],dots=[];
    let active=[];
    const ctx=new Proxy({
        measureText:()=>({width:8}),beginPath:()=>{ active=[]; },
        moveTo:(x,y)=>active.push(['m',x,y]),lineTo:(x,y)=>active.push(['l',x,y]),
        stroke:()=>{ if (!symbols.length && !path.length) path.push(...active); },
        arc:(x,y,r)=>{ if (!symbols.length) dots.push([x,y,r]); },
        translate:(x,y)=>symbols.push([x,y])
    },{get:(target,key)=>target[key]||(()=>{})});
    const canvas={getContext:()=>ctx}, layer=mapAircraft(canvas,{style:{}});
    const flights=[{id:'D',...trail.at(-1),trail,speed:400}];
    layer.draw(view,1,flights,true,selected);
    layer.draw(view,1,flights,false);
    assert.ok(canvas.hidden);
    return {path,symbols,dots};
}

test('Die Flugspur verbindet und markiert nur gemeldete Positionen, auch nach einer Luecke',()=>{
    const trail=[{lat:48,lon:7,at:0},{lat:48.01,lon:7.01,at:5000},{lat:48.02,lon:7.1,at:45000}];
    const view=mapView(720,360,{lat:48,lon:7},256);
    const points=trail.map(p=>view.project(p.lat,p.lon));
    for (const selected of [undefined,'D']) {
        const {path,symbols,dots}=flightDrawing(trail,view,selected);
        assert.deepEqual(path,points.map((p,i)=>[i?'l':'m',...p]));
        assert.deepEqual(symbols,[points.at(-1)]);
        assert.deepEqual(dots.map(([x,y])=>[x,y]),[points[1],points[0]]);
        assert.ok(dots.every(([, ,r])=>r>1 && r<2));
    }
    const overview=mapView(720,360,{lat:48,lon:7},16);
    const small=flightDrawing(trail,overview);
    assert.equal(small.path.length,3);
    assert.equal(small.dots.length,1);
    assert.deepEqual(small.dots[0].slice(0,2),overview.project(48.01,7.01));
    assert.deepEqual(flightDrawing(trail.slice(0,1),view).dots,[]);
});

test('Die ADS-B-Spur bricht am Kartenrand um und erfindet keine Polposition',()=>{
    const view=mapView(720,360,{lat:0,lon:0},1);
    const {path}=flightDrawing([{lat:0,lon:179.999},{lat:0,lon:-179.999}],view);
    assert.deepEqual(path.map(p=>p[0]),['m','l','m','l']);
    assert.ok(Math.abs(path[0][1]-path[1][1])<1 && Math.abs(path[2][1]-path[3][1])<1);
    const polar=flightDrawing([{lat:89.999,lon:0},{lat:89.999,lon:100}],view);
    assert.deepEqual(polar.path,[['m',...view.project(89.999,0)],['l',...view.project(89.999,100)]]);
});

test('ADS-B und Fluggesellschaften merken getrennte Spalten und Richtungen bis zum Neustart',t=>{
    t.mock.timers.enable({apis:['setInterval','Date'],now:1000});
    const sort={}, first=adsbElements();
    let saves=0;
    const common={home:()=>null,reveal(){},updateMap(){},openMap(){},metadata:{peek(){}}};
    initAdsb({...common,$:first,sort,persist:()=>saves++});
    for (const key of ['flight','flight','airlines','company-country','company-country']) {
        first('adsb-'+key).dispatchEvent(new Event('click'));
    }
    assert.equal(saves,4);
    const saved=normalizePreferences(JSON.parse(JSON.stringify({adsbSort:sort}))).adsbSort;
    assert.deepEqual(saved,{flights:{key:'flight',direction:-1},companies:{key:'country',direction:-1}});
    const $=adsbElements(), worker={postMessage(){},terminate(){}};
    const panel=initAdsb({...common,$,sort:saved,makeWorker:()=>worker});
    assert.equal($('adsb-flight').dataset.sort,'desc');
    assert.equal($('adsb-company-country').dataset.sort,'desc');
    panel.sync({mode:'ADS-B',playing:true,hz:1090e6});
    panel.receiveSamples({frequency:1090e6,I:new Float32Array(1),Q:new Float32Array(1),data:{}},rate);
    worker.onmessage({data:[es(even),es(id),es(speed)]});
    t.mock.timers.tick(500);
    assert.deepEqual($('adsb-list').children.map(row=>row.children[0].textContent),['KLM1023','485020','40621D']);
    $('adsb-airlines').dispatchEvent(new Event('click'));
    const last=airlineSearch('').map(row=>row.country).filter(Boolean).sort(new Intl.Collator('de',{sensitivity:'base',numeric:true}).compare).at(-1);
    assert.equal($('adsb-company-rows').firstElementChild.children[3].textContent,last);
    $('adsb-company-country').dispatchEvent(new Event('click'));
    assert.equal(saved.companies.direction,1);
    assert.equal(saved.flights.direction,-1);
    $('adsb-messages').dispatchEvent(new Event('click'));
    $('adsb-messages').dispatchEvent(new Event('click'));
    assert.deepEqual(normalizePreferences({adsbSort:saved}).adsbSort.flights,{key:'messages',direction:-1});
    assert.deepEqual(normalizePreferences({adsbSort:{companies:{key:'age'},flights:{key:'constructor'}}}).adsbSort,{});
});

test('HFDL im Flugzeugfenster, Kartenaufruf, Lücken und Wechsel zu ADS-B',t=>{
    t.mock.timers.enable({apis:['setInterval','Date'],now:1000});
    const $=adsbElements(),workers=[],opened=[];
    let layer,receiving;
    const makeWorker=()=>{
        const worker={postMessage(block){this.block=block;},terminate(){this.closed=true;}};
        workers.push(worker);
        return worker;
    };
    const reports=[];
    const panel=initAdsb({$,makeWorker,makeHfdlWorker:makeWorker,
        onSquitter:(item,hz)=>reports.push([item.gs,hz]),
        home:()=>({lat:48,lon:7}),reveal:()=>{},openMap:r=>opened.push(r),
        updateMap:(rows,active)=>{layer=rows;receiving=active;},
        metadata:{lookup:()=>assert.fail('Kein externer Abruf für HFDL'),peek:()=>null}});
    const state={mode:'HFDL',playing:true,hz:8942000};
    panel.sync(state);
    const [worker]=workers;
    assert.equal(receiving,true);

    const block=new Float32Array(512);
    panel.receiveAudio(block,48000,0);
    assert.notEqual(worker.block.samples,block);
    assert.equal(worker.block.gap,false);
    worker.onmessage({data:[{gs:7,kind:'SPDU',quality:98,bitRate:300}]});
    t.mock.timers.tick(500);
    assert.equal(layer.length,0);
    assert.match($('adsb-quality').dataset.help,/Meldungen · 1/);
    assert.deepEqual(reports,[[7,8942000]]);
    panel.receiveAudio(block,48000,1);
    assert.equal(worker.block.gap,true);
    const data=[{gs:7,ac:42,link:'DATA',kind:'Performance',down:true,call:'TST001',lat:49,lon:7,utcSeconds:600,bitRate:600,quality:96}];
    worker.onmessage({data});
    t.mock.timers.tick(500);
    assert.equal($('adsb-quality').textContent,'96 %');
    assert.equal(layer[0].call,'TST001');
    assert.ok(layer[0].distance>100);
    panel.requestDetails(layer[0].id);
    $('adsb-list').firstElementChild.dispatchEvent(new Event('click'));
    assert.equal(opened[0].lat,49);
    panel.sync({...state,hz:6532000});
    assert.ok(worker.closed);
    worker.onmessage({data:[{...data[0],lat:60},{gs:1,kind:'SPDU'}]});
    t.mock.timers.tick(500);
    assert.deepEqual(reports,[[7,8942000]]);
    assert.equal(layer[0].lat,49);
    workers[1].onmessage({data:[{...data[0],gs:3,ac:5,lat:50,utcSeconds:1200}]});
    t.mock.timers.tick(500);
    assert.equal(layer.length,1);
    assert.deepEqual(layer[0].trail.map(p=>p.lat),[49,50]);
    const button=$('adsb-list').firstElementChild;
    const values=()=>button.children.slice(1,4).map(n=>n.textContent);
    assert.deepEqual(values(),['—','≈360','≈0°']);
    assert.equal(button.dataset.help,aircraftInfo(layer[0]));
    assert.equal(button.dataset.help.split('\n')[2],'—');
    assert.match(button.dataset.help,/≈360 kn · ≈667 km\/h\n≈0°/);
    const [summary,first,second]=button.dataset.help.split('\n\n');
    assert.doesNotMatch(summary,/HFDL|Shannon|bit\/s/);
    assert.equal(summary.split('\n').at(-1),'50.00000°, 7.00000°');
    assert.match(first,/^↓ .* UTC\nPerformance · Shannon/);
    assert.match($('adsb-messages').dataset.help,/↓ Vom Flugzeug zur Bodenstation\n↑ Von der Bodenstation zum Flugzeug/);
    assert.match(second,/Performance · Reykjavík.*\n.*50\.00000°/);
    assert.doesNotMatch(second,/≈/);
    workers[1].onmessage({data:[{...data[0],gs:3,ac:5,kind:'ADS-C',lat:51,utcSeconds:1800,altitude:36000,speed:470,track:354}]});
    t.mock.timers.tick(500);
    assert.deepEqual(values(),['36000 ft','470','354°']);
    assert.match(button.dataset.help,/36000 ft · 10973 m\n470 kn · 870 km\/h\n354°/);
    assert.ok(!button.dataset.help.split('\n\n')[0].includes('≈'));
    assert.match(button.dataset.help,/36000 ft · 470 kn · 354°$/);
    workers[1].onmessage({data:[{gs:3,ac:5,link:'DATA',kind:'ACARS H1',down:false,message:'CALL OPS',bitRate:600,quality:96}]});
    t.mock.timers.tick(500);
    assert.match(button.dataset.help,/\n\n↑ .* UTC\nACARS H1 · Reykjavík\nCALL OPS$/);
    assert.equal(button.dataset.help,aircraftInfo(layer[0]));
    assert.equal(button.children[4].textContent,'4');
    const empty={gs:3,ac:10,link:'DATA',kind:'ACARS Q0',call:'TK021Y',registration:'TC-LGA',message:''};
    workers[1].onmessage({data:[empty]});
    t.mock.timers.tick(500);
    $('adsb-messages').dispatchEvent(new Event('click'));
    const tkRow=$('adsb-list').firstElementChild;
    assert.equal(tkRow.children[0].textContent,'TK021Y');
    assert.equal(tkRow.children[4].textContent,'1');
    assert.match(tkRow.dataset.help,/Turkish Airlines/);
    assert.match(tkRow.dataset.help,/UTC\nACARS Q0 · Verbindungstest · Reykjavík$/);
    workers[1].onmessage({data:Array(5).fill(empty)});
    t.mock.timers.tick(500);
    assert.equal(tkRow.children[4].textContent,'6');
    assert.equal(tkRow.dataset.help.match(/ACARS Q0 · Verbindungstest/g).length,6);
    assert.equal($('adsb-list').firstElementChild,button);
    panel.sync({...state,hz:1090e6,mode:'ADS-B'});
    assert.doesNotMatch($('adsb-messages').dataset.help,/[↓↑]/);
    assert.deepEqual(layer,[]);
    assert.ok(workers[1].closed);
    panel.sync({...state,playing:false});
    assert.equal(receiving,false);
});

test('ADS-B und HFDL zeichnen identische Flugzeuge ohne Kurs, mit Spur und mit gemeldetem Kurs',()=>{
    const view=mapView(720,360,{lat:0,lon:180},1);
    function draw(hfdl) {
        const row={id:'TEST',hfdl,lat:0,lon:179,trail:[{lat:0,lon:179}]};
        const symbols=[];
        let symbol;
        const ctx=new Proxy({
            measureText:()=>({width:8}),
            translate:()=>{ symbol={lines:[]}; },
            rotate:angle=>{ symbol.angle=angle; },
            lineTo:(x,y)=>symbol?.lines.push([x,y]),
            restore:()=>{
                if (symbol) symbols.push({...symbol,fill:ctx.fillStyle,stroke:ctx.strokeStyle});
                symbol=null;
            }
        },{get:(target,key)=>target[key]??(()=>{})});
        const layer=mapAircraft({getContext:()=>ctx},{style:{}});
        layer.draw(view,1,[row],true);
        assert.equal(aircraftMarkers([row],view)[0].angle,null);
        assert.ok(symbols[0].lines.length>=16);
        assert.equal(symbols[0].stroke,'#48efff');
        row.lon=-179;
        row.trail.push({lat:0,lon:-179});
        layer.draw(view,1,[row],true);
        near(symbols[1].angle,Math.PI/2);
        assert.equal(symbols[1].fill,'#48efff');
        assert.equal(row.track,undefined);
        row.track=180;
        layer.draw(view,1,[row],true);
        near(symbols[2].angle,Math.PI);
        return symbols;
    }
    assert.deepEqual(draw(false),draw(true));
});
