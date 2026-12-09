// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { RspUsbTransport, openRsp, sameRsp } from './rsp-usb.js';
let module, device, usb, config, frequency, rate, running = false, chunks = [], available = 0, queue = Promise.resolve();
const call = (name, args = []) => module.ccall(name, 'number', args.map(() => 'number'), args, { async: true });
async function configure(value) {
    config = value; frequency = value.hz; rate = value.rate;
    chunks = []; available = 0; usb.error = '';
    const result = await call('rsp_start', [rate, frequency, config.tuner, config.antenna, config.lna, config.gr,
        +config.automatic, config.ppm, +config.bias, +config.fmNotch, +config.dabNotch, +config.amNotch]);
    if (result || usb.error) throw new Error(usb.error || module.UTF8ToString(module._rsp_error()) || `RSPduo-Fehler ${result}`);
    running = true;
}
async function read(length) {
    if (!running || !Number.isInteger(length) || length < 1 || length > rate) throw new Error('Ungültige RSPduo-Leseanforderung.');
    while (available < length) {
        const raw = await usb.read();
        if (!raw.length) continue;
        module.HEAPU8.set(raw, module._rsp_input());
        const count = await call('rsp_process', [raw.length]);
        if (count < 0 || usb.error) throw new Error(usb.error || 'RSPduo-Paketverarbeitung fehlgeschlagen.');
        const I = module.HEAPF32.slice(module._rsp_i() / 4, module._rsp_i() / 4 + count);
        const Q = module.HEAPF32.slice(module._rsp_q() / 4, module._rsp_q() / 4 + count);
        chunks.push({ I, Q, offset: 0 }); available += count;
    }
    const I = new Float32Array(length), Q = new Float32Array(length);
    for (let offset = 0; offset < length;) {
        const chunk = chunks[0], count = Math.min(length - offset, chunk.I.length - chunk.offset);
        I.set(chunk.I.subarray(chunk.offset, chunk.offset + count), offset);
        Q.set(chunk.Q.subarray(chunk.offset, chunk.offset + count), offset);
        offset += count; chunk.offset += count; available -= count;
        if (chunk.offset === chunk.I.length) chunks.shift();
    }
    return { I, Q, frequency, data: { rspGaps: module._rsp_gaps() } };
}
async function handle(type, value) {
    if (type === 'open') {
        const devices = (await navigator.usb.getDevices()).filter(d => sameRsp(d, value.identity));
        if (devices.length !== 1) throw new Error('RSPduo nicht eindeutig gefunden. Gerät erneut auswählen.');
        device = devices[0]; await openRsp(device);
        importScripts(new URL('openrsp.js', value.base).href);
        module = await self.createOpenRsp({ locateFile: name => new URL(name, value.base).href });
        usb = new RspUsbTransport(device, module); module.usb = usb;
    } else if (type === 'configure') await configure(value);
    else if (type === 'read') return read(value);
    else if (type === 'close') {
        running = false;
        try { if (module) await call('rsp_stop'); } finally { await device?.close().catch(() => {}); }
    } else throw new Error('Unbekannter RSPduo-Befehl.');
    return null;
}
self.onmessage = ({ data: { id, type, value } }) => {
    queue = queue.then(async () => {
        try {
            const result = await handle(type, value);
            self.postMessage({ id, result }, result?.I ? [result.I.buffer, result.Q.buffer] : []);
        } catch (error) {
            running = false;
            await device?.close().catch(() => {});
            self.postMessage({ id, error: error.message || String(error) });
        }
    });
};
