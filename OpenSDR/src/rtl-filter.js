// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { RtlSource } from '@jtarrio/webrtlsdr/radio.js';
import { rtlFilters } from './hardware-bandwidth.js';

// Web RTL-SDR 3.0.7 verwendet eine feste ZF von 3,57 MHz. Den Versatz nur
// fuer diese Tunerinstanz auf PLL und digitalen Abwaertsmischer anwenden.
export class FilteredRtlSource extends RtlSource {
    constructor(rtl, getWidth) {
        super(rtl);
        const tuner = rtl.tuner;
        if (tuner.i2c !== 0x34) return;
        const tune = tuner.setFrequency.bind(tuner), open = tuner.open.bind(tuner);
        const original = tuner.getIntermediateFrequency();
        let intermediate = original, applied;
        tuner.getIntermediateFrequency = () => intermediate;
        // Nach Direct Sampling initialisiert der Treiber alle Register neu.
        tuner.open = async () => { applied = undefined; await open(); };
        tuner.setFrequency = async frequency => {
            const width = getWidth();
            const preset = rtlFilters.find(row => row[0]*1000 === width);
            if (!preset) throw new RangeError('Ungültige RTL-SDR-Bandbreite.');
            // setFrequency wird nur bei aktivem Tuner mit offenem I2C-Bus aufgerufen.
            if (applied !== width) {
                const [,khz,low,high,extension=0] = preset;
                await tuner._writeRegMask(0x0a,low,0x0f);
                await tuner._writeRegMask(0x0b,high,0xef);
                await tuner._writeRegMask(0x1e,extension,0x60);
                intermediate = khz*1000;
                await rtl._setIfFrequency(intermediate);
                applied = width;
            }
            const delta = intermediate-original;
            return (await tune(frequency+delta))-delta;
        };
    }
}
