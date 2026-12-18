import test from 'node:test';
import assert from 'node:assert/strict';
import { RspUsbTransport, packetAlignment, rspConfig, rspLnaMax, prepareRsp, restartRspFirmware, sameRsp, openRsp, deadline } from '../src/rsp-usb.js';
import { normalizePreferences } from '../src/preferences.js';
import { normalizeRdsHistory } from '../src/rds-history.js';
import { RspSource } from '../src/rsp-source.js';
const device = extra => ({ vendorId:0x1df7,productId:0x3020,serialNumber:'123',deviceVersionMajor:3,
    open:async()=>{},claimInterface:async()=>{},close:async()=>{},clearHalt:async()=>{},configuration:{},...extra });
function raw(shift = 0, start = 0) {
    const bytes = new Uint8Array(384*1024), view = new DataView(bytes.buffer);
    for(let i=0;i<383;i++) view.setUint32(i*1024+shift,(start+i*336)>>>0,true);
    return bytes;
}
test('Paketposition und Ueberlauf der Samplezaehler werden korrekt erkannt',()=>{
    assert.equal(packetAlignment(raw()),0);
    assert.equal(packetAlignment(raw(512)),512);
    assert.equal(packetAlignment(raw(0,0xfffff000)),0);
    assert.throws(()=>packetAlignment(new Uint8Array(100)),/kurze/);
    assert.throws(()=>packetAlignment(new Uint8Array(384*1024)),/Paketfolge/);
});
test('RSPduo-Auswahl und Tuner-spezifische Eingangsgrenzen',()=>{
    assert.ok(sameRsp(device(),{serialNumber:'123'}));
    assert.ok(!sameRsp(device({serialNumber:'456'}),{serialNumber:'123'}));
    assert.ok(!sameRsp(device({productId:0x3030}),{serialNumber:'123'}));
    assert.equal(rspLnaMax(7100000,'1','hiz'),4);
    assert.equal(rspLnaMax(7100000,'2','hiz'),6);
    const c=rspConfig({'rsp-tuner':'2','rsp-antenna':'hiz','rsp-am-notch':true,'rsp-bias':true,'rsp-lna':'9','rsp-gr':99},7100000);
    assert.equal(c.antenna,0); assert.equal(c.amNotch,false); assert.equal(c.bias,true); assert.equal(c.lna,6);assert.equal(c.gr,59);
});
test('USB-Steuertransfers nutzen Alternate-Setting und pruefen Antwortlaengen',async()=>{
    const calls=[],module={HEAPU8:new Uint8Array(32)};
    const usb=new RspUsbTransport(device({selectAlternateInterface:async(...a)=>calls.push(a),controlTransferIn:async()=>({status:'ok',data:new DataView(Uint8Array.from([1,2]).buffer)})}),module);
    await usb.control(1,11,3,0,0,0);assert.deepEqual(calls,[[0,3]]);
    await usb.control(0xc0,1,0,0,2,4);assert.deepEqual([...module.HEAPU8.slice(4,6)],[1,2]);
    await assert.rejects(usb.control(0xc0,1,0,0,3,4),/unvollständig/);
});
test('NetworkError bei USB-Steuerung bewahrt den Befehl und sperrt weitere Einzelbefehle bis zum Neustart', async () => {
    for (const [type, request, value, index, length, direction] of [[0x40, 0x41, 0x1234, 0xabcd, 0, 'OUT'], [0xc0, 0x42, 0, 8, 4, 'IN'], [1, 11, 3, 0, 0, 'OUT']]) {
        let calls = 0;
        const fail = async () => { calls++; throw Object.assign(new Error('A transfer error has occurred.'), { name: 'NetworkError' }); };
        const usb = new RspUsbTransport(device({ opened: true, controlTransferOut: fail, controlTransferIn: fail, selectAlternateInterface: fail }), { HEAPU8: new Uint8Array(32) });
        await assert.rejects(usb.control(type, request, value, index, length, 0), error => {
            assert.match(error.message, /RSPduo-USB-Steuerung.*NetworkError: A transfer error has occurred/);
            assert.ok(error.message.includes(direction));
            assert.ok(error.message.includes('0x' + request.toString(16).padStart(2, '0')));
            assert.ok(error.message.includes('0x' + value.toString(16).padStart(4, '0')));
            assert.ok(error.message.includes('0x' + index.toString(16).padStart(4, '0')));
            return true;
        });
        assert.equal(usb.restartRequired, true);
        const original = usb.error;
        await assert.rejects(usb.control(0x40, 0x45, 0, 0, 0, 0), error => error.message === original);
        assert.equal(calls, 1, 'Weder Wiederholung noch Bereinigung darf weiter auf den defekten Zustand schreiben');
        await usb.close();
    }
});
test('Andere Steuerfehler und abgezogene Geraete erlauben keinen automatischen Neustart', async () => {
    for (const name of ['SecurityError', 'NotFoundError', 'AbortError', 'TimeoutError', 'InvalidStateError']) {
        const usb = new RspUsbTransport(device({ controlTransferOut: async () => { throw Object.assign(new Error('control failed'), { name }); } }), { HEAPU8: new Uint8Array(1) });
        await assert.rejects(usb.control(0x40, 0x41, 0, 0, 0, 0), error => error.message.includes(name));
        assert.equal(!!usb.restartRequired, false);
    }
    const usb = new RspUsbTransport(device({ opened: false, controlTransferOut: async () => { throw Object.assign(new Error('device gone'), { name: 'NetworkError' }); } }), { HEAPU8: new Uint8Array(1) });
    await assert.rejects(usb.control(0x40, 0x41, 0, 0, 0, 0), /device gone/);
    assert.equal(!!usb.restartRequired, false);
});
test('Versetzte USB-Daten bleiben lueckenlos ueber Transfergrenzen erhalten',async()=>{
    const first=raw(512), second=new Uint8Array(384*1024).fill(22);
    let n=0;
    const usb=new RspUsbTransport(device({transferIn:async()=>({status:'ok',data:new DataView((n++===0?first:second).buffer)})}),{});
    await usb.stream(0);
    const a=await usb.read(),b=await usb.read();
    const expected=new Uint8Array(first.length-512+second.length);expected.set(first.subarray(512));expected.set(second,first.length-512);
    assert.deepEqual([...a,...b], [...expected.subarray(0,a.length+b.length)]);
    assert.equal(usb.queue.length,4);
    await usb.stream(1);assert.equal(usb.queue.length,0);assert.equal(usb.active,false);
});
test('STOP-Flush begrenzt auch dauerhaft eintreffende oder leere Pakete auf 32 Reads', async () => {
    for (const length of [0, 1024]) {
        let reads = 0;
        const usb = new RspUsbTransport(device({
            transferIn: async (endpoint, requested) => {
                assert.equal(endpoint, 1); assert.equal(requested, 1024); reads++;
                return { status: 'ok', data: new DataView(new ArrayBuffer(length)) };
            },
            selectAlternateInterface: () => assert.fail('Kein Abbruch ohne ausstehenden Transfer')
        }), {});
        usb.tail = new Uint8Array(512); usb.aligned = true;
        await usb.stream(2);
        assert.equal(reads, 32); assert.equal(usb.tail.length, 0); assert.equal(usb.aligned, false);
        assert.equal(usb.queue.length, 0); assert.equal(usb.active, false);
        await usb.stream(3); assert.equal(reads, 32, 'ResetDevice bleibt No-op');
    }
});
test('STOP-Flush verwirft auch 32 babble-Antworten begrenzt, ohne die Sitzung zu schliessen', async () => {
    let reads = 0, clears = 0;
    const usb = new RspUsbTransport(device({
        clearHalt: async () => { clears++; },
        transferIn: async (endpoint, length) => {
            assert.equal(endpoint, 1); assert.equal(length, 1024); reads++;
            return { status: 'babble', data: null };
        },
        close: () => assert.fail('Verworfene Flush-Daten duerfen die Sitzung nicht schliessen'),
        selectAlternateInterface: () => assert.fail('Kein ausstehender Read zum Abbrechen')
    }), {});
    usb.tail = new Uint8Array(512); usb.aligned = true;
    await usb.stream(2);
    assert.equal(reads, 32); assert.equal(clears, 1, 'Babble ist kein STALL');
    assert.equal(usb.error, ''); assert.equal(!!usb.restartRequired, false);
    assert.equal(usb.tail.length, 0); assert.equal(usb.aligned, false); assert.equal(usb.queue.length, 0);
});
test('STOP-Flush meldet andere USB-Statusfehler weiterhin', async () => {
    for (const status of ['stall', 'unknown']) {
        let reads = 0, closes = 0;
        const usb = new RspUsbTransport(device({
            transferIn: async () => { reads++; return { status }; },
            close: async () => { closes++; }
        }), {});
        await assert.rejects(usb.stream(2), new RegExp('RSPduo-USB-Auslesen nach STOP.*USB-Status ' + status));
        assert.equal(reads, 1); assert.equal(closes, 1);
    }
});
for (const overflows of [0, 2]) test(`STOP-Flush beendet einen leeren Endpunkt nach ${overflows} Ueberlaeufen vor der Wiederherstellung`, async () => {
    let rejectRead, finishRead, reads = 0, pending = false;
    const order = [];
    const usb = new RspUsbTransport(device({
        clearHalt: async () => { order.push('clear'); },
        transferIn: () => {
            if (++reads <= overflows) return Promise.resolve({ status: 'babble', data: null });
            pending = true;
            return new Promise((_resolve, reject) => { rejectRead = reject; }).finally(() => {
                return new Promise(resolve => { finishRead = () => { pending = false; order.push('settled'); resolve(); }; });
            });
        },
        selectAlternateInterface: async (iface, alternate) => {
            assert.equal(iface, 0); order.push(alternate);
            if (alternate === 0) {
                rejectRead(Object.assign(new Error('Endpoint removed'), { name: 'AbortError' }));
                setTimeout(() => finishRead(), 10);
            } else assert.equal(pending, false);
        },
        close: () => assert.fail('Normaler Flush-Leerlauf darf die Verbindung nicht schliessen')
    }), {});
    await usb.stream(2);
    assert.deepEqual(order, ['clear', 0, 'settled', 3]); assert.equal(reads, overflows + 1);
    assert.equal(pending, false); assert.equal(usb.error, '');
});
test('STOP-Flush darf keine aktive Lesepipeline uebernehmen', async () => {
    const usb = new RspUsbTransport(device({ transferIn: async () => ({ status: 'ok', data: new DataView(raw().buffer) }) }), {});
    await usb.stream(0);
    await assert.rejects(usb.stream(2), /vor dem Auslesen nicht beendet/);
    assert.equal(usb.active, true); assert.equal(usb.queue.length, 4);
    await usb.stream(1);
});
test('Fehler beim Flush und beim Abbruch schliessen vor weiterer nativer Bereinigung', async () => {
    for (const mode of ['read', 'cancel', 'restore']) {
        let rejectRead, closed = 0;
        const usb = new RspUsbTransport(device({ opened: true,
            transferIn: async () => {
                if (mode === 'read') throw Object.assign(new Error('flush read failed'), { name: 'NetworkError' });
                return new Promise((_resolve, reject) => { rejectRead = reject; });
            },
            selectAlternateInterface: async (_iface, alternate) => {
                if (mode === 'cancel' || alternate === 3) throw new Error('flush alternate failed');
                rejectRead(Object.assign(new Error('Endpoint removed'), { name: 'AbortError' }));
            },
            close: async () => {
                await new Promise(resolve => setTimeout(resolve, 5));
                rejectRead?.(new Error('closed')); closed++;
            }
        }), {});
        await assert.rejects(usb.stream(2), /RSPduo-USB-Auslesen nach STOP.*flush .*failed/);
        assert.equal(closed, 1); assert.equal(!!usb.restartRequired, mode === 'read');
        await assert.rejects(usb.stream(0), /RSPduo-USB-Auslesen nach STOP/);
        await usb.stream(1); await usb.close(); assert.equal(closed, 1);
    }
});
test('Haengender Flush-Abbruch endet begrenzt und stellt den Endpunkt nicht nachtraeglich wieder her', async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let rejectRead, closed = 0;
    const alternates = [];
    const usb = new RspUsbTransport(device({
        transferIn: () => new Promise((_resolve, reject) => { rejectRead = reject; }),
        selectAlternateInterface: async (_iface, alternate) => { alternates.push(alternate); },
        close: async () => { rejectRead(new Error('closed')); closed++; }
    }), {});
    const failed = assert.rejects(usb.stream(2), /Flush konnte nicht beendet werden/);
    for (let i = 0; i < 10; i++) await Promise.resolve();
    assert.equal(typeof rejectRead, 'function');
    t.mock.timers.tick(100);
    for (let i = 0; i < 10; i++) await Promise.resolve();
    t.mock.timers.tick(2500);
    await failed;
    assert.equal(closed, 1); assert.deepEqual(alternates, [0]);
});
test('Haengende Flush-Synchronisierung beendet die Verbindung ohne neue Reads', async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let finish, closed = 0;
    const usb = new RspUsbTransport(device({
        clearHalt: () => new Promise(resolve => { finish = resolve; }),
        transferIn: () => assert.fail('Kein Read nach Synchronisierungs-Timeout'),
        close: async () => { closed++; finish(); }
    }), {});
    const failed = assert.rejects(usb.stream(2), /Flush kann den Endpunkt nicht synchronisieren/);
    t.mock.timers.tick(2500);
    await failed; assert.equal(closed, 1); assert.ok(!usb.readTimedOut);
});
test('Freie Firmware wird nur im ROM-Modus in RAM geladen und neu angemeldet',async()=>{
    const calls=[],firmware=new Uint8Array(5000).fill(17);
    const boot=device({deviceVersionMajor:2,deviceVersionMinor:0,deviceVersionSubminor:0,controlTransferOut:async(setup,data)=>{calls.push([setup.request,setup.value,data.length]);return {status:'ok',bytesWritten:data.length};}});
    const identity=await prepareRsp(boot,'https://example.test/vendor/openrsp/',{getDevices:async()=>[device()]},async()=>({ok:true,arrayBuffer:async()=>firmware.buffer}));
    assert.equal(identity.serialNumber,'123');assert.deepEqual(calls,[[0x44,0,4096],[0x44,4096,904],[0x41,0x8008,0],[0x40,1,0]]);
    await prepareRsp(device(),'https://example.test/',{},()=>assert.fail('Keine Firmware bei bereits laufendem Geraet laden'));
});
test('Bereits geladener RSP wird vor der Worker-Uebergabe nicht erneut geoeffnet oder geschlossen', async () => {
    const ready = device({ open: () => assert.fail('Kein doppeltes Open'), claimInterface: () => assert.fail('Kein doppeltes Claim'), close: () => assert.fail('Kein zusaetzliches Close') });
    assert.equal((await prepareRsp(ready, 'https://example.test/')).serialNumber, '123');
    await assert.rejects(prepareRsp(device({ productId: 0x2838 }), 'https://example.test/'), /Nur RSPduo/);
});
const rebootUsb = getDevices => ({ getDevices });
const rebootDevice = extra => device({
    controlTransferIn: async () => ({ status:'ok',data:new DataView(new ArrayBuffer(2)) }),
    reset: () => assert.fail('Kein wirkungsloser Bus-Reset'),
    controlTransferOut: async () => ({ status: 'ok', bytesWritten: 0 }), ...extra
});
test('CPU-Neustart nutzt RAM-Sequenz und oeffnet nur das eindeutig neu angemeldete Geraet', async () => {
    const calls = [];
    const old = rebootDevice({ open: async () => calls.push('old-open'), claimInterface: async () => calls.push('old-claim'),
        controlTransferOut: async (setup, data) => {
            assert.equal(setup.requestType, 'vendor'); assert.equal(setup.recipient, 'device'); assert.equal(setup.index, 0);
            assert.equal(data.length, 0); calls.push([setup.request, setup.value]); return { status: 'ok', bytesWritten: 0 };
        }, close: async () => { await Promise.resolve(); calls.push('old-closed'); } });
    const fresh = device({ configuration: null, open: async () => calls.push('new-open'),
        selectConfiguration: async n => { assert.equal(n, 1); calls.push('new-config'); }, claimInterface: async () => calls.push('new-claim') });
    const other = device({ serialNumber: 'other', open: () => assert.fail('Kein anderes Geraet oeffnen') });
    assert.equal(await restartRspFirmware(old, rebootUsb(async () => { calls.push('get-devices'); return [other, fresh]; })), fresh);
    assert.deepEqual(calls, ['old-open', 'old-claim', [0x41, 0x8008], [0x40, 1], 'old-closed', 'get-devices', 'new-open', 'new-config', 'new-claim']);
    await assert.rejects(restartRspFirmware(old, rebootUsb(async () => [fresh, device()])), /nicht eindeutig/);
    await assert.rejects(restartRspFirmware(old, rebootUsb(async () => [device({ deviceVersionMajor: 2 })])), /erneut Firmware/);
});
test('CPU-Neustart wartet auf Abmeldung statt das noch sichtbare alte Handle wiederzuverwenden', async t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    let polls = 0, oldOpens = 0, done = false;
    const old = rebootDevice({ open: async () => { oldOpens++; } }), fresh = device();
    const usb = rebootUsb(async () => { polls++; return polls === 1 ? [old] : polls === 2 ? [] : [fresh]; });
    const restarting = restartRspFirmware(old, usb).then(next => { done = true; return next; });
    for (let i = 0; i < 30; i++) await Promise.resolve();
    assert.equal(polls, 1); assert.equal(done, false);
    t.mock.timers.tick(100);
    for (let i = 0; i < 10; i++) await Promise.resolve();
    assert.equal(polls, 2); assert.equal(done, false);
    t.mock.timers.tick(100);
    assert.equal(await restarting, fresh); assert.equal(oldOpens, 1);
});
test('Verlorene Reboot-Antwort ist nur mit erneuter Anmeldung erfolgreich', async t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    const old = rebootDevice({ controlTransferOut: async setup => {
        if (setup.request === 0x40) throw Object.assign(new Error('reboot transfer failed'), { name: 'NetworkError' });
        return { status: 'ok', bytesWritten: 0 };
    } });
    const fresh = device();
    assert.equal(await restartRspFirmware(old, rebootUsb(async () => [fresh])), fresh);
    let polls = 0;
    const usb = rebootUsb(async () => { polls++; return [old]; });
    const failure = assert.rejects(restartRspFirmware(old, usb), /erneut freigegeben.*reboot transfer failed/);
    for (let i = 0; i < 30; i++) await Promise.resolve();
    assert.equal(polls, 1);
    t.mock.timers.tick(8001); await failure;
});
test('Fehlende USB-Freigabe nach Reboot verlangt eine neue Auswahl und oeffnet kein anderes Geraet', async t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    const old = rebootDevice();
    const other = device({ serialNumber: 'other', open: () => assert.fail('Fremdes Geraet') });
    let polls = 0;
    const failure = assert.rejects(restartRspFirmware(old, rebootUsb(async () => { polls++; return [other]; })), /Empfang starten.*auswählen/);
    for (let i = 0; i < 30; i++) await Promise.resolve();
    assert.equal(polls, 1); t.mock.timers.tick(8001); await failure;
});
test('CPU-Neustart-Timeout und Bereinigung warten auf denselben Close', async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let started, finish, closes = 0, done = false;
    const resetting = new Promise(resolve => { started = resolve; });
    const old = rebootDevice({ controlTransferOut: () => { started(); return new Promise(() => {}); },
        close: () => { closes++; return new Promise(resolve => { finish = resolve; }); } });
    const failure = assert.rejects(restartRspFirmware(old, rebootUsb(() => assert.fail('Kein Wiedereroeffnen nach Timeout'))), /Firmware-Neustart dauert zu lange/).then(() => { done = true; });
    await resetting; t.mock.timers.tick(4001);
    for (let i = 0; i < 10; i++) await Promise.resolve();
    assert.equal(closes, 1); assert.equal(done, false);
    finish(); await failure; assert.equal(closes, 1);
});
test('Abgelehnte CPU-Vorbereitung sendet keinen Reboot und bewahrt den Fehler', async () => {
    for (const fail of ['stall', 'security', 'network']) {
        let closed = 0, commands = 0;
        const old = rebootDevice({ controlTransferOut: async setup => {
            commands++; assert.equal(setup.request, 0x41);
            if (fail === 'stall') return { status: 'stall', bytesWritten: 0 };
            throw Object.assign(new Error('cpu prepare failed'), { name: fail === 'security' ? 'SecurityError' : 'NetworkError' });
        }, close: async () => { closed++; } });
        await assert.rejects(restartRspFirmware(old, rebootUsb(() => assert.fail('Keine erneute Suche nach Vorbereitungfehler'))), /vorbereitet|cpu prepare failed/);
        assert.equal(commands, 1); assert.equal(closed, 1);
    }
});
test('Fehler beim Schliessen nach CPU-Neustart darf kein erneutes Claim ausloesen', async () => {
    const old = rebootDevice({ close: async () => { throw new Error('test close failed'); } });
    await assert.rejects(restartRspFirmware(old, rebootUsb(() => assert.fail('Kein neues Handle bei fehlgeschlagenem Close'))), /test close failed/);
});
test('Oeffnungsfehler schliesst USB, Timeout beendet den Vorgang',async()=>{
    let closed=0,cancelled=0;
    await assert.rejects(openRsp(device({claimInterface:async()=>{throw new Error('busy');},close:async()=>closed++})),/SDRplay-Dienst/);
    assert.equal(closed,1);
    await assert.rejects(deadline(new Promise(()=>{}),10,'timeout',()=>cancelled++),/timeout/);assert.equal(cancelled,1);
});
test('RSP-Einstellungen behalten eigene Raten und Bias-Tee nach Laden',()=>{
    const p=normalizePreferences({controls:{source:'sdrplay','sample-rate':'10000000','rtl-sample-rate':'1024000','rsp-tuner':'2','rsp-antenna':'hiz','rsp-bias':true,'rsp-gr':55}}).controls;
    assert.equal(p['sample-rate'],'10000000'); assert.equal(p['rsp-sample-rate'],'10000000');assert.equal(p['rtl-sample-rate'],'1024000');assert.equal(p['rsp-tuner'],'2');assert.equal(p['rsp-gr'],55);assert.equal(p['rsp-bias'],true);
    assert.equal(normalizePreferences({controls:{source:'usb','sample-rate':'10000000'}}).controls['sample-rate'],'2048000');
    assert.equal(normalizePreferences({controls:{source:'usb','sample-rate':'1024000'}}).controls['rtl-sample-rate'],'1024000');
});
test('Worker-RPC ordnet Antworten zu und beendet offene Anfragen beim Schliessen',async()=>{
    const sent=[];let terminated=0;
    const worker={postMessage:message=>sent.push(message),terminate:()=>terminated++};
    const source=new RspSource(()=>({tuner:1}),worker);
    await source.setSampleRate(4000000);await source.setCenterFrequency(97000000);
    const start=source.startReceiving(),request=sent.at(-1);
    assert.equal(request.value.rate,4000000);assert.equal(request.value.hz,97000000);
    worker.onmessage({data:{id:request.id,result:null}});await start;
    const reading=source.readSamples(1024),rejected=assert.rejects(reading,/beendet/);
    const closing=source.close();worker.onmessage({data:{id:sent.at(-1).id,result:null}});await closing;await rejected;
    assert.equal(terminated,1);assert.equal(source.pending.size,0);
    await assert.rejects(source.rpc('read',1),/beendet/);
});


test('RDS und DAB-DLS behalten SDRplay-Zuordnungen beim Speichern',()=>{
    const id='sdrplay:dab:178352000:61649';
    const stored=normalizeRdsHistory({version:1,stations:[
        {name:'RADIO',frequencies:['sdrplay:97000000'],frequencyPis:{'sdrplay:97000000':'1234'}},
        {name:'DAB RADIO',id,frequencies:[id],frequencyPis:{[id]:'F0D1'}}
    ]});
    assert.deepEqual(stored.stations[0].frequencies,['sdrplay:97000000']);
    assert.equal(stored.stations[0].frequencyPis['sdrplay:97000000'],'1234');
    assert.equal(stored.stations[1].id,id);assert.deepEqual(stored.stations[1].frequencies,[id]);
});
test('Ein abgestuerzter Worker wird beendet und Close wartet nicht auf eine neue Antwort',async()=>{
    let terminated=0;
    const worker={postMessage:()=>{},terminate:()=>terminated++};
    const source=new RspSource(()=>({}),worker);
    const pending=source.rpc('open'), rejected=assert.rejects(pending,/crash/);
    worker.onerror({message:'crash'});await rejected;await source.close();
    assert.equal(terminated,1);assert.equal(source.pending.size,0);
});
test('Gleichzeitiges Schliessen sendet nur einen Worker-Auftrag und sperrt neue Befehle', async () => {
    const sent = []; let terminated = 0;
    const worker = { postMessage: value => sent.push(value), terminate: () => terminated++ };
    const source = new RspSource(() => ({}), worker);
    const first = source.close(), second = source.close();
    assert.equal(first, second); assert.equal(sent.length, 1); assert.equal(sent[0].type, 'close');
    await assert.rejects(source.readSamples(1024), /beendet/);
    worker.onmessage({ data: { id: sent[0].id, result: null } });
    await Promise.all([first, second]); await source.close(); assert.equal(terminated, 1);
});

test('Timeout beim Stoppen sperrt USB-Befehle waehrend Close und bewahrt den Fehler', async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let finish, closed = 0;
    const usb = new RspUsbTransport(device({
        transferIn: () => new Promise(() => {}),
        selectAlternateInterface: () => assert.fail('Kein Zustandswechsel waehrend Close'),
        reset: () => assert.fail('Kein Reset waehrend Close'),
        close: () => { closed++; return new Promise(resolve => { finish = resolve; }); }
    }), {});
    await usb.stream(0);
    const stopped = assert.rejects(usb.stream(1), /beim Stoppen/);
    t.mock.timers.tick(2501); await stopped;
    usb.error = 'RSPduo antwortet beim Stoppen nicht.';
    usb.error = 'Fehler aus der Bereinigung';
    assert.equal(usb.error, 'RSPduo antwortet beim Stoppen nicht.');
    for (const operation of [0, 3]) await assert.rejects(usb.stream(operation), /beim Stoppen/);
    await assert.rejects(usb.control(1, 11, 0, 0, 0, 0), /beim Stoppen/);
    await usb.stream(1);
    const first = usb.close(), second = usb.close();
    assert.equal(first, second); assert.equal(closed, 1);
    finish(); await Promise.all([first, second]); await usb.close(); assert.equal(closed, 1);
});

test('Firmware-Timeout und Bereinigung warten auf denselben USB-Close', async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let transferStarted, finishClose, closed = 0, done = false;
    const started = new Promise(resolve => { transferStarted = resolve; });
    const boot = device({ deviceVersionMajor: 2, deviceVersionMinor: 0, deviceVersionSubminor: 0,
        controlTransferOut: () => { transferStarted(); return new Promise(() => {}); },
        close: () => { closed++; return new Promise(resolve => { finishClose = resolve; }); }
    });
    const preparing = prepareRsp(boot, 'https://example.test/', {}, async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(5000) }));
    const failed = assert.rejects(preparing, /Firmwareübertragung dauert zu lange/).then(() => { done = true; });
    await started; t.mock.timers.tick(5001);
    for (let i = 0; i < 10; i++) await Promise.resolve();
    assert.equal(closed, 1); assert.equal(done, false);
    finishClose(); await failed; assert.equal(closed, 1);
});

const transfer = bytes => ({ status: 'ok', data: new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength) });
test('Gescheiterte Start-Synchronisierung reicht keine USB-Leseauftraege ein', async () => {
    const usb = new RspUsbTransport(device({
        clearHalt: async () => { throw new Error('Endpoint reset failed'); },
        transferIn: () => assert.fail('Kein Read vor erfolgreicher Synchronisierung')
    }), {});
    await assert.rejects(usb.stream(0), /Endpoint reset failed/);
    assert.equal(usb.active, false); assert.equal(usb.queue.length, 0);
});
test('Erneuter Streamstart darf wartende USB-Auftraege nicht verlieren', async () => {
    let syncs = 0;
    const usb = new RspUsbTransport(device({
        clearHalt: async () => { syncs++; }, transferIn: async () => transfer(raw())
    }), {});
    await usb.stream(0);
    await assert.rejects(usb.stream(0), /vor dem Neustart nicht beendet/);
    assert.equal(usb.queue.length, 4); assert.equal(syncs, 1);
    await usb.stream(1); await usb.stream(0); assert.equal(syncs, 2);
    await usb.stream(1);
});
test('USB-Start ueberspringt leere erfolgreiche Transfers mit leerem oder fehlendem Datenfeld', async () => {
    for (const empty of [transfer(new Uint8Array()), { status: 'ok', data: null }, { status: 'ok' }]) {
        const expected = raw(); let count = 0;
        const usb = new RspUsbTransport(device({ transferIn: async () => count++ < 3 ? empty : transfer(expected) }), {});
        await usb.stream(0);
        assert.deepEqual(await usb.read(), expected);
        assert.equal(usb.queue.length, 4);
        await usb.stream(1);
    }
});
test('Kurze Transfers werden vor Ausrichtung und DSP-Blockbildung verlustfrei zusammengesetzt', async () => {
    for (const shift of [0, 512]) {
        const expected = raw(shift);
        const sizes = [512, 2048, 32000, 512, 8192, 1024, 4096, 65536];
        let offset = 0, index = 0;
        const usb = new RspUsbTransport(device({ transferIn: async () => {
            const end = Math.min(expected.length, offset + (sizes[index++] || 65536));
            const part = expected.subarray(offset, end); offset = end; return transfer(part);
        } }), {});
        await usb.stream(0);
        const length = Math.floor((expected.length - shift) / 32768) * 32768;
        const joined = new Uint8Array(length); let used = 0;
        while (used < length) {
            const part = await usb.read();
            assert.ok(part.length > 0 && part.length % 32768 === 0 && part.length <= 384 * 1024);
            joined.set(part, used); used += part.length;
        }
        assert.deepEqual(joined, expected.subarray(shift, shift + length));
        await usb.stream(1);
    }
});
test('Kurzer Starttransfer plus voller Transfer ueberschreitet den nativen Puffer nicht', async () => {
    const expected = new Uint8Array(768 * 1024), view = new DataView(expected.buffer);
    for (let p = 0; p < 768; p++) view.setUint32(p * 1024, p * 336, true);
    let offset = 0, count = 0;
    const usb = new RspUsbTransport(device({ transferIn: async () => {
        const end = Math.min(expected.length, offset + (count++ === 0 ? 43 * 1024 : 384 * 1024));
        const result = transfer(expected.subarray(offset, end)); offset = end; return result;
    } }), {});
    await usb.stream(0);
    const parts = []; let length = 0;
    while (length < expected.length) {
        const part = await usb.read(); assert.ok(part.length <= 384 * 1024);
        parts.push(part); length += part.length;
    }
    assert.deepEqual(Buffer.concat(parts), Buffer.from(expected));
    await usb.stream(1);
});
test('Blockierter Endpunkt wird einmal freigegeben, alte Auftraege enden vorher', async () => {
    let cleared = 0, pending = 0, calls = 0; const order = [];
    const usb = new RspUsbTransport(device({ transferIn: async () => {
        calls++; order.push('read'); pending++;
        await Promise.resolve(); pending--;
        return cleared > 1 ? transfer(raw()) : { status: 'stall', data: null };
    }, clearHalt: async (...args) => {
        assert.deepEqual(args, ['in', 1]); assert.equal(pending, 0); assert.equal(calls, cleared ? 4 : 0);
        order.push('clear'); cleared++;
    } }), {});
    await usb.stream(0);
    assert.deepEqual(await usb.read(), raw());
    assert.equal(cleared, 2); assert.deepEqual(order.slice(0, 6), ['clear', 'read', 'read', 'read', 'read', 'clear']);
    assert.equal(usb.queue.length, 4); await usb.stream(1);
});
test('Dauerhaft leere oder blockierte Transfers enden mit konkreter Fehlermeldung', async () => {
    for (const status of ['ok', 'stall']) {
        let reads = 0, clears = 0;
        const usb = new RspUsbTransport(device({ transferIn: async () => { reads++; return status === 'ok' ? transfer(new Uint8Array()) : { status }; }, clearHalt: async () => { clears++; } }), {});
        await usb.stream(0);
        await assert.rejects(usb.read(), status === 'ok' ? /32 leere USB-Transfers/ : /bleibt blockiert.*stall/);
        assert.ok(reads <= 35); assert.equal(clears, status === 'stall' ? 2 : 1);
        await usb.stream(1);
    }
});
test('USB-Ueberlauf, Abziehen und gescheiterte Freigabe bleiben unterscheidbar', async () => {
    for (const [result, message] of [[{ status: 'babble' }, /Status babble/], [new Error('Device disconnected'), /Device disconnected/]]) {
        const usb = new RspUsbTransport(device({ transferIn: async () => { if (result instanceof Error) throw result; return result; } }), {});
        await usb.stream(0); await assert.rejects(usb.read(), message); await usb.stream(1);
    }
    let clears = 0;
    const usb = new RspUsbTransport(device({ transferIn: async () => ({ status: 'stall' }), clearHalt: async () => { if (clears++) throw new Error('device gone'); } }), {});
    await usb.stream(0); await assert.rejects(usb.read(), /stall; Freigabe fehlgeschlagen: device gone/); await usb.stream(1);
});
test('Ein haengender USB-Transfer bleibt zeitlich begrenzt und schliesst das Geraet', async t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    let closed = 0;
    const usb = new RspUsbTransport(device({ transferIn: () => new Promise(() => {}), close: async () => { closed++; } }), {});
    await usb.stream(0);
    const failed = assert.rejects(usb.read(), /USB-Zeitüberschreitung.*IN 1/);
    t.mock.timers.tick(4001);
    await failed; assert.equal(closed, 1); assert.equal(usb.readTimedOut, true);
});
test('Fortlaufende Fragmente setzen das gemeinsame Zeitlimit nicht zurueck', async t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    let reads = 0;
    const usb = new RspUsbTransport(device({ transferIn: async () => {
        reads++; t.mock.timers.tick(900); return transfer(new Uint8Array(512));
    } }), {});
    await usb.stream(0);
    await assert.rejects(usb.read(), /Zeitüberschreitung.*kein vollständiger Datenblock/);
    assert.ok(reads <= 9);
    assert.equal(usb.readTimedOut, true); assert.ok(usb.closing);
    await usb.stream(1);
});

test('USB-Ueberlauf verwirft Fehlerdaten und alten Rest vor erneuter Paketausrichtung', async () => {
    const before = raw(512), after = raw(512, 2000000);
    const replies = [transfer(before), { status: 'babble', data: new DataView(new Uint8Array(4096).fill(255).buffer) }, transfer(after)];
    let clears = 0;
    const usb = new RspUsbTransport(device({
        transferIn: async () => replies.shift() || transfer(raw()),
        clearHalt: async () => { assert.equal(clears++, 0, 'Nach dem Start keine STALL-Freigabe wegen Ueberlauf'); }
    }), {});
    await usb.stream(0);
    assert.deepEqual(await usb.read(), before.subarray(512, 512 + 352 * 1024));
    assert.deepEqual(await usb.read(), after.subarray(512, 512 + 352 * 1024));
    assert.equal(usb.queue.length, 4);
    await usb.stream(1);
});
test('Ein kompletter USB-Ueberlaufburst beim Umschalten erholt sich auch mit kurzen Folgepaketen', async () => {
    const bytes = raw(512);
    const replies = [...Array.from({ length: 4 }, () => ({ status: 'babble', data: null })),
        transfer(bytes.subarray(0, 16384)), transfer(bytes.subarray(16384))];
    const usb = new RspUsbTransport(device({ transferIn: async () => replies.shift() || transfer(raw()) }), {});
    await usb.stream(0);
    assert.deepEqual(await usb.read(), bytes.subarray(512, 512 + 352 * 1024));
    assert.equal(usb.queue.length, 4);
    await usb.stream(1);
});
test('Dauerhafter USB-Ueberlauf beendet das Lesen nach begrenzten Wiederholungen', async () => {
    let reads = 0;
    const usb = new RspUsbTransport(device({ transferIn: async () => { reads++; return { status: 'babble' }; } }), {});
    await usb.stream(0);
    await assert.rejects(usb.read(), /Status babble.*wiederholter Datenüberlauf/);
    assert.equal(reads, 8);
    await usb.stream(1);
});

const networkError = message => Object.assign(new Error(message || "Failed to execute 'transferIn' on 'USBDevice': A transfer error has occurred."), { name: 'NetworkError' });
test('NetworkError verwirft den Paketrest und richtet Daten nach vier fehlgeschlagenen Transfers neu aus', async () => {
    const before = raw(512), after = raw(512, 2000000);
    const replies = [transfer(before), ...Array.from({ length: 4 }, () => networkError()),
        transfer(after.subarray(0, 16384)), transfer(after.subarray(16384))];
    let clears = 0;
    const usb = new RspUsbTransport(device({ opened: true,
        transferIn: async () => { const result = replies.shift() || transfer(raw()); if (result instanceof Error) throw result; return result; },
        clearHalt: async () => { assert.equal(clears++, 0, 'Kein Schnittstellenwechsel bei einem einzelnen Transferfehler'); }
    }), {});
    await usb.stream(0);
    assert.deepEqual(await usb.read(), before.subarray(512, 512 + 352 * 1024));
    assert.deepEqual(await usb.read(), after.subarray(512, 512 + 352 * 1024));
    assert.equal(usb.queue.length, 4); assert.equal(usb.error, '');
    await usb.stream(1);
});
test('Dauerhafter NetworkError endet nach vier Wiederholungen mit der urspruenglichen Meldung', async () => {
    let reads = 0;
    const usb = new RspUsbTransport(device({ opened: true,
        transferIn: async () => { throw networkError(++reads === 1 ? 'original transfer error' : 'later transfer error'); }
    }), {});
    await usb.stream(0);
    await assert.rejects(usb.read(), /IN 1.*NetworkError: original transfer error.*nach 4 Wiederholungen/);
    assert.equal(reads, 8);
    await usb.stream(1);
});
test('Abziehen, Abbruch, fehlende Freigabe und bereits geschlossene Geraete werden nicht wiederholt', async () => {
    for (const [name, opened] of [['NotFoundError', true], ['AbortError', true], ['SecurityError', true], ['TimeoutError', true], ['NetworkError', false]]) {
        let reads = 0;
        const usb = new RspUsbTransport(device({ opened,
            transferIn: async () => { reads++; throw Object.assign(new Error('device unavailable'), { name }); }
        }), {});
        await usb.stream(0);
        await assert.rejects(usb.read(), new RegExp(name + ': device unavailable'));
        assert.equal(reads, 4, name);
        assert.ok(!usb.readTimedOut, name + ' ist kein eigener Datenstrom-Timeout');
        await usb.stream(1);
    }
});
test('NetworkError plus haengender Folgeauftrag haelt das gemeinsame Zeitlimit ein', async t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    let fail, reads = 0, closed = 0;
    const usb = new RspUsbTransport(device({ opened: true,
        transferIn: () => ++reads === 1 ? new Promise((_, reject) => { fail = reject; }) : new Promise(() => {}),
        close: async () => { closed++; }
    }), {});
    await usb.stream(0);
    const failed = assert.rejects(usb.read(), /USB-Zeitüberschreitung.*IN 1/);
    t.mock.timers.tick(3000); fail(networkError());
    for (let i = 0; i < 10; i++) await Promise.resolve();
    assert.equal(reads, 5);
    t.mock.timers.tick(1001);
    await failed; assert.equal(closed, 1);
});

test('Dauerhaft gestoerte CPU-Vorbereitung wiederholt den USB-Reset nicht', async () => {
    let count=0, resets=0, closed=0;
    const old=rebootDevice({ opened:true, reset:async()=>{resets++;},close:async()=>{closed++;},
        controlTransferOut:async setup=>{
            assert.equal(setup.request,0x41); count++;
            throw networkError('controlTransferOut failed');
        }
    });
    await assert.rejects(restartRspFirmware(old,rebootUsb(async()=>[old]),true),/controlTransferOut failed.*USB-Wiederherstellung fehlgeschlagen/);
    assert.deepEqual([count,resets,closed],[2,1,2]);
});

test('Nach USB-Reset darf der RSP kurz fehlen und erst spaeter unter derselben Seriennummer erscheinen', async () => {
    const calls = [];
    const old = rebootDevice({ opened: true, reset: async () => calls.push('reset'),
        controlTransferOut: async () => { throw networkError('control failed'); } });
    const afterReset = rebootDevice({
        controlTransferOut: async ({ request }) => { calls.push(request); return { status: 'ok', bytesWritten: 0 }; }
    });
    let busy = true;
    const fresh = device({
        claimInterface: async () => {
            calls.push('claim');
            if (busy) throw networkError('Unable to claim interface.');
        },
        close: async () => { await Promise.resolve(); busy = false; calls.push('close'); }
    });
    const other = device({ serialNumber: 'other', open: () => assert.fail('Fremdes Geraet') });
    const polls = [[other], [afterReset], [afterReset], [fresh], [fresh]];
    const usb = rebootUsb(async () => polls.shift());
    assert.equal(await restartRspFirmware(old, usb, true), fresh);
    assert.deepEqual(calls, ['reset', 0x41, 0x40, 'claim', 'close', 'claim']);
});

test('Nach USB-Reset bleibt ein dauerhaft belegtes Interface begrenzt, ohne zweiten Bus-Reset', async t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    let resets = 0, claims = 0, closes = 0, commands = 0;
    const old = rebootDevice({ opened: true, reset: async () => { resets++; },
        claimInterface: async () => { claims++; if (resets) throw networkError('Unable to claim interface.'); },
        close: async () => { closes++; },
        controlTransferOut: async () => { commands++; throw networkError('control failed'); } });
    const result = assert.rejects(restartRspFirmware(old, rebootUsb(async () => [old]), true),
        /control failed.*USB-Wiederherstellung fehlgeschlagen.*Unable to claim interface/);
    for (const delay of [100, 200, 400, 800, 1000]) {
        for (let i = 0; i < 30; i++) await Promise.resolve();
        t.mock.timers.tick(delay);
    }
    await result;
    assert.deepEqual([resets, claims, closes, commands], [1, 7, 7, 1]);
});

test('Wiederanmeldung wiederholt weder Zugriffsfehler noch Claim nach gescheitertem Close', async () => {
    for (const failClose of [false, true]) {
        let claims = 0;
        const fresh = device({
            claimInterface: async () => {
                claims++;
                if (failClose) throw networkError('busy');
                throw Object.assign(new Error('permission denied'), { name: 'SecurityError' });
            },
            close: async () => { if (failClose) throw networkError('close failed'); }
        });
        await assert.rejects(restartRspFirmware(rebootDevice(), rebootUsb(async () => [fresh])),
            failClose ? /busy.*close failed/ : /permission denied/);
        assert.equal(claims, 1);
    }
});

test('USB-Reset verwechselt keine anonymen oder mehrdeutigen Empfaenger und startet kein ROM-Geraet', async () => {
    const old = rebootDevice({ opened: true, serialNumber: '', reset: async () => {},
        controlTransferOut: async () => { throw networkError('control failed'); } });
    const unknown = device({ serialNumber: '', open: () => assert.fail('Keine fremde Sitzung') });
    for (const devices of [[unknown], [old, unknown]]) {
        await assert.rejects(restartRspFirmware(old, rebootUsb(async () => devices), true), /nicht eindeutig/);
    }
    old.serialNumber = '123';
    await assert.rejects(restartRspFirmware(old, rebootUsb(async () => [device({deviceVersionMajor: 2})]), true), /erneut Firmware/);
});

test('Timeout wartet auch auf den bereits entnommenen Bulk-Read nach USB-Close', async t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    const pending = [], events = [];
    const usb = new RspUsbTransport(device({
        transferIn: () => new Promise((resolve, reject) => pending.push(reject)),
        close: async () => { events.push('closed'); }
    }), {}, { info: (key, message, data) => events.push(data.transfers) });
    await usb.stream(0);
    const failed = assert.rejects(usb.read(), /Zeitüberschreitung/);
    t.mock.timers.tick(4001);
    await failed;
    const closing = usb.close().then(() => events.push('ready'));
    for (const reject of pending.slice(1)) reject(new Error('cancelled'));
    for (let i = 0; i < 10; i++) await Promise.resolve();
    assert.deepEqual(events, ['closed']);
    pending[0](new Error('cancelled'));
    await closing;
    assert.deepEqual(events, ['closed', 4, 'ready']);
});

test('Nach Busreset wartet nur die Leseprobe auf EP0, der CPU-Start erfolgt einmal',async()=>{
    const calls=[];
    let reset=false,reads=0;
    const old=rebootDevice({ opened:true,reset:async()=>{reset=true;},
        controlTransferIn:async (setup,length)=>{
            assert.deepEqual(setup,{requestType:'standard',recipient:'device',request:0,value:0,index:0});
            assert.equal(length,2);
            calls.push('status');
            if (!reads++) throw networkError('not ready');
            return {status:'ok',data:new DataView(new ArrayBuffer(2))};
        },
        controlTransferOut:async ({request})=>{
            calls.push(request);
            if (!reset) throw networkError('control failed');
            return {status:'ok',bytesWritten:0};
        }
    });
    const fresh=device();
    await restartRspFirmware(old,rebootUsb(async()=>[calls.includes(0x40)?fresh:old]),true);
    assert.deepEqual(calls,[0x41,'status','status',0x41,0x40]);
});

test('Bleibt EP0 blockiert, schliesst der Worker ohne weiteren Schreibbefehl',async()=>{
    let writes=0,closes=0,reads=0;
    const old=rebootDevice({ opened:true,reset:async()=>{},close:async()=>{closes++;},
        controlTransferIn:async()=>{reads++;throw networkError('EP0 blocked');},
        controlTransferOut:async()=>{writes++;throw networkError('control failed');}
    });
    await assert.rejects(restartRspFirmware(old,rebootUsb(async()=>[old]),true),/USB-Wiederherstellung fehlgeschlagen.*EP0 blocked/);
    assert.deepEqual([writes,reads,closes],[1,4,2]);
});

test('Ein einmaliger clearHalt-Fehler beim Wiederanlauf stellt EP1 vor dem ersten Flush-Read neu ein',async()=>{
    const order=[];
    const usb=new RspUsbTransport(device({opened:true,
        clearHalt:async()=>{order.push('clear'); if (order.length===1) throw networkError('Unable to clear endpoint.');},
        selectAlternateInterface:async (n,alt)=>order.push(alt),
        transferIn:async()=>{order.push('read');return {status:'ok'};}
    }),{});
    usb.retryFlush=true;
    await usb.stream(2);
    assert.deepEqual(order.slice(0,5),['clear',0,3,'clear','read']);
    assert.equal(order.length,36);
    assert.equal(usb.retryFlush,false);
});

test('USB-Reset verwirft abgemeldetes Handle und wartet auf dieselbe Seriennummer',async()=>{
    const order=[];
    const stale=rebootDevice({opened:true,reset:async()=>order.push('reset'),
        controlTransferIn:async()=>{order.push('lost');throw Object.assign(new Error('disconnected'),{name:'NotFoundError'});},
        controlTransferOut:async()=>{order.push('failed');throw networkError('write');},
        close:async()=>order.push('closed')
    });
    const ready=rebootDevice({controlTransferOut:async ({request})=>{order.push(request);return {status:'ok',bytesWritten:0};}});
    const fresh=device(),other=device({serialNumber:'another',open:()=>assert.fail('wrong device')});
    const polls=[[stale],[stale],[other],[ready,other],[fresh]];
    assert.equal(await restartRspFirmware(stale,rebootUsb(async()=>polls.shift()),true),fresh);
    assert.deepEqual(order,['failed','reset','closed','lost','closed',0x41,0x40]);
});

test('DVB meldet nach einer Sekunde ohne Daten den bereits vor Close abgewiesenen Bulk-Auftrag',async t=>{
    t.mock.timers.enable({apis:['setTimeout','Date']});
    const pending=[];
    const usb=new RspUsbTransport(device({opened:true,
        transferIn:()=>new Promise((_,reject)=>pending.push(reject)),
        close:async()=>pending.forEach(reject=>reject(Object.assign(new Error('cancelled'),{name:'AbortError'})))
    }),{});
    usb.streamTimeoutMs=1000;
    await usb.stream(0);
    usb.aligned=true; usb.buffer={};
    const failed=assert.rejects(usb.readRaw(),/USB-Zeitüberschreitung/);
    pending.at(-1)(networkError('rejected early'));
    await Promise.resolve();
    t.mock.timers.tick(999);
    assert.equal(usb.closing,undefined);
    t.mock.timers.tick(1);
    await failed;
    await usb.close();
    assert.equal(usb.timeoutReads.lastErrorBeforeClose.message,'rejected early');
    assert.equal(usb.timeoutReads.receivedBytes,0);
});

test('RSPduo erfasst die ZF-Absenkung nur bei erfolgreichem Schreiben von Tunerregister 1',async()=>{
    const usb=new RspUsbTransport(device({controlTransferOut:async()=>({status:'ok',bytesWritten:0})}),{HEAPU8:new Uint8Array()});
    await usb.control(0x40,0x41,0x5109,0x302,0,0);
    assert.equal(usb.gainCommand.grDb,37);
    await usb.control(0x40,0x41,0x6209,0x303,0,0);
    assert.equal(usb.gainCommand.writes,1);
    usb.device.controlTransferOut=async()=>({status:'stall'});
    await assert.rejects(usb.control(0x40,0x41,0x1109,0x303,0,0));
    assert.equal(usb.gainCommand.grDb,37);
});

test('Dauerhaft belegter RSPduo erhaelt keinen Firmware-Befehl und keinen Bus-Reset', async t=>{
    t.mock.timers.enable({apis:['setTimeout','Date']});
    let claims=0,closes=0;
    const busy=rebootDevice({
        claimInterface:async()=>{ assert.equal(claims,closes); claims++; throw networkError('Unable to claim interface.'); },
        close:async()=>{ closes++; },
        controlTransferOut:()=>assert.fail('Kein Schreiben ohne Claim')
    });
    const result=assert.rejects(restartRspFirmware(busy,rebootUsb(async()=>[busy]),true),
        /Vorbereitung des Firmware-Neustarts.*6 Versuche.*Unable to claim/);
    for (const delay of [100,200,400,800,1000]) {
        for (let i=0;i<30;i++) await Promise.resolve();
        t.mock.timers.tick(delay);
    }
    await result;
    assert.deepEqual([claims,closes],[6,6]);
});

test('Beim Empfangsneustart darf nur derselbe RSPduo die alte Sitzung ersetzen',async()=>{
    const old=device({ claimInterface:async()=>{ throw networkError('busy'); } });
    const other=device({serialNumber:'second',open:()=>assert.fail('Fremdes Geraet')});
    const fresh=device();
    assert.equal(await openRsp(old,rebootUsb(async()=>[other,fresh])),fresh);
    await assert.rejects(openRsp(old,rebootUsb(async()=>[old,fresh])),/nicht eindeutig/);
    const denied=device({claimInterface:async()=>{throw Object.assign(new Error('denied'),{name:'SecurityError'});}});
    await assert.rejects(openRsp(denied,rebootUsb(()=>assert.fail('Kein erneuter Zugriff'))),/denied/);
});

for (const recovers of [true,false]) test('DVB erkennt einen blockierten ersten Read nach spaeterem Transferfehler, Daten kommen wieder: '+recovers,async t=>{
    t.mock.timers.enable({apis:['setTimeout','Date']});
    const pending=[];
    const usb=new RspUsbTransport(device({opened:true,
        transferIn:()=>new Promise((resolve,reject)=>pending.push({resolve,reject})),
        close:async()=>pending.forEach(({reject})=>reject(Object.assign(new Error('cancelled'),{name:'AbortError'})))
    }),{});
    usb.transferDepth=16;
    usb.streamTimeoutMs=1000;
    usb.failedTransferTimeoutMs=160;
    await usb.stream(0);
    usb.buffer={};
    pending[0].resolve(transfer(raw()));
    await usb.readRaw();
    const read=usb.readRaw();
    t.mock.timers.tick(14);
    pending.at(-1).reject(networkError('queued'));
    await Promise.resolve();
    t.mock.timers.tick(159);
    assert.equal(usb.closing,undefined);
    if (recovers) {
        pending[1].resolve(transfer(raw(0,384*336)));
        assert.equal((await read).length,384*1024);
        t.mock.timers.tick(1100);
        assert.equal(usb.closing,undefined);
        assert.ok(!usb.readTimedOut);
    } else {
        const failed=assert.rejects(read,/USB-Zeitüberschreitung/);
        t.mock.timers.tick(1);
        await failed;
        assert.equal(usb.timeoutAt-usb.lastDataAt,174);
        await usb.close();
        assert.equal(usb.timeoutReads.transfers,16);
        assert.equal(usb.timeoutReads.lastErrorBeforeClose.message,'queued');
    }
    await usb.close();
});

for (const stage of ['zwischen Reads','erster Read und Ersatzauftrag']) test('DVB erkennt NetworkError auch ohne gerade aktiven Fehler-Timer: '+stage,async t=>{
    t.mock.timers.enable({apis:['setTimeout','Date']});
    const pending=[];
    const usb=new RspUsbTransport(device({opened:true,
        transferIn:()=>new Promise((resolve,reject)=>pending.push({resolve,reject})),
        close:async()=>pending.forEach(({reject})=>reject(Object.assign(new Error('cancelled'),{name:'AbortError'})))
    }),{});
    usb.transferDepth=16;
    usb.streamTimeoutMs=1000;
    usb.failedTransferTimeoutMs=160;
    await usb.stream(0);
    usb.buffer={};
    pending[0].resolve(transfer(raw()));
    await usb.readRaw();
    const between=stage==='zwischen Reads';
    let read=between ? null : usb.readRaw();
    t.mock.timers.tick(14);
    if (!between) {
        pending[1].reject(networkError('first'));
        await new Promise(resolve=>setImmediate(resolve));
        assert.equal(pending.length,18);
    }
    pending.at(-1).reject(networkError('last'));
    await Promise.resolve();
    t.mock.timers.tick(12);
    read ??= usb.readRaw();
    const failed=assert.rejects(read,/USB-Zeitüberschreitung/);
    t.mock.timers.tick(147);
    assert.equal(usb.closing,undefined);
    t.mock.timers.tick(1);
    assert.equal(usb.readTimedOut,true);
    await failed;
    await usb.close();
    assert.equal(usb.timeoutAt-usb.lastDataAt,174);
    assert.equal(usb.timeoutReads.status.at(-1),'NetworkError');
    assert.equal(usb.timeoutReads.status.filter(s=>s==='AbortError').length,15);
});
