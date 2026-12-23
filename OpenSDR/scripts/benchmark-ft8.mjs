// Externer Testsatz ft8_lib/test/wav/20m_busy (siehe README).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Ft8Decoder } from '../src/ft8/decoder.js';

const dir = process.argv[2];
if (!dir) throw Error('Aufruf: node scripts/benchmark-ft8.mjs <Verzeichnis mit WAV- und TXT-Dateien>');

function decodeFile(file) {
    const wav = readFileSync(file);
    if (wav.toString('ascii',0,4) !== 'RIFF' || wav.toString('ascii',8,12) !== 'WAVE') throw Error(file);
    let rate, data;
    for (let i=12; i+8<=wav.length;) {
        const tag = wav.toString('ascii',i,i+4);
        const size = wav.readUInt32LE(i+4);
        i += 8;
        if (i+size > wav.length) throw Error('Unvollständige WAV-Datei ' + file);
        if (tag === 'fmt ') {
            if (size<16 || wav.readUInt16LE(i)!==1 || wav.readUInt16LE(i+2)!==1 || wav.readUInt16LE(i+14)!==16)
                throw Error('Mono-PCM mit 16 Bit erwartet in ' + file);
            rate = wav.readUInt32LE(i+4);
        }
        if (tag === 'data') data = wav.subarray(i,i+size);
        i += size + (size & 1);
    }
    if (!rate || !data?.length || data.length%2) throw Error('Ungültige WAV-Datei ' + file);
    const samples = new Float32Array(data.length/2);
    for (let i=0; i<samples.length; i++) samples[i] = data.readInt16LE(2*i)/32768;
    return new Ft8Decoder(rate).push(samples);
}

const normalize = text => text.replace(/<[^>]+>/g,'<...>').replace(/\s+/g,' ').trim();
const files = readdirSync(dir).filter(name => /^test_\d+\.wav$/i.test(name)).sort();
if (!files.length) throw Error('Keine Testaufnahmen in ' + dir);
let total = 0, matched = 0, weak = 0, weakMatched = 0, extra = 0;
for (const file of files) {
    // Eigener Decoder je Aufnahme. Die Referenz erst danach einlesen.
    const decoded = decodeFile(join(dir,file));
    const lines = readFileSync(join(dir,file.slice(0,-4)+'.txt'),'utf8').trim().split(/\r?\n/);
    let hits = 0;
    for (const line of lines) {
        const row = line.match(/^\s*\d+\s+([-+]?\d+)\s+[-+\d.]+\s+(\d+)\s+~\s+(.+)$/);
        if (!row) throw Error('Unerwartete Referenzzeile in ' + file + ' – ' + line);
        const [,snr,hz,text] = row;
        total++;
        if (+snr < -15) weak++;
        const index = decoded.findIndex(msg => Math.abs(msg.hz-hz)<=5 && normalize(msg.text)===normalize(text));
        if (index < 0) continue;
        decoded.splice(index,1);
        hits++;
        if (+snr < -15) weakMatched++;
    }
    matched += hits;
    extra += decoded.length;
    console.log(file, hits + '/' + lines.length, 'ohne Zuordnung', decoded.length);
}
console.log(files.length, 'Aufnahmen,', matched + '/' + total, 'Treffer (' + (100*matched/total).toFixed(2) + ' %)');
console.log('Davon unter −15 dB', weakMatched + '/' + weak);
console.log('Fehlend', total-matched, '· Zusätzliche Ausgaben ohne Zuordnung', extra);
