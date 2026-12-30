import { isCatalog } from '../src/amateur.js';
import { stationWindow } from '../src/radio-dial-data.js';
import { createStationList } from '../src/station-list.js';
import { digitalSources, inStationRange, matchingStations } from '../src/stations.js';
import { sortStations, stationCells, stationCount } from '../src/station-view.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DigitalPassband } from '../src/digital-passband.js';
import { runInNewContext } from 'node:vm';
import { DvbVideo } from '../src/dvb/video.js';
import { DvbPlayback } from '../src/dvb/playback.js';
import { DabPcm } from '../src/dab.js';
import { t, tr, locale } from '../src/i18n.js';
import { channels, DVB_RATE } from '../src/dvb/channels.js';
import { DvbReceiver } from '../src/dvb/terrestrial.js';
import { normalizePreferences } from '../src/preferences.js';
import { element } from './helpers/element.js';

const source = name => readFileSync(new URL('../src/dvb/'+name+'.js',import.meta.url),'utf8').replace(/^import .*$/gm,'');

function fixture(origin=474e6,kind='sdrplay',found={}) {
    const fields = new Map(), timers = new Set(), tuned = [], workers = [], decoders = [];
    const make = () => Object.assign(element(), {
        style:{}, value:'', addEventListener(type,fn) { this[type]=fn; },
        add(item) { this.children.push(item); }, append(item) { this.children.push(item); },
        getContext:()=>({ clearRect() {}, drawImage() {} })
    });
    const $ = id => { if (!fields.has(id)) fields.set(id,make()); return fields.get(id); };
    class Worker {
        messages=[];
        postMessage(data) { this.messages.push(data); }
        terminate() { this.closed=true; }
        send(data) { this.onmessage({data}); }
    }
    const init = runInNewContext(source('view').replace('export function','function')+'\ninitDvb',{
        channels, DVB_RATE, performance, DvbVideo, DvbPlayback, DabPcm, locale, t, tr, console:{ warn() {}, error() {} },
        byId:$, document:{ getElementById:$, createElement:make },
        Option:function(text,value) { this.text=text; this.value=String(value); },
        RfWorker:class extends Worker { constructor(){ super(); workers.push(this); } },
        DecoderWorker:class extends Worker { constructor(){ super(); decoders.push(this); } },
        OpenSDRDab:{codecs:{}}, MessageChannel:class { port1={}; port2={}; },
        setTimeout(fn,ms) { assert.ok(ms<=2000); timers.add(fn); return fn; },
        clearTimeout(fn) { timers.delete(fn); }
    });
    const view=init({ player:{sampleRate:48000,reset(){}}, source:()=>kind, found,
        persist(){}, refresh(){}, tune:async hz=>{
            tuned.push(hz);
            view.setFrequency(hz,true);
            if (hz===482e6) return new Promise(()=>{});
            if (hz===490e6) throw Error('USB');
        }
    });
    view.setMode(true,origin,false);
    view.setSampleRate(DVB_RATE);
    view.setRunning(true);
    return {view,$,timers,tuned,workers,decoders,search:()=>$('dvb-search').click()};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('DVB-Suchlauf erreicht K48 trotz Rueckstau, haengender Abstimmung, Ablehnung und Workerfehler',async()=>{
    const {view,$,timers,tuned,workers,decoders,search}=fixture();
    const done=search();
    for (const [i,c] of channels.entries()) {
        assert.equal(tuned[i],c.hz);
        assert.equal(timers.size,1);
        assert.equal(decoders.length,1);
        const worker=workers.at(-1);
        assert.equal(worker.messages[0].scan,true);
        assert.equal($('dvb-channel').disabled,true);
        if (!i) {
            const I=new Float32Array(400000);
            for (let j=0;j<20;j++) view.receiveSamples({frequency:c.hz,I,Q:I});
            assert.equal(worker.messages.length,11);
            worker.send({consumed:4000000});
            view.receiveSamples({frequency:c.hz,I,Q:I});
            assert.equal(worker.messages.at(-1).discontinuity,true);
        }
        if (i) workers.at(-2).send({detected:'DVB-T'});
        if (i===3) worker.onerror(Error('Worker'));
        else if (i===4 || i===27) worker.send({detected:i===4?'DVB-T':'DVB-T2'});
        else if (i!==2) [...timers][0]();
        await tick();
    }
    await done;
    assert.equal(timers.size,0);
    assert.deepEqual(tuned,[...channels.map(c=>c.hz),506e6]);
    assert.deepEqual(Array.from(view.found.sdrplay),[506e6,690e6]);
    assert.match($('dvb-channel').children[2].text,/DVB-T2$/);
    const saved=normalizePreferences({dvbChannels:JSON.parse(JSON.stringify(view.found))}).dvbChannels;
    assert.deepEqual(saved.standards,{'506000000':'DVB-T','690000000':'DVB-T2'});
    assert.equal($('dvb-channel').disabled,false);
    assert.equal($('dvb-progress').hidden,true);
    assert.equal(decoders.length,2);
    assert.ok(workers.slice(0,-1).every(w=>w.closed));
});

test('Abbruch stellt Kanal und Programm wieder her, spaete Treffer bleiben wirkungslos',async()=>{
    const {view,$,timers,tuned,workers,search}=fixture(690e6);
    view.select(31);
    view.found.sdrplay=[690e6];
    const done=search();
    workers.at(-1).send({detected:'DVB-T'});
    await tick();
    const old=workers.at(-1);
    await search();
    old.send({detected:'DVB-T2'});
    await done;
    assert.deepEqual(tuned,[474e6,482e6,690e6]);
    assert.equal($('dvb-service').value,'31');
    assert.deepEqual(view.found.sdrplay,[690e6]);
    assert.equal(timers.size,0);
    assert.equal(view.origin(),undefined);
});

test('USB-Luecken lassen die geoeffnete Kanalauswahl und Worker bestehen',()=>{
    const {view,$,workers}=fixture();
    const options=$('dvb-channel').children;
    const I=new Float32Array(128);
    for (let n=0;n<12;n++) {
        view.receiveSamples({frequency:474e6,I,Q:I,data:{rspGaps:n}});
        view.choices();
        assert.equal(workers.at(-1).messages.at(-1).discontinuity,n!==0);
        assert.equal($('dvb-channel').children,options);
        assert.equal($('dvb-channel').value,'474000000');
    }
    assert.equal(workers.length,1);
});

test('DVB-Testsignal startet die Wiedergabe auch auf demselben Kanal erneut',async()=>{
    const {view,decoders,search}=fixture(474e6,'demo');
    const done=search();
    decoders.at(-1).send({rows:[{id:1,label:'Test',video:'MPEG-2'}],id:1});
    await done;
    assert.deepEqual(Array.from(view.found.demo),[474e6]);
    assert.equal(decoders.length,3);
    assert.equal(decoders.at(-1).messages[0].demo,true);
});

test('Suchworker erkennt das DVB-T2-I/Q-Signal automatisch trotz alter manueller Standardwahl',()=>{
    const bytes=readFileSync(new URL('./fixtures/dvbt2-16k.iq8',import.meta.url));
    const re=new Float32Array(3400+bytes.length/2), im=re.slice();
    for (let k=0;k<bytes.length/2;k++) {
        re[3373+k]=bytes.readInt8(2*k)/32;
        im[3373+k]=bytes.readInt8(2*k+1)/32;
    }
    for (const standard of ['auto','DVB-T','DVB-T2']) {
        const messages=[], self={postMessage:m=>messages.push(m)};
        runInNewContext(source('rf-worker'),{self,DVB_RATE,DigitalPassband,DvbReceiver});
        self.onmessage({data:{scan:true,standard}});
        self.onmessage({data:{re,im,discontinuity:true}});
        assert.equal(messages.pop().consumed,re.length);
        assert.deepEqual(messages.map(m=>m.detected),['DVB-T2']);
        assert.equal(normalizePreferences({controls:{'dvb-standard':standard}}).controls['dvb-standard'],undefined);
    }
});

test('DVB-Auswahl mit Hilfetexten und ohne I/Q-Aufzeichnung',()=>{
    const html = readFileSync(new URL('../src/index.html',import.meta.url), 'utf8');
    assert.doesNotMatch(html,/dvb-record|Aussetzer speichern/);
    assert.match(html,/id="dvb-channel" data-help="[^"]+Frequenz/);
    assert.match(html,/id="dvb-plp" data-help="[^"]+Physical Layer Pipes/);
    assert.doesNotMatch(source('view'),/captureRaw|DvbDiagnostic|DvbHistory/);
});

test('DVB zeigt die Verschluesselung an den Tasten ohne zusaetzliche Statuszeile',()=>{
    const html = readFileSync(new URL('../src/index.html',import.meta.url),'utf8');
    assert.doesNotMatch(html,/dvb-status|dvb-quality|DVB-T \/ T2 · RSPduo mit 8 MS\/s/);
    const {$,decoders}=fixture();
    const row={id:1,label:'TV',locked:true,video:'HEVC'};
    decoders[0].send({rows:[row],id:null});
    const button=$('dvb-services').children[0];
    assert.equal(button.disabled,true);
    assert.equal(button.textContent,'🔒 TV');
    decoders[0].send({rows:[row,{...row,id:2,locked:false}],id:2});
    assert.equal($('dvb-services').children[1].disabled,false);
});

test('DVB puffert eine Sekunde ohne Luecke und behaelt die Tasten bei erneuter Synchronisation',()=>{
    const {view,$,workers,decoders}=fixture();
    const rf=workers[0], decoder=decoders[0], list=$('dvb-services');
    const lock={standard:'DVB-T2',fft:32768,plp:0,pp:4};
    const row={id:7,label:'TV 7',video:'HEVC',locked:false};
    decoder.send({lock});
    decoder.send({rows:[row],id:7});
    const button=list.children[0];
    const block={I:new Float32Array(400000),Q:new Float32Array(400000),frequency:474e6};
    for (let i=0;i<30;i++) view.receiveSamples(block);
    assert.equal(rf.messages.length,31);
    assert.equal(rf.messages[21].re,block.I);
    view.receiveSamples(block);
    assert.equal(rf.messages.length,31);
    decoder.send({consumed:2000000,packets:15,errors:0});
    view.receiveSamples(block);
    assert.equal(rf.messages.at(-1).discontinuity,true);
    decoder.send({lock:null});
    decoder.send({lock});
    decoder.send({rows:[{...row,label:'TV'}],id:7});
    assert.equal(list.children[0],button);
    assert.equal(button.textContent,'TV');
    assert.equal(view.station().id,7);
    for (let i=0;i<40;i++) {
        decoder.send({consumed:400000,packets:0,errors:0});
        view.receiveSamples(block);
    }
    assert.equal(rf.messages.filter(m=>m.resync).length,1);
    assert.equal(workers.length,1);
    assert.equal(list.children[0],button);
    view.setFrequency(482e6);
    assert.equal(list.children.length,0);
    assert.ok(rf.closed && decoder.closed);
});

test('DVB-Worker behaelt die Auswahl bei Lockverlust und verwirft sie bei einem anderen Multiplex',async()=>{
    const {Transport}=await import('../src/dvb/transport.js');
    const {T2Queue}=await import('../src/dvb/t2-queue.js');
    const {default:demo}=await import('../src/dvb/demo.js');
    const bytes=Buffer.from(demo,'base64'), messages=[], port={};
    const self={postMessage:m=>messages.push(m)};
    class T2Fec {
        constructor(config,packet) { this.packet=packet; }
        accept(b) { this.packet(b); }
    }
    class Media { close() {} push() {} discontinuity() {} }
    runInNewContext(source('decoder-worker'),{self,performance,DVB_RATE,T2Fec,T2Queue,Transport,Media,mp2Module:async()=>null});
    await self.onmessage({data:{port,preferred:2}});
    const push=data=>port.onmessage({data});
    const lock={standard:'DVB-T2',network:1,system:2,plp:0,config:{}};
    push({lock});
    const frames=[];
    for (let i=0;i<bytes.length;i+=188) frames.push(bytes.subarray(i,i+188));
    push({frames});
    assert.equal(messages.filter(m=>m.rows).at(-1).id,2);
    messages.length=0;
    push({lock:null});
    push({lock});
    push({frames});
    assert.equal(messages.some(m=>m.rows),false);
    push({lock:{...lock,system:3}});
    assert.equal(messages.find(m=>m.rows).rows.length,0);
});

test('DVB trennt den USB-Block direkt an den gemeldeten Paketgrenzen',()=>{
    const seen=[], self={}, port={postMessage:m=>seen.push(m.consumed)};
    class Receiver {
        push(re,im) { seen.push([...re,...im]); }
        lost() { seen.push('gap'); }
    }
    runInNewContext(source('rf-worker'),{self,DVB_RATE,DigitalPassband,DvbReceiver:Receiver});
    self.onmessage({data:{port}});
    self.onmessage({data:{re:Float32Array.of(1,2,3,4),im:Float32Array.of(5,6,7,8),breaks:[1,3]}});
    assert.deepEqual(seen,[[1,5],'gap',[2,3,6,7],'gap',[4,8],4]);
});

test('DVB-Pruefton ohne Pausen, Pegelspruenge oder Pufferneustarts bei unregelmaessigen Timern', async () => {
    const { Media, mp2Module } = await import('../src/dvb/media.js');
    const { Transport } = await import('../src/dvb/transport.js');
    const { default:demo } = await import('../src/dvb/demo.js');
    const { BufferedAudioPlayer } = await import('../src/audio-player.js');
    const codecs = JSON.parse(readFileSync(new URL('../third_party/offgrid-dab/codecs.json',import.meta.url)));
    let now = 0, timer, frames = 0, previous, received = 0, firstPts, start = 0;
    const clock = {
        performance: { now:() => now },
        setTimeout(fn, delay) {
            assert.equal(timer, undefined);
            return timer = { fn, at:now + delay };
        },
        clearTimeout(id) { assert.equal(id, timer); timer = undefined; }
    };
    const context = {
        state:'running', get currentTime() { return now / 1000; },
        createGain:() => ({ gain:{}, connect() {} }),
        createBuffer:() => ({ copyToChannel() {} }),
        createBufferSource:() => ({ connect() {}, disconnect() {}, start() {} })
    };
    const player = new BufferedAudioPlayer(() => context);
    player.setDigital(true);
    await player.start();
    const converter = new DabPcm();
    const self = { postMessage({pcm,rate,timestamp}) {
        if (!pcm) return;
        firstPts ??= timestamp;
        assert.equal(timestamp, firstPts + received * 1e6 / rate);
        const {left,right} = converter.convert(pcm,rate);
        const timing = player.play(left,right);
        assert.ok(Math.abs(timing.startAt - start - .3 - received / rate) < 1e-8);
        if (received < 2 * rate) {
            // Jedes Millisekundenfenster muss auch am Schleifenrand Ton enthalten.
            for (let i=0; i<left.length; i+=48) {
                let power = 0;
                for (let j=i; j<i+48; j++) {
                    if (previous != null) assert.ok(Math.abs(left[j]-previous) < .01);
                    previous = left[j];
                    power += previous * previous;
                }
                assert.ok(Math.sqrt(power/48) > .07);
            }
        }
        received += left.length;
    } };
    const DemoPlayback = runInNewContext(source('demo-playback').replace('export class','class')+'\nDemoPlayback', { ...clock, Media });
    class Video {
        close() {}
        push(codec, bytes, pts) {
            if (codec === 'MPEG-2') assert.equal(Math.round(pts*100/9), firstPts + frames++ * 40000);
        }
    }
    runInNewContext(source('decoder-worker'), { self, performance, Transport, DemoPlayback, Media:Video, demo, mp2Module, atob });
    await self.onmessage({data:{ demo:true, mp2:codecs.mp2wasm }});
    const step = delay => {
        now = timer.at + delay;
        const {fn} = timer;
        timer = undefined;
        fn();
    };
    for (let i=0; timer.at < 60000; i++) {
        assert.ok(i < 3100);
        step(Math.min(59999-timer.at, i%17 ? i%5 : 125));
    }
    assert.equal(received, 60*48000);
    assert.equal(frames, 60*25);
    await self.onmessage({data:{select:2}});
    for (let i=0; i<60; i++) step(0);
    assert.equal(received, 60*48000);
    player.reset();
    received = frames = 0;
    start = now / 1000;
    await self.onmessage({data:{select:1}});
    assert.equal(received, 1920);
    assert.equal(frames, 1);
});

test('DVB zeigt Bildformat und Codecs in der Hilfe und entfernt sie beim Umschalten', t => {
    const html = readFileSync(new URL('../src/index.html',import.meta.url), 'utf8');
    assert.doesNotMatch(html, /dvb-video-info|Doppelklick für Vollbild/);
    t.mock.method(DvbPlayback.prototype,'video',function(frame) { this.draw(frame); });
    const { $, decoders } = fixture();
    const decoder = decoders[0], canvas = $('dvb-screen');
    const rows = [{id:1,label:'TV',video:'HEVC',audio:'E-AC-3'}, {id:2,label:'TV 2',video:'H.264'}];
    decoder.send({rows,id:1});
    assert.equal($('dvb-video-title').dataset.help,'TV');
    canvas.ownerDocument={fullscreenElement:null};
    let fullscreen=false;
    canvas.requestFullscreen=async()=>{fullscreen=true;};
    canvas.dblclick();
    assert.equal(fullscreen,true);
    decoder.send({frame:{displayWidth:1920, displayHeight:1080}});
    assert.equal(canvas.dataset.help, '1920 × 1080 · HEVC · E-AC-3 · Canvas 2D');
    decoder.send({rows,id:2});
    assert.equal(canvas.dataset.help, undefined);
    decoder.send({frame:{displayWidth:320,displayHeight:180}});
    assert.equal(canvas.dataset.help, '320 × 180 · H.264 · Canvas 2D');
});

test('DVB-Suchtreffer, Standard und PLP bleiben nach Alle Kanaele und Neustart verfuegbar',()=>{
    const hz=570e6, found={sdrplay:[hz],standards:{[hz]:'DVB-T2'},plp:{[hz]:1}};
    const {view,$,workers,decoders}=fixture(hz,'sdrplay',found);
    const picker=$('dvb-channel');
    assert.equal(workers.at(-1).messages[0].plp,1);
    picker.value='all'; picker.change();
    assert.equal(picker.children.length,channels.length+2);
    assert.equal(picker.children.at(-1).value,'found');
    picker.value='found'; picker.change();
    assert.equal(picker.children.length,3);
    decoders.at(-1).send({lock:{plps:[0,1],plp:1}});
    decoders.at(-1).send({rows:[{id:2,video:'HEVC',internet:true,label:'Portal'}],id:null});
    const button=$('dvb-services').children[0];
    assert.equal(button.disabled,true);
    assert.match(button.textContent,/HbbTV/);
    $('dvb-plp').value='0'; $('dvb-plp').change();
    const saved=normalizePreferences(JSON.parse(JSON.stringify({dvbChannels:view.found}))).dvbChannels;
    const after=fixture(hz,'sdrplay',saved);
    assert.equal(after.workers[0].messages[0].plp,0);
    assert.match(after.$('dvb-channel').children[1].text,/DVB-T2$/);
    assert.equal(after.$('dvb-channel').children.length,3);
    assert.deepEqual(normalizePreferences({dvbChannels:{sdrplay:[hz],standards:{[hz]:'x'},plp:{[hz]:256}}}).dvbChannels,{sdrplay:[hz]});
});

test('Videopegel zeigt Ist und Soll, begrenzt den Balken und verschwindet ohne passenden Empfang',t=>{
    t.mock.method(DvbPlayback.prototype,'video',function(frame){ this.draw(frame); });
    const {view,$,decoders}=fixture(570e6);
    const meter=$('dvb-usb-meter'), canvas=$('dvb-screen');
    const sample={frequencyHz:570e6,actual:22e6,expected:24.38e6,warning:true};
    const rates='22,00 / 24,38 MB/s';
    decoders[0].send({frame:{displayWidth:1920,displayHeight:1080}});
    view.usbThroughput(sample,rates);
    assert.equal(meter.hidden,false);
    assert.equal(meter.dataset.warning,'true');
    assert.equal($('dvb-usb-percent').textContent,'90 %');
    assert.ok(canvas.dataset.help.includes('1920 × 1080') && canvas.dataset.help.includes(rates));
    view.usbThroughput({...sample,actual:25e6,warning:false},'25,00 / 24,38 MB/s');
    assert.equal($('dvb-usb-level').style.width,'100%');
    assert.equal(meter.dataset.warning,'false');
    view.usbThroughput({...sample,actual:24.38e6,status:'dropouts'},'24,38 / 24,38 MB/s','Paketlücken','Paketlücken 2');
    assert.equal(meter.dataset.status,'dropouts');
    assert.match(meter.dataset.help,/Paketlücken 2/);
    assert.doesNotMatch(meter.dataset.help,/zu niedrig/);
    view.usbThroughput(null);
    assert.equal(meter.hidden,true);
    assert.equal(canvas.dataset.help,'1920 × 1080 · Canvas 2D');
    view.usbThroughput(sample,rates);
    view.setFrequency(538e6);
    view.usbThroughput(sample,rates);
    assert.equal(meter.hidden,true);
    assert.equal(canvas.dataset.help,undefined);
    view.usbThroughput({...sample,frequencyHz:538e6},rates);
    view.setRunning(false);
    assert.equal(meter.hidden,true);
    const demo=fixture(474e6,'demo');
    demo.view.usbThroughput({...sample,frequencyHz:474e6},rates);
    assert.equal(demo.$('dvb-usb-meter').hidden,true);
});

test('Demodulierte Bloecke halten die RF-Synchronisation auch bei stockender FEC',async()=>{
    const {view,workers,decoders}=fixture();
    const rf=workers[0],decoder=decoders[0];
    const block={I:new Float32Array(400000),Q:new Float32Array(400000),frequency:474e6};
    for (let i=0;i<30;i++) view.receiveSamples(block);
    decoder.send({fecPending:8000000});
    for (let i=0;i<20;i++) view.receiveSamples(block);
    assert.equal(rf.messages.length,51);
    assert.ok(rf.messages.slice(1).every(m=>!m.discontinuity));
    // Bei einem echten RF-Stau bleibt die Obergrenze wirksam.
    for (let i=0;i<6;i++) view.receiveSamples({...block,data:{rspGaps:1,
        rspGapOffsets:i===0 ? [{at:100,missing:336}] : []}});
    assert.equal(rf.messages.length,51);
    decoder.send({consumed:10000000,packets:1,errors:0});
    view.receiveSamples({...block,data:{rspGaps:1}});
    assert.equal(rf.messages.length,52);
    assert.equal(rf.messages.at(-1).discontinuity,true);
    view.setRunning(false);
});

test('FEC-Rueckstau wird vor der geordneten Empfangsquittung gemeldet',async()=>{
    const {Transport}=await import('../src/dvb/transport.js');
    const {T2Queue}=await import('../src/dvb/t2-queue.js');
    const {T2Fec}=await import('../src/dvb/t2-baseband.js');
    let worker;
    class T2Worker {
        constructor() { worker=this; }
        postMessage() {}
    }
    const msgs=[],port={},self={navigator:{hardwareConcurrency:3},postMessage:m=>msgs.push(m)};
    const logs=[],consoleDiagnostics={warn:(...args)=>logs.push(args)};
    runInNewContext(source('decoder-worker'),{self,performance,DVB_RATE,T2Fec,T2Queue,Transport,T2Worker,consoleDiagnostics,mp2Module:async()=>null});
    await self.onmessage({data:{port,frequencyHz:570e6}});
    const push=data=>port.onmessage({data});
    push({lock:{standard:'DVB-T2',config:{mod:2,cod:1,short:false,rotation:false}}});
    const signal={first:{estimatedUtc:'2026-01-02T03:04:05.123Z'},last:{estimatedUtc:'2026-01-02T03:04:05.234Z'}};
    push({group:{signal,blocks:1,data:new Float32Array(2),weight:new Float32Array(1)}});
    push({consumed:DVB_RATE/4});
    assert.ok(!msgs.some(m=>m.fecPending || m.consumed));
    push({consumed:DVB_RATE/4});
    assert.equal(msgs.at(-1).fecPending,DVB_RATE/2);
    assert.ok(!msgs.some(m=>m.consumed));
    worker.onmessage({data:[null]});
    assert.equal(logs.length,1);
    assert.equal(logs[0][0],'dvb-t2-fec');
    assert.equal(logs[0][2].estimatedStartUtc,signal.first.estimatedUtc);
    assert.equal(logs[0][2].estimatedEndUtc,signal.last.estimatedUtc);
    assert.equal(logs[0][2].frequencyHz,570e6);
    assert.equal(logs[0][2].failed,1);
    assert.deepEqual(msgs.filter(m=>m.consumed).map(m=>m.consumed),[DVB_RATE/4,DVB_RATE/4]);
});

test('Kanal 33 behaelt PLP-Zeile, Auswahlliste und Sendertasten waehrend einer USB-Luecke',()=>{
    const {view,$,decoders}=fixture(570e6);
    const send=data=>decoders[0].send(data);
    const lock={standard:'DVB-T2',network:12290,system:26117,plps:[0,1],plp:0};
    const rows=[{id:2001,label:'ZDF HD',video:'HEVC'},{id:2003,label:'zdf_neo HD',video:'HEVC'}];
    send({lock});
    send({rows,id:2003});
    const selector=$('dvb-plp'), options=selector.children, buttons=$('dvb-services').children;
    for (let i=0;i<3;i++) {
        send({lock:null});
        assert.equal($('dvb-plp-row').hidden,false);
        assert.equal(view.standard(),'DVB-T2');
        assert.equal(view.station().id,2003);
        send({lock:{...lock,plps:[0,1]}});
        assert.equal(selector.children,options);
        assert.equal(selector.value,'0');
        assert.equal($('dvb-services').children,buttons);
        assert.equal(buttons[1]['aria-pressed'],'true');
    }
    send({lock:{...lock,plps:[1],plp:1}});
    assert.equal($('dvb-plp-row').hidden,true);
    assert.equal(selector.value,'1');
    view.setFrequency(578e6);
    assert.equal(view.services().length,0);
    assert.equal(view.standard(),'DVB-T / T2');
});

test('DVB-Senderliste ersetzt bei Zeitabgleich und Auswahl keine unveraenderten Zeilen',()=>{
    const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
    const code=main.slice(main.indexOf('function selectedDigitalService('),main.indexOf('function stationElement('))+
        main.slice(main.indexOf('let stationResults ='),main.indexOf('async function loadStations('));
    const document = {defaultView:{ResizeObserver:class {observe(){}}}};
    const directory = [];
    const make=()=>Object.assign(element(),{value:'',ownerDocument:document,style:{setProperty(){}},
        clientHeight:110,offsetHeight:30,scrollTop:0,append(...items){this.children.push(...items);},
        getAttribute(name){return this[name];},addEventListener(){}});
    const fields={},$=id=>fields[id]??=make();
    $('station-area').value=$('station-band').value='all';
    const rows=[{id:2001,label:'ZDF HD',video:'HEVC'},{id:2003,label:'zdf_neo HD',video:'HEVC'}];
    let selected=1;
    let mapRows;
    const render=runInNewContext(code+'\nrenderStations',{bandMuf:{updateStations:rows=>{mapRows=rows;}},isCatalog,$,t,tr,locale,document:{querySelector:make,createElement:make},
        state:{mode:'DVB',hz:570e6},dvbChannels:channels,formatMHz:hz=>hz/1e6,
        plotBounds:()=>({min:566e6,max:574e6}),inStationRange,sortStations,stationWindow,digitalSources,stationDirectory:()=>directory,
        matchingStations,stationCount,createStationList,stationFocusHz:null,stationLanguageTime:new Date(),stationPlan:'1/DE',stationSelection:{area:'all',band:'all'},stationBands:new Map(),stationAreas:new Map(),dabScanner:{active:false},
        stationCells:(button,row)=>stationCells(button,row,{createElement:make}),
        dvb:{services:()=>rows,station:()=>rows[selected],standard:()=>'DVB-T2'},
        stationMatches:()=>true});
    render();
    assert.deepEqual(Array.from(mapRows,r=>r.station),['ZDF HD','zdf_neo HD']);
    const list=$('stations'), first=list.children[0], second=list.children[1];
    assert.equal(list.style.paddingBottom,'0px');
    assert.equal($('station-scroll').scrollTop,0);
    $('station-scroll').scrollTop=8;
    render();
    assert.equal($('station-scroll').scrollTop,8);
    selected=0;
    render();
    assert.equal(list.children[0],first);
    assert.equal(list.children[1],second);
    assert.equal(first['aria-pressed'],'true');
    assert.equal(second['aria-pressed'],'false');
    assert.equal(first['aria-current'],'true');
    assert.equal(second['aria-current'],'true');
    assert.equal($('station-scroll').scrollTop,0);
    assert.equal(list.style.paddingTop,'0px');
    assert.equal(list.style.paddingBottom,'0px');
    rows.pop();
    render();
    assert.equal(mapRows.length,1);
    assert.equal(list.children.length,1);
    assert.equal(list.style.paddingBottom,'0px');
});
