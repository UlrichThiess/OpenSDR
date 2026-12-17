import { consoleDiagnostics } from './console-diagnostics.js';
// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { RspUsbTransport, RspStreamBuffer, openRsp, restartRspFirmware, sameRsp } from './rsp-usb.js';
let module, device, usb, config, frequency, rate, running = false, chunks = [], available = 0, queue = Promise.resolve(), failure, recovered = false;
let streamRecovered = false, stableSamples = 0, stream, restarts = 0;
consoleDiagnostics.context = () => ({ source: 'sdrplay', frequencyHz: frequency, sampleRate: rate, tuner: config?.tuner });
const call = (name, args = []) => module.ccall(name, 'number', args.map(() => 'number'), args, { async: true });
async function closeUsb() {
    const stopped = stream?.stop();
    await (usb ? usb.close() : device?.close())?.catch(() => {});
    await stopped; stream = null;
}
const restartKeys = ['rate', 'tuner', 'antenna', 'gr', 'automatic', 'ppm', 'bias', 'fmNotch', 'dabNotch', 'amNotch'];
async function start(value) {
    const result = await call('rsp_start', [value.rate, value.hz, value.tuner, value.antenna, value.lna, value.gr,
        +value.automatic, value.ppm, +value.bias, +value.fmNotch, +value.dabNotch, +value.amNotch]);
    if (result || usb.error) throw new Error(usb.error || module.UTF8ToString(module._rsp_error()) || `RSPduo-Fehler ${result}`);
}
async function recover(value, error) {
    const restartStream = running && usb.readTimedOut && !streamRecovered;
    const firmwareRequired = usb.restartRequired || (usb.readTimedOut && streamRecovered);
    if (!value || (!restartStream && (recovered || !firmwareRequired))) throw error;
    consoleDiagnostics.warn('usb-recovery', 'Automatische USB-Wiederherstellung gestartet.', { recovery: restartStream ? 'stream' : 'firmware', error: error.message });
    stableSamples = 0;
    if (restartStream) streamRecovered = true;
    else recovered = true;
    const failedUsb = usb;
    running = false; chunks = []; available = 0;
    try {
        // Erst alle alten USB-Auftraege abbrechen und deren Freigabe abwarten.
        // Die native Bereinigung arbeitet danach nur noch gegen den gesperrten Transport.
        await closeUsb();
        await call('rsp_stop');
        // Ein stillstehender Empfang braucht zunaechst nur eine neue USB-Sitzung
        // samt vollstaendigem STOP/Flush/START, ohne Firmware-Neuanmeldung.
        if (restartStream) await openRsp(device);
        else device = await restartRspFirmware(device, navigator.usb, streamRecovered && !!failedUsb.restartRequired);
        usb = new RspUsbTransport(device, module); module.usb = usb;
        await start(value);
        restarts++;
        running = true; stream = new RspStreamBuffer(usb);
        consoleDiagnostics.info('usb-recovery-complete', 'Automatische USB-Wiederherstellung abgeschlossen.', { recovery: restartStream ? 'stream' : 'firmware' });
    } catch (restartError) {
        consoleDiagnostics.error('usb-recovery-failed', 'Automatische USB-Wiederherstellung fehlgeschlagen.', { recovery: restartStream ? 'stream' : 'firmware', error: restartError.message, stack: restartError.stack });
        const failure = new Error(`${error.message} ${restartStream ? 'Empfangsneustart' : 'Firmware-Neustart'} fehlgeschlagen: ${restartError.message || restartError}`);
        // Bei Uebertragungsfehler oder erneutem Stillstand nach Wiederanlauf
        // die vorhandene einmalige Firmware-Wiederherstellung anschliessen.
        if (restartStream && usb !== failedUsb && !recovered && (usb.restartRequired || usb.readTimedOut)) return recover(value, failure);
        throw failure;
    }
}
async function configure(value) {
    if (running && restartKeys.every(key => config[key] === value[key]) && config.hz === value.hz && config.lna === value.lna) return;
    const liveTune = running && restartKeys.every(key => config[key] === value[key]);
    const restart = running && !liveTune;
    chunks = []; available = 0; stream?.clear(); usb.error = '';
    // Der neue Versuch schliesst Steuerfehler beim Beenden des alten Tuners ein.
    // Einzelne Reads, identische Einstellungen, Live-Abstimmung und recover() erneuern ihn nicht.
    if (restart) { recovered = false; streamRecovered = false; stableSamples = 0; }
    try {
        if (restart) {
            // Erst vollstaendig freigeben, bevor die neue USB-Sitzung beginnt.
            running = false; stream?.stop();
            try {
                const result = await call('rsp_stop');
                if (result || usb.error) throw new Error(usb.error || `RSPduo-Stoppfehler ${result}`);
            } finally { await closeUsb(); }
            await openRsp(device);
            usb = new RspUsbTransport(device, module); module.usb = usb;
        }
        if (liveTune) {
            const result = await call('rsp_tune', [value.hz, value.lna]);
            if (result || usb.error) throw new Error(usb.error || module.UTF8ToString(module._rsp_error()) || `RSPduo-Fehler ${result}`);
        } else await start(value);
    } catch (error) { await recover(value, error); }
    config = value; frequency = value.hz; rate = value.rate; running = true;
    if (stream) stream.clear(); else stream = new RspStreamBuffer(usb);
}
async function read(length) {
    if (!running) throw new Error('RSPduo-Empfang ist nicht gestartet.');
    if (!Number.isInteger(length) || length < 1 || length > rate) throw new Error('Ungültige RSPduo-Leseanforderung.');
    while (available < length) {
        const raw = await stream.read();
        if (!raw.length) continue;
        module.HEAPU8.set(raw, module._rsp_input());
        const gapsBefore = module._rsp_gaps();
        const count = await call('rsp_process', [raw.length]);
        if (count < 0 || usb.error) throw new Error(usb.error || 'RSPduo-Paketverarbeitung fehlgeschlagen.');
        const gaps = module._rsp_gaps();
        if (gaps > gapsBefore) consoleDiagnostics.warn('usb-gaps', 'RSPduo-USB-Paketlücken erkannt.', { added: gaps - gapsBefore, total: gaps });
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
    // Erst zehn Sekunden tatsaechlich gelieferter Samples geben neue
    // Stream- und Firmware-Versuche frei. Warten und Frequenzwechsel allein
    // erlauben keine Neustartschleife. Jeder neue Ausfall beginnt die Frist neu.
    if ((streamRecovered || recovered) && (stableSamples += length) >= rate * 10) {
        streamRecovered = false; recovered = false; stableSamples = 0;
    }
    return { I, Q, frequency, data: { rspRestarts: restarts, rspGaps: module._rsp_gaps(), rspBufferedBlocks: stream.blocks.length,
        rspBufferedSamples: available, rspDroppedBytes: stream.droppedBytes } };
}
async function handle(type, value) {
    if (failure && type !== 'close') throw failure;
    if (type === 'open') {
        const devices = (await navigator.usb.getDevices()).filter(d => sameRsp(d, value.identity));
        if (devices.length !== 1) throw new Error('RSPduo nicht eindeutig gefunden. Gerät erneut auswählen.');
        device = devices[0]; await openRsp(device);
        importScripts(new URL('openrsp.js', value.base).href);
        module = await self.createOpenRsp({ locateFile: name => new URL(name, value.base).href });
        usb = new RspUsbTransport(device, module); module.usb = usb;
    } else if (type === 'configure') await configure(value);
    else if (type === 'read') {
        let previousError;
        for (let attempt = 0; ; attempt++) {
            try { return await read(value); }
            catch (error) {
                const reason = previousError ? new Error(`${previousError.message} Empfang nach Neustart fehlgeschlagen: ${error.message}`) : error;
                if (attempt >= 2) throw reason;
                await recover(config, reason); previousError = reason;
            }
        }
    }
    else if (type === 'close') {
        consoleDiagnostics.flush();
        running = false; stream?.stop();
        try { if (module) await call('rsp_stop'); } finally { await closeUsb(); }
    } else throw new Error('Unbekannter RSPduo-Befehl.');
    return null;
}
self.onmessage = ({ data: { id, type, value } }) => {
    queue = queue.then(async () => {
        try {
            const result = await handle(type, value);
            self.postMessage({ id, result }, result?.I ? [result.I.buffer, result.Q.buffer] : []);
        } catch (error) {
            consoleDiagnostics.error('usb-command', error.message || String(error), { operation: type, stack: error.stack });
            running = false;
            failure ||= error;
            await closeUsb();
            self.postMessage({ id, error: failure.message || String(failure) });
        }
    });
};
