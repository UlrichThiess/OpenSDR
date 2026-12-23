import { checks } from './checks.js';

// FT8: 77 Nutzbits, 14 CRC-Bits und 83 Pruefbits. Positive Werte
// stehen fuer eine Null. Die fuenf Nullen gehoeren nur zur CRC-Eingabe.
function validCrc(bits) {
    let crc = 0, received = 0;
    for (let i = 0; i < 82; i++) {
        const input = i < 77 ? bits[i] : 0;
        crc = ((crc << 1) & 0x3fff) ^ (((crc >> 13) ^ input) ? 0x2757 : 0);
    }
    for (let i = 77; i < 91; i++) received = received * 2 + bits[i];
    return crc === received && bits.subarray(0,77).some(Boolean);
}

// Zeilenweise normalisiertes Min-Sum. Eine Kante pro gesetztem
// Matrixelement. Die 174 Bits kommen jeweils in drei Gleichungen vor.
export function correctFt8(soft) {
    const belief = soft.slice(), messages = new Float32Array(174 * 3);
    const bits = new Uint8Array(174);
    for (let pass = 0; pass <= 25; pass++) {
        for (let i = 0; i < bits.length; i++) bits[i] = belief[i] < 0;
        let errors = 0;
        for (const row of checks) {
            let parity = 0;
            for (const i of row) parity ^= bits[i];
            errors += parity;
        }
        if (!errors) return validCrc(bits) ? bits.slice(0,77) : null;
        if (pass === 25 || (pass >= 8 && errors > 24)) break;
        let edge = 0;
        for (const row of checks) {
            let sign = 1, min = Infinity, next = Infinity, weakest;
            for (let j = 0; j < row.length; j++) {
                const i = row[j], value = belief[i] - messages[edge+j];
                belief[i] = value;
                if (value < 0) sign = -sign;
                const magnitude = Math.abs(value);
                if (magnitude < min) {
                    next = min;
                    min = magnitude;
                    weakest = i;
                } else if (magnitude < next) next = magnitude;
            }
            for (const i of row) {
                const update = .8 * (i === weakest ? next : min) * (belief[i] < 0 ? -sign : sign);
                messages[edge++] = update;
                belief[i] += update;
            }
        }
    }
    return null;
}
