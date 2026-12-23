import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const fixture = suffix => readFileSync(new URL('../test/fixtures/ft8-20m-busy.' + suffix, import.meta.url), 'utf8');
const digests = new Map(
    fixture('sha256')
        .trim()
        .split(/\r?\n/)
        .map(line => {
            const [checksum, file] = line.split('  ');
            return [file, checksum];
        })
);

// Gleichnamige Aufnahmen aus anderen Testsammlungen behalten ihre TXT-Liste.
export function isReferenceAudio(file, wav) {
    return digests.has(file) && createHash('sha256').update(wav).digest('hex') === digests.get(file);
}

export function extendedReference() {
    const data = new Map();
    for (const line of fixture('tsv').trim().split(/\r?\n/).slice(1)) {
        const [file, start, hz, snr, source, text] = line.split('\t');
        if (!data.has(file)) data.set(file, []);
        data.get(file).push({ start: +start, hz: +hz, snr: snr === '' ? null : +snr, source, text });
    }
    return data;
}

export function externalReference(txt) {
    return txt
        .trim()
        .split(/\r?\n/)
        .map(line => {
            const row = line.match(/^\s*\d+\s+([-+]?\d+)\s+([-+\d.]+)\s+(\d+)\s+~\s+(.+)$/);
            if (!row) throw Error('Unerwartete Referenzzeile – ' + line);
            const [, snr, dt, hz, text] = row;
            return { start: +dt + 0.5, hz: +hz, snr: +snr, source: 'TXT', text };
        });
}

const normalize = text =>
    text
        .replace(/<[^>]+>/g, '<...>')
        .replace(/\s+/g, ' ')
        .trim();
export function compareMessages(decoded, reference) {
    const extra = decoded.slice(),
        missing = [],
        hits = [];
    for (const row of reference) {
        const index = extra.findIndex(m => Math.abs(m.hz - row.hz) <= 5 && normalize(m.text) === normalize(row.text));
        if (index < 0) missing.push(row);
        else {
            hits.push(row);
            extra.splice(index, 1);
        }
    }
    return { hits, missing, extra };
}
