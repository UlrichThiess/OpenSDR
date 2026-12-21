import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { RspUsbTransport } from '../src/rsp-usb.js';
import { RspSource } from '../src/rsp-source.js';

const epoch = Date.parse('2026-01-02T03:04:05.000Z');
function setup(rate = 8e6, step = 336) {
    const usb = new RspUsbTransport({ close: async () => {} }, {});
    usb.receivedBytes = 5000000;
    usb.active = true;
    usb.tail = new Uint8Array(44 * 1024);
    const header = new DataView(usb.tail.buffer);
    for (let i=0; i<44; ++i) header.setUint32(i*1024+512, i*step, true);
    usb.buffered();
    let time = 0, tick;
    const reports = [];
    const host = { Date:{now:()=>epoch+time}, performance: { now: () => time },
        setInterval(fn, ms) { assert.equal(ms,1000); tick=fn; return 123; },
        clearInterval(id) { assert.equal(id,123); tick=null; } };
    usb.monitorThroughput(rate, data => reports.push(data), host);
    return { usb, reports, host, elapse(ms) { time += ms; }, advance(bytes, ms=1000) {
        time += ms; usb.receivedBytes += bytes; tick?.(); return reports.at(-1);
    } };
}

test('USB-Durchsatz beruecksichtigt Paketformat, Startwert und die reale Messdauer', () => {
    const {advance} = setup();
    const m = advance(30476190,1250);
    assert.equal(m.actual,24380952);
    assert.equal(m.expected,8e6*1024/336);
    assert.equal(m.warning,false);
    for (const step of [252,336,384,504]) {
        const {advance} = setup(1024000,step);
        assert.equal(advance(8000000).expected,2048000*1024/step);
    }
});

test('Zwei langsame Intervalle warnen, ein Einbruch allein nicht, Stillstand sofort', async () => {
    const {usb,advance,reports} = setup();
    assert.equal(advance(22000000).warning,false);
    assert.equal(advance(24400000).warning,false);
    assert.equal(advance(23000000).warning,false);
    assert.equal(advance(23000000).warning,true);
    assert.equal(advance(24400000).warning,false);
    assert.equal(advance(0).warning,true);
    await usb.stream(1);
    advance(0);
    assert.equal(reports.length,6);
});

test('Lesetimeout vor dem ersten Intervall meldet die Unterbrechung genau einmal', async () => {
    const {usb,advance,reports} = setup();
    assert.equal(advance(0,160),undefined);
    usb.readTimedOut = true;
    await usb.close();
    advance(0);
    assert.equal(reports.length,1);
    const {actual,expected,warning,elapsedMs,timeout,status,counts,lastLoss} = reports[0];
    assert.deepEqual({actual,expected,warning,elapsedMs,timeout},{actual:0,expected:8e6*1024/336,warning:true,elapsedMs:160,timeout:true});
    assert.equal(status,'dropouts');
    assert.equal(counts.timeouts,1);
    assert.deepEqual(lastLoss,{kind:'timeouts',at:epoch+160});
});

test('WebUSB-Fehler und Wiederholung erscheinen sofort trotz vollem Durchsatz, ohne den Messtakt zu verschieben', async () => {
    const {usb,reports,elapse,advance} = setup();
    usb.tail = new Uint8Array();
    const data = new DataView(new ArrayBuffer(64*1024));
    for (let i=0; i<64; i++) data.setUint32(i*1024,i*336,true);
    let transfer = 0;
    usb.device.transferIn = async () => {
        if (!transfer++) throw Object.assign(new Error('test'),{name:'NetworkError'});
        return {status:'ok',data};
    };
    assert.equal(advance(24400000).status,'stable');
    elapse(150);
    usb.submit();
    await usb.readRaw();
    assert.equal(reports[1].event.at,epoch+1150);
    assert.equal(reports[1].counts.errors,1);
    assert.equal(reports[1].counts.retries,0);
    assert.equal(reports.at(-1).counts.retries,1);
    assert.equal(reports.at(-1).status,'uneven');
    assert.equal(reports.at(-1).actual,24400000);
    assert.equal(reports.at(-1).counts.droppedBytes,0);
    const next = advance(24400000-2*data.byteLength,850);
    assert.equal(next.elapsedMs,1000);
    assert.equal(next.actual,24400000);
    assert.equal(advance(24400000*4,4000).warning,true);
    assert.equal(advance(24400000).status,'stable');
    await usb.stream(1);
});

test('Transferpausen verwenden die Paketdauer und die Browserzeit, Verluste haben Vorrang', async () => {
    const {usb,reports,elapse,advance} = setup();
    usb.device.transferIn = async () => ({status:'ok',data:new DataView(new ArrayBuffer(1024))});
    const send = async ms => { elapse(ms); usb.submit(); await usb.queue.shift(); };
    await send(0);
    await send(99);
    assert.equal(reports.length,0);
    await send(121);
    assert.equal(reports.at(-1).maxPauseMs,121);
    assert.equal(reports.at(-1).event.at,epoch+220);
    assert.equal(reports.at(-1).status,'uneven');
    usb.discardTail();
    assert.equal(reports.at(-1).counts.droppedBytes, 12*1024-512);
    assert.equal(reports.at(-1).status,'dropouts');
    await send(300);
    assert.equal(reports.at(-1).lastEvent.kind,'pauses');
    assert.equal(reports.at(-1).event.kind,'droppedBytes');
    assert.equal(reports.at(-1).status,'dropouts');
    assert.equal(advance(24400000*4.8,4800).status,'uneven');
    assert.equal(advance(24400000).status,'stable');
    const slow = setup(1024000);
    slow.usb.stability.received();
    slow.elapse(180);
    slow.usb.stability.received();
    assert.equal(slow.reports.length,0);
});

test('Automatischer USB-Neustart behaelt Warnung, Zeit und Zaehler, ein neuer Empfang beginnt bei null', () => {
    const {usb,host,reports,advance} = setup();
    advance(0);
    const next = new RspUsbTransport({},{});
    next.receivedBytes=0;
    next.samplesPerPacket=336;
    usb.stopThroughput();
    next.monitorThroughput(8e6,r=>reports.push(r),host,usb.stability.history);
    next.stability.event('restarts');
    const restarted=reports.at(-1);
    assert.equal(restarted.event.kind,'stops');
    assert.equal(restarted.lastEvent.kind,'restarts');
    assert.equal(restarted.status,'dropouts');
    assert.equal(restarted.counts.stops,1);
    assert.equal(restarted.counts.restarts,1);
    next.monitorThroughput(8e6,r=>reports.push(r),host);
    next.receivedBytes=24400000;
    const fresh=advance(0);
    assert.equal(fresh.status,'stable');
    assert.equal(fresh.counts.stops,0);
    assert.equal(fresh.counts.restarts,0);
    assert.equal(fresh.lastLoss,undefined);
});

test('WebUSB zaehlt nur erfolgreich eingetroffene Bytes, auch vor der Entnahme aus der Queue', async () => {
    const results = [{status:'ok',data:new DataView(new ArrayBuffer(2048),512,1024)},
        {status:'babble',data:new DataView(new ArrayBuffer(512))},{status:'ok',data:null}];
    const usb = new RspUsbTransport({ clearHalt:async()=>{}, transferIn:async()=>{
        if (!results.length) throw new Error('transfer failed');
        return results.shift();
    } },{});
    await usb.stream(0);
    await Promise.allSettled(usb.queue);
    assert.equal(usb.receivedBytes,1024);
    await usb.stream(1);
});

test('Durchsatzmeldungen laufen getrennt von RPC, bei Tunerwechsel und Stopp wird die Anzeige geleert', async () => {
    let tuner = 1;
    const worker = { postMessage: ({id}) => worker.onmessage({data:{id}}), terminate() {} };
    const seen = [];
    const source = new RspSource(()=>({tuner}),worker,null,m=>seen.push(m));
    await source.startReceiving();
    const notify = () => worker.onmessage({data:{throughput:{actual:123}}});
    notify();
    await source.setCenterFrequency(95e6);
    assert.deepEqual(seen,[null,{actual:123}]);
    tuner=2;
    await source.configure();
    notify();
    await source.close();
    notify();
    assert.deepEqual(seen,[null,{actual:123},null,{actual:123},null]);
});

test('RSPduo zeigt Ist im Titel und Soll im Hinweis und meldet einen Engpass nur beim Eintritt', () => {
    const main = readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
    const code = main.slice(main.indexOf('const usbRateFormat'),main.indexOf('const usbProvider ='));
    let warning = false;
    const row = { dataset:{}, style:{setProperty(k,v){this[k]=v;}}, setAttribute(k,v){this[k]=v;} };
    const output = {classList:{contains:()=>warning,toggle:(_,on)=>{ warning=on; }}};
    const messages = [], logs = [], rspProvider = {};
    vm.runInNewContext(code,{locale:'de-DE',rspProvider,$:id=>id==='rsp-throughput-row'?row:output,t:x=>x,dvb:null,
        showMessage:m=>messages.push(m),consoleDiagnostics:{warn:k=>logs.push(k)}});
    const report = rspProvider.onThroughput;
    const sample = {actual:22e6,expected:8e6*1024/336,warning:true};
    report(sample); report(sample);
    assert.equal(output.textContent,'⚠ 22,00 MB/s');
    assert.equal(row.style['--rate-fill'],'90%');
    assert.equal(row.dataset.status,'uneven');
    assert.equal(row['aria-valuenow'],'90');
    assert.equal(row.dataset.helpDetail,'22,00 / 24,38 MB/s');
    assert.equal(messages.length,1);
    assert.equal(logs.length,1);
    report({...sample,actual:24.4e6,warning:false});
    assert.equal(output.textContent,'24,40 MB/s');
    assert.equal(row.dataset.helpDetail,'24,40 / 24,38 MB/s');
    assert.equal(warning,false);
    assert.equal(row.style['--rate-fill'],'100%');
    assert.equal(row.dataset.status,'stable');
    const {usb,advance,reports} = setup();
    advance(24400000);
    usb.stability.event('errors');
    report(reports.at(-1));
    assert.equal(row.dataset.status,'uneven');
    assert.match(messages.at(-1),/USB-Fehler/);
    usb.stability.event('gaps',2);
    report(reports.at(-1));
    report(reports.at(-1));
    assert.equal(messages.length,3);
    assert.match(messages.at(-1),/Paketlücken/);
    assert.equal(row.dataset.status,'dropouts');
    assert.equal(row.style['--rate-fill'],'100%');
    assert.match(row.dataset.helpDetail,/Paketlücken 2/);
    assert.match(row.dataset.helpDetail,/2026-01-02 03:04:06.000 UTC/);
    assert.match(row.dataset.helpDetail,/Verworfene I\/Q-Daten 0 B/);
    report({...sample,actual:0,timeout:true});
    assert.equal(row.style['--rate-fill'],'0%');
    assert.equal(row.dataset.status,'dropouts');
    report(null);
    assert.equal(row.dataset.status,'measuring');
    assert.equal(output.textContent,'—');
    assert.equal(row.dataset.helpDetail,'');
});
