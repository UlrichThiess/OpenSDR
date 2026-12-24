// Verzerrungen beim Abtasten erzeugen bei starken Stationen
// dekodierbare Spiegelbilder. Tiefpass mit fraktionaler Verzoegerung.
function makeKernel(sampleRate, rate) {
    const radius = Math.ceil((12 * sampleRate) / rate);
    const cutoff = 3050 / sampleRate;
    return Array.from({ length: 257 }, (_, phase) =>
        Float32Array.from({ length: 2 * radius }, (_, i) => {
            const x = i - radius + 1 - phase / 256;
            const angle = (Math.PI * x) / radius;
            const weight = 0.42 + 0.5 * Math.cos(angle) + 0.08 * Math.cos(2 * angle);
            return weight * (x ? Math.sin(2 * Math.PI * cutoff * x) / (Math.PI * x) : 2 * cutoff);
        })
    );
}

export class FtInput {
    constructor(sampleRate, rate, filterSize, inputStep, mode) {
        if (!(sampleRate >= rate && sampleRate <= 768000)) throw new RangeError(mode + ' sample rate');
        this.stride = sampleRate / rate;
        this.kernel = makeKernel(sampleRate, rate);
        this.history = new Float32Array(this.kernel[0].length);
        this.audio = new Float32Array(filterSize);
        this.used = filterSize - inputStep;
        this.step = inputStep;
        this.phase = 0;
    }

    push(samples, scan) {
        const results = [];
        const offset = this.history.length;
        const buffer = new Float32Array(samples.length + offset);
        buffer.set(this.history);
        buffer.set(samples, offset);
        this.history.set(buffer.subarray(samples.length));
        for (; this.phase < samples.length; this.phase += this.stride) {
            const begin = Math.floor(this.phase);
            // Bei krummen Abtastraten (KiwiSDR) erzeugt das Runden der
            // Phase dekodierbare Nebenlinien. Zwischen den Filtern interpolieren.
            const phase = (this.phase - begin) * 256;
            const index = Math.floor(phase);
            const filter = this.kernel[index];
            let sum = 0;
            if (phase === index) {
                for (let k = 0; k < offset; k++) sum += buffer[begin + k] * filter[k];
            } else {
                const next = this.kernel[index + 1], fraction = phase - index;
                for (let k = 0; k < offset; k++) {
                    sum += buffer[begin + k] * (filter[k] + fraction * (next[k] - filter[k]));
                }
            }
            this.audio[this.used++] = sum;
            if (this.used < this.audio.length) continue;
            scan(this.audio, results);
            this.audio.copyWithin(0, this.step);
            this.used -= this.step;
        }
        this.phase -= samples.length;
        return results;
    }
}
