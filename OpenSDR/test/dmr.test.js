import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DmrDecoder } from '../src/dmr/decoder.js';
import { DmrDemo, controlBurst, speechBurst, demoBits } from '../src/dmr/demo.js';
import { cach, dataBurst, embedded, encodeEmbedded, golay, qr, read, timeSlot, unpack } from '../src/dmr/codec.js';
import { Vocoder } from '../src/dmr/vocoder.js';
import { AnalogCore } from '../src/analog-core.js';
import { regionalStations, toggleRepeater } from '../src/repeaters.js';
import { stationMode, matchingStations } from '../src/stations.js';
import { dialEntries, dialPlan, stationIndex } from '../src/radio-dial-data.js';
import { defaultFilterWidth } from '../src/bandwidth.js';
import { normalizeFavorites } from '../src/favorites.js';
import { receptionPanels } from '../src/layout.js';

const fromHex=s=>unpack(Buffer.from(s,'hex'));
// Unabhaengige Referenz: MMDVMHost 3d7f5c1, CDMRFullLC, CDMRSlotType,
// CDMREmbeddedData und CDMREMB. Synchronfeld im Testvektor leer.
const headers=[
    '0724052e06c01a502c5026e1dc4000000000000363ec299037903f416fc0ac0368',
    '074b05fa06701a282c202641dc8000000000000436f82aa830f0330167c0b5035b'
];
const middle=['0730306050c380','0770f060514dd0','0770f051411dd0','0750f050a1bae0'];
const call={source:2621234,target:262,group:true,privacy:false,emergency:false};

test('DMR · Referenz fuer Kopf, Ende, Color Code und Fehlerkorrektur',()=>{
    for (const [k,frame] of headers.entries()) {
        const a=fromHex(frame);
        for (const i of [0,5,21,98,105,159]) a[i]^=1;
        assert.deepEqual(dataBurst(a),{cc:7,type:k+1,lc:call});
        for (let i=0;i<60;i+=2) a[i]^=1;
        assert.equal(dataBurst(a),undefined);
    }
    for (let i=0;i<256;i++) assert.equal(golay.decode(golay.encode(i)^0x211),i);
    for (let i=0;i<128;i++) assert.equal(qr.decode(qr.encode(i)^0x440),i);
    for (let i=0;i<2;i++) for (let j=0;j<24;j++) {
        const a=cach(i);
        a[j]^=1;
        assert.equal(timeSlot(a),i);
    }
});

test('DMR · Eingebettete Rufdaten aus vier Referenzfragmenten mit Pruefsumme',()=>{
    const parts=[];
    for (const [k,b] of middle.map(fromHex).entries()) {
        const code=qr.decode(read(b,4,8)*256+read(b,44,8));
        assert.equal(code>>3,7);
        assert.equal(code&3,[1,3,3,2][k]);
        parts.push(...b.slice(12,44));
    }
    assert.deepEqual(embedded(parts),call);
    parts[0]^=1;
    assert.deepEqual(embedded(parts),call);
    parts[8]^=1;
    assert.equal(embedded(parts),null);
});

test('DMR · Sprachdecoder liest AMBE+2-Stille ohne Bitfehler',()=>{
    const v=new Vocoder();
    for (let i=0;i<6;i++) {
        const {errors,pcm}=v.decode(i%2,fromHex('b9e881526173002a6b'));
        assert.equal(errors,0);
        assert.equal(pcm.length,160);
        assert.ok(pcm.every(x=>Math.abs(x)<100));
    }
});

function runCore(rate,outputRate,offset,dmrSlot) {
    const core=new AnalogCore(), demo=new DmrDemo(), events=[];
    const config={rate,outputRate,mode:{scheme:'NBFM',dmr:true,maxF:6250,squelch:0},dmrSlot,
        controls:{'cw-tone':600},rdsEnabled:false,filter:{enabled:false,filters:[],output:0}};
    let power=0,samples=0;
    for (let i=0;i<105;i++) {
        const I=new Float32Array(rate*.02),Q=new Float32Array(I.length);
        demo.read(I,Q,rate,offset);
        const {left,right,dmr}=core.process({block:{I,Q,frequency:438750000},config});
        events.push(...dmr);
        assert.deepEqual(left,right);
        for (const x of left) power+=x*x;
        samples+=left.length;
    }
    assert.ok(power/samples>.0001 && power/samples<.3);
    return events;
}
for (const [rate,out,offset,slot] of [[1024000,48000,0,0],[96000,44100,-540,2],[2400000,48000,750,1]]) {
    test('DMR · kompletter I/Q-Signalweg '+rate+' → '+out+' Hz, Versatz '+offset+' Hz, TS '+slot,()=>{
        const events=runCore(rate,out,offset,slot);
        const active=events.filter(e=>e.audible);
        assert.equal(active.length,30);
        assert.ok(active.every(e=>e.slot===(slot||1) && e.errors===0 && e.quality>75));
        for (const s of [1,2]) {
            const voice=events.filter(e=>e.slot===s && e.kind==='voice');
            assert.equal(voice.length,30);
            assert.ok(voice.every(e=>e.source===100+s && e.target===(s===1?9:262) && e.cc===1));
        }
    });
}

function feed(data,slot=0) {
    const d=new DmrDemo(data), dec=new DmrDecoder(48000), events=[];
    let peak=0;
    const input=Float32Array.from({length:Math.round(d.wave.length*1.25)+70},(_,i)=>d.wave[Math.floor(i*.8)%d.wave.length]);
    for (let i=0;i<input.length;i+=257) {
        const audio=dec.process(input.subarray(i,i+257),slot);
        peak=Math.max(peak,...audio);
        events.push(...dec.events);
    }
    return {events,peak};
}
test('DMR · Einstieg erst nach dem Rufkopf, Freigabe nach gepruefter eingebetteter LC',()=>{
    const {events,peak}=feed(demoBits().slice(6*288));
    assert.ok(events.some(e=>e.audible && e.source===101));
    assert.ok(!events.some(e=>e.audible && !e.source));
    assert.ok(peak>.02);
});
test('DMR · Geschuetzte Rufe bleiben stumm, DMO und Einzelruf werden erkannt',()=>{
    for (const privacy of [false,true]) {
        const lc=[3,0,privacy?64:0,0,0,12,0,0,34], parts=encodeEmbedded(lc);
        const guard=Array(24).fill(0);
        const bits=[...guard,...controlBurst(lc,1,7,7)];
        const voice=demoBits().slice(6*288+24,6*288+24+264);
        for (let i=0;i<5;i++) {
            bits.push(...Array(288).fill(0),...guard,...speechBurst(voice.slice(0,108).concat(voice.slice(156)),
                parts.slice(32*(i-1),32*i),7,i,privacy,6));
        }
        const {events,peak}=feed(bits);
        const speech=events.filter(e=>e.kind==='voice');
        assert.equal(speech.length,5);
        assert.ok(speech.every(e=>e.slot===2 && !e.group && e.cc===7 && e.source===34 && e.target===12 && e.privacy===privacy));
        if (privacy) assert.equal(peak,0);
        else assert.ok(speech.some(e=>e.audible));
    }
});
test('DMR · Rauschen und konstanter Traeger oeffnen keinen Sprachkanal',()=>{
    const decoder=new DmrDecoder(48000);
    let seed=5;
    for (let k=0;k<8;k++) {
        const noise=Float32Array.from({length:48000},()=>k===0?.1:(seed=seed*16807%2147483647)/1073741824-1);
        assert.ok(decoder.process(noise).every(x=>x===0));
        assert.deepEqual(decoder.events,[]);
    }
});
test('DMR · Relaisliste, Radioskala, Umschaltung auf Eingabe und Fenster',()=>{
    const all=JSON.parse(readFileSync(new URL('../public/repeaters.json',import.meta.url)));
    const rows=regionalStations([],all,['DE','FR','CH']);
    const relays=rows.filter(row=>row.format.split('/').includes('DMR'));
    assert.ok(relays.length>500 && relays.every(row=>stationMode(row)==='DMR' && row.width===12500));
    const query='F1ZBU DMR', [row]=matchingStations(rows,{query});
    const [hit]=dialEntries({min:433024999,max:433025001,country:'FR',plan:dialPlan('1','FR'),index:stationIndex(rows),query});
    assert.equal(hit.target.mode,'DMR');
    const input=toggleRepeater({hz:433025000,mode:'DMR',tunedStation:row});
    assert.equal(input.mode,'DMR');
    assert.equal(input.hz,431425000);
    assert.equal(defaultFilterWidth('DMR',input.hz),12500);
    assert.ok(receptionPanels('DMR',true,false).dmr);
    assert.ok(!receptionPanels('DMR',false,false).dmr);
    assert.ok(!receptionPanels('NBFM',true,false).dmr);
});

test('DMR · Favoriten behalten die Betriebsart und Filterbreite auch beim Bearbeiten',()=>{
    const preset={name:'DB0FRB',hz:439562500,mode:'DMR',rxBandwidth:12500};
    const [saved]=normalizeFavorites([preset]);
    assert.equal(saved.mode,preset.mode);
    assert.equal(saved.rxBandwidth,preset.rxBandwidth);
    const html=readFileSync(new URL('../src/index.html',import.meta.url),'utf8');
    assert.match(html.match(/<select id="favorite-mode".*?<\/select>/s)[0],/<option value="DMR">DMR<\/option>/);
});

test('DMR · Zeitschlitzwechsel waehrend eines laufenden Doppelrufs',()=>{
    const signal=new DmrDemo(), d=new DmrDecoder(48000);
    let at=0;
    for (const [select,expected] of [[0,1],[2,2],[1,1],[0,1]]) {
        const input=Float32Array.from({length:48000*.44},()=>signal.wave[Math.floor(.8*at++)%signal.wave.length]);
        const out=d.process(input,select);
        const heard=d.events.filter(e=>e.audible);
        assert.ok(heard.length>=4 && heard.every(e=>e.slot===expected));
        assert.ok(d.events.some(e=>e.slot!==expected && e.kind==='voice' && !e.audible));
        assert.ok(out.some(x=>Math.abs(x)>.01));
    }
});
