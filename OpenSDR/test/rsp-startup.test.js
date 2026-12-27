import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { RspUsbTransport, RspStreamBuffer, openRsp, restartRspFirmware, sameRsp, rspBootloader } from '../src/rsp-usb.js';
import { RspSource } from '../src/rsp-source.js';
import { ConsoleDiagnostics } from '../src/console-diagnostics.js';

const root = new URL('../third_party/openrsp/', import.meta.url);
async function core() {
    const context = { require: createRequire(import.meta.url), __dirname: fileURLToPath(root), process, console,
        setTimeout, clearTimeout, TextDecoder, TextEncoder, performance, WebAssembly };
    vm.runInNewContext(readFileSync(new URL('openrsp.js', root), 'utf8'), context);
    return context.createOpenRsp({ wasmBinary: readFileSync(new URL('openrsp.wasm', root)) });
}
function fragments() {
    let position = 0;
    return length => {
        const offset = position % 1024, packet = Math.floor(position / 1024);
        const data = new Uint8Array(length + 1024), view = new DataView(data.buffer);
        for (let i = 0; i * 1024 + 4 <= data.length; i++) view.setUint32(i * 1024, ((packet + i) * 336) >>> 0, true);
        position += length;
        return new DataView(data.buffer, offset, length);
    };
}

for (const overflow of [false, true]) test(`WASM leert nach STOP den Firmware-FIFO vor wiederholtem Tunerstart (babble: ${overflow})`, async () => {
    const m = await core(), next = fragments();
    let running = false, residue = 0, pending, flushing = false, aborts = 0, stops = 0, drains = 0;
    const device = {
        opened: true,
        selectAlternateInterface: async (_iface, alternate) => {
            if (alternate === 0) {
                running = false;
                if (pending) {
                    const reject = pending; pending = null;
                    await new Promise(resolve => setTimeout(resolve, 5));
                    aborts++; reject(Object.assign(new Error('Endpoint removed'), { name: 'AbortError' }));
                }
            } else assert.equal(flushing, false, 'Der alte Flush muss vor Alternate 3 beendet sein');
        },
        clearHalt: async () => assert.equal(flushing, false),
        controlTransferIn: async (_setup, length) => ({ status: 'ok', data: new DataView(new ArrayBuffer(length)) }),
        controlTransferOut: async (setup, data) => {
            assert.equal(flushing, false, 'Kein Steuerbefehl neben dem ausstehenden Flush');
            if (setup.request === 0x45) {
                // STOP wird erst am folgenden Paket wirksam. SET_INTERFACE allein
                // deaktiviert den Stream, entfernt aber nicht dessen FIFO-Inhalt.
                stops++; residue = 2; running = false;
            }
            if (setup.request === 0x43) {
                assert.equal(residue, 0, 'START darf keine Daten des vorherigen Streams vorfinden');
                running = true;
            }
            return { status: 'ok', bytesWritten: data.length };
        },
        transferIn: async (_endpoint, length) => {
            if (length === 1024) {
                assert.equal(running, false); assert.equal(flushing, false);
                if (residue) {
                    residue--; drains++;
                    if (overflow && residue === 1) return { status: 'babble', data: null };
                    return { status: 'ok', data: next(length) };
                }
                flushing = true;
                try { return await new Promise((_resolve, reject) => { pending = reject; }); }
                finally { flushing = false; }
            }
            return { status: 'ok', data: next(length) };
        },
        close: async () => { if (pending) { const reject = pending; pending = null; reject(new Error('closed')); } }
    };
    m.usb = new RspUsbTransport(device, m);
    const call = (name, args = []) => m.ccall(name, 'number', args.map(() => 'number'), args, { async: true });
    try {
        for (const tuner of [1, 2, 1, 2, 1, 2, 1]) {
            assert.equal(await call('rsp_start', [2048000, 99500000, tuner, 0, 3, 40, 0, 0, 0, 0, 0, 0]), 0, m.usb.error);
            assert.equal(m.usb.error, '');
            const bytes = await m.usb.read(); m.HEAPU8.set(bytes, m._rsp_input());
            assert.equal(await call('rsp_process', [bytes.length]), bytes.length / 1024 * 336);
        }
        await call('rsp_stop');
        assert.equal(residue, 0); assert.equal(flushing, false);
        assert.equal(drains, stops * 2); assert.equal(aborts, stops);
    } finally { await m.usb.close(); }
});

for (const mode of ['start', 'read', 'tune', 'persistent', 'reboot-fails', 'lost-reply']) test('WASM startet die Firmware nach dauerhaftem USB-Fehler genau einmal neu: ' + mode, async () => {
    const m = await core(), next = fragments(), order = [];
    let broken = !['read', 'tune'].includes(mode), resets = 0, current, resetFinished = false, controlFailures = 0;
    const makeDevice = (name, configuration = {}) => {
        let opened = false, closing = false;
        return { vendorId: 0x1df7, productId: 0x3020, serialNumber: 'recovery-test', deviceVersionMajor: 3,
            configuration, get opened() { return opened; },
            open: async () => { assert.equal(closing, false); assert.equal(opened, false); opened = true; order.push(name + '-open'); },
            selectConfiguration: async () => { order.push(name + '-config'); },
            claimInterface: async () => { assert.equal(opened, true); order.push(name + '-claim'); },
            close: async () => {
                assert.equal(closing, false); closing = true;
                await new Promise(resolve => setTimeout(resolve, 10));
                opened = false; closing = false; order.push(name + '-closed');
            },
            reset: () => assert.fail('Ein Bus-Reset startet die Firmware nicht neu'),
            selectAlternateInterface: async () => { assert.equal(opened && !closing, true); },
            clearHalt: async () => { assert.equal(opened && !closing, true); },
            controlTransferIn: async (_setup, length) => ({ status: 'ok', data: new DataView(new ArrayBuffer(length)) }),
            controlTransferOut: async (setup, data) => {
                const preparing = setup.request === 0x41 && setup.value === 0x8008 && setup.index === 0;
                if (mode === 'tune' && broken && !preparing && setup.request !== 0x40) {
                    controlFailures++;
                    throw Object.assign(new Error('test tune control failed'), { name: 'NetworkError' });
                }
                if (preparing) order.push('cpu-prepare');
                if (setup.request === 0x40) {
                    assert.equal(setup.value, 1); assert.equal(setup.index, 0); assert.equal(data.length, 0);
                    assert.equal(opened, true); assert.equal(closing, false); assert.equal(name, 'old');
                    assert.ok(order.includes('old-closed'), 'Alte USB-Sitzung vor CPU-Neustart beendet');
                    assert.equal(order.at(-1), 'cpu-prepare');
                    resets++; order.push('reboot');
                    if (mode === 'reboot-fails') throw Object.assign(new Error('test reboot rejected'), { name: 'SecurityError' });
                    broken = mode === 'persistent'; resetFinished = true; current = fresh;
                    if (mode === 'lost-reply') throw Object.assign(new Error('Device disconnected'), { name: 'NotFoundError' });
                }
                return { status: 'ok', bytesWritten: data.length };
            },
            transferIn: async (_endpoint, length) => {
                assert.equal(opened && !closing, true);
                if (length === 1024) return { status: 'ok', data: next(length) };
                if (broken) throw Object.assign(new Error(resetFinished ? 'persistent transfer error' : 'original transfer error'), { name: 'NetworkError' });
                return { status: 'ok', data: next(length) };
            }
        };
    };
    const old = makeDevice('old'), fresh = makeDevice('new', null); current = old;
    const usbApi = { getDevices: async () => [current] };
    const self = { createOpenRsp: async () => m };
    const worker = { postMessage: data => self.onmessage({ data }), terminate: () => {} };
    self.postMessage = data => worker.onmessage({ data });
    const code = readFileSync(new URL('../src/rsp-worker.js', import.meta.url), 'utf8').replace(/^import .*;\n/gm, '');
    vm.runInNewContext(code, { self, consoleDiagnostics: new ConsoleDiagnostics({ logger: {} }), navigator: { usb: usbApi }, RspUsbTransport, RspStreamBuffer, openRsp, sameRsp, rspBootloader,
        restartRspFirmware: d => restartRspFirmware(d, usbApi), importScripts: () => {}, URL, Float32Array });
    const config = { tuner: 2, antenna: 0, lna: 3, gr: 40, automatic: true };
    const source = new RspSource(() => config, worker);
    try {
        await source.rpc('open', { identity: { serialNumber: 'recovery-test' }, base: 'https://example.test/vendor/openrsp/' });
        await source.setSampleRate(4000000); await source.setCenterFrequency(97000000);
        if (mode === 'persistent' || mode === 'reboot-fails') {
            await assert.rejects(source.startReceiving(), mode === 'persistent'
                ? /original transfer error.*Firmware-Neustart fehlgeschlagen:.*persistent transfer error/
                : /original transfer error.*Firmware-Neustart fehlgeschlagen: test reboot rejected/);
            await assert.rejects(source.readSamples(1024), /original transfer error/);
        } else {
            await source.startReceiving();
            if (mode === 'read') broken = true;
            if (mode === 'tune') { broken = true; await source.setCenterFrequency(101500000); }
            // Auch gepufferte Auftraege aus dem ersten Start muessen abgearbeitet werden.
            for (let i = 0; i < 10; i++) {
                const block = await source.readSamples(102400);
                assert.equal(block.frequency, mode === 'tune' ? 101500000 : 97000000); assert.equal(block.I.length, 102400);
                assert.ok(block.I.every(Number.isFinite));
            }
            assert.equal(m.usb.error, ''); assert.equal(current, fresh);
            assert.ok(order.indexOf('new-open') > order.lastIndexOf('old-closed'));
            assert.ok(order.includes('new-config'));
        }
        assert.equal(resets, 1, 'Keine Reset-Schleife');
        if (mode === 'tune') assert.equal(controlFailures, 1, 'Nach Steuerfehler keine weiteren Einzelbefehle senden');
    } finally { await source.close(); }
    assert.equal(old.opened, false); assert.equal(fresh.opened, false);
});

for (const phase of ['start', 'read', 'control-start', 'control-stop']) for (const recoverFirst of [false, true])
test(`Tunerwechsel nach ${recoverFirst ? 'wiederhergestelltem' : 'normalem'} Start erholt neue USB-Fehler beim ${phase}`, async () => {
    const m = await core(), next = fragments(), devices = [], starts = [];
    let current, broken = recoverFirst, controlBroken = false, stopFault = false, controlFailures = 0, reboots = 0, targetKey;
    const makeDevice = () => {
        let opened = false, closing = false, closes = 0;
        const device = { vendorId: 0x1df7, productId: 0x3020, serialNumber: 'tuner-recovery', deviceVersionMajor: 3,
            configuration: {}, get opened() { return opened; },
            open: async () => { assert.equal(opened || closing, false); opened = true; },
            claimInterface: async () => { assert.equal(opened && !closing, true); },
            close: async () => {
                assert.equal(closing, false); closing = true;
                await new Promise(resolve => setTimeout(resolve, 5));
                opened = false; closing = false; closes++;
            },
            selectAlternateInterface: async () => { assert.equal(opened && !closing, true); },
            clearHalt: async () => { assert.equal(opened && !closing, true); },
            controlTransferIn: async (_setup, length) => ({ status: 'ok', data: new DataView(new ArrayBuffer(length)) }),
            controlTransferOut: async (setup, data) => {
                assert.equal(opened && !closing, true);
                const preparing = setup.request === 0x41 && setup.value === 0x8008 && setup.index === 0;
                if (controlBroken && !preparing && setup.request !== 0x40) {
                    controlFailures++;
                    throw Object.assign(new Error('test tuner control failed'), { name: 'NetworkError' });
                }
                if (setup.request === 0x40) {
                    assert.equal(setup.value, 1); assert.ok(closes > 0);
                    reboots++; broken = false; controlBroken = false; current = makeDevice();
                }
                return { status: 'ok', bytesWritten: data.length };
            },
            transferIn: async (_endpoint, length) => {
                assert.equal(opened && !closing, true);
                if (length === 1024) return { status: 'ok', data: next(length) };
                if (broken) throw Object.assign(new Error('test tuner transfer failed'), { name: 'NetworkError' });
                return { status: 'ok', data: next(length) };
            }
        };
        devices.push(device); return device;
    };
    current = makeDevice();
    const ccall = m.ccall;
    m.ccall = (...args) => {
        if (args[0] === 'rsp_stop' && stopFault) { stopFault = false; controlBroken = true; }
        if (args[0] === 'rsp_start') {
            const value = args[3], key = `${value[0]}:${value[2]}`;
            if (targetKey !== undefined && key !== targetKey) {
                if (phase === 'start') broken = true;
                if (phase === 'control-start') controlBroken = true;
            }
            targetKey = key; starts.push([...value]);
        }
        return ccall(...args);
    };
    const usbApi = { getDevices: async () => [current] };
    const self = { createOpenRsp: async () => m };
    const worker = { postMessage: data => self.onmessage({ data }), terminate: () => {} };
    self.postMessage = data => worker.onmessage({ data });
    const code = readFileSync(new URL('../src/rsp-worker.js', import.meta.url), 'utf8').replace(/^import .*;\n/gm, '');
    vm.runInNewContext(code, { self, consoleDiagnostics: new ConsoleDiagnostics({ logger: {} }), navigator: { usb: usbApi }, RspUsbTransport, RspStreamBuffer, openRsp, sameRsp, rspBootloader,
        restartRspFirmware: d => restartRspFirmware(d, usbApi), importScripts: () => {}, URL, Float32Array });
    const config = { tuner: 1, antenna: 0, lna: 3, gr: 40, automatic: true,
        bias: false, fmNotch: true, dabNotch: false, amNotch: false };
    const source = new RspSource(() => config, worker);
    const readBlocks = async () => {
        for (let i = 0; i < 10; i++) {
            const block = await source.readSamples(102400);
            assert.equal(block.frequency, 97000000); assert.equal(block.I.length, 102400);
            assert.ok(block.I.every(Number.isFinite)); assert.ok(block.Q.every(Number.isFinite));
        }
    };
    try {
        await source.rpc('open', { identity: { serialNumber: 'tuner-recovery' }, base: 'https://example.test/vendor/openrsp/' });
        await source.setCenterFrequency(97000000);
        await source.startReceiving(); await readBlocks();
        assert.equal(reboots, Number(recoverFirst));
        // Mehrere explizite Wechsel nach einem bereits verbrauchten Neustart.
        for (const [tuner, sampleRate] of [[2, 2048000], [1, 2048000], [2, 2048000], [2, 4000000]]) {
            const before = reboots, oldRead = source.readSamples(102400);
            config.tuner = tuner; stopFault = phase === 'control-stop';
            const change = sampleRate === source.rate ? source.setParameter('rsp_config', null) : source.setSampleRate(sampleRate);
            await Promise.all([oldRead, change]);
            if (phase === 'read') broken = true;
            await readBlocks();
            assert.equal(reboots, before + 1, 'Ein eigener Wiederherstellungsversuch fuer die neue Konfiguration');
            const applied = starts.at(-1);
            assert.deepEqual(applied, [sampleRate, 97000000, tuner, 0, 3, 40, 1, 0, 0, 1, 0, 0]);
            assert.equal(m.usb.error, '');
        }
        if (phase.startsWith('control-')) assert.equal(controlFailures, 4, 'Pro Fehler nur den ausloesenden Steuerbefehl senden');
        // Erfolgreiche Reads und identische Reglerwerte duerfen die Sperre nicht loeschen.
        const before = reboots;
        await source.setParameter('rsp_config', null);
        await source.setSampleRate(source.rate);
        broken = true;
        await assert.rejects(readBlocks(), /test tuner transfer failed.*nach 4 Wiederholungen/);
        await assert.rejects(source.setParameter('rsp_config', null), /test tuner transfer failed/);
        assert.equal(reboots, before, 'Keine Neustart-Schleife innerhalb derselben Konfiguration');
    } finally { await source.close(); }
    assert.ok(devices.every(device => !device.opened));
});

test('USB-Timeout beim WASM-Start wartet auf Close und bewahrt die erste Fehlermeldung', async () => {
    const m = await core(), pending = [];
    let closing = false, closed = false, closes = 0, collisions = 0;
    const check = () => {
        if (closing || closed) {
            collisions++;
            throw new Error("Failed to execute 'selectAlternateInterface' on 'USBDevice': An operation that changes the device state is in progress.");
        }
    };
    const device = {
        vendorId: 0x1df7, productId: 0x3020, serialNumber: 'timeout-test', configuration: {},
        open: async () => {}, claimInterface: async () => {}, clearHalt: async () => {},
        selectAlternateInterface: async () => { check(); },
        controlTransferIn: async (_setup, length) => { check(); return { status: 'ok', data: new DataView(new ArrayBuffer(length)) }; },
        controlTransferOut: async (_setup, data) => { check(); return { status: 'ok', bytesWritten: data.length }; },
        transferIn: (_endpoint, length) => length === 1024
            ? Promise.resolve({ status: 'ok', data: new DataView(new ArrayBuffer(length)) })
            : new Promise(resolve => pending.push(resolve)),
        close: async () => {
            check(); closing = true; closes++;
            await new Promise(resolve => setTimeout(resolve, 50));
            while (pending.length) pending.shift()({ status: 'ok', data: null });
            closed = true; closing = false;
        }
    };
    const self = { createOpenRsp: async () => m };
    const worker = { postMessage: data => self.onmessage({ data }), terminate: () => {} };
    self.postMessage = data => worker.onmessage({ data });
    const code = readFileSync(new URL('../src/rsp-worker.js', import.meta.url), 'utf8').replace(/^import .*;\n/gm, '');
    vm.runInNewContext(code, { self, consoleDiagnostics: new ConsoleDiagnostics({ logger: {} }), navigator: { usb: { getDevices: async () => [device] } },
        RspUsbTransport, RspStreamBuffer, openRsp, restartRspFirmware, sameRsp, rspBootloader, importScripts: () => {}, URL, Float32Array });
    const source = new RspSource(() => ({ tuner: 1, antenna: 0, lna: 3, gr: 40, automatic: true }), worker);
    try {
        await source.rpc('open', { identity: { serialNumber: 'timeout-test' }, base: 'https://example.test/vendor/openrsp/' });
        await assert.rejects(source.startReceiving(), /USB-Zeitüberschreitung.*IN 1/);
        assert.equal(closed, true, 'Worker meldet den Fehler erst nach abgeschlossener USB-Freigabe');
        await assert.rejects(source.readSamples(1024), /USB-Zeitüberschreitung.*IN 1/);
    } finally { await source.close(); }
    assert.equal(collisions, 0); assert.equal(closes, 1);
});
test('Echter WASM-Start und Neustart vertragen Nullpakete, Fragmente, USB-Stall, NetworkError und FNADDR-Resetzweig', async () => {
    for (const kind of ['empty', 'null', 'short', 'stall', 'network', 'fnaddr']) {
        const m = await core(), next = fragments();
        let reads = 0, cleared = 0, networkErrors = 0;
        const device = {
            opened: true,
            selectAlternateInterface: async () => {},
            controlTransferIn: async (setup, length) => {
                const data = new DataView(new ArrayBuffer(length));
                if (kind === 'fnaddr' && setup.request === 0x48) data.setUint8(0, 2);
                return { status: 'ok', data };
            },
            reset: () => assert.fail('Wie OpenRSP ProtocolGlue: kein Bus-Reset mitten in der Initialisierung'),
            controlTransferOut: async (_setup, data) => ({ status: 'ok', bytesWritten: data.length }),
            close: async () => {},
            clearHalt: async (direction, endpoint) => { assert.equal(direction, 'in'); assert.equal(endpoint, 1); cleared++; networkErrors = 4; },
            transferIn: async (_endpoint, requested) => {
                if (requested === 1024) return { status: 'ok', data: next(requested) };
                const read = reads++;
                if (kind === 'network' && networkErrors-- > 0) throw Object.assign(new Error('A transfer error has occurred.'), { name: 'NetworkError' });
                if (kind === 'null' && read < 3) return { status: 'ok', data: null };
                if (kind === 'stall' && cleared === 2) return { status: 'stall' };
                const length = kind === 'empty' && read < 3 ? 0
                    : kind === 'short' ? ([512, 8192, 32768, 32768][read] ?? 384 * 1024) : 384 * 1024;
                return { status: 'ok', data: next(length) };
            }
        };
        m.usb = new RspUsbTransport(device, m);
        const call = (name, args = []) => m.ccall(name, 'number', args.map(() => 'number'), args, { async: true });
        for (let start = 0; start < 2; start++) {
            assert.equal(await call('rsp_start', [2048000, 99500000, 1, 0, 3, 40, 0, 0, 0, 0, 0, 0]), 0, kind + ': ' + m.UTF8ToString(m._rsp_error()));
            assert.equal(m.usb.error, '', kind);
            for (let i = 0; i < 2; i++) {
                const bytes = await m.usb.read(); m.HEAPU8.set(bytes, m._rsp_input());
                assert.equal(await call('rsp_process', [bytes.length]), bytes.length / 1024 * 336, kind);
                assert.equal(m._rsp_gaps(), 0, kind);
            }
            await call('rsp_stop');
        }
        // Zwei Starts: vier Streaming-Synchronisierungen und sechs Flushes.
        assert.equal(cleared, kind === 'stall' ? 11 : 10);
    }
});

test('Tunerwechsel 1-2-1 startet USB-Sitzung neu und vertraegt wartende IQ-Auftraege und babble', async () => {
    const m = await core(), next = fragments(), pending = [], starts = [];
    let running = false, currentTuner = 0, targetTuner = 1, burst = 0, overflows = 0, closed = 0;
    let opened = false, claimed = false, closing = false, opens = 0, needsSync = false, syncs = 0;
    const response = () => {
        if (burst) {
            burst--; overflows++; next(burst ? 384 * 1024 : 512);
            return { status: 'babble', data: null };
        }
        return { status: 'ok', data: next(384 * 1024) };
    };
    const device = {
        vendorId: 0x1df7, productId: 0x3020, serialNumber: 'switch-test', configuration: {},
        open: async () => { assert.equal(closing, false); assert.equal(opened, false); opened = true; opens++; },
        claimInterface: async () => { assert.equal(opened, true); claimed = true; },
        close: async () => {
            assert.equal(closing, false); assert.equal(pending.length, 0); closing = true;
            await new Promise(resolve => setTimeout(resolve, 10));
            running = false; opened = false; claimed = false; closing = false; closed++;
        },
        selectAlternateInterface: async (_iface, alternate) => {
            assert.equal(opened && claimed && !closing, true);
            assert.equal(pending.length, 0, 'Kein alter USB-Auftrag beim Wechsel des Alternate-Settings');
            // SET_INTERFACE setzt den Host zurueck. Die Firmware behaelt bei
            // nicht blockiertem EP1 ihren Toggle; CLEAR_FEATURE gleicht beide ab.
            if (alternate === 3 && currentTuner) needsSync = true;
            running = false;
        },
        controlTransferIn: async (_setup, length) => ({ status: 'ok', data: new DataView(new ArrayBuffer(length)) }),
        controlTransferOut: async (setup, data) => {
            if (setup.request === 0x45) running = false;
            if (setup.request === 0x43) {
                if (currentTuner && currentTuner !== targetTuner) burst = 4;
                currentTuner = targetTuner; running = true;
                if (!needsSync) while (pending.length) pending.shift()(response());
            }
            return { status: 'ok', bytesWritten: data.length };
        },
        transferIn: (_endpoint, length) => length === 1024 ? Promise.resolve({ status: 'ok', data: next(length) })
            : running && !needsSync ? Promise.resolve(response()) : new Promise(resolve => pending.push(resolve)),
        clearHalt: async (direction, endpoint) => {
            assert.equal(opened && claimed && !closing, true); assert.equal(pending.length, 0);
            assert.equal(direction, 'in'); assert.equal(endpoint, 1); needsSync = false; syncs++;
        }
    };
    const ccall = m.ccall;
    m.ccall = (...args) => { if (args[0] === 'rsp_start') starts.push(args[3][2]); return ccall(...args); };
    const self = { createOpenRsp: async () => m };
    const worker = { postMessage: data => self.onmessage({ data }), terminate: () => {} };
    self.postMessage = data => worker.onmessage({ data });
    const code = readFileSync(new URL('../src/rsp-worker.js', import.meta.url), 'utf8').replace(/^import .*;\n/gm, '');
    vm.runInNewContext(code, { self, consoleDiagnostics: new ConsoleDiagnostics({ logger: {} }), navigator: { usb: { getDevices: async () => [device] } },
        RspUsbTransport, RspStreamBuffer, openRsp, restartRspFirmware, sameRsp, rspBootloader, importScripts: () => {}, URL, Float32Array });
    const config = { tuner: 1, antenna: 0, lna: 3, gr: 40, automatic: true, bias: false, fmNotch: false, dabNotch: false, amNotch: false };
    const source = new RspSource(() => config, worker);
    try {
        await source.rpc('open', { identity: { serialNumber: 'switch-test' }, base: 'https://example.test/vendor/openrsp/' });
        await source.startReceiving();
        for (const tuner of [2, 1, 2, 1]) {
            const old1 = source.readSamples(102400), old2 = source.readSamples(102400);
            config.tuner = targetTuner = tuner;
            const change = source.setParameter('rsp_config', null);
            const new1 = source.readSamples(102400), new2 = source.readSamples(102400);
            const [a, b, , c, d] = await Promise.all([old1, old2, change, new1, new2]);
            assert.equal(currentTuner, tuner);
            for (const block of [a, b, c, d]) {
                assert.equal(block.frequency, 99500000); assert.equal(block.I.length, 102400);
                assert.ok(block.I.every(Number.isFinite));
            }
            assert.equal(m.usb.error, ''); assert.equal(closed, starts.length - 1);
            assert.equal(opens, starts.length);
        }
        // Zehn Streaming-Synchronisierungen plus vierzehn Flushes vor dem letzten Stop.
        assert.deepEqual(starts, [1, 2, 1, 2, 1]); assert.equal(overflows, 16); assert.equal(syncs, 24);
    } finally { await source.close(); }
    assert.equal(pending.length, 0); assert.equal(closed, 5); assert.equal(opened, false);
});

async function timeoutReceiver({ rate=2048000, disconnectProbe=false, prepareFailures=0, streamFailures=0, claimFailures = 0, controlFailure = false, failReopen = false, persistent = false, flushError = false, rebootFails = false, stopsAfterRestart = false, initialFlushError = false } = {}) {
    const m = await core(), next = fragments(), pending = [], starts = [], order = [];
    let opened = false, closing = false, frozen = false, opens = 0, flags = 0, flushBroken = initialFlushError, current;
    const check = () => assert.equal(opened && !closing, true, 'Keine Befehle waehrend Close');
    const device = { vendorId: 0x1df7, productId: 0x3020, serialNumber: 'stream-timeout', configuration: {},
        get opened() { return opened; },
        open: async () => {
            assert.equal(closing, false); assert.equal(pending.length, 0);
            if (++opens > 1 && failReopen) throw new Error('test reopen failed');
            opened = true; order.push('open');
        },
        reset: async () => { check(); order.push('control-reset'); },
        claimInterface: async () => {
            check();
            if (opens>1 && streamFailures>0) {
                streamFailures--;
                order.push('stream-busy');
                throw Object.assign(new Error('Unable to claim interface.'),{name:'NetworkError'});
            }
            if (order.includes('halt-failed') && prepareFailures>0) {
                prepareFailures--;
                order.push('prepare-busy');
                throw Object.assign(new Error('Unable to claim interface.'),{name:'NetworkError'});
            }
            if (order.includes('control-reset') && claimFailures > 0) {
                claimFailures--;
                order.push('claim-failed');
                throw Object.assign(new Error('Unable to claim interface.'), { name: 'NetworkError' });
            }
        }, clearHalt: async () => {
            check();
            if (flushBroken==='halt') {
                order.push('halt-failed');
                throw Object.assign(new Error('Unable to clear endpoint.'),{name:'NetworkError'});
            }
        },
        selectAlternateInterface: async () => check(),
        close: async () => {
            assert.equal(closing, false); closing = true;
            await new Promise(resolve => setTimeout(resolve, 5));
            while (pending.length) pending.shift()(Object.assign(new Error('Read cancelled by close'), { name: 'AbortError' }));
            if (!persistent) frozen = false;
            opened = closing = false; order.push('closed');
        },
        controlTransferIn: async (setup, length) => {
            check();
            if (disconnectProbe && setup.requestType==='standard' && order.includes('control-reset')) {
                disconnectProbe=false;
                order.push('disconnect');
                current=Object.create(device);
                throw Object.assign(new Error('The device was disconnected.'),{name:'NotFoundError'});
            }
            return { status:'ok',data:new DataView(new ArrayBuffer(length)) };
        },
        controlTransferOut: async (setup, data) => {
            check();
            if (controlFailure && (order.includes('flush-failed') || order.includes('halt-failed')) && setup.request === 0x41 && setup.value === 0x8008 && flushBroken && !order.includes('control-reset')) {
                order.push('control-failed');
                throw Object.assign(new Error('controlTransferOut failed'), { name:'NetworkError' });
            }
            if (setup.request === 0x40) {
                assert.ok(flushError || starts.length >= 2, 'Firmware-Neustart erst nach Empfangsneustart');
                if (rebootFails) throw Object.assign(new Error('test firmware denied'), { name: 'SecurityError' });
                flushBroken = false; current = Object.create(device); order.push('reboot');
            }
            if (setup.request === 0x41 && (setup.value & 31) === 9) {
                const reg = (setup.value >>> 8) & 15;
                if (reg === 2) flags ^= 2;
                if (reg === 1) flags ^= 1;
            }
            return { status: 'ok', bytesWritten: data.length };
        },
        transferIn: (_endpoint, length) => {
            check();
            if (flushBroken && length === 1024) {
                order.push('flush-failed');
                if (flushBroken==='once') flushBroken=false;
                return Promise.reject(Object.assign(new Error('test flush transfer failed'), { name: 'NetworkError' }));
            }
            if (frozen && length !== 1024) return new Promise((_resolve, reject) => pending.push(reject));
            const data = next(length);
            // Nullsignal mit korrekten Paketen und RF-/Gain-Bestaetigungen.
            for (let p = 0; p < length; p += 1024) data.setUint16(p + 4, flags << 13, true);
            return Promise.resolve({ status: 'ok', data });
        }
    };
    current = device;
    const usbApi = { getDevices: async () => [current] };
    const ccall = m.ccall;
    m.ccall = async (...args) => {
        if (args[0] === 'rsp_start') starts.push([...args[3]]);
        const result = await ccall(...args);
        if (stopsAfterRestart && args[0] === 'rsp_start' && starts.length === 2) frozen = true;
        return result;
    };
    const self = { createOpenRsp: async () => m };
    const worker = { postMessage: data => self.onmessage({ data }), terminate: () => {} };
    self.postMessage = data => worker.onmessage({ data });
    const code = readFileSync(new URL('../src/rsp-worker.js', import.meta.url), 'utf8').replace(/^import .*;\n/gm, '');
    vm.runInNewContext(code, { self, APP_VERSION:'test', consoleDiagnostics: new ConsoleDiagnostics({ logger: {} }), navigator: { usb: usbApi },
        RspUsbTransport, RspStreamBuffer, openRsp, restartRspFirmware, sameRsp, rspBootloader, importScripts: () => {}, URL, Float32Array });
    const config = { tuner: 2, antenna: 0, lna: 3, gr: 40, automatic: true, bias: true, fmNotch: false, dabNotch: true, amNotch: false };
    const events = [];
    const source = new RspSource(() => config, worker, event=>events.push(event));
    await source.rpc('open', { identity: { serialNumber: 'stream-timeout' }, base: 'https://example.test/vendor/openrsp/' });
    await source.setParameter('frequency_correction', 1.25);
    await source.setSampleRate(rate);
    await source.startReceiving();
    return { source, starts, order, events, buffered: () => m.usb.buffer, freeze: () => { frozen = true; flushBroken = flushError; }, stats: () => ({ opens, pending: pending.length, opened }) };
}

for (const phase of ['read', 'tune']) test('WASM setzt einen stillstehenden Empfang mit aktuellen Einstellungen fort: ' + phase, async () => {
    const { source, starts, order, freeze, stats } = await timeoutReceiver();
    try {
        await Promise.all([97000000, 101500000, 88500000, 104500000, 97000000, 107900000, 99500000].map(hz => source.setCenterFrequency(hz)));
        assert.equal(starts.length, 1, 'Frequenzwechsel und Nullsignal benoetigen keinen Neustart');
        freeze();
        if (phase === 'tune') await source.setCenterFrequency(101500000);
        const blocks = await Promise.all([source.readSamples(2048000), source.readSamples(102400)]);
        assert.equal(starts.length, 2);
        assert.deepEqual(starts[1], [2048000, phase === 'tune' ? 101500000 : 99500000, 2, 0, 3, 40, 1, 1.25, 1, 0, 1, 0]);
        assert.deepEqual(order, ['open', 'closed', 'open']);
        assert.equal(stats().pending, 0);
        for (const block of blocks) {
            assert.equal(block.frequency, starts[1][1]); assert.ok(block.I.every(Number.isFinite));
        }
        // Erst nach zehn Sekunden ausgelieferten Samples darf ein neuer Stillstand
        // nochmals heilen; erfolgreiche Kurzantworten reichen dafuer nicht.
        for (let i = 0; i < 9; i++) await source.readSamples(2048000);
        freeze();
        assert.equal((await source.readSamples(2048000)).frequency, starts[1][1]);
        assert.equal(starts.length, 3);
    } finally { await source.close(); }
    assert.equal(stats().pending, 0); assert.equal(stats().opened, false);
});

test('Weitere Stillstaende vor zehn Sekunden stabilem Empfang enden ohne Neustartschleife', async () => {
    const { source, starts, freeze, stats } = await timeoutReceiver();
    try {
        freeze(); await source.readSamples(2048000);
        await source.setCenterFrequency(97000000);
        freeze();
        await source.readSamples(2048000);
        assert.equal(starts.length, 3); assert.equal(stats().opens, 4);
        for (let i = 0; i < 8; i++) await source.readSamples(2048000);
        freeze();
        const results = await Promise.allSettled([source.readSamples(2048000), source.readSamples(102400)]);
        for (const result of results) { assert.equal(result.status, 'rejected'); assert.match(result.reason.message, /USB-Zeitüberschreitung.*IN 1/); }
        assert.equal(starts.length, 3); assert.equal(stats().opens, 4);
    } finally { await source.close(); }
});

for (const reason of ['reopen', 'no-data']) test('Gescheiterter Wiederanlauf bewahrt den urspruenglichen Timeout: ' + reason, async () => {
    const { source, starts, freeze, stats } = await timeoutReceiver({ failReopen: reason === 'reopen', persistent: reason === 'no-data' });
    try {
        freeze();
        await assert.rejects(source.readSamples(2048000), reason === 'reopen'
            ? /USB-Zeitüberschreitung.*Empfangsneustart fehlgeschlagen:.*test reopen failed/
            : /USB-Zeitüberschreitung.*Empfangsneustart fehlgeschlagen:.*USB-Zeitüberschreitung/);
        await assert.rejects(source.readSamples(102400), /USB-Zeitüberschreitung/);
        assert.equal(stats().opens, reason === 'reopen' ? 2 : 4); assert.equal(starts.length, reason === 'reopen' ? 1 : 3);
    } finally { await source.close(); }
    assert.equal(stats().pending, 0); assert.equal(stats().opened, false);
});

for (const rebootFails of [false, true]) test('Timeout und NetworkError beim STOP-Flush erlauben einen Firmware-Neustart: ' + !rebootFails, async () => {
    const { source, starts, freeze, order, stats } = await timeoutReceiver({ flushError: true, rebootFails });
    try {
        freeze();
        if (rebootFails) {
            await assert.rejects(source.readSamples(2048000), /USB-Zeitüberschreitung.*Empfangsneustart fehlgeschlagen:.*test flush transfer failed.*Firmware-Neustart fehlgeschlagen: test firmware denied/);
            await assert.rejects(source.readSamples(102400), /USB-Zeitüberschreitung/);
            assert.equal(stats().opens, 3);
        } else {
            const block = await source.readSamples(2048000);
            assert.equal(block.frequency, 99500000); assert.equal(block.I.length, 2048000);
            assert.deepEqual(starts[2], starts[0], 'Alle Einstellungen bleiben auch nach Firmware-Neustart erhalten');
            assert.equal(stats().opens, 4); assert.equal(order.filter(item => item === 'reboot').length, 1);
        }
    } finally { await source.close(); }
    assert.equal(stats().pending, 0); assert.equal(stats().opened, false);
});

test('Stillstand erst nach erfolgreichem Empfangsneustart erreicht ebenfalls die begrenzte Firmware-Recovery', async () => {
    const { source, starts, freeze, order, stats } = await timeoutReceiver({ stopsAfterRestart: true });
    try {
        freeze();
        const block = await source.readSamples(2048000);
        assert.equal(block.I.length, 2048000); assert.equal(block.frequency, 99500000);
        assert.equal(starts.length, 3); assert.deepEqual(starts[2], starts[0]);
        assert.equal(order.filter(item => item === 'reboot').length, 1);
    } finally { await source.close(); }
    assert.equal(stats().pending, 0); assert.equal(stats().opened, false);
});

test('Echter WASM-Kern verarbeitet nach pausierter Oberflaeche aktuelle Pakete samt erkannter Luecke', async () => {
    const { source, starts, buffered } = await timeoutReceiver();
    try {
        await source.readSamples(102400);
        for (let i = 0; !buffered().droppedBytes && i < 100; i++) await new Promise(resolve => setTimeout(resolve, 5));
        assert.ok(buffered().droppedBytes > 0, 'Der USB-Worker liest waehrend der Pause weiter');
        assert.ok(buffered().blocks.length <= 8);
        const block = await source.readSamples(2048000);
        assert.equal(block.I.length, 2048000); assert.ok(block.I.every(Number.isFinite));
        assert.ok(block.data.rspGaps > 0);
        assert.equal(starts.length, 1, 'Kein USB-Neustart wegen pausierter Oberflaeche');
    } finally { await source.close(); }
});

for (const initialFlushError of [false, true]) test('Stabiler Empfang gibt Firmware-Recovery nach frueherem Neustart wieder frei: ' + initialFlushError, async () => {
    const { source, starts, freeze, order, stats } = await timeoutReceiver({ flushError: true, initialFlushError });
    try {
        if (!initialFlushError) { freeze(); await source.readSamples(2048000); }
        assert.equal(order.filter(item => item === 'reboot').length, 1);
        for (let i = 0; i < (initialFlushError ? 10 : 9); i++) await source.readSamples(2048000);
        // Zweiter, spaeterer Ausfall: Timeout, danach NetworkError beim STOP-Flush.
        freeze();
        const block = await source.readSamples(2048000);
        assert.equal(block.frequency, 99500000); assert.equal(block.I.length, 2048000);
        assert.ok(block.I.every(Number.isFinite)); assert.ok(block.Q.every(Number.isFinite));
        assert.equal(order.filter(item => item === 'reboot').length, 2);
        assert.deepEqual(starts.at(-1), starts[0]);
    } finally { await source.close(); }
    assert.equal(stats().pending, 0); assert.equal(stats().opened, false);
});

test('Lesestillstand, STOP-Flush und blockierter Steuertransfer fuehren genau einmal zum USB-Reset', async () => {
    const { source, starts, freeze, order, stats } = await timeoutReceiver({ flushError:true, controlFailure:true });
    try {
        freeze();
        const block = await source.readSamples(2048000);
        assert.equal(block.data.rspRestarts,1);
        assert.deepEqual(order.filter(v=>v.startsWith('control-') || v==='reboot' || v==='flush-failed'),['flush-failed','flush-failed','control-failed','control-reset','reboot']);
        assert.deepEqual(starts.at(-1),starts[0]);
    } finally { await source.close(); }
    assert.equal(stats().pending,0);
    assert.equal(stats().opened,false);
});

test('WASM setzt nach Lesestillstand, Flush-, Steuer- und zwei Claim-Fehlern den Empfang fort', async () => {
    const { source, starts, freeze, order, stats } = await timeoutReceiver({
        flushError: true, controlFailure: true, claimFailures: 2
    });
    try {
        freeze();
        const block = await source.readSamples(2048000);
        assert.equal(block.data.rspRestarts, 1);
        assert.equal(block.frequency, 99500000);
        assert.equal(block.I.length, 2048000);
        assert.deepEqual(order.filter(v => !['open', 'closed'].includes(v)),
            ['flush-failed', 'flush-failed', 'control-failed', 'control-reset', 'claim-failed', 'claim-failed', 'reboot']);
        assert.deepEqual(starts.at(-1), starts[0]);
    } finally { await source.close(); }
    assert.equal(stats().pending, 0);
    assert.equal(stats().opened, false);
});

// Bei 8 MS/s mehr als die bereits eingereihten 32 USB-Transfers lesen,
// damit der simulierte Stillstand noch im ersten Aufruf erreicht wird.
const stalledDvbRead = 3000000;
test('DVB erholt sich nach Timeout und einmaligem STOP-Lesefehler ohne Firmware-Neustart',async()=>{
    const {source,events,freeze,order,starts}=await timeoutReceiver({rate:8000000,flushError:'once'});
    try {
        freeze();
        const block=await source.readSamples(stalledDvbRead);
        const gain=block.data.rspGain[0];
        assert.equal(gain.at,0);
        assert.equal(gain.automatic,true);
        assert.equal(gain.lna,3);
        assert.ok(gain.command.grDb>=20 && gain.command.grDb<=59);
        assert.equal(block.data.rspRestarts,1);
        assert.equal(order.filter(v=>v==='flush-failed').length,1);
        assert.ok(!order.includes('reboot'));
        assert.deepEqual(starts[1],starts[0]);
        assert.deepEqual(events.map(e=>e.stage),['start','complete']);
        assert.equal(events[0].action,'stream');
        assert.equal(events[0].workerVersion,'test');
        assert.equal(events[0].reads.transferBytes,192*1024);
        assert.equal(events[0].reads.failedTransferTimeoutMs,160);
        assert.equal(events[0].reads.transfers,32);
        assert.equal(events[0].reads.receivedBytes,0);
        assert.ok(events[0].timeoutAt<=events[0].at);
    } finally { await source.close(); }
});

test('DVB uebersteht clearHalt-Fehler, blockierte Steuerung und Abmeldung bei GET_STATUS',async()=>{
    const {source,events,freeze,order,starts,stats}=await timeoutReceiver({
        rate:8000000,flushError:'halt',controlFailure:true,disconnectProbe:true
    });
    try {
        freeze();
        const block=await source.readSamples(stalledDvbRead);
        assert.equal(block.data.rspRestarts,1);
        assert.deepEqual(order.filter(v=>!['open','closed'].includes(v)),
            ['halt-failed','halt-failed','control-failed','control-reset','disconnect','reboot']);
        assert.deepEqual(starts.at(-1),starts[0]);
        assert.deepEqual(events.map(e=>e.stage),['start','failed','start','complete']);
        assert.equal(events[0].reads.transfers,32);
        assert.equal(events[0].reads.receivedBytes,0);
        assert.equal(events[0].reads.lastErrorBeforeClose,undefined);
    } finally { await source.close(); }
    assert.equal(stats().pending,0);
    assert.equal(stats().opened,false);
});

test('DVB erholt sich nach Timeout, clearHalt und belegter Schnittstelle vor dem Firmware-Neustart',async()=>{
    const {source,events,freeze,order,starts,stats}=await timeoutReceiver({
        rate:8000000,flushError:'halt',prepareFailures:2
    });
    try {
        freeze();
        const block=await source.readSamples(stalledDvbRead);
        assert.equal(block.data.rspRestarts,1);
        assert.deepEqual(order.filter(v=>!['open','closed'].includes(v)),
            ['halt-failed','halt-failed','prepare-busy','prepare-busy','reboot']);
        assert.deepEqual(events.filter(e=>e.stage==='claimFailed').map(e=>[e.action,e.attempt]),
            [['prepare',1],['prepare',2]]);
        assert.equal(events.at(-1).stage,'complete');
        assert.deepEqual(starts.at(-1),starts[0]);
    } finally { await source.close(); }
    assert.equal(stats().pending,0);
    assert.equal(stats().opened,false);
});

test('DVB kann eine kurz belegte Schnittstelle schon beim Empfangsneustart zurueckholen',async()=>{
    const {source,events,freeze,order}=await timeoutReceiver({rate:8000000,streamFailures:1});
    try {
        freeze();
        assert.equal((await source.readSamples(stalledDvbRead)).data.rspRestarts,1);
        assert.deepEqual(events.map(e=>e.stage),['start','claimFailed','complete']);
        assert.equal(events[1].action,'stream');
        assert.ok(!order.includes('reboot'));
    } finally { await source.close(); }
});
