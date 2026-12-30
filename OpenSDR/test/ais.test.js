import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shipMessage, Ships } from '../src/ais/messages.js';
import { AisDecoder } from '../src/ais/decoder.js';
import { demoBurst, demoPacket } from '../src/ais/demo.js';
import { compareShips } from '../src/ais/view.js';
import { shipInfo } from '../src/ais/text.js';
import { DemoSource } from '../src/demo.js';
import { normalizePreferences } from '../src/preferences.js';
import { defaultFilterWidth } from '../src/bandwidth.js';
import { aircraftMarkers } from '../src/adsb/map.js';
import { mapView, zoomAt } from '../src/muf-map.js';
import { unpackLine, drawWaterways } from '../src/waterways.js';

// Unabhaengig mit pyais 3.3.1 aus fiktiven Feldern erzeugte Nutzdaten.
const payload = hex => shipMessage(Buffer.from(hex,'hex'));
const a = '043286da33e00997f543f41c40aa87ef8781800000';
const b = '483286da3000997f543f41c40aa87ef87800000000';
const extended = '4c3286da3000997f543f41c40aa87ef8780098641230c0000000000000000000008c2209862800';
const voyage = '143286da30000000003474d800004c3209186000000000000000000000461104c31400000000000000000000000000000000000000';
const partA = '603286da304c320918600000000000000000000000';
const partB = '603286da3146000000000003474d800001104c3140';

test('Klasse A und B, Vorzeichen, sechs Bit Text, Teilmeldungen und Abmessungen',()=>{
    for (const packet of [a,b,extended]) {
        const row = payload(packet);
        assert.equal(row.id,'211924620');
        assert.equal(row.lon,-2.345);
        assert.equal(row.lat,49.375);
        assert.equal(row.speed,15.3);
        assert.equal(row.track,203.1);
        assert.equal(row.heading,271);
    }
    for (const row of [payload(extended),payload(voyage),{...payload(partB),...payload(partA)}]) {
        assert.equal(row.name,'SCHIFF');
        if (row.type!==19) assert.equal(row.call,'CQ46');
        assert.equal(row.kind,70);
        assert.equal(row.length,53);
        assert.equal(row.beam,8);
    }
    assert.equal(payload(a.slice(0,-2)),undefined);
    assert.equal(payload('6c3286da30ffea04e7727b2c').lat,49.375);
});

function setBits(data,offset,width,value) {
    for (let i=0; i<width; i++) {
        const n = offset+i, mask=128>>(n&7);
        if ((value >>> (width-1-i))&1) data[n>>3] |= mask;
        else data[n>>3] &= ~mask;
    }
}

test('Binnenschiff, Tiefgang, ENI und nicht verfuegbare Felder',()=>{
    const d = new Uint8Array(21);
    for (const field of [[0,6,8],[8,30,123456789],[40,10,200],[50,6,10],[104,13,1055],[117,10,114],[127,14,8010],[144,11,214]]) setBits(d,...field);
    for (let i=0; i<8; i++) setBits(d,56+i*6,6,48+i);
    const inland=shipMessage(d);
    assert.equal(inland.eni,'01234567');
    assert.match(shipInfo(inland),/105,5 × 11,4 m/);
    assert.match(shipInfo(inland),/2,14 m/);
    const missing=Buffer.from(b,'hex');
    for (const field of [[46,10,1023],[57,28,181*600000],[85,27,91*600000],[112,12,3600],[124,9,511]]) setBits(missing,...field);
    const row=shipMessage(missing);
    assert.equal(row.lon,undefined);
    assert.equal(row.lat,undefined);
    assert.equal(row.speed,null);
    assert.equal(row.heading,null);
    assert.equal(row.track,null);
});

test('Zwei ueberlappende GMSK-Signale mit Frequenzfehler, Rauschen und ungeraden Bloecken',()=>{
    const A = demoBurst(Buffer.from(a,'hex'),-23500);
    const B = demoBurst(Buffer.from(voyage,'hex'),23100);
    const I = new Float32Array(B.I.length+2000), Q = new Float32Array(I.length);
    let state=17;
    function noise() { state=(Math.imul(state,1664525)+1013904223)>>>0; return (state/2**32-.5)*.8; }
    for (let i=0; i<I.length; i++) {
        I[i]=noise()+(A.I[i-141]||0)+(B.I[i-37]||0)*.6;
        Q[i]=noise()+(A.Q[i-141]||0)+(B.Q[i-37]||0)*.6;
    }
    const decoder=new AisDecoder(), messages=[];
    for (let i=0; i<I.length; i+=1297) decoder.push(I.subarray(i,i+1297),Q.subarray(i,i+1297),msg=>messages.push(msg));
    assert.deepEqual(messages.map(m=>[m.channel,m.type]),[[1,1],[2,5]]);
    assert.ok(messages.every(m=>m.quality>0 && m.quality<=100));
    const ships=new Ships();
    for (const msg of messages) ships.receive(msg,100);
    assert.equal(ships.rows.size,1);
    const [ship]=ships.snapshot(100);
    assert.equal(ship.channels,3);
    assert.equal(ship.name,'SCHIFF');
    assert.equal(ship.trail.length,1);
    assert.match(shipInfo(ship),/SCHIFF · CQ46 · MMSI 211924620/);
    ships.receive({...messages[0],lat:49.376},200);
    ships.receive({...messages[0],lat:49.376},300);
    assert.equal(ship.trail.length,2);
    assert.equal(ships.snapshot(600301)[0].lat,undefined);
    assert.equal(ships.snapshot(1200301).length,0);
});

test('Falsche FCS und unterbrochenes Telegramm ergeben kein Schiff',()=>{
    const bad=demoBurst(demoPacket(1,1),-25000,true);
    const good=demoBurst(demoPacket(2,1),25000);
    const messages=[], emit=m=>messages.push(m);
    const decoder = new AisDecoder();
    decoder.push(bad.I,bad.Q,emit);
    decoder.push(good.I.subarray(0,20000),good.Q.subarray(0,20000),emit);
    new AisDecoder().push(good.I.subarray(20000),good.Q.subarray(20000),emit);
    assert.deepEqual(messages,[]);
});

test('Testsignal ueber den I/Q-Pfad liefert zwei Schiffe und beide Kartenpositionen',async()=>{
    const source=new DemoSource(()=>'AIS');
    await source.setSampleRate(2400000);
    await source.setCenterFrequency(162e6);
    await source.startReceiving();
    const block=await source.readSamples(1340000);
    const ships=new Ships();
    new AisDecoder().push(block.I,block.Q,msg=>ships.receive(msg,1000));
    const rows=ships.snapshot(1000);
    assert.deepEqual(rows.map(row=>row.name).sort(),['DEMO BASEL','DEMO RHEIN']);
    const markers=aircraftMarkers(rows,mapView(720,360,rows[0],512),rows[0].id);
    assert.equal(markers.length,2);
    assert.ok(markers[0].selected);
    assert.ok(compareShips({distance:0},{distance:1},'distance',-1)>0);
    assert.ok(compareShips({},{speed:0},'speed',-1)>0);
    const sort={ships:{key:'track',direction:-1}};
    const prefs=normalizePreferences({mode:'AIS',hz:162e6,adsbSort:sort,controls:{source:'usb','direct-sampling':'i'}});
    assert.equal(prefs.mode,'AIS');
    assert.equal(prefs.controls['sample-rate'],'2400000');
    assert.equal(prefs.controls['direct-sampling'],'off');
    assert.equal(defaultFilterWidth('AIS',162e6),100000);
    assert.deepEqual(prefs.adsbSort,sort);
});

test('Gewässerkoordinaten, Ausschnitt und Rheinseitenkanal bei Hartheim',()=>{
    const data=JSON.parse(readFileSync(new URL('../public/waterways.json',import.meta.url)));
    assert.ok(data.ports.length>1000);
    const view=mapView(800,400,{lat:47.89,lon:7.56},1024);
    const port=zoomAt(view,400,200,100,{ais:true});
    assert.equal(port.zoom,4096);
    assert.deepEqual(port.location(400,200),view.location(400,200));
    assert.equal(zoomAt(view,400,200,100,{ais:false}).zoom,view.zoom);
    const texts=[], cache=new WeakMap();
    const ctx = new Proxy({measureText:()=>({width:90}),fillText:s=>texts.push(s)},{get:(target,key)=>target[key] ?? (()=>{})});
    drawWaterways(ctx,view,data,cache,true);
    assert.ok(texts.includes('Grand Canal d’Alsace'));
    texts.length=0;
    drawWaterways(ctx,view,data,cache,true,false);
    assert.ok(!texts.includes('Grand Canal d’Alsace'));
    for (const [a,b,c,d,kind,,name,lines] of data.shapes) {
        if (kind!=='canal') continue;
        for (const line of lines) {
            const coords=unpackLine(line);
            for (let i=0; i<coords.length; i+=2) {
                assert.ok(coords[i]>=a/10000 && coords[i]<=c/10000 && coords[i+1]>=b/10000 && coords[i+1]<=d/10000,name);
            }
        }
    }
});
