// Externer Testsatz ft8_lib/test/wav/20m_busy (siehe README).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Ft8Decoder } from '../src/ft8/decoder.js';
import { isReferenceAudio, extendedReference, externalReference, compareMessages } from './ft8-reference.mjs';

const dir = process.argv[2];
const original = process.argv.includes('--original');
const details = process.argv.includes('--details');
if (!dir) throw Error('Aufruf: node scripts/benchmark-ft8.mjs <Verzeichnis> [--original] [--details]');

function decodeFile(file, wav) {
    if (wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') throw Error(file);
    let rate, data;
    for (let i = 12; i + 8 <= wav.length; ) {
        const tag = wav.toString('ascii', i, i + 4);
        const size = wav.readUInt32LE(i + 4);
        i += 8;
        if (i + size > wav.length) throw Error('Unvollständige WAV-Datei ' + file);
        if (tag === 'fmt ') {
            if (
                size < 16 ||
                wav.readUInt16LE(i) !== 1 ||
                wav.readUInt16LE(i + 2) !== 1 ||
                wav.readUInt16LE(i + 14) !== 16
            )
                throw Error('Mono-PCM mit 16 Bit erwartet in ' + file);
            rate = wav.readUInt32LE(i + 4);
        }
        if (tag === 'data') data = wav.subarray(i, i + size);
        i += size + (size & 1);
    }
    if (!rate || !data?.length || data.length % 2) throw Error('Ungültige WAV-Datei ' + file);
    const samples = new Float32Array(data.length / 2);
    for (let i = 0; i < samples.length; i++) samples[i] = data.readInt16LE(2 * i) / 32768;
    return new Ft8Decoder(rate).push(samples);
}

const files = readdirSync(dir)
    .filter(name => /^test_\d+\.wav$/i.test(name))
    .sort();
if (!files.length) throw Error('Keine Testaufnahmen in ' + dir);
let total = 0,
    matched = 0,
    weak = 0,
    weakMatched = 0,
    extra = 0,
    confirmed = 0,
    confirmedHits = 0;
let extended;
for (const file of files) {
    const wav = readFileSync(join(dir, file));
    // Erst dekodieren, danach die Ergebnisse anhand der Referenz bewerten.
    const decoded = decodeFile(file, wav);
    const reference =
        !original && isReferenceAudio(file, wav)
            ? (extended ??= extendedReference()).get(file)
            : externalReference(readFileSync(join(dir, file.slice(0, -4) + '.txt'), 'utf8'));
    const result = compareMessages(decoded, reference);
    total += reference.length;
    matched += result.hits.length;
    extra += result.extra.length;
    for (const row of reference) {
        if (row.snr !== null && row.snr < -15) weak++;
        if (row.source === 'WSJT-X') confirmed++;
    }
    for (const row of result.hits) {
        if (row.snr !== null && row.snr < -15) weakMatched++;
        if (row.source === 'WSJT-X') confirmedHits++;
    }
    console.log(file, result.hits.length + '/' + reference.length, 'ohne Zuordnung', result.extra.length);
    if (details) {
        for (const row of result.missing) console.log('  Fehlt', row.hz, 'Hz', row.text);
        for (const row of result.extra) console.log('  Zusätzlich', row.hz, 'Hz', row.text);
    }
}
console.log(
    files.length,
    'Aufnahmen,',
    matched + '/' + total,
    'Treffer (' + ((100 * matched) / total).toFixed(2) + ' %)'
);
if (confirmed) {
    console.log('Ursprüngliche Liste', matched - confirmedHits + '/' + (total - confirmed));
    console.log('Mit WSJT-X bestätigte Ergänzungen', confirmedHits + '/' + confirmed);
}
console.log('Mit Referenzpegel unter −15 dB', weakMatched + '/' + weak);
console.log('Fehlend', total - matched, '· Zusätzliche Ausgaben ohne Zuordnung', extra);
