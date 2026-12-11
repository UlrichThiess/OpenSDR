import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Spectrum } from '@jtarrio/signals/demod/spectrum.js';
import { DabSpectrumProbe } from '../src/dab-spectrum.js';
import { DabScanner } from '../src/dab-scan.js';
import { dabChannels, DAB_RATE } from '../src/dab.js';
import { normalizePreferences } from '../src/preferences.js';

const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const observe = (values, probe = new DabSpectrumProbe()) => {
    let result; for (let i = 0; i < 15 && !result; i++) result = probe.observe(values, .05); return result;
};

test('Spektralvorpruefung ueberspringt schwache Signale, DC und einzelne Stoertraeger', () => {
    const noise = new Float32Array(4096).fill(-90);
    assert.equal(observe(noise), 'empty'); assert.equal(observe(new Float32Array(4096).fill(-Infinity)), 'empty');
    const spikes = noise.slice(); for (const i of [0,1,2,200,600,3000,3500,4094,4095]) spikes[i] = -20;
    assert.equal(observe(spikes), 'empty');
    const weak = noise.slice();
    for (let i = 0; i < weak.length; i++) if (Math.abs(i < 2048 ? i : i - 4096) * DAB_RATE / 4096 < 768000) weak[i] += 1.2;
    assert.equal(observe(weak), 'empty');
    const strong = noise.slice();
    for (let i = 0; i < strong.length; i++) if (Math.abs(i < 2048 ? i : i - 4096) * DAB_RATE / 4096 < 768000) strong[i] += 8;
    assert.equal(observe(strong), 'candidate');
    const corrupt = noise.slice(); corrupt[10] = NaN; assert.equal(observe(corrupt), null);
});

test('Spektralvorpruefung bewertet echte OFDM-Testdaten mit zusaetzlichem Rauschen', () => {
    const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
    const source = read('third_party/offgrid-dab/decoder.js');
    const library = new Function(source.split('// ---- the worker.')[0] + '; return { dabDemoSignal, D: { DAB_Tu, DAB_Tg, DAB_Tn, DAB_K, DAB_FR, DAB_PRS, DAB_PERM, DAB_BIN, DAB_FFT, DAB_OUT, DAB_PCODES, DAB_PIX, DAB_IMAP, DAB_UEP, DAB_UEP_PROF, dabPrbs, dabCrc16 } };')();
    const fixtures = JSON.parse(read('third_party/offgrid-dab/demo.json'));
    const bytes = key => Uint8Array.from(Buffer.from(fixtures[key], 'base64'));
    const generator = library.dabDemoSignal(library.D, bytes('dabdemoplus'), bytes('dabdemomp2'), bytes('dabdemospi'));
    const iq = generator.frame(0);
    const power = iq.re.reduce((sum, value, i) => sum + value ** 2 + iq.im[i] ** 2, 0) / iq.re.length;
    for (const snr of [null, -6, 6, 12]) {
        let seed = 123456;
        const random = () => { seed = (1664525 * seed + 1013904223) >>> 0; return (seed + .5) / 4294967296; };
        const sigma = Math.sqrt(power / (2 * 10 ** ((snr ?? 0) / 10)));
        const spectrum = new Spectrum(4096), probe = new DabSpectrumProbe(), bins = new Float32Array(4096);
        let result;
        for (let frame = 0; frame < 15 && !result; frame++) {
            const I = new Float32Array(4096), Q = new Float32Array(4096), offset = 4096 + frame * 8191;
            for (let i = 0; i < I.length; i++) {
                const magnitude = sigma * Math.sqrt(-2 * Math.log(random())), phase = 2 * Math.PI * random();
                I[i] = (snr === null ? 0 : iq.re[offset + i]) + magnitude * Math.cos(phase);
                Q[i] = (snr === null ? 0 : iq.im[offset + i]) + magnitude * Math.sin(phase);
            }
            spectrum.receiveSamples({ I, Q, frequency: dabChannels[2].hz }); spectrum.getSpectrum(bins);
            result = probe.observe(bins, .05);
        }
        assert.equal(result, snr === null || snr < 0 ? 'empty' : 'candidate', `SNR ${snr}`);
    }
});

test('Suchlauf ueberspringt nur frische leere Spektren; Lock zaehlt sofort als Treffer', async () => {
    const timers = new Map(); let id = 0;
    const scanner = new DabScanner({ channels: dabChannels.slice(0, 2), tune: async () => {},
        setTimer: fn => { timers.set(++id, fn); return id; }, clearTimer: id => timers.delete(id) });
    const pending = scanner.start(); await settle();
    const noise = new Float32Array(4096).fill(-90);
    for (let i = 0; i < 20; i++) scanner.observeSpectrum(noise, dabChannels[2].hz, .05);
    assert.ok(scanner.needsSpectrum(dabChannels[0].hz));
    for (let i = 0; i < 3; i++) scanner.observeSpectrum(noise, dabChannels[0].hz, .05);
    assert.ok(scanner.active); assert.ok(scanner.needsSpectrum(dabChannels[0].hz));
    for (let i = 0; i < 12; i++) scanner.observeSpectrum(noise, dabChannels[0].hz, .05);
    await settle(); assert.ok(scanner.needsSpectrum(dabChannels[1].hz));
    scanner.receive({ quality: { locked: true, fibsOk: 1 } });
    for (let i = 0; i < 20; i++) scanner.observeSpectrum(noise, dabChannels[1].hz, .05);
    const result = await pending; assert.deepEqual(result.channels, [dabChannels[1].hz]); assert.equal(timers.size, 0);
});

test('Spektralvorpruefung bleibt bei allen USB-Blockgroessen unter einer halben Sekunde', () => {
    for (const seconds of [.025, .05, .1]) {
        const probe = new DabSpectrumProbe(); let duration = 0, result;
        while (!result && duration < .5) { duration += seconds; result = probe.observe(new Float32Array(4096).fill(-90), seconds); }
        assert.equal(result, 'empty'); assert.ok(duration < .5, `Dauer ${duration}`);
    }
});

test('Balken ist neuer Standard, explizit gespeicherte Zeigerwahl bleibt erhalten', () => {
    assert.equal(normalizePreferences(null).controls['audio-meter-mode'], 'bar');
    assert.equal(normalizePreferences({ controls: { 'audio-meter-mode': 'needle' } }).controls['audio-meter-mode'], 'needle');
    assert.equal(normalizePreferences(null).controls.averaging, '0.3');
    assert.equal(normalizePreferences({ controls: { averaging: 'invalid' } }).controls.averaging, '0.3');
    assert.equal(normalizePreferences({ controls: { averaging: '1.2' } }).controls.averaging, '1.2');
});

test('FFT-Aufloesungswechsel waehrend der Vorpruefung startet die Mittelung neu und liefert weiterhin ein Ergebnis', () => {
    const probe = new DabSpectrumProbe();
    for (let i = 0; i < 4; i++) assert.equal(probe.observe(new Float32Array(4096).fill(-90), .05), null);
    assert.equal(observe(new Float32Array(16384).fill(-90), probe), 'empty');
});
