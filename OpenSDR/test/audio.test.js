import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioAnalysis, MonitoredPlayer } from '../src/audio-analysis.js';
import { ReceiverAudio } from '../src/receiver.js';
import { getMode } from '@jtarrio/signals/demod/modes.js';
import { normalizePreferences } from '../src/preferences.js';
import { normalizeLayout } from '../src/layout.js';
import { browserLanguage, english, dictionaries, translate } from '../src/i18n.js';

const tone = (amplitude = 1, frequency = 1500, count = 2048) => Float32Array.from({ length: count }, (_, i) => amplitude * Math.sin(2 * Math.PI * frequency * i / 48000));
function steady(left, right = left) {
    const analysis = new AudioAnalysis();
    for (let i = 0; i < 30; i++) analysis.push(left, right, i * left.length / 48);
    return { analysis, reading: analysis.read(29 * left.length / 48) };
}
const maximum = values => values.indexOf(Math.max(...values));

test('Audio-Diagnose misst beide Kanaele vor Lautstaerke, ohne PCM oder Analyse zu veraendern', () => {
    const metrics = [], counts = [], diagnostic = { active: true,
        sample: (...args) => metrics.push(args), count: (...args) => counts.push(args) };
    const analysis = new AudioAnalysis(48000, 2048, () => diagnostic), reference = new AudioAnalysis();
    const left = Float32Array.of(.25, -.25), right = Float32Array.of(1.25, -1.25);
    const original = [left.slice(), right.slice()];
    analysis.push(left, right, 100); reference.push(left, right, 100);
    assert.deepEqual(analysis.read(100), reference.read(100));
    assert.deepEqual([left, right], original);
    assert.ok(Math.abs(metrics.find(([n]) => n === 'Audio-Blockspitze')[1] - 20 * Math.log10(1.25)) < 1e-8);
    assert.ok(Math.abs(metrics.find(([n]) => n === 'Audio-Block RMS')[1] - 10 * Math.log10((.25 ** 2 + 1.25 ** 2) / 2)) < 1e-8);
    assert.deepEqual(counts, [['Audio-Bloecke ab 0 dBFS', 1]]);
    diagnostic.active = false; analysis.push(left, right, 110); assert.equal(metrics.length, 2);
});

test('Audio-RMS und FFT haben bekannte dBFS-Werte und die richtige Tonfrequenz', () => {
    const { analysis, reading } = steady(tone(.5));
    assert.ok(Math.abs(reading.rmsDb - (-9.0309)) < .02, String(reading.rmsDb));
    const bin = maximum(reading.spectrum);
    assert.equal(bin * analysis.sampleRate / analysis.size, 1500);
    assert.ok(Math.abs(reading.spectrum[bin] + 6.0206) < .02);
    assert.ok(Math.abs(reading.peakDb + 6.0206) < .02);
});

test('Gegenphasiges Stereo loescht die Anzeige nicht aus; ein leerer Kanal wird korrekt gewichtet', () => {
    const left = tone(.5), right = Float32Array.from(left, value => -value);
    const stereo = steady(left, right).reading, mono = steady(left).reading;
    assert.ok(Math.abs(stereo.rmsDb - mono.rmsDb) < .001);
    assert.ok(Math.abs(Math.max(...stereo.spectrum) - Math.max(...mono.spectrum)) < .001);
    const one = steady(left, new Float32Array(left.length)).reading;
    assert.ok(Math.abs(one.rmsDb - mono.rmsDb + 3.0103) < .01);
});

test('Stille, Unterbrechung und Reset zeigen keine alten Pegel; Vollaussteuerung wird erkannt', () => {
    const { analysis, reading } = steady(tone(1.1));
    assert.equal(reading.clipped, true);
    assert.equal(analysis.read(10000).active, false);
    analysis.reset(); assert.equal(analysis.read().rmsDb, -Infinity);
    analysis.push(new Float32Array(4096), new Float32Array(4096), 10001);
    const silence = analysis.read(10001);
    assert.equal(silence.rmsDb, -120); assert.ok(silence.spectrum.every(value => value === -120));
    assert.equal(silence.clipped, false);
});

test('Audiomonitor reicht Samples unveraendert weiter und misst auch bei Lautstaerke null', () => {
    let received, volume = 0;
    const player = new MonitoredPlayer({ sampleRate: 48000, play: (l, r) => { received = [l, r]; }, setVolume: v => { volume = v; }, getVolume: () => volume });
    const l = tone(.4), r = tone(.2); player.setVolume(0); player.play(l, r);
    assert.strictEqual(received[0], l); assert.strictEqual(received[1], r);
    assert.equal(player.getVolume(), 0); assert.ok(player.analysis.read().rmsDb > -30);
    const receiver = new ReceiverAudio({ deemphasis: '50', 'cw-tone': 600 }, player);
    receiver.setSampleRate(1024000); receiver.setMode(getMode('CW'));
    receiver.receiveSamples({ I: new Float32Array(262144).fill(.5), Q: new Float32Array(262144), frequency: 7100000 });
    const reading = player.analysis.read();
    assert.ok(Math.abs(maximum(reading.spectrum) * 48000 / 2048 - 600) < 24);
});

test('Stummschalten behaelt Lautstaerke; ohne Wiedergabe zeigt die Analyse keine Zukunftsdaten', () => {
    const player = new MonitoredPlayer();
    player.setVolume(.55); player.setMuted(true); player.play(tone(.4));
    assert.equal(player.getMuted(), true); assert.equal(player.getVolume(), .55);
    assert.equal(player.analysis.read().active, false);
    player.setMuted(false); assert.equal(player.getMuted(), false);
});

test('Audiofenster wird vor der vorhandenen Senderliste ergaenzt und Anzeigeart gespeichert', () => {
    assert.deepEqual(normalizeLayout(null).side, ['audio', 'stations', 'ft8', 'rtty', 'cw', 'sstv', 'wfax', 'stanag', 'dmr', 'navtex', 'dcf77', 'dgnss', 'adsb', 'ais', 'aprs', 'video']);
    assert.deepEqual(normalizeLayout({ left: ['stations'], side: [] }).left.slice(0, 2), ['audio', 'stations']);
    const placed = normalizeLayout({ top: ['audio'], side: ['stations'], collapsed: { audio: true }, heights: { audio: 450 } });
    assert.deepEqual(normalizeLayout(placed), placed); assert.equal(placed.heights.audio, 514);
    assert.equal(normalizePreferences({ controls: { 'audio-meter-mode': 'bar' } }).controls['audio-meter-mode'], 'bar');
    assert.equal(normalizePreferences({ controls: { 'audio-meter-mode': 'invalid' } }).controls['audio-meter-mode'], 'bar');
});

test('Die Uebersetzungen folgen der Browserreihenfolge und uebersetzen alle Schluessel', () => {
    assert.equal(browserLanguage(['it-CH', 'de']), 'it'); assert.equal(browserLanguage(['fr-CA', 'en']), 'fr');
    assert.equal(browserLanguage(['es-ES', 'it-IT', 'de-DE']), 'es'); assert.equal(browserLanguage(['en', 'fr']), 'en');
    for (const language of ['fr', 'it', 'es', 'nl', 'pl', 'pt']) {
        assert.deepEqual(Object.keys(dictionaries[language]).sort(), Object.keys(english).sort());
        for (const key of Object.keys(english)) {
            assert.ok(dictionaries[language][key].length);
            assert.deepEqual([...key.matchAll(/\{\d+\}/g)].map(m=>m[0]).sort(), [...dictionaries[language][key].matchAll(/\{\d+\}/g)].map(m=>m[0]).sort(), key);
        }
    }
    assert.equal(translate('Empfänger', [], 'it'), 'Ricevitore');
    assert.equal(translate('Empfänger', [], 'fr'), 'Récepteur');
    assert.equal(translate('Audiospektrum: Maximum bei {0} Hz', [440], 'fr'), 'Spectre audio : maximum à 440 Hz');
});
