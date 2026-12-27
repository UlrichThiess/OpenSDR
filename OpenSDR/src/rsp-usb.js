import { rspWidths } from './hardware-bandwidth.js';
import { RspStability } from './rsp-stability.js';
import { consoleDiagnostics } from './console-diagnostics.js';
// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
export const RSP_FILTERS = [{ vendorId: 0x1df7, productId: 0x3020 }];
export const RSP_RATES = ['1024000', '2048000', '2400000', '4000000', '6000000', '8000000', '10000000'];
export const RTL_RATES = ['1024000', '2048000', '2400000'];
export const isRspDuo = device => device.vendorId === 0x1df7 && device.productId === 0x3020;
export const rspIdentity = device => ({ serialNumber: device.serialNumber || '', vendorId: device.vendorId, productId: device.productId });
export const sameRsp = (device, identity) => isRspDuo(device) && (device.serialNumber || '') === identity.serialNumber;
// bcdDevice 0x0200 kennzeichnet den ROM-Lader des RSPduo.
export const rspBootloader = d => d.deviceVersionMajor === 2 && !d.deviceVersionMinor && !d.deviceVersionSubminor;
export function rspLnaMax(hz, tuner, antenna) {
    return hz < 60000000 ? tuner === '1' && antenna === 'hiz' ? 4 : 6 : hz >= 1000000000 ? 8 : 9;
}
export function rspConfig(controls, hz) {
    const tuner = Number(controls['rsp-tuner']) === 2 ? 2 : 1;
    const antenna = tuner === 1 && controls['rsp-antenna'] === 'hiz' ? 1 : 0;
    return { tuner, antenna, lna: Math.min(Number(controls['rsp-lna']) || 0, rspLnaMax(hz, String(tuner), antenna ? 'hiz' : 'sma')),
        gr: Math.max(20, Math.min(59, Number(controls['rsp-gr']) || 40)), automatic: !!controls['rsp-agc'],
        bias: tuner === 2 && !!controls['rsp-bias'], fmNotch: !!controls['rsp-fm-notch'],
        dabNotch: !!controls['rsp-dab-notch'], amNotch: tuner === 1 && !!controls['rsp-am-notch'] };
}
export function deadline(promise, ms, message, cancel = () => {}) {
    let timer;
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => { reject(new Error(message)); cancel(); }, ms); });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
async function claimRsp(device, verify) {
    if (!isRspDuo(device)) throw new Error('Nur RSPduo wird derzeit unterstützt.');
    try {
        await device.open();
        if (!device.configuration) await device.selectConfiguration(1);
        await device.claimInterface(0);
        if (verify) await verify();
    } catch (error) {
        try { await device.close(); }
        catch (closeError) {
            if (closeError.name === 'NotFoundError' && verify) throw error;
            // Nach unsicherer Freigabe keinen weiteren Zugriff starten.
            throw new Error(error.message + ' RSPduo-USB-Freigabe fehlgeschlagen: ' + closeError.message);
        }
        throw error;
    }
}

export async function openRsp(device, recoveryUsb, notify) {
    if (recoveryUsb) return reclaimRsp(device, recoveryUsb, 'stream', notify);
    try { await claimRsp(device); }
    catch (error) {
        throw new Error('RSPduo nicht verfügbar. SDRconnect/SDRuno und den SDRplay-Dienst beenden. Unter Windows WinUSB, unter Linux USB-Zugriffsrechte prüfen. ' + error.message);
    }
}

// Nach Close kann das Betriebssystem die Schnittstelle noch belegen.
// Nach einem Reset kann das Geraet noch vor der Abmeldung sichtbar sein.
// Nur Oeffnen, Claim und die Leseprobe wiederholen, nie die Steuersequenz.
// Jeder Versuch beginnt nach dem Close des vorherigen.
async function reclaimRsp(previous, usb, stage, notify, restartError) {
    const identity = rspIdentity(previous);
    const firmware = stage==='reboot', verify = stage==='reset';
    const phase = { stream:'Empfangsneustart', prepare:'Vorbereitung des Firmware-Neustarts',
        reset:'USB-Reset', reboot:'Firmware-Neustart' }[stage];
    const until = Date.now() + (firmware ? 8000 : 3000);
    let attempts = 0, lastError;
    const stale = new Set();
    while (Date.now() < until) {
        // Vor einem Neustart zuerst das gerade geschlossene Geraet
        // verwenden. Erst nach einem Fehler nach derselben Identitaet suchen.
        const devices = !firmware && !verify && !attempts ? [previous] :
            (await usb.getDevices()).filter(d => sameRsp(d, identity));
        if (devices.length > 1) throw new Error('RSPduo nach ' + phase + ' nicht eindeutig gefunden.');
        const next = devices[0];
        // Nach dem CPU-Neustart muss eine neue Anmeldung sichtbar sein.
        // Beim Bus-Reset ohne Seriennummer nur das alte Objekt akzeptieren.
        if (next && !stale.has(next) && (!firmware || next !== previous)) {
            if (!firmware && !identity.serialNumber && next !== previous)
                throw new Error('RSPduo nach ' + phase + ' nicht eindeutig verfügbar.');
            if (rspBootloader(next)) throw new Error('RSPduo benötigt nach ' + phase + ' erneut Firmware. Empfang erneut starten.');
            attempts++;
            let probing = false;
            try {
                await claimRsp(next, verify ? () => {
                    probing = true;
                    return waitForControl(next, until);
                } : null);
                if (attempts > 1) consoleDiagnostics.info('usb-reclaim-ok', 'RSPduo-Schnittstelle wieder verfügbar.', { phase, attempts });
                return next;
            } catch (error) {
                if (!['NetworkError', 'NotFoundError'].includes(error.name)) throw error;
                // Zwischen Claim und GET_STATUS kann WebUSB das alte Handle
                // verlieren. Dann nur eine neue Anmeldung derselben Seriennummer
                // zulassen. Das Zeitlimit beginnt dabei nicht von vorn.
                if (probing) {
                    if (!identity.serialNumber) throw error;
                    stale.add(next);
                }
                lastError = error;
                if (!probing) notify?.(stage,attempts,error);
                consoleDiagnostics.warn('usb-reclaim', 'RSPduo-Schnittstelle noch nicht verfügbar.', { phase, attempts, error: error.message });
                if (attempts >= 6) break;
            }
        }
        const delay = lastError ? Math.min(1000, 100 * 2 ** (attempts - 1)) : 100;
        await new Promise(resolve => setTimeout(resolve, Math.max(0, Math.min(delay, until - Date.now()))));
    }
    if (lastError) throw new Error('RSPduo-Schnittstelle nach ' + phase + ' nicht verfügbar (' + attempts + ' Versuche). ' + lastError.message);
    throw new Error('RSPduo nach ' + phase + ' nicht erneut freigegeben. Bitte „Empfang starten“ anklicken und RSPduo auswählen.' +
        (restartError ? ' ' + restartError.message : ''));
}
// Vorhandene andere Empfaenger bei der Neuanmeldung nie automatisch uebernehmen.
export async function waitForRsp(previous, before, usb, loading) {
    const identity = rspIdentity(previous);
    const start = Date.now(), until = start + 30000;
    const timeout = 'Firmware geladen. RSPduo nicht eindeutig verfügbar. USB-Freigabe prüfen und Empfang erneut starten.';
    let wake, selection, offered = false;
    const changed = event => { if (isRspDuo(event.device)) wake?.(); };
    usb.addEventListener?.('connect', changed);
    usb.addEventListener?.('disconnect', changed);
    try {
        while (Date.now() < until || selection) {
            if (selection) {
                // Nur der ausdrueckliche Klick darf einen neuen WebUSB-Dialog starten.
                const chosen = await selection;
                selection = null;
                if (chosen && isRspDuo(chosen) && !rspBootloader(chosen)) return chosen;
            }
            let devices;
            try {
                devices = (await deadline(usb.getDevices(), Math.max(1, until - Date.now()), timeout)).filter(isRspDuo);
            } catch (error) {
                if (!['NetworkError', 'NotFoundError'].includes(error.name)) throw error;
                devices = [];
            }
            if (selection) continue;
            const ready = devices.filter(d => !rspBootloader(d));
            const matches = ready.filter(d => sameRsp(d, identity));
            if (matches.length === 1 && identity.serialNumber) return matches[0];
            // Manche ROM-Lader melden keine Seriennummer. Nur bei genau einem
            // Geraet vor und nach dem Neustart ist diese Zuordnung eindeutig.
            if (before.length === 1 && sameRsp(before[0], identity) && devices.length === 1 && ready.length === 1) {
                const next = ready[0];
                if (!identity.serialNumber || !next.serialNumber || identity.serialNumber.trim() === next.serialNumber.trim()) return next;
            }
            if (!offered && Date.now() - start >= 3000 && loading && usb.requestDevice) {
                offered = true;
                loading.offerSelection(() => {
                    if (selection) return;
                    selection = usb.requestDevice({ filters: RSP_FILTERS }).catch(error => {
                        if (error.name !== 'NotFoundError') throw error;
                        return null;
                    });
                    selection.catch(() => {});
                    wake?.();
                });
            }
            if (!selection) await new Promise(resolve => {
                const timer = setTimeout(resolve, Math.min(200, Math.max(0, until - Date.now())));
                wake = () => { clearTimeout(timer); resolve(); };
            });
            wake = null;
        }
        throw new Error(timeout);
    } finally {
        usb.removeEventListener?.('connect', changed);
        usb.removeEventListener?.('disconnect', changed);
    }
}

export async function prepareRsp(device, base, usb = navigator.usb, fetcher = fetch, loading) {
    if (!isRspDuo(device)) throw new Error('Nur RSPduo wird derzeit unterstützt.');
    if (!rspBootloader(device)) return device;
    const before = (await deadline(usb.getDevices?.() ?? [], 5000, 'RSPduo-Geräteabfrage dauert zu lange.')).filter(isRspDuo);
    let closing;
    const close = () => closing ||= device.close();
    await openRsp(device);
    try {
        // Der ROM-Loader hat bcdDevice 0x0200. Nur freie Firmware in RAM laden.
        const abort = new AbortController();
        const response = await deadline(fetcher(new URL('fw_rspduo.bin', base), { signal: abort.signal }), 10000, 'RSPduo-Firmwareabruf dauert zu lange.', () => abort.abort());
        if (!response.ok) throw new Error('RSPduo-Firmware konnte nicht geladen werden.');
        const firmware = new Uint8Array(await deadline(response.arrayBuffer(), 10000, 'RSPduo-Firmwareabruf dauert zu lange.', () => abort.abort()));
        if (firmware.length < 1000 || firmware.length > 6144) throw new Error('Ungültige RSPduo-Firmware.');
        const out = async (request, value, data = new Uint8Array()) => {
            const result = await deadline(device.controlTransferOut({ requestType: 'vendor', recipient: 'device', request, value, index: 0 }, data), 5000, 'RSPduo-Firmwareübertragung dauert zu lange.', () => { close().catch(() => {}); });
            if (result.status !== 'ok' || result.bytesWritten !== data.length) throw new Error('RSPduo-Firmwareübertragung fehlgeschlagen.');
        };
        for (let offset = 0; offset < firmware.length; offset += 4096) await out(0x44, offset, firmware.subarray(offset, offset + 4096));
        await out(0x41, 0x8008);
        // Beim CPU-Neustart bricht die USB-Verbindung erwartungsgemaess ab.
        await out(0x40, 1).catch(() => {});
    } finally { await close().catch(() => {}); }
    return waitForRsp(device, before, usb, loading);
}

export async function restartRspFirmware(device, usb = navigator.usb, recoverControl = false, notify) {
    const claimed = await reclaimRsp(device, usb, 'prepare', notify);
    return rebootClaimedRsp(claimed, usb, recoverControl, notify);
}

// Nach einem Bus-Reset kann claimInterface bereits funktionieren, waehrend
// EP0 noch keine Steuertransfers bedient. GET_STATUS aendert keinen Zustand
// (OpenRSP firmware/src/std_req.c). Nur diese Leseprobe wiederholen.
async function waitForControl(device, limit) {
    const setup = { requestType:'standard', recipient:'device', request:0, value:0, index:0 };
    const until = Math.min(limit, Date.now()+1500);
    for (let attempt=0; ; attempt++) {
        try {
            const result = await deadline(device.controlTransferIn(setup,2), Math.max(1,until-Date.now()),
                'RSPduo-USB-Status nach Reset nicht verfügbar.');
            if (result.status !== 'ok' || result.data?.byteLength !== 2)
                throw new Error('RSPduo-USB-Status nach Reset ungültig ('+result.status+').');
            return;
        } catch (error) {
            const delay = 100 * 2**attempt;
            if (error.name !== 'NetworkError' || !device.opened || attempt>=3 || Date.now()+delay>=until)
                throw error;
            await new Promise(resolve=>setTimeout(resolve,delay));
        }
    }
}

async function rebootClaimedRsp(device, usb, recoverControl, notify) {
    let closing, restartError;
    const close = () => closing ||= device.close().catch(error => {
        // Der Firmware-Neustart entfernt das alte Handle absichtlich.
        if (error.name !== 'NotFoundError') throw error;
    });
    // Alle alten Reads sind bereits geschlossen. Ein Bus-Reset startet die
    // Firmware nicht neu (OpenRSP firmware/src/usb_isr.c). Stattdessen die
    // CPU-Sequenz aus service/Firmware.cpp: Register 8, dann RAM-Neustart.
    const out = (request, value) => deadline(device.controlTransferOut({
        requestType: 'vendor', recipient: 'device', request, value, index: 0
    }, new Uint8Array()), 4000, 'RSPduo-Firmware-Neustart dauert zu lange.', () => { close().catch(() => {}); });
    try {
        let hold;
        try { hold = await out(0x41, 0x8008); }
        catch (error) {
            // Nach einem Lesestillstand und gescheitertem Wiederanlauf kann auch
            // EP0 blockieren. Nur vor dem eigentlichen CPU-Start einmal den
            // USB-Zustand zuruecksetzen. Niemals einen gesendeten 0x40 wiederholen.
            if (!recoverControl || error.name !== 'NetworkError' || !device.opened || !device.reset) throw error;
            consoleDiagnostics.warn('usb-control-reset', 'RSPduo-Steuerung blockiert. USB-Verbindung wird zurückgesetzt.');
            try {
                await deadline(device.reset(), 2000, 'RSPduo-USB-Reset dauert zu lange.');
                await close();
                const next = await reclaimRsp(device, usb, 'reset', notify);
                return await rebootClaimedRsp(next, usb, false, notify);
            } catch (retry) {
                throw new Error(error.message + ' USB-Wiederherstellung fehlgeschlagen: ' + retry.message +
                    ' RSPduo kurz vom USB trennen und erneut verbinden.');
            }
        }
        if (hold.status !== 'ok' || hold.bytesWritten !== 0) throw new Error('RSPduo-Firmware-Neustart konnte nicht vorbereitet werden.');
        try {
            const reboot = await out(0x40, 1);
            if (reboot.status !== 'ok' || reboot.bytesWritten !== 0) throw new Error('RSPduo-Firmware-Neustart wurde abgelehnt.');
        } catch (error) {
            // Die CPU kann schon vor der USB-Antwort verschwinden. Nur eine
            // beobachtete Ab-/Anmeldung darf diesen Uebertragungsfehler heilen.
            if (!['NetworkError', 'NotFoundError'].includes(error.name)) throw error;
            restartError = error;
        }
    } finally { await close(); }
    return reclaimRsp(device, usb, 'reboot', notify, restartError);
}

// Auf 1024-Byte-Pakete ausrichten; die USB-Transfers koennen um 512 Bytes versetzt sein.
export function packetAlignment(data) { return packetFormat(data).offset; }
function packetFormat(data) {
    if (data.byteLength < 44 * 1024) throw new Error('RSPduo liefert zu kurze USB-Pakete.');
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    for (const offset of [0, 512]) {
        const a = view.getUint32(40 * 1024 + offset, true), b = view.getUint32(41 * 1024 + offset, true), c = view.getUint32(42 * 1024 + offset, true);
        const step = (b - a) >>> 0;
        if ([252, 336, 384, 504].includes(step) && step === ((c - b) >>> 0))
            return { offset, samplesPerPacket: step };
    }
    throw new Error('Ungültiger RSPduo-Datenstrom (Paketfolge).');
}

export class RspUsbTransport {
    constructor(device, module, log = consoleDiagnostics) { this.log = log; this.device = device; this.module = module; this.queue = []; this.transferDepth = 4; this.transferBytes = 384*1024; this.tail = new Uint8Array(); this.active = false; this.aligned = false; this.error = ''; this.recoveries = 0; }
    // Der native Kern meldet auch Fehler der Bereinigung. Den Ausloeser behalten.
    get error() { return this.firstError || ''; }
    set error(value) { if (!value) this.firstError = ''; else this.firstError ||= value; }
    close() {
        if (!this.closing) {
            this.stopThroughput?.();
            this.active = false; this.queue = []; this.tail = new Uint8Array();
            this.closing = this.device.close();
            if (this.cancelledReads) {
                this.closing = this.closing.then(async () => {
                    // Auch der aelteste, bereits entnommene Read kann erst nach
                    // close abgewiesen werden. Keine alten Auftraege weiterreichen.
                    const results = await deadline(this.cancelledReads, 500, 'USB-Leseaufträge nach Close noch offen.').catch(() => null);
                    this.cancelledReads = null;
                    if (!results) this.log.warn('usb-close-pending', 'USB-Leseaufträge 500 ms nach Close noch offen.', { endpoint: 1 });
                    else {
                        this.timeoutReads = {
                            endpoint: 1, transfers: results.length, transferBytes:this.transferBytes, lastDataAt:this.lastDataAt,
                            firstErrorAt:this.firstErrorAt, failedTransferTimeoutMs:this.failedTransferTimeoutMs,
                            lastErrorBeforeClose:this.lastTransferError,
                            receivedBytes: results.reduce((sum, item) => sum + (item.value?.data?.byteLength || 0), 0),
                            status: results.map(item => item.reason?.name || item.value?.status || item.status)
                        };
                        this.log.info('usb-timeout-reads', 'USB-Leseaufträge nach Zeitüberschreitung beendet.', this.timeoutReads);
                    }
                });
            }
            this.closing.catch(() => {});
        }
        return this.closing;
    }
    checkOpen() {
        if (this.closing) throw new Error(this.error || 'RSPduo-Verbindung beendet.');
        if (this.restartRequired && this.error) throw new Error(this.error);
    }
    // Dieselbe Tunerwahl und dasselbe Band wie im letzten erfolgreichen R0-Schreibzugriff.
    // Nur die drei Filterbits aendern, ohne STOP, Flush oder neue USB-Sitzung.
    async setBandwidth(width) {
        if (!this.bandRegister || !rspWidths.includes(width)) throw new Error('RSPduo-Filter nicht verfügbar.');
        this.hardwareBandwidth = width;
        const { value, index } = this.bandRegister;
        if (await this.control(0x40,0x41,value,index,0,0)) throw new Error(this.error || 'RSPduo-Filterwechsel fehlgeschlagen.');
    }
    async control(type, request, value, index, length, pointer) {
        this.checkOpen();
        try {
            if (type === 1 && request === 11) { await this.device.selectAlternateInterface(index, value); return 0; }
            // OpenRSP setRegister verpackt das 24-Bit-Tunerwort ab Bit 8.
            // Ausschliesslich beim Zero-IF-Bandbefehl (R0) die drei ZF-Bits
            // anpassen. Ohne Bandbits (Standby/STOP) das Wort unveraendert lassen.
            const band = type === 0x40 && request === 0x41 && !length && (value & 0x0f1f) === 9
                && (index & 0x30) === 0x30 && ((value & 0xf000) || (index & 1));
            if (band) {
                const code = rspWidths.indexOf(this.hardwareBandwidth);
                if (code >= 0) index = (index & ~0x1c0) | (code << 6);
            }
            const setup = { requestType: ['standard', 'class', 'vendor'][(type >> 5) & 3], recipient: ['device', 'interface', 'endpoint', 'other'][type & 31], request, value, index };
            if (type & 128) {
                const result = await this.device.controlTransferIn(setup, length);
                if (result.status !== 'ok' || result.data?.byteLength !== length) throw new Error('USB-Steuerantwort unvollständig.');
                this.module.HEAPU8.set(new Uint8Array(result.data.buffer, result.data.byteOffset, length), pointer);
            } else {
                const result = await this.device.controlTransferOut(setup, this.module.HEAPU8.slice(pointer, pointer + length));
                if (result.status !== 'ok' || result.bytesWritten !== length) throw new Error('USB-Steuerbefehl fehlgeschlagen.');
                if (band) this.bandRegister = { value, index };
                // OpenRSP programGain -> setRegister: die sechs unteren
                // Nutzbits von Tunerregister 1 sind die angeforderte ZF-Absenkung.
                if (type===0x40 && request===0x41 && !length && (value&0xf1f)===0x109) {
                    const grDb=((value>>>12) | (index<<4)) & 63;
                    this.gainCommand={ grDb, sentMs:Date.now(), writes:(this.gainCommand?.writes || 0)+1 };
                }
            }
            return 0;
        } catch (error) {
            // Ein teilweise ausgefuehrter Steuerbefehl darf nicht einzeln erneut
            // gesendet werden. Der Worker baut die gesamte Konfiguration neu auf.
            if (error.name === 'NetworkError' && !this.closing && this.device.opened !== false) this.restartRequired = true;
            const hex = (number, width) => '0x' + number.toString(16).padStart(width, '0');
            this.error = `RSPduo-USB-Steuerung (${type & 128 ? 'IN' : 'OUT'} ${hex(request, 2)}, Wert ${hex(value, 4)}, Index ${hex(index, 4)}): ${error.name || 'Fehler'}: ${error.message || error}`;
            throw new Error(this.error);
        }
    }
    // Im USB-Worker messen, unabhaengig von I/Q-Abruf und Decoder.
    monitorThroughput(rate, report, host = globalThis, history) {
        this.stopThroughput?.();
        if (!host.setInterval) return;
        this.stability = new RspStability(this, rate, report, host, history);
        this.stopThroughput = () => {
            this.stability.stop();
            this.stopThroughput = undefined;
        };
    }
    // Nur tatsaechlich verworfene Bytes zaehlen, keine Hochrechnung aus Paketluecken.
    discardTail(extra = 0) {
        this.stability?.event('droppedBytes', this.tail.length + extra);
        this.aligned = false;
        this.tail = new Uint8Array();
    }
    submit() {
        const pending = this.device.transferIn(1, this.transferBytes);
        // Ablehnungen sofort behandeln, auch bevor dieser Eintrag abgeholt wird.
        pending.then(result => {
            if (!this.active || this.closing) return;
            if (result?.status !== 'ok') {
                this.stability?.event(result?.status === 'babble' ? 'overflows' : 'errors', 1, { status:result?.status });
            } else if (result.data?.byteLength) {
                this.receivedBytes += result.data.byteLength;
                this.stability?.received();
            }
        }, error => {
            if (!this.active || this.closing) return;
            this.lastTransferError = { at:Date.now(), name:error?.name, message:error?.message };
            this.stability?.event('errors', 1, { status:error?.name });
            // Auch Fehler zwischen zwei Reads und beim ersten Auftrag merken.
            // Ein gescheiterter Ersatzauftrag darf die Frist nicht verlaengern.
            if (error?.name === 'NetworkError' && this.failedTransferTimeoutMs && this.lastDataAt != null) {
                this.firstErrorAt ??= this.lastTransferError.at;
                this.onTransferError?.();
            }
        });
        this.queue.push(pending);
    }
    waitForBulk(current,until,message,cancel) {
        if (!this.failedTransferTimeoutMs || !this.buffer || this.lastDataAt == null)
            return deadline(current,Math.max(1,until-Date.now()),message,cancel);
        // Nach einem Fehler ist die Paketausrichtung voruebergehend ungueltig.
        // Die kurze Frist bleibt trotzdem bis zum naechsten Dateneingang aktiv.
        let timer;
        const timeout=new Promise((_,reject)=>{
            this.onTransferError=()=>{
                const end=this.firstErrorAt == null ? until : Math.min(until,this.firstErrorAt+this.failedTransferTimeoutMs);
                clearTimeout(timer);
                timer=setTimeout(()=>{
                    reject(new Error(message));
                    cancel();
                },Math.max(0,end-Date.now()));
            };
            this.onTransferError();
        });
        return Promise.race([current,timeout]).finally(()=>{
            clearTimeout(timer);
            this.onTransferError=null;
        });
    }
    async rebindBulk(pending) {
        // SET_INTERFACE entwaffnet auch ein ausstehendes STOP (stream.c).
        // Erst nach Ende des alten Reads darf EP1 wieder aktiv werden.
        const rebind = async () => {
            await this.device.selectAlternateInterface(0, 0);
            this.checkOpen();
            if (pending) {
                await Promise.allSettled([pending]);
                this.checkOpen();
            }
            await this.device.selectAlternateInterface(0, 3);
            this.checkOpen();
        };
        await deadline(rebind(), 2500, 'RSPduo-Flush konnte nicht beendet werden.', () => { this.close().catch(() => {}); });
    }
    async syncFlush() {
        await deadline(this.device.clearHalt('in', 1), 2500, 'RSPduo-Flush kann den Endpunkt nicht synchronisieren.', () => { this.close().catch(() => {}); });
        this.checkOpen();
    }
    async restoreFlush(error,pending) {
        // Ein gemeinsamer Versuch fuer clearHalt und transferIn, nur
        // nach einem Lesestillstand und nur bei noch geoeffnetem Geraet.
        if (!this.retryFlush || error.name !== 'NetworkError' || this.closing || !this.device.opened) throw error;
        this.retryFlush = false;
        this.log.warn('usb-flush-rebind', 'RSPduo-USB-Endpunkt nach STOP wird neu eingerichtet.', { operation:pending ? 'transferIn' : 'clearHalt' });
        await this.rebindBulk(pending);
        await this.syncFlush();
    }
    async flush() {
        if (this.active || this.queue.length) throw new Error('RSPduo-Datenstrom wurde vor dem Auslesen nicht beendet.');
        this.tail = new Uint8Array(); this.aligned = false;
        try {
            // Wie OpenRSP StreamTransport::flush: hoechstens 32 Pakete mit je
            // 100 ms lesen. STOP wird in der Firmware erst am Paketende wirksam;
            // SET_INTERFACE alleine leert den FIFO nicht.
            try { await this.syncFlush(); }
            catch (error) { await this.restoreFlush(error); }
            for (let i = 0; i < 32; i++) {
                const pending = this.device.transferIn(1, 1024);
                let result, timedOut = false;
                try { result = await deadline(pending, 100, 'Flush-Ende', () => { timedOut = true; }); }
                catch (error) {
                    if (timedOut) {
                        await this.rebindBulk(pending);
                        return;
                    }
                    if (i===31) throw error;
                    await this.restoreFlush(error,pending);
                    continue;
                }
                // Beim Flush werden ausschliesslich alte Daten verworfen. Ein
                // Ueberlauf (babble) ist wie im nativen OpenRSP-Flush kein Abbruch;
                // auch solche Antworten zaehlen zur Grenze von 32 Leseauftraegen.
                if (result.status !== 'ok' && result.status !== 'babble') throw new Error(`USB-Status ${result.status}`);
            }
        } catch (error) {
            if (error.name === 'NetworkError' && !this.closing && this.device.opened !== false) this.restartRequired = true;
            this.error = `RSPduo-USB-Auslesen nach STOP (IN 1): ${error.name || 'Fehler'}: ${error.message || error}`;
            await this.close();
            throw new Error(this.error);
        }
    }
    async stream(operation) {
        // Nach Timeout keine neuen USB-Zustandswechsel aus der nativen Bereinigung.
        if (operation === 1 && this.closing) return 0;
        this.checkOpen();
        if (operation === 0) {
            if (this.active || this.queue.length) throw new Error('RSPduo-Datenstrom wurde vor dem Neustart nicht beendet.');
            // Host und Firmware auf DATA0 synchronisieren, bevor neue Reads starten.
            // SET_INTERFACE allein setzt in der freien Firmware keinen unhalted EP1 zurueck.
            await this.device.clearHalt('in', 1);
            this.firstErrorAt = this.lastDataAt = this.lastTransferError = undefined;
            this.receivedBytes = 0; this.samplesPerPacket = undefined;
            this.active = true; this.aligned = false; this.tail = new Uint8Array(); this.queue = []; this.recoveries = 0;
            for (let i = 0; i < this.transferDepth; i++) this.submit();
        } else if (operation === 1) {
            this.stopThroughput?.();
            this.active = false;
            const pending = this.queue.splice(0);
            // Die Pumpe kann bereits einen Auftrag aus der Queue entnommen haben.
            // Auch dieser muss vor Flush und Interface-Wechsel beendet sein.
            if (this.reading) pending.push(this.reading);
            await deadline(Promise.allSettled(pending), 2500, 'RSPduo antwortet beim Stoppen nicht.', () => { this.close().catch(() => {}); });
            this.tail = new Uint8Array();
        } else if (operation === 2) await this.flush();
        // ResetDevice (3) ist auch in OpenRSPs ProtocolGlue ein No-op. Ein echter
        // Bus-Reset hier kann die eben eingerichtete Bulk-Schnittstelle verlieren.
        return 0;
    }
    buffered() {
        if (!this.aligned) {
            // Auch die Ausrichtung darf ueber mehrere kurze Transfers verteilt sein.
            if (this.tail.length < 44 * 1024) return null;
            const format = packetFormat(this.tail);
            this.samplesPerPacket = format.samplesPerPacket;
            this.tail = this.tail.subarray(format.offset); this.aligned = true;
        }
        // Der native Eingabepuffer fasst maximal einen 384-KiB-Transfer.
        const count = Math.min(384 * 1024, Math.floor(this.tail.length / (32 * 1024)) * 32 * 1024);
        if (!count) return null;
        const bytes = this.tail.subarray(0, count);
        this.tail = this.tail.slice(count);
        return bytes;
    }
    read() { return this.buffer ? this.buffer.read() : this.readRaw(); }
    readRaw() {
        if (this.reading) return Promise.reject(new Error('RSPduo: gleichzeitige USB-Leseaufträge sind nicht erlaubt.'));
        const pending = this.readNext().finally(() => { if (this.reading === pending) this.reading = null; });
        this.reading = pending;
        return pending;
    }
    async readNext() {
        // Bei laufendem DVB liegen rund 8 ms pro USB-Transfer an.
        // Erst nach erfolgreicher Paketausrichtung schneller reagieren.
        const until = Date.now() + (this.buffer && this.aligned ? this.streamTimeoutMs ?? 4000 : 4000);
        let current;
        const cancel = () => {
            // Nur unser eigenes Leselimit darf einen Empfangsneustart ausloesen.
            // Vor close merken; dessen Abbruchfehler sind keine neue Ursache.
            this.readTimedOut = this.active && !this.closing && this.device.opened !== false;
            if (this.readTimedOut) {
                this.timeoutAt = Date.now();
                this.cancelledReads = Promise.allSettled(current ? [current, ...this.queue] : this.queue);
            }
            this.close().catch(() => {});
        };
        const wait = (promise, message) => deadline(promise, Math.max(1, until - Date.now()), message, cancel);
        let empty = 0, overflows = 0, transferErrors = 0, firstTransferError;
        while (true) {
            if (!this.active || !this.queue.length) throw new Error('RSPduo-Datenstrom beendet.');
            const bytes = this.buffered();
            if (bytes) {
                if (transferErrors || overflows) this.log.info('usb-transfer-recovered', 'USB-Datenstrom nach Transferstörung wieder lesbar.', { transferErrors, overflows });
                return bytes;
            }
            if (Date.now() >= until) {
                const error = new Error(`RSPduo-USB-Zeitüberschreitung: nur ${this.tail.length} Bytes, kein vollständiger Datenblock.`);
                cancel(); throw error;
            }
            let result;
            try {
                current = this.queue.shift();
                const message = `RSPduo-USB-Zeitüberschreitung (IN 1, ${this.tail.length} gepufferte Bytes). USB-Verbindung prüfen.`;
                result = await this.waitForBulk(current,until,message,cancel);
                current = null;
            } catch (error) {
                // Chromium meldet TRANSFER_ERROR als NetworkError. OpenRSP reicht
                // diesen Bulk-Auftrag erneut ein und richtet die Folgepakete neu aus.
                // Abziehen, Abbruch, fehlende Freigabe und Timeouts nicht wiederholen.
                if (error.name === 'NetworkError' && this.active && !this.closing && this.device.opened !== false) {
                    current = null;
                    // Kam nach der Ablehnung noch ein aelterer Datenblock an,
                    // gilt ab dem Erreichen des Fehlers wieder die kurze Frist.
                    if (this.failedTransferTimeoutMs && this.lastDataAt != null) this.firstErrorAt ??= Date.now();
                    firstTransferError ||= error;
                    if (++transferErrors > 4) {
                        this.restartRequired = true;
                        throw new Error(`RSPduo-USB-Lesen (IN 1): NetworkError: ${firstTransferError.message || firstTransferError} Wiederholter USB-Übertragungsfehler nach 4 Wiederholungen.`);
                    }
                    this.log.warn('usb-transfer', 'USB-Übertragungsfehler; Leseauftrag wird wiederholt.', { attempt: transferErrors, error: String(error.message || error) });
                    this.discardTail();
                    this.stability?.event('retries');
                    this.submit(); continue;
                }
                throw new Error(`RSPduo-USB-Lesen (IN 1): ${error.name || 'Fehler'}: ${error.message || error}`);
            }
            if (!this.active) throw new Error('RSPduo-Datenstrom beendet.');
            if (result.status === 'stall') {
                this.log.warn('usb-stall', 'USB-Endpunkt blockiert; Freigabe wird versucht.', { endpoint: 1 });
                if (this.recoveries++) throw new Error('RSPduo-USB-Endpunkt IN 1 bleibt blockiert (Status stall). RSPduo abziehen und erneut verbinden.');
                // Keine neuen Leseauftraege vor CLEAR_FEATURE(ENDPOINT_HALT).
                // Bereits eingereichte Transfers erst beenden, dann neu ausrichten.
                try {
                    const pending = await wait(Promise.all(this.queue.splice(0)), 'RSPduo-USB-Endpunkt IN 1 blockiert (stall); wartende Transfers enden nicht.');
                    this.discardTail(pending.reduce((n, r) => n + (r.data?.byteLength || 0), 0));
                    await wait(this.device.clearHalt('in', 1), 'RSPduo-USB-Endpunkt IN 1 kann nicht freigegeben werden (stall).');
                    this.log.info('usb-stall-cleared', 'USB-Endpunkt wieder freigegeben.', { endpoint: 1 });
                } catch (error) {
                    throw new Error(`RSPduo-USB-Endpunkt IN 1: stall; Freigabe fehlgeschlagen: ${error.message || error}`);
                }
                this.stability?.event('retries');
                for (let i = 0; i < this.transferDepth; i++) this.submit();
                continue;
            }
            if (result.status === 'babble') {
                this.log.warn('usb-babble', 'USB-Datenüberlauf; beschädigter Transfer wird verworfen.', { endpoint: 1 });
                // Wie OpenRSP bei kXferOverflow: defekte Daten verwerfen und den
                // naechsten Bulk-Transfer neu ausrichten. Kein STALL/clearHalt.
                if (++overflows > 4) throw new Error('RSPduo-USB-Lesefehler (IN 1, Status babble): wiederholter Datenüberlauf, keine stabile Paketfolge.');
                this.discardTail(result.data?.byteLength || 0);
                this.stability?.event('retries');
                this.submit(); continue;
            }
            if (result.status !== 'ok') throw new Error(`RSPduo-USB-Lesefehler (IN 1, Status ${result.status}, ${result.data?.byteLength ?? 0} Bytes).`);
            if (!result.data?.byteLength) {
                // Bei erfolgreichen Nullpaketen darf das Datenfeld auch null sein.
                if (++empty >= 32) {
                    this.stability?.event('stops');
                    throw new Error('RSPduo liefert keine Nutzdaten (IN 1, Status ok, 32 leere USB-Transfers). RSPduo abziehen und erneut verbinden.');
                }
                this.submit(); continue;
            }
            this.lastDataAt = Date.now();
            this.firstErrorAt = undefined;
            const incoming = new Uint8Array(result.data.buffer, result.data.byteOffset, result.data.byteLength);
            this.submit();
            // Der Browser liefert je Transfer einen eigenen Puffer.
            if (!this.tail.length) this.tail = incoming;
            else {
                const data = new Uint8Array(this.tail.length + incoming.length);
                data.set(this.tail); data.set(incoming, this.tail.length); this.tail = data;
            }
        }
    }
    async first() {
        const bytes = await this.read();
        if (bytes.length < 1024) throw new Error('RSPduo-Startdaten fehlen.');
        return new DataView(bytes.buffer, bytes.byteOffset).getUint16(bytes.length - 1024 + 4, true) >>> 13;
    }
}

// USB auch dann weiter auslesen, wenn die Oberflaeche gerade Filter berechnet.
// Fuer DVB auch einen ganzen Schwung fertiger USB-Auftraege aufnehmen.
// Die Ausgabe beginnt direkt mit dem ersten Block, ohne Vorfuellen.
export class RspStreamBuffer {
    constructor(usb) {
        this.usb = usb; this.blocks = []; this.waiters = new Set();
        this.active = true; this.generation = 0; this.droppedBytes = 0;
        this.capacity = Math.max(8, usb.transferDepth || 0, usb.bufferDepth || 0);
        // Auch native RF-/Gain-Bestaetigungen nutzen denselben geordneten Strom.
        // Nur die Pumpe darf direkt auf die USB-Warteschlange zugreifen.
        usb.buffer = this;
        this.done = this.pump();
    }
    wake() { for (const resolve of this.waiters) resolve(); this.waiters.clear(); }
    clear() { this.blocks = []; this.generation++; }
    stop() {
        this.active = false; this.clear(); this.wake();
        if (this.usb.buffer === this) this.usb.buffer = null;
        return this.done;
    }
    async pump() {
        let burst = 0;
        try {
            while (this.active) {
                const generation = this.generation;
                const bytes = await this.usb.readRaw();
                if (!this.active) break;
                if (generation === this.generation && bytes.length) {
                    // Vollstaendige Pakete verwerfen; der native Samplezaehler
                    // erkennt die Luecke. Keine immer laenger werdende Verzoegerung.
                    if (this.blocks.length === this.capacity) {
                        const dropped = this.blocks.shift().length; this.droppedBytes += dropped;
                        this.usb.stability?.event('droppedBytes', dropped);
                        (this.usb.log || consoleDiagnostics).warn('usb-buffer-full', 'USB-Rohpuffer voll; ältester Datenblock verworfen.', { droppedBytes: dropped, totalDroppedBytes: this.droppedBytes, bufferedBlocks: this.capacity });
                    }
                    this.blocks.push(bytes); this.wake();
                }
                // Auch bei bereits fertigen Transfers Steuerbefehle zulassen.
                if (++burst === 4) {
                    burst = 0;
                    // Im Browser ohne Timer-Drosselung weiterarbeiten.
                    if (globalThis.scheduler?.yield) await globalThis.scheduler.yield();
                    else await new Promise(resolve => setTimeout(resolve, 0));
                }
            }
        } catch (error) {
            if (this.active) this.error = error;
        } finally { this.wake(); }
    }
    async read() {
        while (this.active && !this.error && !this.blocks.length) await new Promise(resolve => this.waiters.add(resolve));
        if (this.error) throw this.error;
        if (!this.active) throw new Error('RSPduo-Datenstrom beendet.');
        return this.blocks.shift();
    }
}
