// Experimenteller RDS-Empfänger: FM-Diskriminator, 57-kHz-Mischer,
// Biphase/Differenzdecodierung und CRC-geprüfte RDS-Gruppen.
import { getIqResampler } from '@jtarrio/signals/dsp/resamplers.js';
import { RdsRadioText, rdsCharacter } from './rds-text.js';
import { RdsPlus } from './rds-plus.js';
import { RdsTmc } from './rds-tmc.js';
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

    setSampleRate(sampleRate, bandwidth = 150000) {
        this.bandwidth = bandwidth;
        this.sampleRate = sampleRate;
        this.reset();
    }

    setBandwidth(width) {
        if (this.bandwidth === width) return;
        this.bandwidth = width;
        this.reset();
    }

    reset() {
        this.stride = Math.max(1, Math.floor(this.sampleRate / 250000));
        while (this.sampleRate % this.stride !== 0) this.stride--;
        this.mixedRate = this.sampleRate / this.stride;
        // Vor dem Dezimieren Nachbarsender unterdruecken, erst danach FM demodulieren.
        this.channel = getIqResampler(this.sampleRate, this.mixedRate, { lowPassFrequency: Math.min((this.bandwidth ?? 150000) / 2, this.mixedRate * .44), taps: 32 });
        this.baseband = getIqResampler(this.mixedRate, 19000, { lowPassFrequency: 2600, taps: 32 });
        this.mixerPhase = 0;
        this.mixedI = this.mixedQ = null;
        this.previousI = null;
        this.previousQ = null;
        this.samplesI = new Float32Array(16);
        this.samplesQ = new Float32Array(16);
        this.sampleCount = 0;
        this.tracks = Array.from({ length: 16 }, () => ({ shift: 0, count: 0, stage: 0, next: 0, blocks: [], previous: null }));
        this.ps = Array(8).fill(' ');
        this.psMask = 0; this.psCandidate = ''; this.stationName = '';
        this.radioText = new RdsRadioText();
        this.radioTextPlus = new RdsPlus();
        this.tmc = new RdsTmc();
        this.pi = '';
        this.groups = 0;
        this.inputSamples = 0;
        this.lastGroupSample = null;
        this.lastGroupKey = '';
        this.validBlocks = 0;
    }

    receiveSamples(block, timings = null) {
        if (!this.enabled) return;
        this.measureTmc = !!timings; this.tmcMs = 0;
        const start = timings ? performance.now() : 0;
        const [I, Q] = this.channel.resample(block.I, block.Q);
        const channelAt = timings ? performance.now() : 0;
        this.inputSamples += block.I.length;
        const increment = 2 * Math.PI * 57000 / this.mixedRate;
        // Arbeitspuffer wiederverwenden; der Resampler verarbeitet sie synchron.
        if (!this.mixedI || this.mixedI.length < I.length) {
            this.mixedI = new Float32Array(I.length); this.mixedQ = new Float32Array(I.length);
        }
        const mixedI = this.mixedI.subarray(0, I.length), mixedQ = this.mixedQ.subarray(0, I.length);
        if (this.previousI === null && I.length) { mixedI[0] = 0; mixedQ[0] = 0; }
        for (let n = 0; n < I.length; n++) {
            const i = I[n];
            const q = Q[n];
            if (this.previousI !== null) {
                const re = i * this.previousI + q * this.previousQ;
                const im = q * this.previousI - i * this.previousQ;
                const fm = Math.atan2(im, re);
                mixedI[n] = fm * Math.cos(this.mixerPhase);
                mixedQ[n] = fm * Math.sin(this.mixerPhase);
            }
            this.previousI = i;
            this.previousQ = q;
            this.mixerPhase += increment;
            if (this.mixerPhase > 2 * Math.PI) this.mixerPhase -= 2 * Math.PI;
        }
        const mixedAt = timings ? performance.now() : 0;
        const [baseI, baseQ] = this.baseband.resample(mixedI, mixedQ);
        const basebandAt = timings ? performance.now() : 0;
        for (let n = 0; n < baseI.length; n++) this.pushBaseband(baseI[n], baseQ[n]);
        if (timings) {
            timings['RDS Kanalfilter Worker'] = channelAt - start;
            timings['RDS FM + Mischer Worker'] = mixedAt - channelAt;
            timings['RDS Basisbandfilter Worker'] = basebandAt - mixedAt;
            timings['RDS Bit-/Gruppendecoder Worker'] = performance.now() - basebandAt;
            timings['TMC Worker'] = this.tmcMs;
        }
        this.measureTmc = false;
    }

    diagnostics() {
        return { seconds: this.inputSamples / this.sampleRate, groups: this.groups,
            blocks: this.validBlocks, age: this.lastGroupSample === null ? null : (this.sampleCount - this.lastGroupSample) / 19000 };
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
                this.validBlocks++;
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
        const key = `${a}/${b}/${c}/${d}`;
        if (key === this.lastGroupKey && this.sampleCount - this.lastGroupSample < 64) return;
        this.lastGroupKey = key; this.lastGroupSample = this.sampleCount;
        this.groups++;
        const pi = a.toString(16).toUpperCase().padStart(4, '0');
        if (this.pi !== pi) {
            this.ps.fill(' '); this.psMask = 0; this.psCandidate = ''; this.stationName = '';
            this.radioText.reset(); this.radioTextPlus.reset();
        }
        this.pi = pi;
        const type = b >>> 12;
        if (type === 0) {
            const position = (b & 3) * 2;
            this.ps[position] = rdsCharacter(d >>> 8);
            this.ps[position + 1] = rdsCharacter(d & 255);
            this.psMask |= 1 << (b & 3);
            if (this.psMask === 15) {
                const candidate = this.ps.join('').trim();
                // Erst zwei gleiche komplette PS-Zyklen als Speicherschluessel
                // verwenden. Lauftext im PS aendert den erkannten Namen nicht.
                if (!this.stationName && candidate && candidate === this.psCandidate) this.stationName = candidate;
                this.psCandidate = candidate; this.psMask = 0;
            }
        } else if (type === 2) {
            this.radioText.receive(b, c, d);
        }
        this.radioTextPlus.receive(b, c, d);
        const tmcAt = this.measureTmc ? performance.now() : 0;
        this.tmc.receive(a, b, c, d);
        const tmc = this.tmc.read();
        if (this.measureTmc) this.tmcMs += performance.now() - tmcAt;
        // Sender-ECC aus 1A getrennt von einer eigenen TMC-Laenderkennung ausgeben.
        this.onData({ pi: this.pi, ecc: this.tmc.ecc, ps: this.ps.join('').trim(), stationName: this.stationName, ...this.radioText.read(), rtPlusDetected: this.radioTextPlus.group !== null, rtPlus: this.radioTextPlus.read(), tmc, groups: this.groups });
    }
}
