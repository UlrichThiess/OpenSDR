import test from 'node:test';
import assert from 'node:assert/strict';
import { beginFirmwareLoading } from '../src/firmware-overlay.js';
import { prepareRsp, waitForRsp, RSP_FILTERS } from '../src/rsp-usb.js';
import { RspProvider } from '../src/rsp-source.js';
import { UsbReceiverProvider } from '../src/usb-source.js';

const ready = {vendorId:0x1df7, productId:0x3020, serialNumber:'DUO-1', deviceVersionMajor:3};
const boot = { ...ready, deviceVersionMajor:2, deviceVersionMinor:0, deviceVersionSubminor:0,
    open:async()=>{}, configuration:{}, claimInterface:async()=>{}, close:async()=>{},
    controlTransferOut:async(_,bytes)=>({status:'ok',bytesWritten:bytes.length}) };
const firmware = async () => ({ ok:true, arrayBuffer: async () => new ArrayBuffer(4200) });
const settle = () => new Promise(resolve => setImmediate(resolve));
function fixture(t) {
    t.mock.timers.enable({ apis:['setTimeout','Date'], now:1 });
    const overlay = {hidden:true}, button = {hidden:true};
    const shell = {inert:false,setAttribute(k,v){this[k]=v;}, removeAttribute(k){delete this[k];}};
    const doc = { documentElement:{hasAttribute:()=>false}, querySelector:()=>shell,
        getElementById:id=>({'startup-overlay':overlay,'startup-usb':button,'usb-start-title':{textContent:'USB-Gerät auswählen'}}[id]) };
    const listeners = new Map();
    const usb = { devices:[boot], async getDevices(){return this.devices;},
        addEventListener(name,fn){listeners.set(name,fn);}, removeEventListener(name,fn){assert.equal(listeners.get(name),fn);listeners.delete(name);} };
    const tick = async ms => { t.mock.timers.tick(ms); await settle(); };
    return { shell, overlay, button, usb, listeners, tick, doc };
}

test('Nur bei mehr als einer Sekunde Firmwarewartezeit den Hintergrund abdunkeln und bis zum Connect sperren', async t=>{
    const {overlay, shell, button, listeners, usb, tick, doc} = fixture(t);
    const loading = beginFirmwareLoading(doc);
    const done = prepareRsp(boot,'https://example.test/',usb,firmware,loading).finally(()=>loading.close());
    await settle();
    await tick(999);
    assert.ok(overlay.hidden && !shell.inert);
    await tick(1);
    assert.ok(!overlay.hidden && shell.inert && button.hidden);
    assert.equal(shell['aria-busy'],'true');
    await tick(16000);
    usb.devices = [ready];
    listeners.get('connect')({device:ready});
    assert.equal(await done,ready);
    assert.ok(overlay.hidden && !shell.inert);
    assert.equal(shell['aria-busy'],undefined);
    assert.equal(listeners.size,0);
});

test('Schneller Neustart ohne Seriennummer im ROM, neue Kennung und Firmware 2.1.0 im selben Start',async t=>{
    const {usb,doc,overlay,tick} = fixture(t);
    const runtime = {...ready,deviceVersionMajor:2,deviceVersionMinor:1,deviceVersionSubminor:0};
    const loader = {...boot,serialNumber:'',async close(){usb.devices=[runtime];}};
    usb.devices=[loader];
    t.mock.method(globalThis,'fetch',firmware);
    globalThis.document={baseURI:'https://example.test/'};
    t.after(()=>delete globalThis.document);
    const rsp = new RspProvider(()=>({}),()=>{},usb);
    let count=0;
    rsp.beginFirmware = () => { count++; return beginFirmwareLoading(doc); };
    const provider = new UsbReceiverProvider(rsp,usb);
    const selected = await provider.prepareDevice(loader);
    assert.equal(selected,runtime);
    provider.useDevice(selected);
    assert.equal(await rsp.getDevice(),runtime);
    assert.equal(await provider.prepareDevice(runtime),runtime);
    assert.equal(rsp.identity.serialNumber,ready.serialNumber);
    await tick(1100);
    assert.ok(overlay.hidden);
    assert.equal(count,1);
});

test('Freigabe im laufenden Start nur nach Klick und ohne erneutes Schreiben der Firmware',async t=>{
    const {usb,button,doc,overlay,tick,listeners} = fixture(t);
    const loading = beginFirmwareLoading(doc);
    let requests=0;
    usb.requestDevice = async ({filters})=>{requests++;assert.deepEqual(filters,RSP_FILTERS);return ready;};
    usb.devices=[];
    const done=waitForRsp(boot,[boot],usb,loading).finally(()=>loading.close());
    await settle(); await tick(3100);
    assert.equal(requests,0);
    assert.ok(!button.hidden && !overlay.hidden);
    button.onclick();
    assert.equal(requests,1);
    assert.equal(await done,ready);
    assert.ok(button.hidden && overlay.hidden);
    assert.equal(button.onclick,null);
    assert.equal(listeners.size,0);
});

test('Anderen RSPduo nie automatisch waehlen, Warteende und Fehler entsperren die Anwendung',async t=>{
    const {usb,doc,overlay,shell,listeners,tick}=fixture(t);
    const other={...ready,serialNumber:'DUO-2'};
    usb.devices=[other];
    const loading=beginFirmwareLoading(doc);
    const failed=assert.rejects(waitForRsp({...boot,serialNumber:''},[boot,other],usb,loading).finally(()=>loading.close()),/USB-Freigabe/);
    await settle();await tick(2000);assert.ok(shell.inert);
    await tick(28000);await failed;
    assert.ok(overlay.hidden && !shell.inert);
    assert.equal(listeners.size,0);
});

test('Abbruch beim Firmwareabruf schliesst die Ladeanzeige und gibt den RSPduo frei',async t=>{
    const {usb,doc,overlay,shell,tick}=fixture(t);
    const loading=beginFirmwareLoading(doc);
    let closed=0;
    const failed=assert.rejects(prepareRsp({...boot,async close(){closed++;}},'https://example.test/',usb,
        ()=>new Promise(()=>{}),loading).finally(()=>loading.close()),/Firmwareabruf/);
    await settle(); await tick(1200); assert.ok(!overlay.hidden);
    await tick(8800);await failed;
    assert.equal(closed,1);
    assert.ok(overlay.hidden && !shell.inert);
});

test('Altes und neues USB-Objekt gleichzeitig sichtbar, keine zweite Firmwareuebertragung', async t=>{
    const {usb,tick,listeners}=fixture(t);
    usb.devices=[boot,ready];
    let startup=true;
    usb.getDevices=async()=>{
        if (startup) {
            startup=false;
            throw Object.assign(new Error('USB reconnect'),{name:'NetworkError'});
        }
        return usb.devices;
    };
    const pending=waitForRsp(boot,[boot],usb);
    await settle();await tick(200);
    const device=await pending;
    assert.equal(device,ready);
    assert.equal(listeners.size,0);
    const provider=new RspProvider(()=>({}),()=>{},usb);
    provider.useDevice(device);
    assert.equal(await provider.getDevice(),ready);
});

test('Abweichende Seriennummer benoetigt eine ausdrueckliche Auswahl', async t=>{
    const {usb,tick,doc}=fixture(t);
    usb.devices=[{...ready,serialNumber:'DUO-2'}];
    const loading=beginFirmwareLoading(doc);
    const pending=waitForRsp(boot,[boot],usb,loading).finally(()=>loading.close());
    await settle();await tick(3000);
    usb.devices=[ready];
    await tick(200);
    assert.equal(await pending,ready);
});
