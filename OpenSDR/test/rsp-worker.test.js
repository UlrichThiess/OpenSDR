import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { RspSource } from '../src/rsp-source.js';
import { RspUsbTransport, RspStreamBuffer, openRsp, restartRspFirmware, sameRsp, rspBootloader } from '../src/rsp-usb.js';

const workerCode = readFileSync(new URL('../src/rsp-worker.js', import.meta.url), 'utf8').replace(/^import .*;\n/gm, '');
async function receiver({ failReopen = false, channelGap = false } = {}) {
    const calls = [], warnings = [], controls = [];
    let gaps = 0, nextGaps = 0;
    let transfers = 0, packet = 0, processedPackets = 0;
    let frequency, active = 0, concurrent = 0, stopped = 0, closed = 0, counter = 0, tuneError = '', opens = 0;
    const device = { vendorId: 0x1df7, productId: 0x3020, serialNumber: 'test', configuration: {},
        open: async () => { if (++opens > 1 && failReopen) throw new Error('USB reopen failed'); },
        claimInterface: async () => {}, close: async () => { closed++; }, clearHalt: async () => {},
        controlTransferOut: async setup => { controls.push(setup); return {status:"ok",bytesWritten:0}; },
        transferIn: async (ep, length) => {
            transfers++;
            const bytes = new Uint8Array(length), view = new DataView(bytes.buffer);
            for (let p = 0; p < length/1024; p++) {
                if (channelGap && packet++ % 384 === 300) counter += 5 * 336;
                view.setUint32(p * 1024, counter >>> 0, true); counter += 336;
            }
            return { status: 'ok', data: view };
        } };
    const module = { HEAPU8: new Uint8Array(384 * 1024), HEAPF32: new Float32Array(512 * 1024),
        _rsp_input: () => 0, _rsp_i: () => 0, _rsp_q: () => 1024 * 1024, _rsp_gaps: () => gaps,
        _rsp_error: () => 0, UTF8ToString: () => tuneError,
        ccall: async (name, _returnType, _types, args) => {
            calls.push([name, ...args]); active++; concurrent = Math.max(concurrent, active);
            try {
                await Promise.resolve();
                if (name === 'rsp_start') {
                    await module.usb.control(0x40,0x41,0x1009,0xf0,0,0);
                    gaps = packet = processedPackets = 0; frequency = args[1]; await module.usb.stream(0);
                } else if (name === 'rsp_tune') {
                    if (tuneError) return 1;
                    frequency = args[0];
                } else if (name === 'rsp_process') {
                    gaps += nextGaps; nextGaps = 0;
                    module.HEAPF32.fill(frequency, 0, 131072);
                    module.HEAPF32.fill(frequency, 262144, 262144 + 131072);
                    if (channelGap) {
                        const packets=args[0]/1024;
                        if (processedPackets%384<=300 && processedPackets%384+packets>300) gaps++;
                        processedPackets+=packets;
                        return packets*336;
                    }
                    return 131072;
                } else if (name === 'rsp_stop') { stopped++; await module.usb.stream(1); }
                return 0;
            } finally { active--; }
        } };
    const consoleDiagnostics = { context: () => ({}), info() {}, error() {}, flush() {},
        warn: (_key, message, details) => warnings.push([message, { ...consoleDiagnostics.context(), ...details }]) };
    const self = { createOpenRsp: async () => module, performance:{now:()=>0},setInterval:()=>1,clearInterval(){} };
    const worker = { postMessage: data => self.onmessage({ data }), terminate: () => {} };
    self.postMessage = data => worker.onmessage({ data });
    vm.runInNewContext(workerCode, { self, consoleDiagnostics, console: { warn: (...args) => warnings.push(args) }, navigator: { usb: { getDevices: async () => [device] } },
        RspUsbTransport, RspStreamBuffer, openRsp, restartRspFirmware, sameRsp, rspBootloader, importScripts: () => {}, URL, Float32Array });
    const config = { tuner: 1, antenna: 0, lna: 3, gr: 40, automatic: true, bias: false, fmNotch: false, dabNotch: false, amNotch: false };
    const reports=[];
    const source = new RspSource(() => config, worker, null, m=>{ if (m) reports.push(m); });
    await source.rpc('open', { identity: { serialNumber: 'test' }, base: 'https://example.test/vendor/openrsp/' });
    await source.startReceiving();
    return { controls, source, calls, config, warnings, reports, depth: () => module.usb.transferDepth, size: () => module.usb.transferBytes, capacity: () => module.usb.buffer.capacity, losePackets: count => { nextGaps = count; }, transfers: () => transfers, failTune: value => { tuneError = value; }, stats: () => ({ concurrent, stopped, closed }) };
}

test('Worker serialisiert zwei laufende Leseauftraege und schnelle Frequenzwechsel ohne USB-Neustart', async () => {
    const { source, calls, stats } = await receiver();
    try {
        const first = source.readSamples(102400), second = source.readSamples(102400);
        const tune1 = source.setCenterFrequency(97000000), next = source.readSamples(102400);
        const tune2 = source.setCenterFrequency(101500000), last = source.readSamples(102400);
        const blocks = await Promise.all([first, second, next, last]);
        await Promise.all([tune1, tune2]);
        assert.deepEqual(blocks.map(b => b.frequency), [99500000, 99500000, 97000000, 101500000]);
        for (const block of blocks) {
            assert.equal(block.I.length, 102400);
            assert.ok(Number.isInteger(block.data.rspBufferedBlocks));
            assert.ok(block.data.rspBufferedBlocks >= 0 && block.data.rspBufferedBlocks <= 8);
            assert.ok(block.data.rspBufferedSamples >= 0);
            assert.ok(block.data.rspDroppedBytes >= 0);
            assert.ok(block.I.every(value => value === block.frequency), 'Keine alten gepufferten Samples unter neuer Frequenz');
        }
        assert.equal(calls.filter(c => c[0] === 'rsp_start').length, 1);
        assert.equal(calls.filter(c => c[0] === 'rsp_tune').length, 2);
        assert.deepEqual(stats(), { concurrent: 1, stopped: 0, closed: 0 });
    } finally { await source.close(); }
});
test('Identische Einstellungen bleiben unveraendert; Rate und Tuner werden neu konfiguriert', async () => {
    const { source, calls, config } = await receiver();
    try {
        await source.setCenterFrequency(99500000);
        await source.setParameter('rsp_config', null);
        assert.equal(calls.length, 1);
        config.lna = 6;
        await source.setCenterFrequency(7100000);
        assert.deepEqual(calls.at(-1), ['rsp_tune', 7100000, 6]);
        await source.setSampleRate(4000000);
        assert.equal(calls.at(-1)[0], 'rsp_start'); assert.equal(calls.at(-1)[1], 4000000);
        config.tuner = 2;
        await source.setParameter('rsp_config', null);
        assert.equal(calls.at(-1)[0], 'rsp_start'); assert.equal(calls.at(-1)[3], 2);
    } finally { await source.close(); }
});
test('Ein Abstimmfehler bleibt fuer bereits wartende und spaetere Leseauftraege erhalten', async () => {
    const { source, failTune, stats } = await receiver();
    failTune('USB test: RF programming failed');
    const result = await Promise.allSettled([source.setCenterFrequency(97000000), source.readSamples(102400), source.readSamples(102400)]);
    for (const item of result) { assert.equal(item.status, 'rejected'); assert.equal(item.reason.message, 'USB test: RF programming failed'); }
    await assert.rejects(source.readSamples(102400), /RF programming failed/);
    assert.ok(stats().closed > 0);
    await source.close();
});
test('Worker unterscheidet ungueltige Laengen von einem beendeten Empfang', async () => {
    for (const length of [0, -1, 1.5, 2048001, NaN]) {
        const { source } = await receiver();
        await assert.rejects(source.readSamples(length), /Ungültige RSPduo-Leseanforderung/);
        await source.close();
    }
});
test('Fehler beim erneuten USB-Oeffnen beendet auch wartende Leseauftraege eindeutig', async () => {
    const { source, config, calls } = await receiver({ failReopen: true });
    config.tuner = 2;
    const results = await Promise.allSettled([source.setParameter('rsp_config', null), source.readSamples(102400), source.readSamples(102400)]);
    for (const result of results) {
        assert.equal(result.status, 'rejected'); assert.match(result.reason.message, /USB reopen failed/);
    }
    assert.equal(calls.filter(call => call[0] === 'rsp_start').length, 1, 'Kein nativer Neustart nach gescheiterter USB-Oeffnung');
    await source.close();
});

// Die Oberflaeche fordert waehrend einer teuren Filteraenderung keine Samples an.
test('USB-Worker fuellt Leseauftraege ohne weitere Nachrichten der Oberflaeche nach', async () => {
    const { source, transfers, calls } = await receiver();
    try {
        const initial = transfers();
        await new Promise(resolve => setTimeout(resolve, 30));
        assert.ok(transfers() > initial + 4, 'Vier USB-Auftraege duerfen nicht die gesamte Pause ueberbruecken muessen');
        assert.equal(calls.filter(call => call[0] === 'rsp_process').length, 0, 'Vorlauf puffert Rohdaten ohne parallele native DSP-Aufrufe');
        const block = await source.readSamples(102400);
        assert.equal(block.frequency, 99500000); assert.equal(block.I.length, 102400);
    } finally { await source.close(); }
});


test('USB-Paketluecken werden einmal pro neuem Verlust geloggt, auch nach Empfangsneustart', async () => {
    const { source, config, warnings, reports, losePackets } = await receiver();
    try {
        await source.readSamples(131072); assert.equal(warnings.length, 0);
        losePackets(2); await source.readSamples(131072);
        assert.equal(reports.at(-1).counts.gaps,2);
        assert.equal(reports.at(-1).frequencyHz,99500000);
        assert.equal(reports.at(-1).status,'dropouts');
        assert.equal(reports.at(-1).lastLoss.kind,'gaps');
        assert.equal(warnings.length, 1); assert.equal(warnings[0][1].added, 2); assert.equal(warnings[0][1].total, 2);
        assert.equal(warnings[0][1].frequencyHz, 99500000); assert.equal(warnings[0][1].tuner, 1);
        await source.readSamples(131072); assert.equal(warnings.length, 1);
        losePackets(1); await source.readSamples(131072);
        assert.equal(warnings.length, 2); assert.equal(warnings[1][1].added, 1); assert.equal(warnings[1][1].total, 3);
        config.tuner = 2; await source.setParameter('rsp_config', null);
        losePackets(1); await source.readSamples(131072);
        assert.equal(warnings.length, 3); assert.equal(warnings[2][1].added, 1); assert.equal(warnings[2][1].total, 1);
        assert.equal(warnings[2][1].tuner, 2);
        assert.equal(reports.at(-1).counts.gaps,1);
    } finally { await source.close(); }
});

test('Bei 8 MS/s wird ein Paketsprung erst im betroffenen Leseblock gemeldet', async () => {
    const { source, depth, size, capacity } = await receiver({ channelGap:true });
    try {
        assert.equal(depth(),4);
        assert.equal(size(),384*1024);
        await source.setSampleRate(8000000);
        assert.equal(depth(),32);
        assert.equal(size(),192*1024);
        assert.equal(capacity(),32);
        const first=await source.readSamples(100000);
        assert.equal(first.data.rspGaps,0);
        assert.equal(first.data.rspGapOffsets.length,0);
        const next=await source.readSamples(20000);
        assert.equal(next.data.rspGaps,1);
        assert.equal(next.data.rspGapOffsets[0].at,800);
        assert.equal(next.data.rspGapOffsets[0].missing,1680);
        const rest=await source.readSamples(9024);
        assert.equal(rest.data.rspGapOffsets.length,0);
        assert.equal(rest.data.rspBufferedSamples,0);
    } finally { await source.close(); }
});

test('Filterwechsel schreibt nur R0 und behaelt den laufenden USB-Block', async () => {
    const { source, controls, calls, config, stats } = await receiver();
    try {
        await source.readSamples(2048);
        const before = calls.length;
        config.hardwareBandwidth = 600000;
        await source.setCenterFrequency(99500000);
        await source.readSamples(2048);
        assert.equal(calls.length,before);
        assert.equal(controls.length,2);
        assert.equal(controls[1].value,controls[0].value);
        assert.equal((controls[1].index>>6)&7,2);
        assert.equal(stats().closed,0);
        assert.equal(stats().stopped,0);
        await source.setCenterFrequency(99500000);
        assert.equal(controls.length,2);
    } finally { await source.close(); }
});
