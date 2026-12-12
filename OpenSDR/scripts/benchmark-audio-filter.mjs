// Vergleich mit Release 2.2.6, Warmup und wechselnde Messreihenfolge.
import assert from 'node:assert/strict';
import * as original from '../test/fixtures/audio-filter-2.2.6.js';
import * as adaptive from '../src/audio-filter.js';
const config = (slope, frequency = 300, upper = 3200, attenuation = 96) => ({bypass:false,gain:0,highpass:{slope,frequency,attenuation},lowpass:{slope,frequency:upper,attenuation}});
function percentile(values, p) {
    const ordered = values.slice().sort((a, b) => a - b);
    return ordered[Math.ceil(ordered.length * p) - 1];
}

function benchmark(blockSize, durationSeconds) {
    const rate = 48000, budget = blockSize * 1000 / rate;
    const blocks = Math.ceil(rate * durationSeconds / blockSize);
    const input = new Float32Array(16 * blockSize);
    let seed = 0xdecafbad;
    for (let i = 0; i < input.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        input[i] = .15 * (seed / 2147483648 - 1) + .25 * Math.sin(2 * Math.PI * 1310 * i / rate);
    }
    const clips = Array.from({ length: 16 }, (_, i) => input.subarray(i * blockSize, (i + 1) * blockSize));
    const rows = [];
    for (const slope of [96, 96.01, 384, 390, 762, 767.5, 768, 'vertical']) {
        const value = config(slope), methods = [original, adaptive];
        const results = methods.map(() => ({ times: [], batches: [], changes: [], checksum: 0 }));
        // Drei Durchlaeufe mit wechselnder Reihenfolge verringern Warmup-Bias.
        for (let round = 0; round < 3; round++) {
            for (const index of round % 2 ? [1, 0] : [0, 1]) {
                const p = new methods[index].AudioFilterProcessor(rate, value);
                for (let i = 0; i < Math.max(100, Math.ceil(rate / (4 * blockSize))); i++) {
                    p.process(clips[i % 16], clips[(i + 7) % 16]);
                }
                const result = results[index];
                const batchStart = performance.now();
                for (let i = 0; i < blocks; i++) {
                    const left = clips[i % 16], right = clips[(i + 7) % 16];
                    const start = performance.now();
                    const [l, r] = p.process(left, right);
                    result.times.push(performance.now() - start);
                    result.checksum += l[0] + r[blockSize - 1];
                }
                result.batches.push((performance.now() - batchStart) / blocks);
                const changed = config(slope, 330, 3100);
                p.set(changed);
                const start = performance.now();
                p.process(clips[0], clips[7]);
                result.changes.push(performance.now() - start);
            }
        }
        const variants = results.map((r, i) => {
            assert(Number.isFinite(r.checksum), 'Ungueltige Benchmark-Ausgabe');
            return {
                stages: methods[i].audioFilterSections(value, rate).length,
                average: percentile(r.batches, .5), median: percentile(r.times, .5), p95: percentile(r.times, .95),
                change: percentile(r.changes, .5)
            };
        });
        rows.push({ slope, budget, variants });
    }
    return rows;
}

console.log(JSON.stringify({ node: process.version, rate: 48000, channels: 2, blockSize: 512, durationSeconds: 1, baseline: 'v2.2.6', rows: benchmark(512, 1) }, null, 2));
