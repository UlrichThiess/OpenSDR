import { checks } from './checks.js';
import { validCrc } from './codec.js';

// Ordered Statistics Decoding (OSD) zweiter Ordnung fuer FT8 (174,91).
// Zeilenweise gepackte Pruefmatrix. Die Arbeitsfelder werden innerhalb
// des synchronen Decoder-Aufrufs im FT8-Worker wiederverwendet.
const rowSize = 6;
const parity = new Uint32Array(83 * rowSize);
for (let row = 0; row < checks.length; row++) {
    for (const bit of checks[row]) parity[row * rowSize + (bit >>> 5)] |= 1 << (bit & 31);
}
const matrix = new Uint32Array(parity.length);
const order = new Uint8Array(174);
const weights = new Float32Array(174);
const hard = new Uint8Array(174);
const basis = new Uint8Array(91);
const pivots = new Uint8Array(83);

// Zuerst die unsichersten Bits durch die Pruefgleichungen bestimmen.
// Die uebrigen 91 Positionen bilden die unabhaengige Basis.
function selectBasis(soft) {
    matrix.set(parity);
    for (let i = 0; i < 174; i++) {
        weights[i] = Math.abs(soft[i]);
        hard[i] = soft[i] < 0;
        order[i] = i;
    }
    order.sort((a, b) => weights[a] - weights[b]);
    let rank = 0,
        count = 0;
    for (const bit of order) {
        const mask = 1 << (bit & 31),
            word = bit >>> 5;
        let row = rank;
        while (row < 83 && !(matrix[row * rowSize + word] & mask)) row++;
        if (row === 83) {
            basis[count++] = bit;
            continue;
        }
        const start = rank * rowSize;
        if (row !== rank) {
            for (let j = 0; j < rowSize; j++) {
                const other = row * rowSize + j,
                    tmp = matrix[start + j];
                matrix[start + j] = matrix[other];
                matrix[other] = tmp;
            }
        }
        for (let i = 0; i < matrix.length; i += rowSize) {
            if (i === start || !(matrix[i + word] & mask)) continue;
            for (let j = 0; j < rowSize; j++) matrix[i + j] ^= matrix[start + j];
        }
        pivots[rank++] = bit;
    }
}

// Drei 32-Bit-Werte beschreiben die 83 abhaengigen Bits. Fuer jede
// Basisposition speichern, welche sich beim Wechsel ebenfalls umkehren.
const changes = new Uint32Array(91 * 3);
const initial = new Uint32Array(3);
function prepareChanges() {
    changes.fill(0);
    initial.fill(0);
    for (let row = 0; row < 83; row++) {
        const word = row >>> 5,
            mask = 1 << (row & 31);
        let value = hard[pivots[row]];
        for (let i = 0; i < 91; i++) {
            const bit = basis[i];
            if (matrix[row * rowSize + (bit >>> 5)] & (1 << (bit & 31))) {
                changes[3 * i + word] |= mask;
                value ^= hard[bit];
            }
        }
        if (value) initial[word] |= mask;
    }
}

// Byteweise Summen der Zuverlaessigkeiten ersparen das erneute
// Durchlaufen aller 83 Bits fuer jede der 4.187 Kombinationen.
const cost = new Float64Array(11 * 256);
function prepareCosts() {
    for (let pos = 0; pos < 83; pos += 8) {
        const base = (pos >>> 3) * 256;
        const limit = 1 << Math.min(8, 83 - pos);
        for (let mask = 1; mask < limit; mask++) {
            const bit = 31 - Math.clz32(mask & -mask);
            cost[base + mask] = cost[base + (mask & (mask - 1))] + weights[pivots[pos + bit]];
        }
    }
}

function distance(a, b, c) {
    return (
        cost[a & 255] +
        cost[256 + ((a >>> 8) & 255)] +
        cost[512 + ((a >>> 16) & 255)] +
        cost[768 + (a >>> 24)] +
        cost[1024 + (b & 255)] +
        cost[1280 + ((b >>> 8) & 255)] +
        cost[1536 + ((b >>> 16) & 255)] +
        cost[1792 + (b >>> 24)] +
        cost[2048 + (c & 255)] +
        cost[2304 + ((c >>> 8) & 255)] +
        cost[2560 + (c >>> 16)]
    );
}

export function orderedDecode(soft) {
    selectBasis(soft);
    prepareChanges();
    prepareCosts();
    let x = initial[0],
        y = initial[1],
        z = initial[2];
    let best = distance(x, y, z),
        first = -1,
        second = -1;
    // i=-1 prueft einzelne Wechsel, danach jeweils zwei. Die Kosten
    // der Basisbits allein sind eine untere Schranke fuer die Distanz.
    for (let i = -1; i < 91; i++) {
        const fixed = i < 0 ? 0 : weights[basis[i]];
        if (fixed >= best) break;
        const a = i < 0 ? initial[0] : initial[0] ^ changes[3 * i];
        const b = i < 0 ? initial[1] : initial[1] ^ changes[3 * i + 1];
        const c = i < 0 ? initial[2] : initial[2] ^ changes[3 * i + 2];
        for (let j = i + 1; j < 91; j++) {
            const weight = fixed + weights[basis[j]];
            if (weight >= best) break;
            const u = a ^ changes[3 * j],
                v = b ^ changes[3 * j + 1],
                w = c ^ changes[3 * j + 2];
            const d = weight + distance(u, v, w);
            if (d >= best) continue;
            best = d;
            x = u;
            y = v;
            z = w;
            first = i;
            second = j;
        }
    }
    if (first >= 0) hard[basis[first]] ^= 1;
    if (second >= 0) hard[basis[second]] ^= 1;
    for (let i = 0; i < 83; i++) {
        const word = i < 32 ? x : i < 64 ? y : z;
        hard[pivots[i]] ^= (word >>> (i & 31)) & 1;
    }
    // Nur das beste Codewort pruefen. Kein Weitersuchen nach CRC-Treffern.
    return validCrc(hard) ? hard.slice() : null;
}
