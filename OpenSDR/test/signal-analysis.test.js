import test from 'node:test';
import assert from 'node:assert/strict';
import { capturePlan, SignalRecording, signalSpectrum } from '../src/signal-analysis.js';
import { signalWav, makeSignalReport } from '../src/signal-report.js';
import { initSignalCapture } from '../src/signal-capture.js';
import { initMessage } from '../src/message.js';
import { resolveObjectURL } from 'node:buffer';
import { dwdSignal } from '../src/rtty.js';
import { RTL_RATES, RSP_RATES } from '../src/rsp-usb.js';

const config = { source:'usb', inputHz:2048000, audioHz:48000, frequencyHz:7074000, mode:'USB',
    bandwidthHz:2800, utc:'2026-12-22T13:00:00Z' };

test('Signalanalyse begrenzt Speichergroesse und bewahrt die eingestellte Bandbreite', () => {
    for (const inputHz of [...new Set([...RTL_RATES,...RSP_RATES].map(Number))]) {
        for (const bandwidthHz of [3000,25000,150000]) {
            const plan = capturePlan({...config, mode:'AM', inputHz, bandwidthHz});
            assert.equal(inputHz,plan.factor*plan.rate);
            assert.ok(plan.rate>=bandwidthHz*1.6);
            assert.ok(plan.seconds<=20 && plan.frames<=4000000);
        }
    }
    assert.equal(capturePlan({...config,mode:'DVB',inputHz:8000000,bandwidthHz:8000000}).seconds,.5);
    assert.equal(capturePlan({...config,mode:'DAB',bandwidthHz:1536000}).factor,1);
});

test('I/Q-Filter und FFT behalten die Seite des Traegers auch an Blockgrenzen', () => {
    const s = new SignalRecording({...config,inputHz:96000});
    const blockSize = 11003;
    const wave = i => 2*Math.PI*i/96000;
    for (let base=0;!s.complete;base+=blockSize) {
        const I = Float32Array.from({length:blockSize},(_,i)=>.3*Math.cos(-3000*wave(i+base))+.7*Math.cos(36000*wave(i+base)));
        const Q = Float32Array.from({length:blockSize},(_,i)=>.3*Math.sin(-3000*wave(i+base))+.7*Math.sin(36000*wave(i+base)));
        s.append({ I,Q });
    }
    const spectrum = signalSpectrum(s);
    assert.equal(spectrum.strongest[0].hz,-3000);
    assert.equal(spectrum.startHz,-24000);
    assert.equal(s.count,960000);
    assert.ok(!spectrum.strongest.some(p=>p.hz===-12000 && p.dB > -40));
});

test('WAV ist Stereo-PCM mit I links, Q rechts und gemeinsamer Skalierung', () => {
    const { data } = signalWav(51200,new Float32Array([0,.5,-1]),new Float32Array([1,0,.25]));
    const header = new DataView(data.buffer);
    assert.equal(header.getUint16(22,true),2);
    assert.equal(header.getUint32(24,true),51200);
    assert.equal(header.getUint32(40,true),12);
    assert.deepEqual(Array.from({length:6},(_,i)=>header.getInt16(44+2*i,true)),[0,32767,16384,0,-32767,8192]);
});

async function entries(blob) {
    const data = await blob.arrayBuffer(), view = new DataView(data);
    const files = {}, decoder = new TextDecoder();
    let offset = 0;
    while (view.getUint32(offset,true) === 0x04034b50) {
        const length = view.getUint32(offset+18,true), n = view.getUint16(offset+26,true);
        const start = offset+30+n;
        files[decoder.decode(data.slice(offset+30,start))] = data.slice(start,start+length);
        offset = start+length;
    }
    assert.equal(view.getUint32(offset,true),0x02014b50);
    assert.equal(view.getUint32(data.byteLength-22,true),0x06054b50);
    assert.equal(view.getUint32(data.byteLength-6,true),offset);
    assert.equal(view.getUint16(data.byteLength-12,true),Object.keys(files).length);
    return files;
}

test('Kiwi-ZIP enthaelt Originalton, Frequenzmessung und Paketluecke, keine I/Q-Daten',async () => {
    const s = new SignalRecording({...config,source:'kiwi',inputHz:12000});
    const I = Float32Array.from({length:512},(_,i)=>.5*Math.sin(Math.PI*i/4));
    while (!s.complete) s.append({I,gap:s.count===512});
    const files = await entries(await makeSignalReport(s));
    assert.ok(!files['iq.wav']);
    const header = new DataView(files['audio.wav']);
    assert.equal(header.getUint16(22,true),1);
    assert.equal(header.getUint32(24,true),12000);
    assert.ok(files['spectrum.csv'].byteLength>1024);
    const info = JSON.parse(new TextDecoder().decode(files['signal.json']));
    assert.deepEqual(info.gapPositionsSamples,[512]);
    assert.equal(info.spectrum.peaksRelativeToMeanSpectrumMax[0].hz,1500);
    assert.equal(info.tracks['audio.wav'].durationSeconds,20);
});

test('DDH47 mit gebrochenem Kiwi-Takt liefert beide RTTY-Toene und ein lesbares WAV im ZIP',async () => {
    const inputHz = 11999.9375;
    const s = new SignalRecording({...config, source:'kiwi', inputHz, frequencyHz:147300, mode:'RTTY',
        bandwidthHz:250, toneHz:600, expectedSignal:dwdSignal(147300)});
    let phase = 0;
    while (!s.complete) {
        const I = Float32Array.from({length:512},(_,i) => {
            const symbol = Math.floor((s.count+i)*50/inputHz);
            const tone = symbol%12 < 6 ? 557.5 : 642.5;
            phase += 2*Math.PI*tone/inputHz;
            return .5*Math.sin(phase);
        });
        s.append({ I });
    }
    const files = await entries(await makeSignalReport(s));
    const header = new DataView(files['audio.wav']);
    assert.equal(header.getUint32(24,true),12000);
    assert.equal(header.getUint32(28,true),24000);
    assert.equal(header.getUint32(40,true),Math.floor(inputHz*20)*2);
    const info = JSON.parse(new TextDecoder().decode(files['signal.json']));
    assert.equal(info.inputHz,inputHz);
    assert.equal(info.frequencyHz,147300);
    assert.equal(info.expectedSignal.format,'RTTY');
    const spec = info.spectrum;
    assert.equal(spec.binHz,inputHz/spec.fft);
    for (const tone of [557.5,642.5]) {
        assert.ok(spec.peaksRelativeToMeanSpectrumMax.slice(0,2).some(p=>Math.abs(p.hz-tone)<spec.binHz));
    }
    for (const bad of [0,undefined,NaN,Infinity,-12]) assert.throws(()=>capturePlan({...s.config,inputHz:bad}),/rate/);
});

function control() {
    const ui = {dataset:{},setAttribute(name,value){this[name]=value;},addEventListener(key,fn){this[key]=fn;}};
    const workers = [], downloads = [], notices = [];
    const current = {...config,playing:false};
    const capture = initSignalCapture({ button:ui,settings:()=>current.playing && current,
        notify:msg=>notices.push(msg),save:(zip,name)=>downloads.push(name),
        makeWorker:()=>{
            const messages = [];
            const worker = {messages,terminate(){this.closed=true;},postMessage(msg,transfer=[]) {
                messages.push(structuredClone(msg,{transfer}));
            }};
            workers.push(worker);
            return worker;
        }
    });
    return {ui,workers,current,capture,downloads,notices};
}

test('Aufnahme nur auf Anforderung, ohne Aenderung der Empfangspuffer und ohne Vermischen beim Abstimmen',async t=>{
    const {ui,workers,current,capture,downloads,notices} = control();
    ui.click();
    assert.match(notices[0],/Empfang/);
    assert.equal(workers.length,0);
    current.playing=true;
    ui.click();
    const [worker] = workers;
    const block = {frequency:config.frequencyHz,I:new Float32Array(500),Q:new Float32Array(500)};
    capture.iq({...block,frequency:1});
    assert.equal(worker.messages.length,1);
    capture.iq(block);
    assert.equal(worker.messages[1].I.length,500);
    assert.equal(block.I.length,500);
    worker.onmessage({data:{received:500,total:2000,bytes:2000}});
    assert.match(ui.textContent,/25 %/);
    current.frequencyHz++;
    capture.iq(block);
    assert.ok(!capture.active && worker.closed);
    worker.onmessage({data:{zip:true}});
    assert.equal(downloads.length,0);
    ui.click();
    ui.click();
    assert.deepEqual(workers[1].messages.at(-1),{finish:true});
    const replies = await processCapture(t,workers[1]);
    assert.deepEqual(replies,[{empty:true}]);
    assert.ok(workers[1].closed);
    assert.equal(ui.textContent,'Signalanalyse');
    assert.match(notices.at(-1),/keine Signaldaten/);
    assert.equal(downloads.length,0);
});

// Den Worker mit den tatsaechlich von der Bedienung gepufferten Paketen testen.
async function processCapture(t,worker) {
    const saved = globalThis.self;
    t.after(()=>{ if (saved === undefined) delete globalThis.self; else globalThis.self=saved; });
    const replies = [];
    globalThis.self = { postMessage(data) { replies.push(data); worker.onmessage({data}); } };
    await import('../src/signal-worker.js?'+t.name);
    for (const data of worker.messages) await self.onmessage({data});
    assert.ok(!replies.some(data=>data.error));
    return replies;
}

test('Zweiter Klick speichert auch das erste kurze Kiwi-Paket und laesst den Empfang laufen',async t=>{
    const {ui,workers,current,capture,downloads} = control();
    Object.assign(current,{playing:true,source:'kiwi',inputHz:11999.9375});
    ui.click();
    const [worker] = workers;
    const samples = Float32Array.from({length:512},(_,i)=>Math.sin(Math.PI*i/4));
    capture.kiwi(samples);
    ui.click();
    assert.equal(ui.textContent,'ZIP …');
    assert.ok(ui.disabled && current.playing && !capture.active);
    capture.kiwi(samples);
    ui.click();
    assert.equal(worker.messages.length,3);
    const replies = await processCapture(t,worker);
    assert.equal(downloads.length,1);
    assert.ok(worker.closed && current.playing && !ui.disabled);
    assert.equal(ui.textContent,'Signalanalyse');
    const files = await entries(replies.at(-1).zip);
    assert.equal(files['audio.wav'].byteLength,44+2*samples.length);
    assert.doesNotMatch(new TextDecoder().decode(files['spectrum.csv']),/NaN|Infinity/);
    const info = JSON.parse(new TextDecoder().decode(files['signal.json']));
    assert.equal(info.tracks['audio.wav'].durationSeconds,samples.length/current.inputHz);
    assert.equal(info.spectrum.frames,1);
    assert.equal(info.spectrum.peaksRelativeToMeanSpectrumMax[0].hz,current.inputHz/8);
});

test('Empfangsstopp sichert ausstehende I/Q- und Audiopakete trotz Statuswechsel genau einmal',async t=>{
    const {ui,workers,current,capture,downloads} = control();
    Object.assign(current,{playing:true,inputHz:48000});
    ui.click();
    const [worker] = workers;
    const block = {frequency:config.frequencyHz,I:new Float32Array(4096),Q:new Float32Array(4096)};
    block.I[0]=1;
    block.Q[4095]=-1;
    capture.iq(block);
    capture.audio(new Float32Array(4000));
    capture.finish();
    current.playing=false;
    capture.cancel();
    capture.iq(block);
    capture.audio(new Float32Array(3000));
    assert.deepEqual(worker.messages.at(-1),{finish:true});
    assert.equal(worker.messages.length,4);
    const replies = await processCapture(t,worker);
    assert.equal(downloads.length,1);
    const files = await entries(replies.at(-1).zip);
    assert.equal(files['iq.wav'].byteLength,44+4*4096);
    assert.equal(new DataView(files['iq.wav']).getInt16(44+4*4096-2,true),-32767);
    assert.equal(files['audio.wav'].byteLength,44+2*4000);
    const info = JSON.parse(new TextDecoder().decode(files['signal.json']));
    assert.equal(info.tracks['iq.wav'].durationSeconds,4096/48000);
    assert.equal(info.tracks['audio.wav'].samples,4000);
});

test('Bei einem Stopp vor dem ersten I/Q-Paket bleibt bereits empfangenes Audio erhalten',async t=>{
    const {ui,workers,current,capture,downloads} = control();
    current.playing=true;
    ui.click();
    capture.audio(new Float32Array([.25,-.25]));
    ui.click();
    const replies = await processCapture(t,workers[0]);
    const files = await entries(replies.at(-1).zip);
    assert.equal(downloads.length,1);
    assert.ok(!files['iq.wav']);
    assert.equal(files['audio.wav'].byteLength,48);
    const info = JSON.parse(new TextDecoder().decode(files['signal.json']));
    assert.equal(info.spectrum.input,'audio.wav');
    assert.equal(info.tracks['audio.wav'].sampleRateHz,current.audioHz);
});

test('Leere Pakete stoppen die Signalanalyse nicht, Fehler nennen den Grund und erlauben Neustart',()=>{
    const {ui,workers,current,capture,notices} = control();
    Object.assign(current,{playing:true,source:'kiwi',inputHz:12000.013});
    ui.click();
    capture.kiwi(new Float32Array());
    assert.equal(workers[0].messages.length,1);
    capture.kiwi(new Float32Array(512));
    assert.equal(workers[0].messages[1].I.length,512);
    workers[0].onmessage({data:{error:'rate'}});
    assert.match(notices[0],/Signalanalyse fehlgeschlagen .*Abtastrate/);
    assert.equal(ui.textContent,'Signalanalyse');
    assert.ok(!capture.active && workers[0].closed);
    ui.click();
    assert.ok(capture.active);
    capture.cancel();
});

test('Der Link in der Meldung speichert dieselbe ZIP wie der automatische Download',t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const saved = globalThis.document;
    t.after(()=>{ if (saved === undefined) delete globalThis.document; else globalThis.document=saved; });
    const clicks = [], element = {hidden:true};
    const text = {dataset:{},append(_,link){this.link=link;}};
    globalThis.document = {body:{append(){}},createElement(tag){
        assert.equal(tag,'a');
        return {click(){clicks.push(this.href);},remove(){}};
    }};
    const button = {dataset:{},setAttribute(){},addEventListener(key,fn){this[key]=fn;}};
    const worker = {postMessage(){},terminate(){}};
    initSignalCapture({button,settings:()=>config,makeWorker:()=>worker,notify:initMessage(element,text,{})});
    button.click();
    button.click();
    worker.onmessage({data:{zip:new Blob(['zip'])}});
    assert.equal(element.hidden,false);
    assert.equal(text.link.textContent,'Herunterladen');
    assert.match(text.link.download,/^OpenSDR-7074000Hz-.*\.zip$/);
    assert.equal(resolveObjectURL(text.link.href).size,3);
    assert.deepEqual(clicks,[text.link.href]);
    text.link.click();
    assert.deepEqual(clicks,[text.link.href,text.link.href]);
    t.mock.timers.tick(60000);
    assert.equal(element.hidden,true);
    assert.equal(resolveObjectURL(text.link.href),undefined);
});

test('Ein einmaliger lokaler Download nach Abschluss, kein automatisches Wiederholen',()=>{
    const {ui,workers,current,capture,downloads} = control();
    current.playing=true;
    ui.click();
    workers[0].onmessage({data:{received:500,total:500,bytes:2000}});
    capture.finish();
    capture.cancel();
    assert.equal(workers[0].messages.length,1);
    assert.equal(ui.textContent,'ZIP …');
    workers[0].onmessage({data:{zip:true}});
    workers[0].onmessage({data:{zip:true}});
    assert.equal(downloads.length,1);
    assert.match(downloads[0],/^OpenSDR-7074000Hz-\d{8}T\d{6}Z\.zip$/);
    assert.ok(!capture.active);
});
