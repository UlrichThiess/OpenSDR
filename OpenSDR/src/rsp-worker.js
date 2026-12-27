import { APP_VERSION } from './version.js';
import { consoleDiagnostics } from './console-diagnostics.js';
// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { RspUsbTransport, RspStreamBuffer, openRsp, restartRspFirmware, sameRsp, rspBootloader } from './rsp-usb.js';
let module, device, usb, config, frequency, rate, running = false, offset = 0, available = 0, queue = Promise.resolve(), failure, recovered = false;
let gainAtInput, lastSample, breaks = [], deliveredGaps = 0;
let streamRecovered = false, stableSamples = 0, stream, restarts = 0;
consoleDiagnostics.context = () => ({ source: 'sdrplay', frequencyHz: frequency, sampleRate: rate, tuner: config?.tuner });
const call = (name, args = []) => module.ccall(name, 'number', args.map(() => 'number'), args, { async: true });
async function closeUsb() {
    const stopped = stream?.stop();
    await (usb ? usb.close() : device?.close())?.catch(() => {});
    await stopped; stream = null;
}
const restartKeys = ['rate', 'tuner', 'antenna', 'gr', 'automatic', 'ppm', 'bias', 'fmNotch', 'dabNotch', 'amNotch'];
async function start(value, history) {
    // Bei DVB dieselbe Transfergroesse wie im nativen OpenRSP verwenden.
    // 32 Auftraege zu 192 KiB decken bei 8 MS/s rund 258 ms Worker-Pause ab.
    usb.hardwareBandwidth = value.hardwareBandwidth;
    usb.transferBytes = value.rate === 8000000 ? 192*1024 : 384*1024;
    usb.transferDepth = value.rate === 8000000 ? 32 : 4;
    usb.bufferDepth = value.rate === 8000000 ? 32 : 8;
    usb.streamTimeoutMs = value.rate === 8000000 ? 1000 : 4000;
    // Nur bei einem bereits gemeldeten Fehler und ausbleibenden Daten.
    usb.failedTransferTimeoutMs = value.rate === 8000000 ? 160 : 0;
    deliveredGaps = 0;
    const result = await call('rsp_start', [value.rate, value.hz, value.tuner, value.antenna, value.lna, value.gr,
        +value.automatic, value.ppm, +value.bias, +value.fmNotch, +value.dabNotch, +value.amNotch]);
    if (result || usb.error) throw new Error(usb.error || module.UTF8ToString(module._rsp_error()) || `RSPduo-Fehler ${result}`);
    usb.monitorThroughput(value.rate, measurement => {
        self.postMessage({ throughput: { ...measurement, at: Date.now(), frequencyHz: running ? frequency : value.hz } });
    }, self, history);
}
// Auch ohne weiteren I/Q-Block die Schritte bis zum Abbruch melden.
function reportRecovery(stage, action, error, transport, attempt) {
    if (rate !== 8000000) return;
    self.postMessage({ recovery:{ stage, action, attempt, workerVersion:APP_VERSION, error:error?.message, at:Date.now(),
        timeoutAt:transport?.timeoutAt, reads:transport?.timeoutReads, frequencyHz:frequency } });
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
    const action = restartStream ? 'stream' : 'firmware';
    running = false; offset = available = 0; breaks = []; lastSample = undefined;
    try {
        // Erst alle alten USB-Auftraege abbrechen und deren Freigabe abwarten.
        // Die native Bereinigung arbeitet danach nur noch gegen den gesperrten Transport.
        await closeUsb();
        reportRecovery('start',action,error,failedUsb);
        await call('rsp_stop');
        // Ein stillstehender Empfang braucht zunaechst nur eine neue USB-Sitzung
        // samt vollstaendigem STOP/Flush/START, ohne Firmware-Neuanmeldung.
        const retry = (phase,attempt,reason)=>reportRecovery('claimFailed',phase,reason,null,attempt);
        if (restartStream) device = await openRsp(device, navigator.usb, retry);
        else device = await restartRspFirmware(device, navigator.usb, streamRecovered && !!failedUsb.restartRequired, retry);
        usb = new RspUsbTransport(device, module); module.usb = usb;
        usb.retryFlush = restartStream;
        // Nur eine automatische Wiederherstellung setzt dieselbe Messreihe fort.
        await start(value, failedUsb.stability?.history);
        usb.stability?.event('restarts', 1, { action });
        usb.retryFlush = false;
        restarts++;
        running = true; stream = new RspStreamBuffer(usb);
        reportRecovery('complete',action);
        consoleDiagnostics.info('usb-recovery-complete', 'Automatische USB-Wiederherstellung abgeschlossen.', { recovery: restartStream ? 'stream' : 'firmware' });
    } catch (restartError) {
        reportRecovery('failed',action,restartError);
        consoleDiagnostics.error('usb-recovery-failed', 'Automatische USB-Wiederherstellung fehlgeschlagen.', { recovery: restartStream ? 'stream' : 'firmware', error: restartError.message, stack: restartError.stack });
        const failure = new Error(`${error.message} ${restartStream ? 'Empfangsneustart' : 'Firmware-Neustart'} fehlgeschlagen: ${restartError.message || restartError}`);
        // Bei Uebertragungsfehler oder erneutem Stillstand nach Wiederanlauf
        // die vorhandene einmalige Firmware-Wiederherstellung anschliessen.
        if (restartStream && usb !== failedUsb && !recovered && (usb.restartRequired || usb.readTimedOut)) return recover(value, failure);
        throw failure;
    }
}
async function configure(value) {
    const filterChange = running && config.hardwareBandwidth !== value.hardwareBandwidth;
    const liveTune = running && restartKeys.every(key => config[key] === value[key])
        && (!filterChange || !!usb.bandRegister);
    if (liveTune && config.hz === value.hz && config.lna === value.lna) {
        if (filterChange) {
            try { await usb.setBandwidth(value.hardwareBandwidth); }
            catch (error) { await recover(value,error); }
            config = value;
        }
        // Auch den angebrochenen Block und den Fuellstand der USB-Pipeline behalten.
        return;
    }
    const restart = running && !liveTune;
    offset = available = 0; breaks = []; lastSample = undefined; stream?.clear(); usb.error = '';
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
            if (filterChange) await usb.setBandwidth(value.hardwareBandwidth);
            const result = await call('rsp_tune', [value.hz, value.lna]);
            if (result || usb.error) throw new Error(usb.error || module.UTF8ToString(module._rsp_error()) || `RSPduo-Fehler ${result}`);
        } else await start(value);
    } catch (error) { await recover(value, error); }
    config = value; frequency = value.hz; rate = value.rate; running = true;
    if (stream) stream.clear(); else stream = new RspStreamBuffer(usb);
}
// Bei 8 MS/s liefert OpenRSP 336 I/Q-Paare pro 1024-Byte-Paket ohne
// Dezimation. Nur bei einem Zaehlerfehler alle Paketkoepfe pruefen.
function packetBreaks(raw, count, added) {
    const header = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    const found = [];
    if (added > 0) {
        for (let p = 0; p < raw.length; p += 1024) {
            const current = header.getUint32(p, true);
            if (lastSample !== undefined && current !== ((lastSample + 336) >>> 0)) {
                const missing = (current - lastSample - 336) >>> 0;
                found.push({ at: p / 1024 * 336, missing: missing < 0x80000000 ? missing : null });
            }
            lastSample = current;
        }
        // Bei widerspruechlichen Metadaten die gesamte Lieferung als
        // unterbrochen markieren, keine erfundene Position weitergeben.
        if (found.length !== added || count !== raw.length / 1024 * 336) return [{ at: 0, missing: null, count: added }];
    } else lastSample = header.getUint32(raw.length - 1024, true);
    return found;
}
async function read(length) {
    if (!running) throw new Error('RSPduo-Empfang ist nicht gestartet.');
    if (!Number.isInteger(length) || length < 1 || length > rate) throw new Error('Ungültige RSPduo-Leseanforderung.');
    const I = new Float32Array(length), Q = new Float32Array(length), gapsInBlock = [];
    const rspGain = rate===8000000 ? [] : null;
    let written = 0;
    while (written < length) {
        if (!available) {
            const raw = await stream.read();
            if (!raw.length) continue;
            module.HEAPU8.set(raw, module._rsp_input());
            // Nur Befehle vor der Verarbeitung dieser Rohdaten zuordnen.
            // Das GR-Bit im Paketkopf ist die Rueckmeldung vom Empfaenger.
            if (rspGain) gainAtInput = usb.gainCommand;
            const gapsBefore = module._rsp_gaps();
            const count = await call('rsp_process', [raw.length]);
            if (count < 0 || usb.error) throw new Error(usb.error || 'RSPduo-Paketverarbeitung fehlgeschlagen.');
            const gaps = module._rsp_gaps();
            if (gaps > gapsBefore) {
                const added = gaps - gapsBefore;
                usb.stability?.event('gaps', added, { added });
                consoleDiagnostics.warn('usb-gaps', 'RSPduo-USB-Paketlücken erkannt.', { added, total:gaps, at:Date.now() });
            }
            if (rate === 8000000) breaks = packetBreaks(raw, count, gaps - gapsBefore);
            offset = 0;
            available = count;
        }
        // Bis zum naechsten rsp_process bleiben die Ausgaben im WASM-Speicher.
        // Direkt ins Ziel kopieren, auch wenn ein Rest fuer den Folgeauftrag bleibt.
        const n = Math.min(available, length - written);
        if (rspGain && n) {
            const header=module._rsp_input();
            for (let k=offset; k<offset+n; k+=336-k%336) {
                const toggle=(module.HEAPU8[header+Math.floor(k/336)*1024+5]>>5)&1;
                const prev=rspGain.at(-1);
                if (!prev || prev.toggle!==toggle || prev.command!==gainAtInput)
                    rspGain.push({at:written+k-offset, toggle, command:gainAtInput,
                        automatic:config.automatic,lna:config.lna,configuredGrDb:config.gr});
            }
        }
        while (breaks.length && breaks[0].at < offset + n) {
            const gap = breaks.shift();
            deliveredGaps += gap.count || 1;
            gapsInBlock.push({ at: written + gap.at - offset, missing: gap.missing, estimated: !!gap.count });
        }
        const i = module._rsp_i() / 4 + offset, q = module._rsp_q() / 4 + offset;
        I.set(module.HEAPF32.subarray(i, i + n), written);
        Q.set(module.HEAPF32.subarray(q, q + n), written);
        written += n; offset += n; available -= n;
    }
    // Erst zehn Sekunden tatsaechlich gelieferter Samples geben neue
    // Stream- und Firmware-Versuche frei. Warten und Frequenzwechsel allein
    // erlauben keine Neustartschleife. Jeder neue Ausfall beginnt die Frist neu.
    if ((streamRecovered || recovered) && (stableSamples += length) >= rate * 10) {
        streamRecovered = false; recovered = false; stableSamples = 0;
    }
    return { I, Q, frequency, data: { ...(rspGain ? {rspGain} : {}), rspRestarts: restarts, rspGaps: rate === 8000000 ? deliveredGaps : module._rsp_gaps(),
        rspGapOffsets: gapsInBlock, rspBufferedBlocks: stream.blocks.length,
        rspBufferedSamples: available, rspDroppedBytes: stream.droppedBytes } };
}
async function handle(type, value) {
    if (failure && type !== 'close') throw failure;
    if (type === 'open') {
        const devices = (await navigator.usb.getDevices()).filter(d => sameRsp(d, value.identity) && !rspBootloader(d));
        if (devices.length !== 1) throw new Error('RSPduo nicht eindeutig gefunden. Gerät erneut auswählen.');
        device = devices[0]; await openRsp(device, navigator.usb);
        for (const type of ['disconnect','connect']) {
            navigator.usb.addEventListener?.(type,event=>{
                if (sameRsp(event.device,value.identity)) reportRecovery(type,'usb');
            });
        }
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
self.onmessage = ({ data: { id, type, value, sentAt } }) => {
    queue = queue.then(async () => {
        try {
            const started = sentAt && Date.now();
            const result = await handle(type, value);
            if (started && result?.data) {
                const end = Date.now();
                Object.assign(result.data, { rspWaitMs:Math.max(0,started-sentAt), rspReadMs:end-started, rspSentAt:end });
            }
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
