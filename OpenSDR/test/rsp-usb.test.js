import test from 'node:test';
import assert from 'node:assert/strict';
import { RspUsbTransport, packetAlignment, rspConfig, rspLnaMax, prepareRsp, sameRsp, openRsp, deadline } from '../src/rsp-usb.js';
import { normalizePreferences } from '../src/preferences.js';
import { normalizeRdsHistory } from '../src/rds-history.js';
import { RspSource } from '../src/rsp-source.js';
const device = extra => ({ vendorId:0x1df7,productId:0x3020,serialNumber:'123',deviceVersionMajor:3,
    open:async()=>{},claimInterface:async()=>{},close:async()=>{},configuration:{},...extra });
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
test('Freie Firmware wird nur im ROM-Modus in RAM geladen und neu angemeldet',async()=>{
    const calls=[],firmware=new Uint8Array(5000).fill(17);
    const boot=device({deviceVersionMajor:2,deviceVersionMinor:0,deviceVersionSubminor:0,controlTransferOut:async(setup,data)=>{calls.push([setup.request,setup.value,data.length]);return {status:'ok',bytesWritten:data.length};}});
    const identity=await prepareRsp(boot,'https://example.test/vendor/openrsp/',{getDevices:async()=>[device()]},async()=>({ok:true,arrayBuffer:async()=>firmware.buffer}));
    assert.equal(identity.serialNumber,'123');assert.deepEqual(calls,[[0x44,0,4096],[0x44,4096,904],[0x41,0x8008,0],[0x40,1,0]]);
    await prepareRsp(device(),'https://example.test/',{},()=>assert.fail('Keine Firmware bei bereits laufendem Geraet laden'));
});
test('Oeffnungsfehler schliesst USB, Timeout beendet den Vorgang',async()=>{
    let closed=0,cancelled=0;
    await assert.rejects(openRsp(device({claimInterface:async()=>{throw new Error('busy');},close:async()=>closed++})),/SDRplay-Dienst/);
    assert.equal(closed,1);
    await assert.rejects(deadline(new Promise(()=>{}),10,'timeout',()=>cancelled++),/timeout/);assert.equal(cancelled,1);
});
test('RSP-Einstellungen behalten eigene Raten und schalten Bias-Tee nach Laden aus',()=>{
    const p=normalizePreferences({controls:{source:'sdrplay','sample-rate':'10000000','rtl-sample-rate':'1024000','rsp-tuner':'2','rsp-antenna':'hiz','rsp-bias':true,'rsp-gr':55}}).controls;
    assert.equal(p['sample-rate'],'10000000'); assert.equal(p['rsp-sample-rate'],'10000000');assert.equal(p['rtl-sample-rate'],'1024000');assert.equal(p['rsp-tuner'],'2');assert.equal(p['rsp-gr'],55);assert.equal(p['rsp-bias'],false);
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
