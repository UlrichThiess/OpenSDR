// Lokaler Vergleich der vollstaendigen UKW-Demodulation, ohne Audioausgabe.
// Node >=22: node scripts/benchmark-wbfm.mjs
import { ReceiverAudio } from '../src/receiver.js';
const rate = 2048000, length = rate / 20, blocks = [];
let phase = 0;
for (let block = 0; block < 20; block++) {
    const I = new Float32Array(length), Q = new Float32Array(length);
    for (let n = 0; n < length; n++) {
        const t = (block * length + n) / rate;
        const mpx = 24000 * Math.sin(2 * Math.PI * 1100 * t) + 6000 * Math.cos(2 * Math.PI * 19000 * t)
            + 12000 * Math.sin(2 * Math.PI * 2300 * t) * Math.cos(2 * Math.PI * 38000 * t);
        phase = (phase + 2 * Math.PI * mpx / rate) % (2 * Math.PI);
        I[n] = .3 * Math.cos(phase); Q[n] = .3 * Math.sin(phase);
    }
    blocks.push({ I, Q, frequency: 99500000 });
}
const result = [];
for (const stereo of [false, true]) {
    const receivers = [false, true].map(useFftFilter => {
        const rx = new ReceiverAudio({ deemphasis: '50', 'cw-tone': 600 }, { sampleRate: 48000, play() {} }, { useFftFilter });
        rx.setSampleRate(rate); rx.setMode({ scheme: 'WBFM', stereo }); return rx;
    });
    const times = [[], []];
    for (let turn = 0; turn < 100; turn++) for (const index of turn % 2 ? [1, 0] : [0, 1]) {
        const source = blocks[turn % blocks.length], block = { ...source, I: source.I.slice(), Q: source.Q.slice() };
        const start = performance.now(); receivers[index].receiveSamples(block);
        if (turn >= 20) times[index].push(performance.now() - start);
    }
    times.forEach(values => values.sort((a, b) => a - b));
    const old = times[0][40], optimized = times[1][40];
    result.push({ stereo, blockMs: 50, oldMedianMs: +old.toFixed(3), fftMedianMs: +optimized.toFixed(3),
        oldP95Ms: +times[0][75].toFixed(3), fftP95Ms: +times[1][75].toFixed(3), savedPercent: +(100 * (1 - optimized / old)).toFixed(1) });
}
console.log(JSON.stringify({ node: process.version, rate, result }, null, 2));
