import { checks } from './checks.js';

// FT8: 77 Nutzbits, 14 CRC-Bits und 83 Pruefbits. Positive Werte
// stehen fuer eine Null. Die fuenf Nullen gehoeren nur zur CRC-Eingabe.
export function validCrc(bits) {
    let crc = 0,
        received = 0;
    for (let i = 0; i < 82; i++) {
        const input = i < 77 ? bits[i] : 0;
        crc = ((crc << 1) & 0x3fff) ^ ((crc >> 13) ^ input ? 0x2757 : 0);
    }
    for (let i = 77; i < 91; i++) received = received * 2 + bits[i];
    return crc === received && bits.subarray(0, 77).some(Boolean);
}

// Zeilenweise normalisiertes Min-Sum. Eine Kante pro gesetztem
// Matrixelement. Die 174 Bits kommen jeweils in drei Gleichungen vor.
const variables = Uint8Array.from(checks.flat());
const boundaries = Uint16Array.from(checks, (_, i) => checks[i].length);
for (let i = 1; i < boundaries.length; i++) boundaries[i] += boundaries[i - 1];
const belief = new Float32Array(174),
    messages = new Float32Array(174 * 3);

export function correctFt8(soft) {
    return decodeWord(soft)?.slice(0, 77) ?? null;
}

// Fuer die Signalunterdrueckung wird das komplette, gepruefte
// Codewort samt CRC und Paritaet benoetigt.
export function decodeWord(soft) {
    belief.set(soft);
    messages.fill(0);
    const bits = new Uint8Array(174);
    for (let pass = 0; pass <= 25; pass++) {
        for (let i = 0; i < bits.length; i++) bits[i] = belief[i] < 0;
        let errors = 0,
            pos = 0;
        for (let row = 0; row < 83; row++) {
            let parity = 0;
            while (pos < boundaries[row]) parity ^= bits[variables[pos++]];
            errors += parity;
        }
        if (!errors) return validCrc(bits) ? bits : null;
        if (pass === 25 || (pass >= 5 && errors > 33) || (pass >= 8 && errors > 24)) break;
        let start = 0;
        for (let row = 0; row < 83; row++) {
            const end = boundaries[row];
            let sign = 1,
                min = Infinity,
                next = Infinity,
                weakest;
            for (let edge = start; edge < end; edge++) {
                const i = variables[edge],
                    value = belief[i] - messages[edge];
                belief[i] = value;
                if (value < 0) sign = -sign;
                const magnitude = Math.abs(value);
                if (magnitude < min) {
                    next = min;
                    min = magnitude;
                    weakest = i;
                } else if (magnitude < next) next = magnitude;
            }
            for (let edge = start; edge < end; edge++) {
                const i = variables[edge];
                const update = 0.8 * (i === weakest ? next : min) * (belief[i] < 0 ? -sign : sign);
                messages[edge] = update;
                belief[i] += update;
            }
            start = end;
        }
    }
    return null;
}
