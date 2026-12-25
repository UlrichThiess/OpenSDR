// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { DemodWBFMStage2 } from '@jtarrio/signals/demod/demod-wbfm.js';
import { ChannelFilter } from './channel-filter.js';
import { FrequencyShifter, IqFFTFilter, IqFIRFilter } from '@jtarrio/signals/dsp/filters.js';
import { getIqResampler } from '@jtarrio/signals/dsp/resamplers.js';
import { FMDemodulator } from '@jtarrio/signals/dsp/demodulators.js';
import { getPower } from '@jtarrio/signals/dsp/power.js';

// Die Empfangsbreite betrifft den I/Q-Kanal vor dem FM-Diskriminator.
// Frequenzhub, Stereodecoder und Deemphasis bleiben beim Ziehen unveraendert.
export class WfmReceiver {
    constructor(rate, outputRate, mode, options) {
        this.rate = Math.min(rate, 336000);
        this.shift = new FrequencyShifter(rate);
        if (rate !== this.rate) this.resampler = getIqResampler(rate, this.rate, { legacyTaps:151 });
        this.filter = new ChannelFilter(options?.useFftFilter ? IqFFTFilter : IqFIRFilter, this.rate, 151);
        this.fm = new FMDemodulator(75000 / this.rate);
        this.audio = new DemodWBFMStage2(this.rate, outputRate, mode, options);
        this.setMode(mode);
    }
    getMode() { return this.mode; }
    setMode(mode) {
        this.mode = mode;
        this.audio.setMode(mode);
        const width = mode.bandwidth ?? 150000;
        if (width === this.width) return;
        this.width = width;
        this.filter.set(width / 2);
    }
    demodulate(I, Q, offset) {
        if (offset) this.shift.inPlace(I, Q, -offset);
        if (this.resampler) [I, Q] = this.resampler.resample(I, Q);
        const total = getPower(I, Q);
        this.filter.inPlace(I, Q);
        const snr = total ? getPower(I, Q) / total * (this.rate / this.width) : 0;
        this.fm.demodulate(I, Q, I);
        const audio = this.audio.demodulate(I);
        audio.snr = snr;
        return audio;
    }
}
