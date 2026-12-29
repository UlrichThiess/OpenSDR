// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { FrequencyShifter, IqFIRFilter, FIRFilter, AGC } from '@jtarrio/signals/dsp/filters.js';
import { FMDemodulator, SSBDemodulator, Sideband } from '@jtarrio/signals/dsp/demodulators.js';
import { getIqResampler } from '@jtarrio/signals/dsp/resamplers.js';
import { getPower } from '@jtarrio/signals/dsp/power.js';
import { wfaxSpan } from './wfax/channels.js';
import { AmEnvelope, ChannelFilter } from './channel-filter.js';

// Bei sehr schmalen Filtern darf die FM-Pegelnormierung das Rauschen
// nicht mit dem Kehrwert einer beliebig kleinen Breite verstaerken.
const audioDeviation = mode => Math.max(1500, mode.maxF);

// Bei SSB erst das Seitenband waehlen, sonst vor dem Demodulator filtern.
export class NarrowReceiver {
    constructor(input, output, mode, options) {
        this.rate = output;
        this.shift = new FrequencyShifter(input);
        this.resampler = getIqResampler(input, output, {legacyTaps:151});
        const scheme = mode.scheme;
        const ssb = !mode.wfax && (scheme === 'USB' || scheme === 'LSB');
        this.filter = new ChannelFilter(ssb ? FIRFilter : IqFIRFilter, output, scheme === 'CW' ? 351 : 151);
        if (ssb) {
            this.sideband = new SSBDemodulator(scheme === 'USB' ? Sideband.Upper : Sideband.Lower, 351);
            this.agc = new AGC(output, 3);
        } else if (scheme === 'CW' || mode.wfax) {
            this.tone = new FrequencyShifter(output);
            this.pitch = options?.toneFrequency ?? 600;
            this.agc = new AGC(output, mode.wfax ? 3 : 10);
        } else if (scheme === 'AM') {
            this.detector = new AmEnvelope(output);
        } else {
            // Der FM-Hub bestimmt auch die Lautstaerke. Den Pegel bei einer
            // neuen Breite sanft bis zum neuen Wert nachfuehren.
            this.deviation = audioDeviation(mode);
            this.detector = new FMDemodulator(this.deviation/output);
        }
        this.setMode(mode);
    }
    getMode() { return this.mode; }
    setMode(mode) {
        if (this.deviation && this.deviation !== audioDeviation(mode)) {
            const deviation = audioDeviation(mode);
            this.gain = (this.gain ?? 1) * deviation/this.deviation;
            this.deviation = deviation;
            this.detector.setMaxDeviation(deviation/this.rate);
            this.remaining = Math.ceil(this.rate * .006);
        }
        this.mode = mode;
        this.width = mode.scheme === 'NBFM' ? mode.maxF*2 : mode.bandwidth;
        // WFAX um die Bildmitte auf I/Q filtern, anschliessend die
        // USB-Audiotoene fuer Wiedergabe und Decoder wiederherstellen.
        if (mode.wfax) this.pitch = wfaxSpan(0,this.width).low + this.width/2;
        this.filter.set(this.sideband ? this.width : this.width/2);
    }
    demodulate(I, Q, offset) {
        this.shift.inPlace(I, Q, -offset - (this.mode.wfax ? this.pitch : 0));
        [I, Q] = this.resampler.resample(I, Q);
        const total = getPower(I, Q);
        if (this.sideband) {
            this.sideband.demodulate(I, Q, I);
            this.filter.inPlace(I);
        } else this.filter.inPlace(I, Q);
        const snr = total ? getPower(I, this.sideband ? I : Q)/total * (this.rate/this.width) : 0;
        if (this.tone) this.tone.inPlace(I, Q, this.pitch);
        this.detector?.demodulate(I, Q, I);
        if (this.remaining) {
            const count = Math.min(this.remaining, I.length);
            const step = (1-this.gain)/this.remaining;
            for (let i = 0; i < count; i++) I[i] *= this.gain + (i+1)*step;
            this.remaining -= count;
            this.gain = this.remaining ? this.gain + count*step : 1;
        }
        this.agc?.inPlace(I);
        Q.set(I);
        return {left:I, right:Q, stereo:false, snr};
    }
}
