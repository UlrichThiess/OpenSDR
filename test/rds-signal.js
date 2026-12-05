import { makeRdsBlock } from '../src/rds.js';

// Eigenes UKW-Testsignal: Stereo-Multiplex, Taktfehler, Rauschen und staerkerer Nachbarsender.
export function* radioFixture(rate, seconds = 1.6) {
    const bits = [];
    const name = 'REALTEST';
    for (let segment = 0; segment < 4; segment++) {
        const pair = name.charCodeAt(segment * 2) * 256 + name.charCodeAt(segment * 2 + 1);
        for (const word of [makeRdsBlock(0xd3a5, 'A'), makeRdsBlock(segment, 'B'), makeRdsBlock(0, 'C'), makeRdsBlock(pair, 'D')]) {
            for (let bit = 25; bit >= 0; bit--) bits.push((word >>> bit) & 1);
        }
    }
    const tau = 2 * Math.PI, clock = 1.00003;
    let phase = .2, neighbor = .7, bitPhase = .31, bitIndex = 0, encoded = bits[0], seed = 123456;
    for (let start = 0; start < rate * seconds; start += 16381) {
        const length = Math.min(16381, Math.floor(rate * seconds) - start);
        const I = new Float32Array(length), Q = new Float32Array(length);
        for (let n = 0; n < length; n++) {
            const time = (start + n) / rate;
            const symbol = (encoded ? -1 : 1) * (bitPhase < .5 ? 1 : -1);
            const multiplex = 38000 * Math.sin(tau * 1100 * time) + 6000 * Math.cos(tau * 19000 * clock * time)
                + 14000 * Math.sin(tau * 2300 * time) * Math.cos(tau * 38000 * clock * time)
                + 2500 * symbol * Math.cos(tau * 57000 * clock * time + .9);
            phase = (phase + tau * (3500 + multiplex) / rate) % tau;
            neighbor = (neighbor + tau * (300000 + 40000 * Math.sin(tau * 1700 * time)) / rate) % tau;
            seed = (1664525 * seed + 1013904223) >>> 0;
            const noise = (seed / 4294967296 - .5) * .004;
            I[n] = .3 * Math.cos(phase) + .7 * Math.cos(neighbor) + noise;
            Q[n] = .3 * Math.sin(phase) + .7 * Math.sin(neighbor) - noise;
            bitPhase += 1187.5 * clock / rate;
            if (bitPhase >= 1) { bitPhase -= 1; bitIndex = (bitIndex + 1) % bits.length; encoded ^= bits[bitIndex]; }
        }
        yield { I, Q, frequency: 99500000 };
    }
}
