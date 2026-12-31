import { getIqResampler } from '@jtarrio/signals/dsp/resamplers.js';
import { IqFIRFilter } from '@jtarrio/signals/dsp/filters.js';
import { ChannelFilter } from '../channel-filter.js';

// Komplexes Basisband erhalten. Keine AM-Demodulation oder NF-Filterung.
export class DrmChannel {
    constructor(rate) {
        if (rate !== 48000) this.resampler = getIqResampler(rate,48000,{legacyTaps:151});
        this.filter = new ChannelFilter(IqFIRFilter,48000,151);
    }
    process({I,Q},width) {
        if (this.resampler) [I,Q] = this.resampler.resample(I,Q);
        this.filter.set(Math.min(22000,(width || 10000)/2));
        this.filter.inPlace(I,Q);
        return {left:I.slice(), right:Q.slice(), drm:true};
    }
}
