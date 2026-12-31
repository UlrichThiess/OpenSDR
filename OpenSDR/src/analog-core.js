import { DrmChannel } from './drm/channel.js';
import { DmrDecoder } from './dmr/decoder.js';
import { dgnssTone } from './dgnss/decoder.js';
import { dcfTone } from './dcf77/decoder.js';
import { rttyTone } from './rtty.js';
import { ReceiverAudio } from './receiver.js';
import { RdsDecoder } from './rds.js';
import { AudioFilterProcessor } from './audio-filter.js';

// Dieselben Decoder und Filter wie bisher, ohne DOM oder AudioContext.
export class AnalogCore {
    process({ block, config, measure = false }) {
        const now = () => performance.now(), start = now();
        if (config.mode.drm) {
            const key = JSON.stringify([config.rate,config.reset,block.frequency,config.gaps]);
            const restart = key !== this.drmKey;
            if (restart) this.drm = new DrmChannel(config.rate);
            this.drmKey = key;
            this.resetKey = null;
            const iq = this.drm.process(block,config.mode.bandwidth);
            return { ...iq, restart, workMs:now()-start };
        }
        this.drm = this.drmKey = null;
        this.measuring = measure; this.filterMs = 0; this.copyMs = 0;
        const tone = config.mode.dgnss ? dgnssTone : config.mode.dcf77 ? dcfTone : config.mode.rtty ? rttyTone : null;
        const controls = tone ? { ...config.controls, 'cw-tone':tone } : config.controls;
        const reset = JSON.stringify([config.rate, config.outputRate, config.reset, config.audioGeneration]);
        if (reset !== this.resetKey) {
            this.resetKey = reset;
            this.dmr=null;
            this.rds = new RdsDecoder(data => this.messages.push(structuredClone(data)));
            this.rds.setSampleRate(config.rate, config.mode.scheme === 'WBFM' ? config.mode.bandwidth : undefined);
            this.filter = new AudioFilterProcessor(config.outputRate, config.filter);
            this.audio = new ReceiverAudio(controls, {
                sampleRate: config.outputRate,
                play: (left, right) => {
                    const start = this.measuring ? performance.now() : 0;
                    // Den FM-Diskriminator vor dem Audiofilter auswerten. Nur
                    // dekodierte Sprache oder Stille an die Lautsprecher geben.
                    if (this.dmr) left=right=this.dmr.process(left,this.dmrSlot);
                    const [l, r] = this.filter.process(left, right);
                    const filtered = this.measuring ? performance.now() : 0;
                    // Bibliothekspools nicht durch Transferieren ihrer Buffer abtrennen.
                    this.pcm = { left: l.slice(), right: r.slice() };
                    if (this.measuring) { this.filterMs += filtered - start; this.copyMs += performance.now() - filtered; }
                }
            });
            this.audio.setSampleRate(config.rate);
            this.controlsKey = JSON.stringify(controls);
        }
        const key = JSON.stringify(controls);
        if (key !== this.controlsKey) { this.audio.configureAudio(controls); this.controlsKey = key; }
        if (config.mode.dmr) {
            if (!this.dmr || this.frequency!==block.frequency || this.gaps!==config.gaps) {
                this.dmr=new DmrDecoder(config.outputRate);
                this.frequency=block.frequency;
                this.gaps=config.gaps;
            }
            this.dmrSlot=config.dmrSlot;
        } else this.dmr=null;
        this.audio.setMode(config.mode);
        if (config.mode.scheme === 'WBFM') this.rds.setBandwidth(config.mode.bandwidth ?? 150000);
        this.rds.setEnabled(config.rdsEnabled);
        this.filter.set(config.filter);
        this.messages = []; this.pcm = null;
        const configured = measure ? now() : 0;
        const rdsTimings = measure ? {} : null;
        this.rds.receiveSamples(block, rdsTimings);
        const decoded = measure ? now() : 0;
        this.audio.receiveSamples(block);
        const finished = now();
        return { ...this.pcm, ...(this.dmr && {dmr:this.dmr.events}), workMs: finished - start, messages: this.messages, stationName: this.rds.stationName, diagnostics: this.rds.diagnostics(),
            timings: measure ? { 'Konfiguration Worker': configured - start, 'RDS Worker': decoded - configured,
                ...rdsTimings, 'Audiofilter Worker': this.filterMs, 'Audio-Kopie Worker': this.copyMs,
                'Demodulation Worker': Math.max(0, finished - decoded - this.filterMs - this.copyMs),
                'Demodulation + Audiofilter Worker': finished - decoded, 'IQ-Verarbeitung Worker': finished - start } : null };
    }
}
