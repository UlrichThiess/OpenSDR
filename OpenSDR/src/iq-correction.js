// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { RTL_MAX_HZ, frequencyWarning } from './frequency.js';
import { FrequencyShifter } from '@jtarrio/signals/dsp/filters.js';
import { ZoomSpectrum } from './zoom-spectrum.js';
import { Spectrum } from '@jtarrio/signals/demod/spectrum.js';

// DC vor dem Zurueckmischen entfernen. Der echte AM-/CW-Traeger liegt dadurch
// neben der Hardwaremitte und bleibt einschliesslich seiner Seitenbaender erhalten.
export class IqCorrection {
    constructor(rate, offset) {
        this.alpha = -Math.expm1(-2 * Math.PI * 40 / rate);
        this.offset = offset;
        this.meanI = 0;
        this.meanQ = 0;
        this.shifter = new FrequencyShifter(rate);
    }

    process(I, Q) {
        let meanI = this.meanI, meanQ = this.meanQ;
        for (let n = 0; n < I.length; n++) {
            meanI += this.alpha * (I[n] - meanI);
            meanQ += this.alpha * (Q[n] - meanQ);
            I[n] -= meanI;
            Q[n] -= meanQ;
        }
        this.meanI = meanI;
        this.meanQ = meanQ;
        if (this.offset) this.shifter.inPlace(I, Q, this.offset);
    }
}

export class DcCorrectedSource {
    constructor(source, getOffset = rate => rate / 32, getMaximum = () => RTL_MAX_HZ, preserveCarrier = () => false) {
        this.preserveCarrier = preserveCarrier;
        this.getMaximum = getMaximum;
        this.getOffset = getOffset;
        this.source = source;
        this.rate = 1024000;
        this.frequency = null;
        this.tunings = new Map();
        this.current = null;
        this.correction = null;
    }

    async setSampleRate(rate) {
        if (this.frequency !== null && this.source.setRateAndFrequency) {
            const hardware = this.tunerFrequency(this.frequency,rate);
            this.rate = await this.source.setRateAndFrequency(rate,hardware);
            this.remember(hardware,this.frequency);
        } else {
            this.rate = await this.source.setSampleRate(rate);
            if (this.frequency !== null) await this.setCenterFrequency(this.frequency);
        }
        return this.rate;
    }

    tunerFrequency(frequency,rate) {
        let offset = this.getOffset(rate);
        // Nicht ueber die obere Bandgrenze oder die Direct-Sampling-Grenze
        // der unterstuetzten R8xx-Tuner hinweg abstimmen.
        const maximum = this.getMaximum();
        if (frequency > maximum) throw new RangeError(frequencyWarning(maximum));
        const upper = maximum === RTL_MAX_HZ && frequency < 28800000 ? 28800000 : maximum;
        if (frequency + offset >= upper) offset = -offset;
        return frequency + offset;
    }

    async setCenterFrequency(frequency) {
        const hardware = await this.source.setCenterFrequency(this.tunerFrequency(frequency,this.rate));
        this.remember(hardware,frequency);
        return frequency;
    }

    remember(hardware,frequency) {
        const last = this.tunings.get(hardware);
        if (this.frequency === frequency && last === this.current && last?.rate === this.rate) return;
        this.frequency = frequency;
        this.tunings.set(hardware, { frequency, rate: this.rate, offset: hardware - frequency });
        // Bereits laufende USB-Lesevorgaenge koennen noch den alten Block liefern.
        if (this.tunings.size > 8) this.tunings.delete(this.tunings.keys().next().value);
    }

    async setParameter(name, value) {
        if (name === 'iq_offset_mode' || name === 'hardware_bandwidth') {
            if (this.frequency !== null) await this.setCenterFrequency(this.frequency);
            return value;
        }
        // Beim Wechsel auf High-Z auch den Hardwareversatz vor der USB-Konfiguration anpassen.
        if (name === 'rsp_config' && this.frequency !== null && this.frequency + this.getOffset(this.rate) >= this.getMaximum()) {
            await this.setCenterFrequency(this.frequency);
        }
        const result = await this.source.setParameter(name, value);
        this.current = null;
        return result;
    }

    async startReceiving() {
        this.current = null;
        return this.source.startReceiving();
    }

    async readSamples(length) {
        const block = await this.source.readSamples(length);
        const tuning = this.tunings.get(block.frequency);
        if (!tuning) throw new Error('IQ block has no matching tuning');
        if (this.current !== tuning) {
            this.current = tuning;
            this.correction = new IqCorrection(tuning.rate, tuning.offset);
        }
        // Bei voller Anzeigebreite kann kein ZF-Versatz frei bleiben. Dann
        // darf der DC-Sperrfilter den echten Traeger in der Mitte nicht entfernen.
        if (tuning.offset || !this.preserveCarrier()) this.correction.process(block.I, block.Q);
        return { ...block, frequency: tuning.frequency, data: { ...block.data, iqOffset: tuning.offset / tuning.rate } };
    }

    close() { return this.source.close(); }
}

export class CorrectedSpectrum extends Spectrum {
    zoom = new ZoomSpectrum();
    sampleVersion = 0;
    sampleTime = 0;
    sampleRate = 0;
    setSampleRate(rate) {
        super.setSampleRate(rate);
        this.sampleRate = rate;
    }
    receiveSamples(block) {
        if (!block.I.length || !block.Q.length) return;
        this.frameRate = this.sampleRate;
        this.offset = block.data?.iqOffset || 0;
        super.receiveSamples(block);
        if (this.view) {
            const { span, offset } = this.view();
            this.zoom.receive(block, this.sampleRate, this.size, span, offset);
        }
        this.sampleVersion++;
        // Nur tatsaechlich empfangene IQ-Zeit in Millisekunden fortschreiben.
        if (this.sampleRate > 0) this.sampleTime += block.I.length / this.sampleRate * 1000;
    }

    getSpectrum(values) {
        super.getSpectrum(values);
        // Beim digitalen Verschieben umgebrochene Randfrequenzen nicht unter
        // einer falschen Frequenz in Spektrum oder Wasserfall darstellen.
        const middle = values.length / 2;
        const bins = Math.ceil(Math.abs(this.offset || 0) * values.length);
        if (bins) values.fill(-Infinity, this.offset > 0 ? middle : middle - bins, this.offset > 0 ? middle + bins : middle);
    }
}
