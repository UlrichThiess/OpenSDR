import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_VERSION } from '../src/version.js';
import { RspProvider } from '../src/rsp-source.js';
const device = serialNumber => ({ vendorId: 0x1df7, productId: 0x3020, serialNumber });
const deferred = () => { let resolve, reject; const promise = new Promise((ok, no) => { resolve = ok; reject = no; }); return { promise, resolve, reject }; };
test('Jeder Start oeffnet auch bei gespeichertem RSPduo die Auswahl unmittelbar', async () => {
    const chosen = device('A'); let prompts = 0;
    const provider = new RspProvider(() => ({}), () => {}, { getDevices: async () => [device('B'), chosen], requestDevice: () => { prompts++; return Promise.resolve(chosen); } });
    provider.identity = { ...chosen }; await provider.restore();
    for (let n = 0; n < 2; n++) {
        const selected = provider.selectForStart(); assert.equal(prompts, n + 1);
        await selected; assert.equal(await provider.getDevice(), chosen);
    }
});

test('Fehlende gespeicherte Berechtigung und laufende Wiederherstellung verzoegern den Klickdialog nicht', async () => {
    const chosen = device('A'), lookup = deferred(), selection = deferred(); let prompts = 0;
    const provider = new RspProvider(() => ({}), () => {}, { getDevices: () => lookup.promise, requestDevice: () => { prompts++; return selection.promise; } });
    provider.identity = { ...chosen };
    const restoring = provider.restore(), selecting = provider.selectForStart();
    assert.equal(prompts, 1);
    selection.resolve(chosen); await selecting;
    lookup.resolve([]); await restoring;
    assert.equal(provider.device, chosen, 'Spaete Wiederherstellung darf Klickauswahl nicht ersetzen');
});

test('USB-Neuanmeldung nach Firmware verwendet das neue USBDevice ohne weiteren Dialog', async () => {
    const boot = device('A'), ready = device('A'); let current = boot, prompts = 0;
    const provider = new RspProvider(() => ({}), () => {}, { getDevices: async () => [current], requestDevice: async () => { prompts++; return boot; } });
    await provider.select(); current = ready;
    assert.equal(await provider.getDevice(), ready);
    assert.equal(await provider.getDevice(), ready); assert.equal(prompts, 1);
});

test('Get ohne Freigabe und abgezogenes Geraet oeffnen niemals einen nachtraeglichen Dialog', async () => {
    const chosen = device('A'); let connected = true, prompts = 0;
    const provider = new RspProvider(() => ({}), () => {}, { getDevices: async () => connected ? [chosen] : [], requestDevice: async () => { prompts++; return chosen; } });
    await assert.rejects(provider.get(), /Empfang starten/); assert.equal(prompts, 0);
    await provider.select(); connected = false;
    await assert.rejects(provider.getDevice(), /Empfang starten/); assert.equal(prompts, 1); assert.equal(provider.device, null);
    connected = true; await provider.selectForStart(); assert.equal(prompts, 2);
});

test('Abbruch verwirft den Start und der naechste Klick kann erneut auswaehlen', async () => {
    const cancelled = new Error('cancelled'); cancelled.name = 'NotFoundError';
    const chosen = device('A'); let prompts = 0;
    const provider = new RspProvider(() => ({}), () => {}, { getDevices: async () => [chosen], requestDevice: () => ++prompts === 1 ? Promise.reject(cancelled) : Promise.resolve(chosen) });
    await assert.rejects(provider.selectForStart(), { name: 'NotFoundError' });
    await assert.rejects(provider.get(), { name: 'NotFoundError' });
    await provider.selectForStart(); assert.equal(await provider.getDevice(), chosen); assert.equal(prompts, 2);
});

test('Gespeicherte Seriennummer waehlt keinen anderen oder mehrdeutigen Empfaenger aus', async () => {
    for (const devices of [[device('B')], [device('A'), device('A')]]) {
        const provider = new RspProvider(() => ({}), () => {}, { getDevices: async () => devices, requestDevice: () => assert.fail('Hintergrunddialog') });
        provider.identity = { ...device('A') }; await provider.restore(); assert.equal(provider.device, null);
        await assert.rejects(provider.get(), /Empfang starten/);
    }
});

test('Die Worker-URL des RSPduo enthaelt die aktuelle App-Version', async t=>{
    const chosen=device('A');
    const provider=new RspProvider(()=>({}),()=>{},{getDevices:async()=>[chosen]});
    provider.useDevice(chosen);
    let workerUrl;
    globalThis.document={baseURI:'https://example.test/OpenSDR/'};
    globalThis.Worker=class {
        constructor(url){workerUrl=url;}
        postMessage({id}){this.onmessage({data:{id}});}
        terminate(){}
    };
    t.after(()=>{delete globalThis.document; delete globalThis.Worker;});
    const source=await provider.get();
    await source.close();
    assert.equal(workerUrl.pathname,'/OpenSDR/assets/rsp-worker.js');
    assert.equal(workerUrl.searchParams.get('v'),APP_VERSION);
});
