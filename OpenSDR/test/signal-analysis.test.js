import test from 'node:test';
import assert from 'node:assert/strict';
import { capturePlan, SignalRecording, signalSpectrum } from '../src/signal-analysis.js';
import { analyzeStanag4285, measureStanag4285 } from '../src/signal-stanag.js';
import { analyzeOthr, measureOthr } from '../src/signal-othr.js';
import { analyzeFsk, measureFsk } from '../src/signal-fsk.js';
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
    worker.onmessage({data:{zip:new Blob(['zip']),fsk:{input:'audio.wav',baud:45.45,shiftHz:170,tonesHz:[515,685]}}});
    assert.equal(text.textContent,'FSK · 45,45 Bd · Shift 170 Hz');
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

// Synthetische Zweiton-FSK mit durchgehender Phase, reproduzierbarem
// Rauschen und optionalem Startbit, fuenf Datenbits und 1,5 Stoppbits.
function testFsk(rate,baud,shift,center,seconds,framed=false,noise=.15,complex=false) {
    const I = new Float32Array(Math.floor(rate*seconds)), Q = complex ? new Float32Array(I.length) : null;
    let seed = 420, phase = 0;
    const random = ()=>((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    let next = 0, bit = 0, freq;
    for (let i=0;i<I.length;i++) {
        if (i>=next) {
            const start = framed && bit%7===0, stop = framed && bit%7===6;
            const high = stop || (!start && random()>.5);
            freq = center+(high ? shift/2 : -shift/2);
            bit++;
            next += rate/baud*(stop ? 1.5 : 1);
        }
        phase += 2*Math.PI*freq/rate;
        I[i] = Math.cos(phase)+noise*(random()-.5);
        if (Q) Q[i] = Math.sin(phase)+noise*(random()-.5);
    }
    return {I,Q};
}

test('Signalanalyse misst unbekannte FSK trotz abweichendem RTTY-Profil und meldet das ZIP',async t=>{
    const {ui,workers,current,capture,downloads,notices} = control();
    const inputHz = 11998.93466;
    Object.assign(current,{playing:true,source:'kiwi',inputHz,mode:'RTTY',rtty:{baud:500/11,shiftHz:170}});
    ui.click();
    capture.kiwi(new Float32Array(4000));
    const {I} = testFsk(inputHz,220,337,598,5,false,.45);
    for (let i=0;i<I.length;i+=512) capture.kiwi(I.subarray(i,i+512),i===0);
    ui.click();
    const {zip,fsk} = (await processCapture(t,workers[0])).at(-1);
    const files = await entries(zip);
    const info = JSON.parse(new TextDecoder().decode(files['signal.json']));
    assert.equal(info.othr,null);
    assert.deepEqual(info.rtty,current.rtty);
    assert.deepEqual(info.gapPositionsSamples,[4000]);
    assert.deepEqual(info.fsk,fsk);
    assert.equal(info.tracks['audio.wav'].samples,I.length+4000);
    assert.equal(fsk.input,'audio.wav');
    assert.ok(Math.abs(fsk.baud-220)<.05 && Math.abs(fsk.shiftHz-337)<1);
    assert.ok(Math.abs(fsk.tonesHz[0]-429.5)<1 && Math.abs(fsk.tonesHz[1]-766.5)<1);
    assert.equal(downloads.length,1);
    assert.match(notices.at(-1),/FSK · 2\d\d.* Bd · Shift .* Hz · ZIP erstellt/);
    assert.match(ui.dataset.help,/Letzte Analyse · 7\.074\.000 Hz/);
    assert.match(ui.dataset.help,/Audio · .* \/ .* Hz/);
    ui.click();
    workers[1].onmessage({data:{zip:true,fsk:null}});
    assert.doesNotMatch(ui.dataset.help,/Letzte Analyse/);
});

test('Baudrate aus den Tonwechseln, einschliesslich halber Stoppbits und unbekannter Frequenzen',()=>{
    for (const [baud,shift,center,framed] of [[50,85,600,true],[500/11,-170,2125,true],
        [75,170,1550,true],[118.7,257.3,1032.3,false],[100,850,1700,false]]) {
        const {I} = testFsk(12000,baud,shift,center,8,framed,.45);
        const fsk = analyzeFsk(I,12000);
        assert.ok(fsk && Math.abs(fsk.baud-baud)<.05 && Math.abs(fsk.shiftHz-Math.abs(shift))<1,JSON.stringify(fsk));
    }
});

test('USB-Aufnahme misst Mono-Audio und ersatzweise die vorzeichenbehafteten I/Q-Abstaende',()=>{
    const s = new SignalRecording({...config,inputHz:48000});
    s.append(testFsk(48000,50,85,0,6,true,.1,true));
    const iq = measureFsk(s);
    assert.equal(iq.input,'iq.wav');
    assert.equal(iq.baud,50);
    assert.deepEqual(iq.tonesHz,[-42.5,42.5]);
    s.append({audio:testFsk(config.audioHz,75,170,1200,5,true).I});
    const result = measureFsk(s);
    assert.equal(result.input,'audio.wav');
    assert.ok(Math.abs(result.baud-75)<.05 && Math.abs(result.shiftHz-170)<1);
});

test('Keine Baudrate aus kurzen Aufnahmen, Rauschen, Dauertoenen oder einem festen Wechsel ableiten',()=>{
    const rate = 12000;
    let seed = 12;
    const wave = f=>Float32Array.from({length:rate*4},(_,i)=>f(2*Math.PI*i/rate,i));
    const noisy = wave(()=>((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)-.5);
    for (const samples of [new Float32Array(rate*2),testFsk(rate,220,337,650,.7).I,noisy,
        wave(t=>Math.sin(600*t)),wave(t=>Math.cos(515*t)+Math.cos(685*t)),
        wave((t,i)=>Math.sin((Math.floor(i/240)%2 ? 750 : 1050)*t))]) {
        assert.equal(analyzeFsk(samples,rate),null);
        assert.equal(analyzeStanag4285(samples,rate),null);
        assert.equal(analyzeOthr(samples,rate),null);
    }
});

// Synthetische PSK mit beliebigen Daten. Referenzzeichen unabhaengig vom
// Detektor mit der 511er-Folge erzeugen. Das erste Symbol kann angeschnitten sein.
function stanagSignal(rate,{frames=20,hz=1800,complex=false,omit=-1,offset=37,reverse=false}={}) {
    const preamble = '0101100111110001101110101000010';
    const symbols = new Float64Array(256*frames);
    let seed = 752;
    const random = ()=>((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for (let base=0;base<symbols.length;base+=256) {
        let state = 511;
        for (let k=0;k<256;k++) {
            let code = Math.floor(random()*8);
            if (k<80) {
                if (omit!==0) code = 4*Number(preamble[k%31]);
            } else {
                const probe = [112,160,208].findIndex(start=>k>=start && k<start+16)+1;
                if (probe && probe!==omit) code = state&7;
                for (let i=0;i<3;i++) state = (state>>1)|(((state^(state>>4))&1)<<8);
            }
            symbols[base+k] = (reverse ? -1 : 1)*Math.PI*code/4;
        }
    }
    const I = new Float32Array(Math.floor((symbols.length-offset)*rate/2400));
    const Q = complex ? new Float32Array(I.length) : null;
    for (let i=0;i<I.length;i++) {
        const phase = .79+2*Math.PI*hz*i/rate+symbols[Math.floor(offset+2400*i/rate)];
        I[i] = Math.cos(phase)+.35*(random()-.5);
        if (Q) Q[i] = Math.sin(phase)+.35*(random()-.5);
    }
    return {I,Q};
}

test('STANAG 4285 mit Kiwi-Takt und Verstimmung im Worker, in der Anzeige und im ZIP',async t=>{
    const {ui,workers,current,capture,downloads,notices} = control();
    const inputHz = 11998.942177;
    Object.assign(current,{playing:true,source:'kiwi',inputHz,mode:'AM'});
    ui.click();
    capture.kiwi(new Float32Array(512));
    const {I} = stanagSignal(inputHz,{hz:1875});
    capture.kiwi(I,true);
    ui.click();
    const {zip,stanag4285,fsk} = (await processCapture(t,workers[0])).at(-1);
    assert.equal(fsk,null);
    assert.equal(stanag4285.input,'audio.wav');
    assert.equal(stanag4285.baud,2400);
    assert.ok(stanag4285.matchedFrames>=15 && stanag4285.matchedFrames<=19);
    const files = await entries(zip);
    const info = JSON.parse(new TextDecoder().decode(files['signal.json']));
    assert.deepEqual(info.stanag4285,stanag4285);
    assert.equal(info.othr,null);
    assert.equal(info.fsk,null);
    assert.equal(info.mode,'AM');
    assert.equal(info.tracks['audio.wav'].samples,I.length+512);
    assert.equal(downloads.length,1);
    assert.match(notices.at(-1),/STANAG 4285 · PSK · 2\.400 Bd · ZIP erstellt/);
    assert.match(ui.dataset.help,/Audio · Rahmen · \d+ × 106,67 ms/);
    ui.click();
    workers[1].onmessage({data:{zip:true,stanag4285:null,fsk:null}});
    assert.doesNotMatch(ui.dataset.help,/Letzte Analyse/);
});

test('STANAG 4285 findet gespiegelte Signale, Audio und beide I/Q-Seitenbaender',()=>{
    for (const hz of [-1800,0,1800]) {
        const s = new SignalRecording({...config,inputHz:48000});
        s.append(stanagSignal(48000,{hz,complex:true,reverse:hz<0}));
        s.append({audio:new Float32Array(96000)});
        assert.equal(measureStanag4285(s)?.input,'iq.wav');
    }
    for (const rate of [8000,12000,44100,48000]) {
        const {I} = stanagSignal(rate,{reverse:true,hz:1725});
        assert.equal(analyzeStanag4285(I,rate)?.input,'audio.wav');
    }
});

test('Kein STANAG 4285 aus Zweiton-FSK, kurzen Folgen, fehlender Synchronisation oder fehlenden Referenzbloecken',()=>{
    const rate = 12000;
    for (const options of [{frames:4,offset:0},{omit:0},{omit:1},{omit:2},{omit:3}]) {
        assert.equal(analyzeStanag4285(stanagSignal(rate,options).I,rate),null);
    }
    assert.equal(analyzeStanag4285(testFsk(rate,220,337,1800,5).I,rate),null);
    const s = new SignalRecording({...config,source:'kiwi',inputHz:rate});
    const {I} = stanagSignal(rate,{frames:4,offset:0});
    s.append({I});
    s.append({I,gap:true});
    assert.equal(measureStanag4285(s),null);
});

// Synthetische Huellkurve mit Rauschen und schwankender Amplitude.
// Der Test enthaelt keine Daten der Aufnahme.
function pulseAudio(rate,hz=40,width=.0028,seconds=2) {
    let seed = 97;
    return Float32Array.from({length:Math.floor(rate*seconds)},(_,i)=>{
        const t = i/rate;
        const noise = ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)-.5;
        const pulse = (t*hz+.6)%1<hz*width;
        return .25+.16*noise+(pulse ? .8+.1*Math.sin(t*7) : 0);
    });
}

test('OTHR im Kiwi-Audio misst Impulse im laengsten lueckenfreien Abschnitt, Meldung, Hilfe und ZIP',async t=>{
    const {ui,workers,current,capture,downloads,notices} = control();
    const inputHz = 11998.90414;
    Object.assign(current,{playing:true,source:'kiwi',inputHz,mode:'AM',frequencyHz:10200000});
    ui.click();
    capture.kiwi(new Float32Array(512));
    const samples = pulseAudio(inputHz,39.96,.0028,5);
    capture.kiwi(samples,true);
    ui.click();
    const {zip,othr,stanag4285,fsk} = (await processCapture(t,workers[0])).at(-1);
    assert.equal(stanag4285,null);
    assert.equal(fsk,null);
    assert.equal(othr.input,'audio.wav');
    assert.equal(othr.format,'OTHR');
    assert.equal(othr.pattern,'pulse');
    assert.equal(othr.candidate,'29B6 Kontayner');
    assert.equal(othr.count,200);
    assert.equal(othr.repetitionHz,39.96);
    assert.ok(Math.abs(othr.periodMs-25.025)<.01);
    assert.ok(Math.abs(othr.pulseMs-2.8)<.2);
    assert.equal(othr.sweepSpanHz,undefined);
    const files = await entries(zip);
    const info = JSON.parse(new TextDecoder().decode(files['signal.json']));
    assert.deepEqual(info.othr,othr);
    assert.equal(info.mode,'AM');
    assert.deepEqual(info.gapPositionsSamples,[512]);
    assert.equal(info.tracks['audio.wav'].samples,samples.length+512);
    assert.equal(downloads.length,1);
    assert.match(notices.at(-1),/Mögliches Überhorizontradar · 39,96 Hz · ZIP erstellt/);
    assert.match(ui.dataset.help,/OTHR · 29B6 Kontayner\? · Audio\nImpulse 200 · Periode 25,0\d ms\nImpulsdauer 2,/);
    ui.click();
    workers[1].onmessage({data:{zip:true,othr:null}});
    assert.doesNotMatch(ui.dataset.help,/Letzte Analyse|Kontayner/);
});

// Auf- und absteigende lineare Sweeps mit frei waehlbarer Sendepause.
function chirps(rate,hz,span,duty=1,noise=0,iq=true,seconds=2){
    const I = new Float32Array(Math.round(rate*seconds)), Q = iq ? new Float32Array(I.length) : null;
    let seed=1021;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)-.5;
    for(let i=0;i<I.length;i++){
        const t=(i/rate*hz+.233)%1/duty;
        const phase=2*Math.PI*duty/hz*((iq ? -span/2+650 : 400)*t+span*t*t/2);
        I[i]=noise*random()+(t<1 ? Math.cos(phase) : 0);
        if(Q) Q[i]=noise*random()+(t<1 ? Math.sin(phase) : 0);
    }
    return {I,Q};
}

test('OTHR misst gepulste und durchgehende Frequenzrampen in I/Q auch bei invertiertem Spektrum',()=>{
    for (const [rate,hz,span,duty] of [[51200,40,12000,.112],[48000,50,-20000,1],
        [48000,1000/15,10000,1],[96000,12.5,20000,1],[48000,7,10000,1]]) {
        const {I,Q} = chirps(rate,hz,span,duty,.25);
        const result = analyzeOthr(I,rate,Q);
        assert.equal(result?.pattern,'sweep',String(hz));
        assert.equal(result.input,'iq.wav');
        assert.equal(result.direction,span>0 ? 'up' : 'down');
        assert.ok(Math.abs(result.repetitionHz-hz)<.05);
        assert.ok(Math.abs(result.sweepSpanHz/Math.abs(span)-1)<.1);
        assert.ok(result.count>=hz*2-3);
        if (duty===1) {
            assert.equal(result.candidate,undefined);
            assert.equal(result.pulseMs,undefined);
        } else {
            assert.equal(result.candidate,'29B6 Kontayner');
            assert.ok(Math.abs(result.pulseMs-2.8)<.35);
        }
    }
});

test('OTHR erkennt wiederkehrende Tonrampen auch im Seitenband, ohne die HF-Breite zu behaupten',()=>{
    const rate = 11998.9;
    const {I} = chirps(rate,50,4900,1,.15,false);
    const result = analyzeOthr(I,rate);
    assert.equal(result?.input,'audio.wav');
    assert.equal(result.pattern,'sweep');
    assert.ok(Math.abs(result.repetitionHz-50)<.05);
    assert.ok(result.sweepSpanHz>4200 && result.sweepSpanHz<5100);
    assert.equal(result.candidate,undefined);
});

test('Keine Radarmeldung allein wegen Frequenz, Brumm, FSK, kurzer oder unregelmaessiger Pulse',()=>{
    const rate = 12000;
    const wave = f=>Float32Array.from({length:rate*3},(_,i)=>f(i/rate));
    for (const I of [wave(t=>Math.sin(2*Math.PI*40*t)),wave(t=>Math.cos(2*Math.PI*50*t)**5),
        pulseAudio(rate,50),pulseAudio(rate,40,.009),pulseAudio(rate,40,.0028,.64),
        wave(t=>(40*t+.1*Math.sin(52*t))%1<.1 ? .9 : 0),
        testFsk(rate,40,340,1000,3,true).I,stanagSignal(rate).I]) {
        assert.equal(analyzeOthr(I,rate),null);
    }
    const s = new SignalRecording({...config,mode:'AM',source:'kiwi',frequencyHz:13943000,inputHz:rate});
    s.append({I:pulseAudio(rate,40,.0028,.6)});
    s.append({I:pulseAudio(rate,40,.0028,.6),gap:true});
    assert.equal(measureOthr(s),null);
    s.append({I:pulseAudio(rate),gap:true});
    s.config.frequencyHz = 144000000;
    assert.equal(measureOthr(s),null);
});

test('I/Q hat Vorrang vor scheinbaren Radarimpulsen im Ton, getastete Traeger und schmale Rampen scheiden aus',()=>{
    for (const [hz,span,duty] of [[40,0,.112],[40,1100,.112],[37,20000,1]]) {
        const s = new SignalRecording({...config,mode:'AM',inputHz:48000});
        s.append({audio:pulseAudio(48000)});
        s.append(chirps(48000,hz,span,duty,.2));
        assert.equal(measureOthr(s),null);
    }
});
