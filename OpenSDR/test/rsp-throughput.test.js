import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { RspUsbTransport } from '../src/rsp-usb.js';
import { RspSource } from '../src/rsp-source.js';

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
    const host = { performance: { now: () => time },
        setInterval(fn, ms) { assert.equal(ms,1000); tick=fn; return 123; },
        clearInterval(id) { assert.equal(id,123); tick=null; } };
    usb.monitorThroughput(rate, data => reports.push(data), host);
    return { usb, reports, advance(bytes, ms=1000) {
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
    assert.deepEqual(reports[0],{actual:0,expected:8e6*1024/336,warning:true,elapsedMs:160,timeout:true});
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
    report({...sample,actual:0,timeout:true});
    assert.equal(row.style['--rate-fill'],'0%');
    assert.equal(row.dataset.status,'dropouts');
    report(null);
    assert.equal(row.dataset.status,'measuring');
    assert.equal(output.textContent,'—');
    assert.equal(row.dataset.helpDetail,'');
});
