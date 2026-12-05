// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { dabChannels } from './dab.js';
import { DabSpectrumProbe } from './dab-spectrum.js';

export function normalizeDabChannels(value) {
    if (!Array.isArray(value)) return null; // Noch kein Suchlauf: alle Kanaele zeigen.
    return dabChannels.filter(channel => value.includes(channel.hz)).map(channel => channel.hz);
}

// Ein Kanal gilt erst mit CRC-geprueften FIC-Bloecken und Ensemble-ID als gefunden.
export class DabScanner {
    constructor({ tune, onProgress = () => {}, channels = dabChannels, dwell = 3000, extended = 7000,
        setTimer = setTimeout, clearTimer = clearTimeout }) {
        // Browser-Timer duerfen nicht mit der Scanner-Instanz als this aufgerufen werden.
        Object.assign(this, { tune, onProgress, channels, dwell, extended,
            setTimer: (fn, delay) => setTimer(fn, delay), clearTimer: id => clearTimer(id) });
        this.run = null; this.waiting = null;
    }
    get active() { return this.run !== null; }
    needsSpectrum(frequency) { return !!this.waiting && !this.run?.cancelled && this.waiting.frequency === frequency && !this.waiting.probe.done && !this.waiting.extended; }
    observeSpectrum(spectrum, frequency, seconds) {
        if (!this.needsSpectrum(frequency)) return;
        const wait = this.waiting;
        if (wait.probe.observe(spectrum, seconds) === 'empty' && !wait.extended) wait.finish(false);
    }
    cancel() {
        if (!this.run) return;
        this.run.cancelled = true;
        this.run.abort();
        this.waiting?.finish(false);
    }
    fail(error) { if (this.run) this.run.error = error; this.cancel(); }
    receive(data) {
        const wait = this.waiting;
        if (!wait || this.run?.cancelled) return;
        if (data.error) { this.fail(new Error(data.error)); return; }
        if (data.reset) { wait.ensemble = false; wait.good = 0; wait.probe = new DabSpectrumProbe(); return; }
        if (Number.isInteger(data.ens?.id)) wait.ensemble = true;
        if (data.quality) {
            wait.good = data.quality.fibsOk || 0;
            if (data.quality.locked || wait.good) wait.extended = true;
        }
        if (wait.ensemble && wait.good >= 3) wait.finish(true);
    }
    async start() {
        if (this.active) throw new Error('DAB scan already running');
        const run = this.run = { cancelled: false, error: null, found: [] };
        const cancelled = new Promise(resolve => { run.abort = resolve; });
        try {
            for (const [index, channel] of this.channels.entries()) {
                if (run.cancelled) break;
                this.onProgress({ channel, index: index + 1, total: this.channels.length, found: run.found.length });
                // Erst nach abgeschlossenem Tuning Daten der neuen Worker-Generation auswerten.
                await Promise.race([this.tune(channel.hz), cancelled]);
                if (run.cancelled) break;
                const found = await new Promise(resolve => {
                    const wait = { ensemble: false, good: 0, extended: false, frequency: channel.hz, probe: new DabSpectrumProbe() };
                    wait.finish = value => {
                        if (this.waiting !== wait) return;
                        this.clearTimer(wait.timer); this.waiting = null; resolve(value);
                    };
                    this.waiting = wait;
                    wait.timer = this.setTimer(() => {
                        if (wait.extended) wait.timer = this.setTimer(() => wait.finish(false), this.extended - this.dwell);
                        else wait.finish(false);
                    }, this.dwell);
                });
                if (found) run.found.push(channel.hz);
            }
            return { status: run.error ? 'error' : run.cancelled ? 'cancelled' : 'complete', channels: run.found, error: run.error };
        } catch (error) { return { status: 'error', channels: run.found, error }; }
        finally { this.waiting?.finish(false); this.run = null; }
    }
}
