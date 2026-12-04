// Experimenteller RDS-Empfänger: FM-Diskriminator, 57-kHz-Mischer,
// Biphase/Differenzdecodierung und CRC-geprüfte RDS-Gruppen.
const OFFSETS = { A: 0x0fc, B: 0x198, C: 0x168, Cp: 0x350, D: 0x1b4 };

export function syndrome(word) {
    let register = 0;
    for (let bit = 25; bit >= 0; bit--) {
        register = (register << 1) | ((word >>> bit) & 1);
        if (register & 0x400) register ^= 0x5b9;
    }
    return register & 0x3ff;
}

export function makeRdsBlock(info, kind) {
    return ((info & 0xffff) << 10) | (syndrome((info & 0xffff) << 10) ^ OFFSETS[kind]);
}

const char = (code) => code >= 32 && code < 127 ? String.fromCharCode(code) : ' ';

export class RdsDecoder {
    constructor(onData = () => {}) {
        this.onData = onData;
        this.enabled = true;
        this.sampleRate = 2048000;
        this.reset();
    }

    setEnabled(enabled) {
        if (this.enabled !== enabled) this.reset();
        this.enabled = enabled;
    }

    setSampleRate(sampleRate) {
        this.sampleRate = sampleRate;
        this.reset();
    }

    reset() {
        this.stride = Math.max(1, Math.round(this.sampleRate / 256000));
        this.mixedRate = this.sampleRate / this.stride;
        this.strideCount = 0;
        this.outputPhase = 0;
        this.mixerPhase = 0;
        this.filterI = 0;
        this.filterQ = 0;
        this.previousI = null;
        this.previousQ = null;
        this.samplesI = new Float32Array(16);
        this.samplesQ = new Float32Array(16);
        this.sampleCount = 0;
        this.tracks = Array.from({ length: 16 }, () => ({ shift: 0, count: 0, stage: 0, next: 0, blocks: [], previous: null }));
        this.ps = Array(8).fill(' ');
        this.text = Array(64).fill(' ');
        this.textFlag = null;
        this.pi = '';
        this.groups = 0;
    }

    receiveSamples(block) {
        if (!this.enabled) return;
        const { I, Q } = block;
        const increment = 2 * Math.PI * 57000 / this.mixedRate;
        const lowPass = Math.min(1, 2 * Math.PI * 3200 / this.mixedRate);
        let n = this.strideCount;
        for (; n < I.length; n += this.stride) {
            const i = I[n];
            const q = Q[n];
            if (this.previousI !== null) {
                const re = i * this.previousI + q * this.previousQ;
                const im = q * this.previousI - i * this.previousQ;
                const fm = Math.atan2(im, re);
                this.filterI += lowPass * (fm * Math.cos(this.mixerPhase) - this.filterI);
                this.filterQ += lowPass * (fm * Math.sin(this.mixerPhase) - this.filterQ);
                this.outputPhase += 19000;
                if (this.outputPhase >= this.mixedRate) {
                    this.outputPhase -= this.mixedRate;
                    this.pushBaseband(this.filterI, this.filterQ);
                }
            }
            this.previousI = i;
            this.previousQ = q;
            this.mixerPhase += increment;
            if (this.mixerPhase > 2 * Math.PI) this.mixerPhase -= 2 * Math.PI;
        }
        this.strideCount = n - I.length;
    }

    pushBaseband(i, q) {
        const index = this.sampleCount++;
        this.samplesI[index % 16] = i;
        this.samplesQ[index % 16] = q;
        if (index < 16) return;
        const track = this.tracks[index % 16];
        let diffI = 0;
        let diffQ = 0;
        for (let j = 0; j < 8; j++) {
            diffI += this.samplesI[(index - 15 + j) % 16] - this.samplesI[(index - 7 + j) % 16];
            diffQ += this.samplesQ[(index - 15 + j) % 16] - this.samplesQ[(index - 7 + j) % 16];
        }
        const current = [diffI, diffQ];
        if (track.previous) {
            const bit = (diffI * track.previous[0] + diffQ * track.previous[1]) < 0 ? 1 : 0;
            this.pushBit(track, bit);
        }
        track.previous = current;
    }

    pushBit(track, bit) {
        track.shift = ((track.shift << 1) | bit) & 0x3ffffff;
        track.count++;
        if (track.count < 26) return;
        const value = syndrome(track.shift);
        if (track.stage && track.count === track.next) {
            const expected = track.stage === 1 ? [OFFSETS.B] : track.stage === 2 ? [OFFSETS.C, OFFSETS.Cp] : [OFFSETS.D];
            if (expected.includes(value)) {
                track.blocks.push(track.shift >>> 10);
                if (track.stage === 3) {
                    this.decodeGroup(track.blocks);
                    track.stage = 0;
                } else {
                    track.stage++;
                    track.next = track.count + 26;
                }
                return;
            }
            track.stage = 0;
        }
        if (!track.stage && value === OFFSETS.A) {
            track.blocks = [track.shift >>> 10];
            track.stage = 1;
            track.next = track.count + 26;
        }
    }

    decodeGroup([a, b, c, d]) {
        this.groups++;
        this.pi = a.toString(16).toUpperCase().padStart(4, '0');
        const type = b >>> 12;
        const versionB = (b & 0x0800) !== 0;
        if (type === 0) {
            const position = (b & 3) * 2;
            this.ps[position] = char(d >>> 8);
            this.ps[position + 1] = char(d & 255);
        } else if (type === 2) {
            const flag = (b >>> 4) & 1;
            if (this.textFlag !== flag) { this.text.fill(' '); this.textFlag = flag; }
            const position = (b & 15) * (versionB ? 2 : 4);
            if (!versionB) { this.text[position] = char(c >>> 8); this.text[position + 1] = char(c & 255); }
            this.text[position + (versionB ? 0 : 2)] = char(d >>> 8);
            this.text[position + (versionB ? 1 : 3)] = char(d & 255);
        }
        this.onData({ pi: this.pi, ps: this.ps.join('').trim(), text: this.text.join('').trim(), groups: this.groups });
    }
}
