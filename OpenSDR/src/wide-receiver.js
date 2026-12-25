// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { getDemod } from '@jtarrio/signals/demod/modes.js';
import { DemodWBFMStage2 } from '@jtarrio/signals/demod/demod-wbfm.js';
import { getIqResampler, getRealResampler } from '@jtarrio/signals/dsp/resamplers.js';
import { AmEnvelope } from './channel-filter.js';
import { FMDemodulator } from '@jtarrio/signals/dsp/demodulators.js';
import { FrequencyShifter } from '@jtarrio/signals/dsp/filters.js';
import { getPower } from '@jtarrio/signals/dsp/power.js';
import { DigitalPassband } from './digital-passband.js';

export function wideChannel(mode) {
    if (mode.scheme === 'NBFM') return 2*mode.maxF > 25000;
    if (mode.scheme === 'WBFM') return mode.bandwidth > 220000;
    return mode.bandwidth > (mode.scheme === 'USB' || mode.scheme === 'LSB' ? 15000 : 25000);
}

// Die normalen Demodulatoren reduzieren AM, NFM, SSB und CW zuerst auf
// die Audioabtastrate. Bei breiten Kanaelen zuerst die I/Q-Bandbreite
// einstellen. Erst nach der Demodulation darf das Audiosignal schmaler werden.
export class WideReceiver {
    constructor(input, output, mode, options) {
        this.mode = mode;
        const {scheme} = mode;
        this.sideband = scheme === 'USB' || scheme === 'LSB';
        this.width = Math.min(input,scheme === 'NBFM' ? mode.maxF*2 : mode.bandwidth*(this.sideband ? 2 : 1));
        this.shift = new FrequencyShifter(input);
        // Nur wenige feste Zwischenraten, auch bei frei eingegebenen Filterbreiten.
        let rate = 96000;
        while (rate < this.width*1.25) rate *= 2;
        this.rate = rate = Math.min(input,rate);
        if (rate < input) {
            this.channel = getIqResampler(input, rate, {lowPassFrequency:this.width/2,taps:32});
        } else {
            this.filter = new DigitalPassband();
            this.filter.set(input,this.width);
        }
        if (this.sideband || scheme === 'CW') {
            // Der anschliessende Audio-Tiefpass muss unterhalb von Nyquist bleiben.
            this.linear = getDemod(rate,output,{...mode,bandwidth:Math.min(mode.bandwidth,
                output*(this.sideband ? .45 : .9))},options);
            return;
        }
        const stereo = scheme === 'WBFM';
        this.detector = scheme === 'AM' ? new AmEnvelope(rate)
            : new FMDemodulator((stereo ? 75000 : mode.maxF)/rate);
        const destination = stereo ? Math.min(rate,336000) : output;
        if (destination !== rate) this.audio = getRealResampler(rate,destination,{lowPassFrequency:.44*destination,taps:20});
        if (stereo) this.stereo = new DemodWBFMStage2(destination,output,mode,options);
    }
    getMode() { return this.mode; }
    demodulate(I,Q,offset) {
        if (offset) this.shift.inPlace(I,Q,-offset);
        const total = getPower(I,Q);
        if (this.channel) [I,Q] = this.channel.resample(I,Q);
        else this.filter.process(I,Q);
        if (this.linear) return this.linear.demodulate(I,Q,0);
        const snr = total ? getPower(I,Q)/total * (this.rate/this.width) : 0;
        this.detector.demodulate(I,Q,I);
        const left = this.audio ? this.audio.resample(I) : I;
        if (this.stereo) return {...this.stereo.demodulate(left),snr};
        return {left,right:left.slice(),stereo:false,snr};
    }
}
