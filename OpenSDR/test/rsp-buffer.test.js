import test from 'node:test';
import assert from 'node:assert/strict';
import { RspUsbTransport, RspStreamBuffer } from '../src/rsp-usb.js';

function receiver(t,depth=4,bufferDepth=8) {
    let pending, reads = 0;
    const usb = new RspUsbTransport({}, {});
    usb.transferDepth=depth;
    usb.bufferDepth=bufferDepth;
    usb.receivedBytes=0;
    usb.monitorThroughput(8e6,()=>{}, { performance:{now:()=>0},setInterval:()=>1,clearInterval(){} });
    usb.readRaw = () => {
        assert.equal(pending, undefined, 'Nur ein Leser darf USB-Pakete zusammensetzen');
        reads++;
        return new Promise((resolve, reject) => { pending = { resolve, reject }; });
    };
    const buffer = new RspStreamBuffer(usb);
    const tick = () => new Promise(resolve => setTimeout(resolve, 1));
    const next = async () => {
        for (let i = 0; !pending && i < 100; i++) await tick();
        assert.ok(pending, 'USB wird auch ohne Anforderung der Oberflaeche weitergelesen');
        const request = pending; pending = undefined;
        return request;
    };
    const send = async value => { (await next()).resolve(new Uint8Array(32 * 1024).fill(value)); await tick(); };
    t.after(async () => {
        const done = buffer.stop();
        if (pending) { pending.reject(new Error('closed')); pending = undefined; }
        await done;
    });
    return { usb, buffer, next, send, reads: () => reads };
}

test('USB bleibt bei pausierter Oberflaeche aktiv und begrenzt den Rueckstau auf aktuelle ganze Bloecke', async t => {
    const { usb, buffer, send, reads } = receiver(t);
    for (let i = 0; i < 40; i++) await send(i);
    assert.ok(reads() >= 40);
    assert.equal(buffer.blocks.length, 8);
    assert.equal(buffer.droppedBytes, 32 * 32 * 1024);
    assert.equal(usb.stability.history.counts.droppedBytes,buffer.droppedBytes);
    for (let i = 32; i < 40; i++) {
        const data = await usb.read();
        assert.equal(data.length, 32 * 1024);
        assert.ok(data.every(value => value === i), 'Pakete weder vermischen noch umsortieren');
    }
});

test('Frequenzwechsel verwirft auch den bereits wartenden alten Rohblock', async t => {
    const { usb, buffer, send } = receiver(t);
    await send(1);
    buffer.clear();
    await send(2);
    assert.equal(buffer.blocks.length, 0);
    const waiting = usb.read();
    await send(3);
    assert.equal((await waiting)[0], 3);
    assert.equal(usb.stability.history.counts.droppedBytes,0);
});

test('Ein USB-Fehler erreicht den naechsten Leser auch nach Leeren des Puffers', async t => {
    const { usb, buffer, next, send } = receiver(t);
    await send(1);
    const error = new Error('test timeout');
    (await next()).reject(error);
    await buffer.done;
    await assert.rejects(usb.read(), result => result === error);
    buffer.clear();
    await assert.rejects(usb.read(), result => result === error);
});

test('Stop beendet wartende Leser und behandelt den Abbruch des Rohtransfers ohne neue USB-Auftraege', async t => {
    const { buffer, next, reads } = receiver(t);
    const raw = await next(), waiting = buffer.read();
    const rejected = assert.rejects(waiting, /Datenstrom beendet/);
    const done = buffer.stop();
    raw.reject(new Error('USB close cancelled transfer'));
    await done; await rejected;
    assert.equal(buffer.error, undefined);
    assert.equal(reads(), 1);
});

test('USB-Stop wartet auch auf den bereits von der Pumpe entnommenen Transfer', async () => {
    const pending = [];
    const usb = new RspUsbTransport({ clearHalt: async () => {}, close: async () => {},
        transferIn: () => new Promise(resolve => pending.push(resolve)) }, {});
    await usb.stream(0);
    const buffer = new RspStreamBuffer(usb);
    let stopped = false;
    const done = buffer.stop(), stopping = usb.stream(1).then(() => { stopped = true; });
    try {
        for (const resolve of pending.slice(1)) resolve({ status: 'ok' });
        await new Promise(resolve => setTimeout(resolve, 5));
        assert.equal(stopped, false, 'Der erste, bereits entnommene Auftrag ist noch offen');
        pending[0]({ status: 'ok' });
        await stopping; await done;
        assert.equal(usb.reading, null);
    } finally {
        for (const resolve of pending) resolve({ status: 'ok' });
        await stopping; await done; await usb.close();
    }
});

test('DVB puffert 32 fertige USB-Auftraege ohne Vorlauf und ohne Paketverlust',async t=>{
    const {usb,buffer,send}=receiver(t,16,32);
    const first=usb.read();
    await send(0);
    assert.equal((await first)[0],0);
    for(let i=1;i<=32;i++) await send(i);
    assert.equal(buffer.blocks.length,32);
    assert.equal(buffer.droppedBytes,0);
    for(let i=1;i<=32;i++) assert.equal((await usb.read())[0],i);
});

test('USB-Pumpe laesst bei fertigen Transfers Steuerbefehle ohne Timer zu',async t=>{
    const previous=Object.getOwnPropertyDescriptor(globalThis,'scheduler');
    let yields=0;
    Object.defineProperty(globalThis,'scheduler',{configurable:true,value:{async yield(){ yields++; }}});
    t.after(()=>{
        if(previous) Object.defineProperty(globalThis,'scheduler',previous);
        else delete globalThis.scheduler;
    });
    const {buffer,send}=receiver(t,16);
    for(let i=0;i<8;i++) await send(i);
    assert.equal(yields,2);
    assert.equal(buffer.blocks.length,8);
});
