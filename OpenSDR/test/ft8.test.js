import test from 'node:test';
import assert from 'node:assert/strict';
import { AnalogCore } from '../src/analog-core.js';
import { DemoSource } from '../src/demo.js';
import { ft8Passband } from '../src/audio-filter-presets.js';
import { initFt8 } from '../src/ft8/view.js';
import { Ft4Decoder } from '../src/ft4/decoder.js';
import { Ft8Decoder } from '../src/ft8/decoder.js';
import { correctFt8 } from '../src/ft8/codec.js';
import { orderedDecode } from '../src/ft8/osd.js';
import { Ft8Calls, unpackFt8, messageFields } from '../src/ft8/message.js';
import { normalizeFavorites } from '../src/favorites.js';
import { normalizePreferences } from '../src/preferences.js';

// Unabhaengig erzeugte 79-Symbol-Folgen aus ft8_lib 9fec6ca3.
const cq = '3140652000001047506774623106034434703140652370156571262065600132377143453140652';
const reply = '3140652032247523545333351127462035513140652206424650512240356056122713063140652';
const free = '3140652207447147063336401773500017703140652646427306546072440503670130533140652';

function likelihoods(tones) {
    const data = tones.slice(7,36) + tones.slice(43,72);
    const bits = [...data].map(tone => '01326457'[tone]).map(n => (+n).toString(2).padStart(3,'0')).join('');
    return Float32Array.from(bits, bit => bit === '0' ? 5 : -5);
}

test('FT8 verbindet LDPC mit CRC, verwirft leere und ungueltige Rahmen', () => {
    // Korrekte LDPC-Paritaet ueber eine absichtlich falsche CRC.
    const badCrc = '3140652000000001045311305210550524123140652463517705364052565746543236173140652';
    assert.equal(correctFt8(likelihoods(badCrc)),null);
    assert.equal(orderedDecode(likelihoods(badCrc)),null);
    assert.equal(orderedDecode(new Float32Array(174)),null);
    const soft = likelihoods(reply);
    assert.equal(unpackFt8(correctFt8(soft)),'K1ABC DL2XYZ R-07');
    for (const pos of [0,5,21,32,55,77,102,120,143,169]) soft[pos] *= -1;
    assert.equal(unpackFt8(correctFt8(soft)),'K1ABC DL2XYZ R-07');
    assert.equal(correctFt8(soft.fill(1)),null);
    assert.equal(correctFt8(soft.fill(-1)),null);
});

test('FT8 rekonstruiert nach langem Schwund das gesamte Codewort samt Paritaet', () => {
    const expected = likelihoods(reply);
    const soft = expected.slice();
    // 21 schwache, falsch erkannte Symbole, dazu zwei einzelne Bitfehler.
    for (let i=0; i<63; i++) soft[i] *= -.003;
    for (const i of [102,118]) soft[i] *= -1;
    assert.equal(correctFt8(soft),null);
    const word = orderedDecode(soft);
    assert.deepEqual(word,Uint8Array.from(expected,x => x<0));
    assert.equal(unpackFt8(word),'K1ABC DL2XYZ R-07');
});

test('FT8 erkennt CQ, Sonderrufzeichen, Hash-Verweise, RR73, 73 und Telemetrie', () => {
    const calls = new Ft8Calls();
    const read = hex => unpackFt8(Uint8Array.from(BigInt('0x'+hex).toString(2).padStart(80,'0').slice(0,77),Number),calls);
    assert.equal(read('02cca99058b1009fa4c8'),'<...> R2RFE RR73');
    assert.equal(read('000000f1f2177188e460'),'CQ EA8/G5LSI');
    assert.equal(read('02cca99058b1009fa4c8'),'<EA8/G5LSI> R2RFE RR73');
    assert.equal(read('688942304def1a9fa508'),'DL1ABC K1ABC 73');
    assert.equal(read('688942304def1a9facc8'),'DL1ABC K1ABC +00');
    assert.equal(read('00000000000000000340'),'000000000000000001');
    const config = normalizePreferences({ mode:'FT8',controls:{bandwidth:3000} });
    assert.equal(config.mode,'FT8');
    assert.equal(config.controls.bandwidth,3000);
    assert.equal(normalizeFavorites([{name:'40 m',hz:7074000,mode:'FT8'}])[0].mode,'FT8');
});

// Numerische Pruefsignale mit unabhaengigen Startzeiten, Rauschen und
// absichtlich nicht auf dem FFT-Raster liegenden Grundfrequenzen.
function fixture(rate, signals, seconds = 15, duration = .16) {
    const samples = new Float32Array(Math.round(rate*seconds));
    let seed = 7463;
    for (let n = 0; n < samples.length; n++) {
        seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
        samples[n] = .25 * (seed/4294967296 - .5);
    }
    for (const [tones,hz,delay,gain] of signals) {
        let phase = .2;
        for (let i = 0; i < tones.length; i++) {
            const step = 2*Math.PI*(hz + Number(tones[i])/duration)/rate;
            for (let n = Math.round((delay+duration*i)*rate); n < Math.round((delay+duration*(i+1))*rate); n++) {
                phase += step;
                samples[n] += gain*Math.cos(phase);
            }
        }
    }
    return samples;
}

test('FT8 dekodiert mehrere Stationen nach beliebigem Start, ueber Paketgrenzen und in aufeinanderfolgenden Zeitfenstern', () => {
    const rate = 44100;
    const input = fixture(rate, [[cq,320.8,.29,.15],[reply,1122.3,.73,.11],[free,2833.4,1.08,.04]]);
    const decoder = new Ft8Decoder(rate);
    for (let slot = 0; slot < 2; slot++) {
        const messages = [];
        for (let i = 0; i < input.length; i += 1273) messages.push(...decoder.push(input.subarray(i,i+1273)));
        assert.deepEqual(messages.map(m => m.text),['CQ DX W1AW FN31','K1ABC DL2XYZ R-07','TNX BOB 73 GL']);
        assert.deepEqual(messages[0].calls,['W1AW']);
        assert.equal(messages[0].grid,'FN31');
        assert.deepEqual(messages[1].calls,['K1ABC','DL2XYZ']);
        assert.deepEqual(messages[2].calls,[]);
        for (const [i,msg] of messages.entries()) {
            assert.ok(Math.abs(msg.hz-[321,1122,2833][i]) < 4);
            assert.ok(Math.abs(msg.time-[.29,.73,1.08][i]-slot*15) < .08);
        }
    }
});

test('FT8 trennt zwei um nur 1 Hz versetzte Stationen und unterdrueckt doppelte Meldungen', () => {
    const input = fixture(12000, [[cq,1250,.4,.25],[reply,1251,.6,.035]]);
    const messages = new Ft8Decoder(12000).push(input);
    assert.deepEqual(messages.map(m => [m.hz,m.text]),[[1250,'CQ DX W1AW FN31'],[1251,'K1ABC DL2XYZ R-07']]);
});

test('FT8 unterdrueckt schwache Kopien bei 50 und 100 Hz Abstand, behaelt gleich starke Signale', () => {
    for (const [other,image] of [[1300,1150],[1350,1200]]) {
        const input = fixture(12000, [[cq,1250,.4,.24],[cq,other,.4,.22],[cq,image,.4,.02]]);
        const messages = new Ft8Decoder(12000).push(input);
        assert.deepEqual(messages.map(m => m.hz).sort((a,b) => a-b),[1250,other]);
    }
});

test('FT8 erkennt eine schwache Antwort im Rauschen', () => {
    const input = fixture(12000, [[reply,2143,.4,.007]]);
    const messages = new Ft8Decoder(12000).push(input);
    assert.equal(messages.length,1);
    assert.equal(messages[0].text,'K1ABC DL2XYZ R-07');
    assert.ok(Math.abs(messages[0].hz-2143) < 2);
});

test('FT8 nutzt die Nutzdaten bei angeschnittener erster oder letzter Synchronisation', () => {
    const input = fixture(12000, [[cq,886.7,.5,.1],[reply,1370,3.8,.12]],16).subarray(12000);
    const messages = new Ft8Decoder(12000).push(input);
    assert.deepEqual(messages.map(m => m.text),['CQ DX W1AW FN31','K1ABC DL2XYZ R-07']);
    assert.ok(Math.abs(messages[0].time+.5) < .04);
    assert.ok(Math.abs(messages[1].time-2.8) < .04);
});

test('FT8 produziert keine Meldungen aus einem Fragment, Stille oder Rauschen', () => {
    const decoder = new Ft8Decoder(12000);
    assert.deepEqual(decoder.push(fixture(12000,[[cq.slice(-3),661,0,.4]],2.13)),[]);
    assert.deepEqual(decoder.push(new Float32Array(15*12000)),[]);
    assert.deepEqual(decoder.push(fixture(12000,[])),[]);
});

test('Testsignal durchlaeuft I/Q, USB-Demodulator, Audiofilter und echten FT8-Decoder', async t => {
    t.mock.method(globalThis,'setTimeout',fn => fn());
    const source = new DemoSource(() => 'FT8');
    await source.setCenterFrequency(7074000);
    await source.setSampleRate(240000);
    await source.startReceiving();
    const core = new AnalogCore(), decoder = new Ft8Decoder(48000);
    const config = { rate:240000,outputRate:48000,controls:{},mode:{scheme:'USB',bandwidth:3000,squelch:0},
        filter:ft8Passband().filter,rdsEnabled:false };
    const messages = [];
    try {
        for (let i = 0; i < 68; i++) {
            source.nextAt = 0;
            const block = await source.readSamples(48000);
            messages.push(...decoder.push(core.process({block,config}).left));
        }
        assert.equal(messages.length,1);
        assert.equal(messages[0].text,'CQ DL1ABC JN38');
        assert.equal(messages[0].hz,1250);
    } finally { await source.close(); }
});

function makeFtView(t) {
    class Element extends EventTarget {
        children = [];
        dataset = {};
        style = {setProperty(k,v){this[k]=v;}};
        hidden = true;
        setAttribute(k,v) {this[k]=v;}
        querySelector() { return null; }
        replaceChildren() { this.children.length = 0; }
        append(...nodes) { this.children.push(...nodes); }
        insertBefore(node, before) {
            const index = before === null ? this.children.length : this.children.indexOf(before);
            assert.notEqual(index,-1);
            this.children.splice(index,0,node);
        }
        get firstElementChild() { return {remove: () => this.children.shift()}; }
        focus() {}
        get childElementCount() { return this.children.length; }
    }
    const before = { document:globalThis.document, window:globalThis.window };
    t.after(() => Object.assign(globalThis,before));
    globalThis.document = Object.assign(new Element(),{createElement:()=>new Element()});
    globalThis.window = new Element();
    const nodes = {}, $ = id => nodes[id] ??= new Element();
    const workers = [];
    let opened = 0;
    const stations = {};
    const view = initFt8({$,onStations:(mode,rows)=>{stations[mode]=rows;},onFirstText:()=>opened++,makeWorker(){
        const worker = {
            postMessage(data,transfer) { this.packet = structuredClone(data,{transfer}); },
            terminate() { this.terminated = true; },
            send() { this.onmessage({data:[{time:0,hz:1230,text:'CQ DL1ABC JN38',
                sender:'DL1ABC',grid:'JN38',calls:['DL1ABC']}]}); }
        };
        workers.push(worker);
        return worker;
    }});
    function send(index, ...lines) {
        const bits = new Uint8Array(77);
        bits[76] = 1;
        workers[index].onmessage({data:lines.map(text => ({text,time:0,hz:1200,...messageFields(text,bits)}))});
    }
    return {view,$,workers,stations,send,get opened(){return opened;}};
}

test('FT-Karte zeigt nur direkte Kontakte aus den gefilterten Meldungen', t => {
    const {view,$,send,stations} = makeFtView(t);
    const state = {mode:'FT4/FT8',hz:5357000,playing:true};
    view.sync(state,'kiwi');
    view.receive(new Float32Array(500),12000,false);
    send(1,'G1ABC DL1ABC -07','CQ DL1ABC JN38','CQ DX G1ABC IO91','CQ W1ABC FN31');
    assert.deepEqual(stations.FT8.map(s => s.contacts),[['G1ABC'],['DL1ABC'],[]]);
    const input = $('ft8-search');
    assert.equal(input.placeholder,'Filter …');
    const filter = value => {
        input.value = value;
        input.dispatchEvent(new Event('input'));
    };
    filter('CQ');
    assert.deepEqual(stations.FT8.map(s => s.contacts),[[],[],[]]);
    send(1,'DL1ABC G1ABC RR73','DL1ABC W1ABC R-10','DL1ABC <...> 73');
    send(0,'G1ABC F1ABC JN18');
    assert.deepEqual(stations.FT8.map(s => s.contacts),[[],[],[]]);
    assert.deepEqual(stations.FT4,[]);
    filter('  cq   g1abc ');
    assert.deepEqual(stations.FT8.map(s => s.sender),['G1ABC']);
    filter('FT4 CQ');
    assert.deepEqual(stations,{FT4:[],FT8:[]});
    filter('');
    assert.deepEqual(stations.FT8[0].contacts,['G1ABC','W1ABC']);
    assert.deepEqual(stations.FT8[2].contacts,['DL1ABC']);
    assert.deepEqual(stations.FT4[0].contacts,['G1ABC']);
    assert.deepEqual(stations.FT8[1].contacts,['DL1ABC','F1ABC']);
    $('ft8-menu').hidden = false;
    $('ft8-clear').dispatchEvent(new Event('click'));
    assert.deepEqual(stations,{FT4:[],FT8:[]});
    send(0,'G1ABC DL1ABC -04','CQ DL1ABC JN38','CQ G1ABC IO91',...Array(997).fill('CQ DX W1ABC FN31'));
    assert.deepEqual(stations.FT4[0].contacts,['G1ABC']);
    send(1,'CQ F1ABC JN18');
    assert.deepEqual(stations.FT4[0].contacts,[]);
    view.sync({...state,hz:7074000},'kiwi');
    assert.deepEqual(stations,{FT4:[],FT8:[]});
});

test('FT-Filter ergaenzt fehlende Locator aus dem Verlauf ohne fremde Kontakte oder doppelte Stationen', t => {
    const {view,$,send,stations} = makeFtView(t);
    view.sync({mode:'FT4/FT8',hz:5357000,playing:true},'kiwi');
    view.receive(new Float32Array(500),12000,false);
    send(1,'CQ DL1ABC JN38','CQ G1ABC IO91','DL1ABC G1ABC -07','G1ABC W1ABC FN31','CQ F1ABC JN18');
    const input = $('ft8-search');
    input.value = 'dl1abc';
    input.dispatchEvent(new Event('input'));
    assert.deepEqual(stations.FT8.map(s => [s.sender,s.grid,s.contacts]),[
        ['DL1ABC','JN38',['G1ABC']],['G1ABC','IO91',['DL1ABC']]
    ]);
    assert.equal($('ft8-status').textContent,'FT4 / FT8 · 2/5');
    send(0,'CQ G1ABC IO92','CQ DL1ABC JN39');
    assert.deepEqual(stations.FT4.map(s => [s.sender,s.grid]),[['DL1ABC','JN39'],['G1ABC','IO92']]);
    assert.deepEqual(stations.FT8.map(s => s.sender),['DL1ABC']);
    input.value = 'FT8 DL1ABC -07';
    input.dispatchEvent(new Event('input'));
    assert.equal($('ft8-status').textContent,'FT4 / FT8 · 1/7');
    assert.deepEqual(stations.FT4.map(s => s.sender).sort(),['DL1ABC','G1ABC']);
    assert.deepEqual(stations.FT8,[]);
    input.value = 'DL1ABC CQ';
    input.dispatchEvent(new Event('input'));
    assert.deepEqual(stations.FT4.map(s => [s.sender,s.contacts]),[['DL1ABC',[]]]);
    assert.deepEqual(stations.FT8.map(s => [s.sender,s.contacts]),[['DL1ABC',[]]]);
});

test('Nach Rufzeichenklick erscheint ein spaeter ausgefilterter Locator und entfaellt nach 1000 Meldungen', t => {
    const {view,$,send,stations} = makeFtView(t);
    view.sync({mode:'FT4/FT8',hz:5357000,playing:true},'kiwi');
    view.receive(new Float32Array(500),12000,false);
    send(1,'CQ DL1ABC JN38','G1ABC DL1ABC -04');
    const log = $('ft8-text');
    log.closest = () => log.children[0].children[1].children.find(node => node.className === 'ft-call');
    log.dispatchEvent(new Event('click'));
    assert.deepEqual(stations.FT8.map(s => s.sender),['DL1ABC']);
    send(1,'CQ G1ABC IO91');
    assert.equal(log.children[2].hidden,true);
    assert.deepEqual(stations.FT8.map(s => [s.sender,s.contacts]),[['DL1ABC',['G1ABC']],['G1ABC',['DL1ABC']]]);
    send(1,'G1ABC DL1ABC JN38',...Array(998).fill('CQ DX W1ABC FN31'));
    assert.equal(stations.FT8.length,2);
    send(1,'CQ F1ABC JN18');
    assert.deepEqual(stations.FT8.map(s => s.sender),['DL1ABC']);
    assert.equal($('ft8-status').textContent,'FT4 / FT8 · 1/1000');
});

test('FT-Rufzeichenklick filtert die Karte exakt und beruecksichtigt neue Meldungen', t => {
    const {view,$,workers,stations} = makeFtView(t);
    view.sync({mode:'FT4/FT8',hz:5357000,playing:true},'kiwi');
    view.receive(new Float32Array(500),12000,false);
    const log = $('ft8-text');
    workers[1].send();
    workers[0].onmessage({data:[{time:1,hz:900,text:'CQ DL1ABC/P JN39',
        sender:'DL1ABC/P',grid:'JN39',calls:['DL1ABC/P']}]});
    const button = log.children[0].children[1].children.find(node => node.className === 'ft-call');
    log.closest = selector => selector === '.ft-call' ? button : null;
    log.dispatchEvent(new Event('click'));
    assert.equal($('ft8-search').value,'DL1ABC');
    assert.deepEqual(stations.FT4,[]);
    workers[0].send();
    assert.deepEqual(stations.FT4.map(s => s.sender),['DL1ABC']);
    assert.equal($('ft8-status').textContent,'FT4 / FT8 · 2/3');
    log.dispatchEvent(new Event('click'));
    assert.equal($('ft8-search').value,'');
    assert.deepEqual(stations.FT4.map(s => s.sender),['DL1ABC','DL1ABC/P']);
});

test('Kartenklick wechselt den exakten Rufzeichenfilter und hebt ihn beim zweiten Klick wieder auf', t => {
    const {view,$,send,stations} = makeFtView(t);
    view.sync({mode:'FT4/FT8',hz:5357000,playing:true},'kiwi');
    view.receive(new Float32Array(500),12000,false);
    send(1,'CQ DL1ABC JN38','DL1ABC G1ABC IO91','CQ DL1ABC/P JN39');
    send(0,'G1ABC F1ABC JN18');
    const input = $('ft8-search');
    const visible = () => $('ft8-text').children.map(row => !row.hidden);
    assert.equal(view.selectCall('DL1ABC'),'DL1ABC');
    assert.equal(input.value,'DL1ABC');
    assert.deepEqual(visible(),[true,true,false,false]);
    assert.deepEqual(stations.FT4,[]);
    assert.equal(view.selectCall('G1ABC'),'G1ABC');
    assert.deepEqual(visible(),[false,true,false,true]);
    assert.equal(view.selectCall('G1ABC'),undefined);
    assert.equal(input.value,'');
    assert.deepEqual(visible(),[true,true,true,true]);
    input.value = '  dl1abc  ';
    input.dispatchEvent(new Event('input'));
    assert.deepEqual(visible(),[true,true,true,false]);
    assert.equal(view.selectCall('DL1ABC'),undefined);
    assert.equal(input.value,'');
    view.selectCall('DL1ABC/P');
    assert.deepEqual(visible(),[false,false,true,false]);
    view.selectCall('');
    assert.deepEqual(visible(),[true,true,true,true]);
});

test('FT-Liste sortiert beide Decoder nach UTC-Sekunde und Hz, auch ueber Mitternacht und bei spaeten Antworten', t => {
    const {view,$,workers,stations} = makeFtView(t);
    t.mock.method(Date,'now',() => Date.UTC(2026,0,2,0,0,0,1));
    view.sync({mode:'FT4/FT8',hz:5357000,playing:true},'kiwi');
    view.receive(new Float32Array(12),12000,false);
    const cq = (time,hz,grid) => ({time,hz,text:'CQ DL1ABC '+grid,sender:'DL1ABC',grid,calls:['DL1ABC']});
    workers[1].onmessage({data:[cq(0.1,1800,'JN38'),cq(-0.2,1100,'JN37')]});
    workers[0].onmessage({data:[cq(0.9,750,'JN39'),cq(0.5,1800,'JN41')]});
    const log = $('ft8-text');
    const lines = () => log.children.map(row => {
        const [tag,details] = row.children[0].children;
        return tag.textContent+' '+details.trim().replace(/ +/g,' ');
    });
    assert.deepEqual(lines(),[
        'FT8 23:59:59 UTC 1100 Hz','FT4 00:00:00 UTC 750 Hz',
        'FT8 00:00:00 UTC 1800 Hz','FT4 00:00:00 UTC 1800 Hz'
    ]);
    assert.equal(stations.FT8[0].grid,'JN38');
    workers[0].onmessage({data:Array.from({length:996},(_,i) => cq(i+1,800,'JN42'))});
    workers[1].onmessage({data:[cq(-5,400,'JN31')]});
    assert.equal(log.childElementCount,1000);
    assert.equal(lines()[0],'FT8 23:59:59 UTC 1100 Hz');
    assert.equal(stations.FT8[0].grid,'JN38');
    workers[1].onmessage({data:[cq(997,1500,'JN43')]});
    assert.equal(log.childElementCount,1000);
    assert.equal(lines()[0],'FT4 00:00:00 UTC 750 Hz');
    assert.equal(lines().at(-1),'FT8 00:16:37 UTC 1500 Hz');
});

test('Beide FT-Decoder verwerfen veraltete Antworten nach Luecken, Abstimmen und Stopp', t => {
    const f = makeFtView(t);
    const {view,$,workers} = f;
    const state = {mode:'FT4/FT8',hz:7048700,playing:true};
    const pcm = new Float32Array(500);
    const receive = (gap = false) => {
        view.receive(pcm,48000,gap);
        const pair = workers.slice(-2);
        assert.deepEqual(pair.map(w=>w.packet.mode),['FT4','FT8']);
        return pair;
    };
    const stale = pair => {
        for (const worker of pair) {
            assert.equal(worker.terminated,true);
            worker.send();
        }
    };
    view.sync(state,'kiwi');
    const first = receive();
    assert.equal(pcm.length,500);
    first.forEach(w=>w.send());
    assert.equal(f.opened,1);
    view.sync(state,'kiwi');
    assert.deepEqual(receive(),first);
    const afterGap = receive(true);
    stale(first);
    assert.equal($('ft8-text').childElementCount,2);
    view.sync({...state,hz:14074000},'kiwi');
    stale(afterGap);
    assert.equal($('ft8-text').childElementCount,0);
    const tuned = receive();
    tuned[1].send();
    assert.equal(f.opened,2);
    view.sync({...state,hz:14074000,playing:false},'kiwi');
    view.receive(pcm,48000,false);
    stale(tuned);
    assert.equal(workers.length,6);
    assert.equal($('ft8-text').childElementCount,1);
    view.sync({...state,mode:'FT4',hz:7047500},'kiwi');
    const restarted = receive();
    assert.equal($('ft8-text').childElementCount,0);
    const search = $('ft8-search');
    search.value = ' CQ    jn39 ';
    search.dispatchEvent(new Event('input'));
    restarted[0].send();
    assert.equal($('ft8-text').children[0].hidden,true);
    search.value = ' dl1    jn38 ';
    search.dispatchEvent(new Event('input'));
    assert.equal($('ft8-text').children[0].hidden,false);
    view.sync({...state,mode:'USB',hz:7047500},'kiwi');
    view.receive(pcm,48000,false);
    stale(restarted);
    assert.equal(workers.length,8);
});

// Unabhaengige FT4-Symbolfolgen aus ft8_lib 9fec6ca3 einschliesslich der Randtoene.
const ft4Cq = '001321033112330313112221020001330210230103123330103232220003001013123101122302032100222322333203212132010';
const ft4Reply = '001321002230213332312221001302221210233330111031013323021003012120123101222102222312330022011032103232010';

test('FT4 erkennt mehrere Stationen pro 7,5 s auch ueber Paket- und Ringpuffergrenzen', () => {
    for (const rate of [12000,48000]) {
        const decoder = new Ft4Decoder(rate);
        const input = fixture(rate,[[ft4Cq,595.6,.31,.16],[ft4Reply,1801.4,.52,.085]],7.5,.048);
        for (let slot = 0; slot < 2; slot++) {
            const decoded = [];
            for (let i=0; i<input.length; i+=1273) decoded.push(...decoder.push(input.subarray(i,i+1273)));
            const [a,b] = decoded.sort((l,r)=>l.hz-r.hz);
            assert.deepEqual(decoded.map(m=>m.text),['CQ DL1ABC JN38','K1ABC DL2XYZ R-07']);
            assert.equal(a.sender,'DL1ABC');
            assert.equal(a.grid,'JN38');
            assert.deepEqual(b.calls,['K1ABC','DL2XYZ']);
            assert.equal(b.grid,undefined);
            assert.ok(Math.abs(a.hz-595.6)<3 && Math.abs(b.hz-1801.4)<3);
            assert.ok(Math.abs(a.time-slot*7.5-.31)<.04);
        }
    }
});

test('FT4 erzeugt bei krummer KiwiSDR-Abtastrate keine dekodierbaren Spiegelbilder', () => {
    for (const rate of [11999,11998.904748]) {
        const input = fixture(rate,[[ft4Cq,596,.5,.5]],7.5,.048);
        // Schmal gefilterter Empfang: ausserhalb des Durchlassbereichs
        // kann schon ein schwaches Abbild ueber dem Rauschpegel liegen.
        for (let pass = 0; pass < 4; pass++) {
            const prev = input.slice();
            for (let i = 10; i < input.length; i++) {
                let sum = 0;
                for (let j = 0; j < 10; j++) sum += prev[i-j];
                input[i] = sum / 10;
            }
        }
        const decoder = new Ft4Decoder(rate), decoded = [];
        for (let i=0; i<input.length; i+=512) decoded.push(...decoder.push(input.subarray(i,i+512)));
        assert.deepEqual(decoded.map(m=>[m.text,m.hz]),[['CQ DL1ABC JN38',596]]);
    }
});

test('FT4 verwirft Stille, Rauschen und reine FT8-Signale', () => {
    const decoder = new Ft4Decoder(12000);
    assert.deepEqual(decoder.push(new Float32Array(90000)),[]);
    assert.deepEqual(decoder.push(fixture(12000,[],7.5)),[]);
    assert.deepEqual(decoder.push(fixture(12000,[[cq,1250,.3,.2]])),[]);
});

test('Gemeinsame Betriebsart behaelt Frequenz und Bandbreite in Einstellungen und Favoriten', () => {
    const mode = 'FT4/FT8', hz = 7048700;
    const config = normalizePreferences({mode,hz,controls:{bandwidth:3000}});
    assert.equal(config.mode,mode);
    assert.equal(config.hz,hz);
    assert.equal(config.controls.bandwidth,3000);
    const preset = {name:'40 m',hz,mode};
    assert.deepEqual(normalizeFavorites([preset]),[preset]);
});

test('60 m verteilt denselben Audioblock an beide Worker und unterscheidet die Betriebsarten in Liste, Filter und Karte', t => {
    const f = makeFtView(t);
    const {view,$,workers,stations} = f;
    const state = {mode:'FT8',hz:5357000,playing:true};
    const pcm = Float32Array.of(.1,-.2,.3);
    const input = $('ft8-search'), log = $('ft8-text');
    view.sync(state,'kiwi');
    view.receive(pcm,12000,false);
    assert.deepEqual(workers.map(w=>w.packet.mode),['FT4','FT8']);
    assert.equal(pcm.length,3);
    for (const w of workers) assert.deepEqual(w.packet.samples,pcm);
    assert.notEqual(workers[0].packet.samples.buffer,workers[1].packet.samples.buffer);
    workers[1].send();
    workers[0].send();
    assert.equal(f.opened,1);
    assert.deepEqual(log.children.map(row=>row.children[0].children[0].textContent),['FT8','FT4']);
    assert.deepEqual(stations.FT4,[{...stations.FT8[0],mode:'FT4'}]);
    assert.equal(stations.FT8[0].mode,'FT8');
    assert.equal(stations.FT8[0].hz,5358230);
    input.value = 'ft4  JN38';
    input.dispatchEvent(new Event('input'));
    assert.deepEqual(log.children.map(row=>row.hidden),[true,false]);
    assert.deepEqual(stations.FT8,[]);
    assert.equal(stations.FT4[0].sender,'DL1ABC');
    view.sync({...state,mode:'FT4'},'kiwi');
    view.receive(pcm,12000,false);
    assert.equal(workers.length,2);
    assert.equal(log.childElementCount,2);
    view.receive(pcm,12000,true);
    assert.ok(workers.slice(0,2).every(w=>w.terminated));
    workers[0].send();
    assert.equal(log.childElementCount,2);
    view.sync({...state,hz:7074000},'kiwi');
    assert.ok(workers.every(w=>w.terminated));
    view.receive(pcm,12000,false);
    assert.equal(workers.length,6);
    assert.deepEqual(workers.slice(4).map(w=>w.packet.mode),['FT4','FT8']);
    workers[3].send();
    assert.equal(log.childElementCount,0);
});

test('Gemischtes 60-m-I/Q-Testsignal liefert ueber USB und Audiofilter zwei FT4-Meldungen und eine FT8-Meldung', async t => {
    t.mock.method(globalThis,'setTimeout',fn=>fn());
    const hz = 5357000;
    const source = new DemoSource(()=>'FT4/FT8');
    await source.setCenterFrequency(hz);
    await source.setSampleRate(240000);
    await source.startReceiving();
    const core = new AnalogCore(), sync4 = [], sync8 = [];
    const ft4 = new Ft4Decoder(48000, value => sync4.push(value));
    const ft8 = new Ft8Decoder(48000, value => sync8.push(value));
    const config = {rate:240000,outputRate:48000,controls:{},mode:{scheme:'USB',bandwidth:3000,squelch:0},
        filter:ft8Passband().filter,rdsEnabled:false};
    const fast = [], slow = [];
    try {
        for (let i=0; i<75; i++) {
            source.nextAt = 0;
            const block = await source.readSamples(48000);
            const audio = core.process({block,config}).left;
            fast.push(...ft4.push(audio));
            slow.push(...ft8.push(audio));
        }
    } finally { await source.close(); }
    assert.ok(sync4.some(m => Math.abs(m.hz - 750) <= 2));
    assert.ok(sync8.some(m => Math.abs(m.hz - 1800) <= 2));
    assert.deepEqual(fast.map(m=>[m.text,m.hz]),[['K1ABC DL2XYZ R-07',750],['K1ABC DL2XYZ R-07',750]]);
    assert.deepEqual(slow.map(m=>[m.text,m.hz]),[['CQ DL1ABC JN38',1800]]);
});

test('FT-Synchronqualitaet reagiert vor der ersten Meldung auf die Tonfolge und nicht auf einen Dauertraeger', () => {
    const rate = 12000;
    for (const [Decoder, signal, duration, hz] of [[Ft4Decoder,ft4Cq,.048,750],[Ft8Decoder,cq,.16,1800]]) {
        const measures = [];
        const receive = pcm => new Decoder(rate, value=>measures.push(value)).push(pcm);
        for (const pcm of [new Float32Array(3*rate),fixture(rate,[],3),fixture(rate,[['0'.repeat(19),1250,0,.4]],3)]) {
            assert.deepEqual(receive(pcm),[]);
            assert.equal(measures.length,0);
        }
        const partial = fixture(rate,[[signal,hz,.5,.4]],3,duration);
        assert.deepEqual(receive(partial),[]);
        const best = measures.sort((a,b)=>b.percent-a.percent)[0];
        assert.ok(best.percent > 70 && best.percent <= 100);
        assert.ok(Math.abs(best.hz-hz) <= 2);
    }
});

test('FT-Kopfleiste zeigt den besten aktuellen Sync und verwirft alte Messungen bei Luecke, Stopp und Frequenzwechsel', t => {
    const f = makeFtView(t);
    const {view,$,workers} = f;
    const meter = $('ft8-quality'), state = {mode:'FT4/FT8',hz:5357000,playing:true};
    const pcm = new Float32Array(500);
    let elapsed = 0;
    t.mock.method(performance,'now',()=>elapsed);
    t.mock.timers.enable({apis:['setTimeout']});
    const sync = (worker,percent,hz) => worker.onmessage({data:{quality:{percent,hz}}});
    view.sync(state,'kiwi');
    view.receive(pcm,12000,false);
    sync(workers[0],91,751);
    elapsed = 2000;
    t.mock.timers.tick(2000);
    sync(workers[1],67,1801);
    assert.equal(meter.textContent,'91 %');
    assert.equal(meter.style['--rate-fill'],'91%');
    assert.equal(meter.dataset.helpDetail,'FT4 · 751 Hz');
    assert.equal(f.opened,0);
    assert.equal($('ft8-text').childElementCount,0);
    elapsed = 8000;
    t.mock.timers.tick(6000);
    assert.equal(meter.dataset.helpDetail,'FT8 · 1801 Hz');
    assert.equal(meter['aria-valuenow'],'67');
    elapsed = 10000;
    t.mock.timers.tick(2000);
    assert.equal(meter.textContent,'0 %');
    sync(workers[1],70,1800);
    view.receive(pcm,12000,true);
    sync(workers[1],99,1800);
    assert.equal(meter.textContent,'0 %');
    sync(workers.at(-1),75,1600);
    view.sync({...state,hz:7074000},'kiwi');
    assert.equal(meter.textContent,'0 %');
    view.receive(pcm,12000,false);
    sync(workers.at(-1),80,1600);
    view.sync({...state,hz:7074000,playing:false},'kiwi');
    assert.equal(meter.textContent,'0 %');
    assert.equal(meter.dataset.helpDetail,'');
});
