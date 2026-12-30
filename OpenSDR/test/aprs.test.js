import test from 'node:test';
import assert from 'node:assert/strict';
import { AprsDecoder } from '../src/aprs/decoder.js';
import { parseFrame, parseAprs } from '../src/aprs/packet.js';
import { aprsChannels, aprsScheme, aprsBaud, aprsWidth } from '../src/aprs/channels.js';
import { AprsDemo, aprsBits } from '../src/aprs/demo.js';
import { AprsPositions, aprsInfo, initAprs } from '../src/aprs/view.js';
import { AnalogCore } from '../src/analog-core.js';
import { aprsPassband } from '../src/audio-filter-presets.js';
import { stationMode, stationWidth, stationMatcher, stationCovers } from '../src/stations.js';
import { stationHelp, stationModeLabel } from '../src/station-view.js';
import { dialPlan, dialEntries, localStationRows } from '../src/radio-dial-data.js';
import { defaultFilterWidth } from '../src/bandwidth.js';
import { kiwiFm, kiwiProfile } from '../src/kiwi-profiles.js';
import { kiwiTuning } from '../src/kiwi-client.js';

const payload='!4756.80N/00735.00E>090/021/A=001000Test';
const decode=text=>parseAprs('TEST-9','APRS',text);
const near=(a,b,tolerance=.00001)=>assert.ok(Math.abs(a-b)<tolerance,a+' / '+b);

test('APRS im Verzeichnis, in der Radioskala und im KiwiSDR-Filter',()=>{
    const opts={country:'DE',region:'1',data:[]};
    const rows=localStationRows(opts).filter(stationMatcher('APRS'));
    const plan=dialPlan('1','DE');
    assert.equal(rows.length,17);
    for(const channel of aprsChannels) {
        const hz=Math.round(channel.khz*1000), scheme=channel.scheme;
        const row=rows.find(r=>r.khz===channel.khz);
        assert.equal(stationMode(row),'APRS');
        assert.equal(stationModeLabel(row),'APRS');
        assert.match(stationHelp(row),/APRS · (?:FM · 1200|[LU]SB · 300) Bd/);
        assert.equal(stationWidth(row),channel.width);
        assert.equal(defaultFilterWidth('APRS',hz),channel.width);
        assert.equal(aprsScheme(hz),scheme);
        assert.equal(stationCovers(row,hz),true);
        const mid=hz+(scheme==='LSB'?-1700:scheme==='USB'?1700:0);
        const list=dialEntries({...opts,plan,min:mid-10,max:mid+10,query:'APRS'}).flatMap(g=>g.choices);
        assert.ok(list.some(c=>c.target.mode==='APRS' && c.target.hz===hz),String(hz));
    }
    const both=dialEntries({...opts,plan,min:432499999,max:432500001}).flatMap(g=>g.choices);
    for (const mode of ['SSTV','APRS']) assert.ok(both.some(c=>c.target.mode===mode));
    assert.match(kiwiTuning(10147600,'APRS',3000),/^SET mod=usb .*freq=10147\.600$/);
    assert.match(kiwiTuning(14103000,'APRS',3000),/^SET mod=lsb low_cut=-3000 /);
    assert.ok(kiwiFm({mode:'APRS',hz:29250000}));
    assert.ok(!kiwiFm({mode:'APRS',hz:10147600}));
    assert.equal(kiwiProfile({squelch:88},'APRS').squelch,88);
    assert.match(kiwiTuning(29250000,'APRS',12500),/^SET mod=nbfm /);
});

test('APRS Position, Zeitzusatz, Kurs und Hoehe, Nachrichten, Status und Weiterleitung',()=>{
    for (const row of [decode(payload),decode('@292345z'+payload.slice(1))]) {
        near(row.lat,47+56.8/60);
        near(row.lon,7+35/60);
        near(row.speed,38.892);
        near(row.altitude,304.8);
        assert.equal(row.track,90);
        assert.match(aprsInfo({...row,at:0,quality:78}),/39 km\/h · 90° · 305 m/);
    }
    assert.equal(decode(':TEST1    :Hallo').message,'TEST1 · Hallo');
    assert.equal(decode('>Online').message,'Online');
    assert.equal(decode('}TEST2>APRS,WIDE1-1:'+payload).source,'TEST2');
    assert.ok(decode('!4756.  N/00735.  E>').approx);
    assert.equal(decode('!4761.80N/00735.00E>').lat,undefined);
    assert.equal(decode('!4756.80N/20735.00E>').lon,undefined);
    assert.equal(decode('!4756.  N/00735.00E>').lat,undefined);
});

test('APRS komprimierte Position, Mic-E und NMEA mit Pruefsumme',()=>{
    // Beispielkoordinaten der APRS-Spezifikation.
    const short=decode('!/5L!!<*e7>7P[');
    near(short.lat,49.5);
    near(short.lon,-72.75);
    assert.equal(short.track,88);
    const mic=parseAprs('TEST1','TWU6P0',String.fromCharCode(96,35,63,28,30,38,118)+'>/');
    near(mic.lat,-47-56/60);
    near(mic.lon,107+35/60);
    assert.equal(mic.track,90);
    const gps='$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47';
    near(decode(gps).lat,48.1173);
    assert.equal(decode(gps.slice(0,-1)+'0').lat,undefined);
});

test('AX.25 mit zwei Digipeatern, SSID, H-Bit und UI/PID-Pruefung',()=>{
    const data=Uint8Array.from(Buffer.from('82a0a4a64040e0a88aa6a8624072ae92888a6240e2ae92888a64406303f0'+Buffer.from(payload).toString('hex'),'hex'));
    const row=parseFrame(data);
    assert.equal(row.source,'TEST1-9');
    assert.equal(row.path,'WIDE1-1*,WIDE2-1');
    assert.ok(row.lat);
    data[28]=0x44;
    assert.equal(parseFrame(data),undefined);
    data[28]=3;
    data[29]=0xcf;
    assert.equal(parseFrame(data),undefined);
});

test('APRS-Karte behaelt nur gemeldete Punkte, entfernt alte Positionen und geloeschte Objekte',()=>{
    const model=new AprsPositions();
    const add=(text,at)=>model.add({...decode(text),at});
    add(payload,0);
    add(payload,10);
    add('>Online',20);
    assert.equal(model.rows()[0].trail.length,1);
    add(payload.replace('56.80','56.99'),1000);
    assert.equal(model.rows()[0].trail.length,2);
    add(';TEST     *292345z'+payload.slice(1),2000);
    assert.equal(model.rows().length,2);
    add(';TEST     _292346z'+payload.slice(1),3000);
    assert.equal(model.rows().length,1);
    add(')ITEM!'+payload.slice(1),4000);
    assert.equal(model.rows()[0].name,'ITEM');
    add(')ITEM_',5000);
    model.expire(3600100);
    assert.equal(model.rows()[0].trail.length,1);
    model.expire(3601001);
    assert.equal(model.rows().length,0);
});

function tones(bits,rate,baud) {
    let phase=1.5,seed=12;
    return Float32Array.from({length:Math.floor(bits.length*rate/baud)},(_,i)=>{
        const high=bits[Math.floor(i*baud/rate)];
        phase+=2*Math.PI/rate*(baud===300 ? high?1800:1600 : high?2200:1200);
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        return -Math.sin(phase)*(high ? .5 : .8)+.22*(seed/2**32-.5);
    });
}
test('APRS-Audio in wechselnden Blocklaengen, Tonasymmetrie, Rauschen und defekte FCS',()=>{
    for (const [rate,baud] of [[12000,300],[44100,1200],[48000,1200],[24000,300]]) {
        const rows=[],decoder=new AprsDecoder(rate,baud,m=>rows.push(m));
        const bits=aprsBits('TEST1-9',payload+'~~~~');
        const bad=bits.slice();
        bad[bad.length-30]^=1;
        const data=tones([...bad,...bits,...bits],rate,baud);
        for(let i=0;i<data.length;i+=317) decoder.push(data.subarray(i,i+317));
        assert.deepEqual(rows.map(m=>m.source),['TEST1-9','TEST1-9']);
        assert.ok(rows.every(m=>m.quality>45 && m.quality<=100 && m.lat));
    }
});
test('APRS-Testsignal als I/Q durch FM, USB und LSB, einschliesslich Audiofilter',()=>{
    for (const frequency of [144800000,10147600,14103000]) {
        const rate=240000,outputRate=48000,scheme=aprsScheme(frequency),rows=[];
        const demo=new AprsDemo(frequency), core=new AnalogCore();
        const decoder=new AprsDecoder(outputRate,aprsBaud(frequency),m=>rows.push(m));
        const config={rate,outputRate,controls:{},mode:{scheme,bandwidth:aprsWidth(frequency),maxF:6250,squelch:0},filter:aprsPassband().filter,rdsEnabled:false};
        for(let i=0;i<rate*2.7;i+=8192) {
            const I=new Float32Array(8192),Q=new Float32Array(8192);
            demo.read(I,Q,rate);
            decoder.push(core.process({block:{I,Q,frequency},config}).left);
        }
        assert.equal(rows.length,1,scheme);
        assert.equal(rows[0].source,'TEST1-9');
        near(rows[0].lat,47+56.8/60);
    }
});

test('APRS-Fenster trennt Test und Empfang und verwirft Pakete mit Audioluecken',()=>{
    const doc={createElement:()=>new Element()};
    class Element extends EventTarget {
        dataset={}; ownerDocument=doc; style={setProperty(){}}; children=[];
        setAttribute(k,v) {this[k]=v;}
        prepend(node) {this.children.unshift(node);}
        append(node) {this.children.push(node);}
        replaceChildren() {this.children=[];}
        get childElementCount() {return this.children.length;}
    }
    const elements={}, $=id=>elements[id]??=new Element();
    let markers,selected,opened=0;
    const view=initAprs({$,reveal:()=>opened++,updateMap:rows=>markers=rows,openMap:r=>selected=r});
    const state={playing:true,mode:'APRS',hz:144800000};
    const audio=tones(aprsBits('TEST1-9',payload),24000,1200);
    try {
        view.sync(state,'demo');
        view.receive(audio,24000,0);
        assert.equal(markers.length,1);
        assert.equal($('aprs-list').childElementCount,1);
        $('aprs-list').children[0].dispatchEvent(new Event('click'));
        assert.equal(selected.source,'TEST1-9');
        view.sync(state,'demo',false);
        assert.equal(markers.length,0);
        view.sync(state,'usb');
        assert.equal(opened,2);
        const mid=Math.floor(audio.length/2);
        view.receive(audio.subarray(0,mid),24000,0);
        view.receive(audio.subarray(mid),24000,1);
        assert.equal($('aprs-list').childElementCount,0);
        view.receive(audio,24000,1);
        assert.equal(markers.length,1);
        view.sync({...state,hz:10147600},'usb');
        assert.equal(markers.length,0);
        assert.equal($('aprs-channel').textContent,'USB · 300 Bd');
    } finally { view.sync(state,'usb',false); }
});
