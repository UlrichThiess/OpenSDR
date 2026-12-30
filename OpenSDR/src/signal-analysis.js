import { isFtMode } from './ft8/modes.js';
import { FFT } from '@jtarrio/signals/dsp/fft.js';
import { getIqResampler } from '@jtarrio/signals/dsp/resamplers.js';

// Aufnahmen im Worker begrenzen. Auch bei 10 MS/s bleiben es maximal
// vier Millionen komplexe Abtastwerte (16 MB als Stereo-PCM).
export function capturePlan({ inputHz, mode, bandwidthHz, source }) {
    const kiwi = source === 'kiwi';
    if (!Number.isFinite(inputHz) || inputHz < 1 || (!kiwi && !Number.isInteger(inputHz))) throw Error('rate');
    if (!Number.isFinite(bandwidthHz) || bandwidthHz <= 0) throw Error('bandwidth');
    const digital = mode === 'DAB' || mode === 'DVB' || mode === 'ADS-B' || mode === 'AIS';
    const minimum = Math.max(48000, bandwidthHz * (mode === 'USB' || mode === 'WFAX' || mode === 'SSTV' || isFtMode(mode) || mode === 'LSB' ? 3 : 1.6));
    let factor = kiwi || digital ? 1 : Math.max(1,Math.floor(inputHz/minimum));
    // Nur I/Q dezimieren. KiwiSDR meldet den tatsaechlichen Audiotakt
    // auch mit Nachkommastellen. Bis zum WAV-Export unveraendert lassen.
    while (factor > 1 && inputHz % factor) factor--;
    const rate = inputHz/factor;
    const frames = Math.min(4000000, Math.floor(rate*20));
    return { rate, frames, factor, kiwi, digital, seconds:frames/rate };
}

export class SignalRecording {
    constructor(config) {
        this.config = config;
        this.plan = capturePlan(config);
        const { frames, rate, factor, kiwi, digital, seconds } = this.plan;
        if (factor > 1) this.decimator = getIqResampler(config.inputHz,rate,{lowPassFrequency:rate*.4,taps:25});
        this.I = new Float32Array(frames);
        this.Q = kiwi ? null : new Float32Array(frames);
        this.audio = !kiwi && !digital ? new Float32Array(Math.ceil(config.audioHz*seconds)) : null;
        this.count = this.audioCount = 0;
        this.gaps = [];
    }
    append({ I, Q, audio, gap }) {
        if (audio) {
            if (this.audio) {
                const part = audio.subarray(0,this.audio.length-this.audioCount);
                this.audio.set(part,this.audioCount);
                this.audioCount += part.length;
            }
            return;
        }
        if (!I?.length || (this.Q && Q?.length !== I.length)) throw Error('samples');
        if (gap) this.gaps.push(this.count);
        if (this.decimator) [I,Q] = this.decimator.resample(I,Q);
        const size = Math.min(this.I.length-this.count,I.length);
        this.I.set(I.subarray(0,size),this.count);
        this.Q?.set(Q.subarray(0,size),this.count);
        this.count += size;
    }
    get complete() { return this.count === this.I.length; }
}

// Frequenzachse fuer I/Q von -Fs/2 bis +Fs/2, bei Kiwi nur positive
// Audiofrequenzen. Die Zeitachse laeuft von oben nach unten.
export function signalSpectrum({ I, Q, plan }) {
    const size = 2048, width = Q ? size : size/2, height = I.length <= size ? 1 : 400;
    // Bei sehr kurzem Mitschnitt nur die FFT mit Nullen auffuellen.
    const span = Math.min(size,I.length);
    const fft = FFT.ofLength(size);
    const real = new Float32Array(size), imag = new Float32Array(size);
    const window = Float32Array.from({length:span},(_,i)=>span < 3 ? 1 : .5-.5*Math.cos(2*Math.PI*i/(span-1)));
    const power = new Float64Array(width), levels = new Float32Array(width*height);
    const binHz = plan.rate/size, startHz = Q ? -plan.rate/2 : 0;
    const db = p => 10*Math.log10(Math.max(1e-30,p));
    let peak = 0;
    for (let y=0;y<height;y++) {
        const pos = height === 1 ? 0 : Math.round(y*(I.length-size)/(height-1));
        for (let i=0;i<span;i++) {
            real[i] = I[pos+i]*window[i];
            imag[i] = Q ? Q[pos+i]*window[i] : 0;
        }
        const [r,j] = fft.transform(real,imag);
        for (let x=0;x<width;x++) {
            const k = Q ? (x+size/2)%size : x;
            const p = r[k]**2+j[k]**2;
            power[x] += p;
            peak = Math.max(peak,p);
            levels[y*width+x] = db(p);
        }
    }
    const max = Math.max(...power);
    const peakDb = db(peak);
    for (let i=0;i<levels.length;i++) levels[i] -= peakDb;
    const average = power.map(p => db(p)-db(max));
    const peaks = [];
    for (let i=1;i<width-1;i++) {
        if (power[i] > power[i-1] && power[i] >= power[i+1] && average[i] >= -60) peaks.push(i);
    }
    peaks.sort((a,b) => power[b]-power[a]);
    const strongest = peaks.slice(0,8).map(i => ({ hz:startHz+i*binHz, dB:Number(average[i].toFixed(2)) }));
    const rows = [Q ? 'offset_Hz,mean_power_dB_relative' : 'audio_Hz,mean_power_dB_relative'];
    for (let i=0;i<width;i++) rows.push((startHz+i*binHz)+','+average[i].toFixed(3));
    return { width, height, levels, startHz, binHz, strongest, csv:rows.join('\n')+'\n' };
}

// Luecken veraendern die Taktphase. Nur den laengsten zusammenhaengenden
// Teil der Aufnahme auswerten, ohne Daten in der ZIP-Datei zu kuerzen.
export function measureTracks({plan,config,I,Q,count,audio,audioCount,gaps},analyze) {
    if (plan.digital) return null;
    try {
        let start = 0, end = 0, last = 0;
        for (const pos of [...gaps,count]) {
            if (pos-last>end-start) { start = last; end = pos; }
            last = pos;
        }
        if (audioCount) {
            const ratio = config.audioHz/plan.rate;
            const part = audio.subarray(Math.round(start*ratio),gaps.length ? Math.min(audioCount,Math.round(end*ratio)) : audioCount);
            const result = analyze(part,config.audioHz);
            if (result) return result;
        }
        return analyze(I.subarray(start,end),plan.rate,Q?.subarray(start,end));
    } catch (error) {
        // Optionale Messung darf den Download nicht verhindern.
        console.warn('OpenSDR',analyze.name,error);
        return null;
    }
}
