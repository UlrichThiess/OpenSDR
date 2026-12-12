import { ReceiverAudio } from './receiver.js';
import { RdsDecoder } from './rds.js';
import { AudioFilterProcessor } from './audio-filter.js';

// Dieselben Decoder und Filter wie bisher, ohne DOM oder AudioContext.
export class AnalogCore {
    process({ block, config, measure = false }) {
        const now = () => performance.now(), start = measure ? now() : 0;
        this.measuring = measure; this.filterMs = 0; this.copyMs = 0;
        const reset = JSON.stringify([config.rate, config.outputRate, config.reset, config.audioGeneration]);
        if (reset !== this.resetKey) {
            this.resetKey = reset;
            this.rds = new RdsDecoder(data => this.messages.push(structuredClone(data)));
            this.rds.setSampleRate(config.rate);
            this.filter = new AudioFilterProcessor(config.outputRate, config.filter);
            this.audio = new ReceiverAudio(config.controls, {
                sampleRate: config.outputRate,
                play: (left, right) => {
                    const start = this.measuring ? performance.now() : 0;
                    const [l, r] = this.filter.process(left, right);
                    const filtered = this.measuring ? performance.now() : 0;
                    // Bibliothekspools nicht durch Transferieren ihrer Buffer abtrennen.
                    this.pcm = { left: l.slice(), right: r.slice() };
                    if (this.measuring) { this.filterMs += filtered - start; this.copyMs += performance.now() - filtered; }
                }
            });
            this.audio.setSampleRate(config.rate);
            this.controlsKey = JSON.stringify(config.controls);
        }
        const controls = JSON.stringify(config.controls);
        if (controls !== this.controlsKey) { this.audio.configureAudio(config.controls); this.controlsKey = controls; }
        this.audio.setMode(config.mode);
        this.rds.setEnabled(config.rdsEnabled);
        this.filter.set(config.filter);
        this.messages = []; this.pcm = null;
        const configured = measure ? now() : 0;
        const rdsTimings = measure ? {} : null;
        this.rds.receiveSamples(block, rdsTimings);
        const decoded = measure ? now() : 0;
        this.audio.receiveSamples(block);
        const finished = measure ? now() : 0;
        return { ...this.pcm, messages: this.messages, stationName: this.rds.stationName, diagnostics: this.rds.diagnostics(),
            timings: measure ? { 'Konfiguration Worker': configured - start, 'RDS Worker': decoded - configured,
                ...rdsTimings, 'Audiofilter Worker': this.filterMs, 'Audio-Kopie Worker': this.copyMs,
                'Demodulation Worker': Math.max(0, finished - decoded - this.filterMs - this.copyMs),
                'Demodulation + Audiofilter Worker': finished - decoded, 'IQ-Verarbeitung Worker': finished - start } : null };
    }
}
