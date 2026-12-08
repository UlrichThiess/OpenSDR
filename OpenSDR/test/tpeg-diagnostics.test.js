import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { composeDabSource } from '../scripts/dab-source.mjs';
import { TpegDecoder } from '../src/tpeg.js';
import { DabTpegSignalling } from '../src/dab-packets.js';
import { formatTpegDiagnostic, initTpegDiagnostics } from '../src/tpeg-diagnostics.js';
import { element } from './helpers/element.js';
import { tpegFibs, fib, fig, fecBlock, packets, tecTransport } from './helpers/tpeg-fixtures.js';

const context = { hz: 218640000, channel: '11B', source: 'usb', playing: true, active: 0, retired: 0 };
function receiver() {
    const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
    const source = composeDabSource(read('third_party/offgrid-dab/decoder.js'), ['dls', 'tpeg', 'dab-packets'].map(name => read(`src/${name}.js`)), read('src/dab-worker.js'));
    return new Function('self', source + '\nreturn dabRx;')({ postMessage() {} });
}

test('Diagnose zeigt fehlende FEC, erkannte Dienste und danach den kompletten Empfangspfad', () => {
    const rx = receiver();
    for (const data of [tpegFibs[0], fib(fig(3, [0, 0x10, 5, 12, 1])), ...tpegFibs.slice(2)]) rx.figs(data);
    rx.subch.set(3, { start: 71, size: 12, eep: { opt: 0, lev: 2 } });
    rx.tpegPrepare();
    const blocked = rx.tpegSnapshot(1000).diagnostic;
    assert.equal(blocked.candidates[0].state, 'fec-missing'); assert.equal(blocked.channels.length, 0);
    assert.match(formatTpegDiagnostic({ context, diagnostic: blocked }), /FEC-Signalisierung fehlt/);
    assert.ok(blocked.signalling.recentFigs.some(row => row.ext === 13));
    assert.equal(rx.tpegSnapshot(1999).diagnostic, undefined);
    rx.figs(fib(fig(14, [13]))); rx.tpegPrepare();
    const data = fecBlock(packets(tecTransport())); data[5] ^= 0x45;
    rx.tpegStates.get(3).packet.receive(data);
    const result = rx.tpegSnapshot(2000), channel = result.diagnostic.channels[0];
    assert.equal(result.messages.length, 1); assert.equal(result.diagnostic.candidates[0].state, 'receiving');
    assert.equal(channel.packet.bytes, data.length); assert.equal(channel.packet.fecBlocks, 1); assert.equal(channel.packet.corrected, 1);
    assert.equal(channel.streams[0].groups.delivered, 1);
    assert.equal(channel.streams[0].decoder.decoded, 1); assert.equal(channel.streams[0].decoder.sniTables, 1);
    assert.equal(channel.streams[0].decoder.services[0].components[0].aid, 5);
    assert.match(formatTpegDiagnostic({ context, diagnostic: result.diagnostic }), /TEC-Meldungen: 1/);
    const broken = tecTransport(); broken[0] = 0;
    rx.tpegStates.get(3).packet.receive(fecBlock(packets(broken)));
    const failed = rx.tpegSnapshot(3000).diagnostic.channels[0].streams[0].decoder;
    assert.equal(failed.lastError.stage, 'transport-sync'); assert.equal(failed.errorCounts['transport-sync'], 1);
    rx.forget(); const cleared = rx.tpegSnapshot(3100).diagnostic;
    assert.equal(cleared.channels.length, 0); assert.equal(cleared.signalling.fibs, 0); assert.equal(cleared.startedAt, 3100);
});

test('Auch fremde Anwendungen und fehlerhafte FIGs sind sichtbar; Rohdaten bleiben begrenzt', () => {
    const signal = new DabTpegSignalling();
    for (const data of tpegFibs) signal.receive(data);
    signal.receive(fib(fig(0x2d, [0xe0, 0x10, 0, 1, 1, 0, 0xe0]))); // SPI statt TPEG.
    signal.receive(fib(fig(0x2d, [0xe0])));
    assert.equal(signal.channels().length, 0);
    const snapshot = signal.diagnostic();
    assert.deepEqual(snapshot.apps[0].types, [7]); assert.equal(snapshot.errors, 1); assert.match(snapshot.lastError, /FIG 0\/13/);
    for (let i = 0; i < 100; i++) signal.receive(fib(fig(9, [i, 224])));
    assert.equal(signal.diagnostic().recentFigs.length, 64);
    const d = new TpegDecoder();
    for (let i = 1; i < 10; i++) d.receive(new Uint8Array(5000).fill(i));
    assert.equal(d.samples.length, 3); assert.ok(d.samples.every(row => row.truncated && row.hex.length === 3071));
    assert.equal(d.groups, 9); assert.equal(d.bytes, 45000);
    const rx = receiver();
    rx.tpegSignalling = signal;
    const text = formatTpegDiagnostic({ context, diagnostic: rx.tpegSnapshot().diagnostic });
    assert.match(text, /UATy=7/); assert.match(text, /Bisher keine TPEG-Anwendung/);
});

test('DAB-Anzeige kopiert Diagnose und Rohdaten, erhaelt den Bericht bei Stop und trennt Kanaele', async () => {
    const root = element(), output = element(), feedback = element(), button = { ...element(), addEventListener(type, fn) { this[type] = fn; } };
    let c = { ...context }, copied = '', fail = false;
    const ui = initTpegDiagnostics({ root, output, feedback, button }, { getContext: () => ({ ...c }), copy: async text => { if (fail) throw new Error('denied'); copied = text; } });
    ui.setMode(false); assert.equal(root.hidden, true);
    ui.setMode(true); assert.equal(root.hidden, false); assert.match(output.textContent, /Warte auf IQ-Daten/);
    ui.receive({ quality: { fibsOk: 7, fibs: 8 } }); assert.match(output.textContent, /Worker liefert noch keine Diagnose/);
    const rx = receiver(); for (const data of tpegFibs) rx.figs(data);
    const diagnostic = rx.tpegSnapshot(1000).diagnostic;
    diagnostic.ensemble.name = '<b>Ensemble</b>';
    ui.receive({ tpeg: { diagnostic } }); assert.match(output.textContent, /<b>Ensemble<\/b>/);
    await button.click(); assert.match(copied, /JSON:/); assert.match(copied, /recentFigs/); assert.match(feedback.textContent, /Zwischenablage/);
    c.playing = false; ui.receive({ reset: true }); assert.match(output.textContent, /Empfang gestoppt/); assert.match(output.textContent, /Ensemble/);
    await button.click(); assert.equal(JSON.parse(copied.split('\nJSON:\n')[1]).context.playing, false);
    ui.receive({ error: 'DAB decoder overload' }); assert.match(output.textContent, /DAB decoder overload/);
    fail = true; await button.click(); assert.match(feedback.textContent, /nicht kopiert/); assert.equal(button.disabled, false);
    c.hz = 178352000; c.channel = '5C'; ui.receive({ reset: true }); assert.doesNotMatch(output.textContent, /<b>Ensemble/);
    ui.setMode(false); assert.equal(root.hidden, true);
    ui.setMode(true); assert.doesNotMatch(output.textContent, /DAB decoder overload/);
});
