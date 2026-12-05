// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { dabChannels } from './dab.js';
import { DabSpectrumProbe } from './dab-spectrum.js';

export function normalizeDabChannels(value) {
    if (!Array.isArray(value)) return null; // Noch kein Suchlauf: alle Kanaele zeigen.
    return dabChannels.filter(channel => value.includes(channel.hz)).map(channel => channel.hz);
}

// Schnellsuche: DAB-Synchronisation genuegt. Programmtabellen erst beim Empfang laden.
export class DabScanner {
    constructor({ tune, onProgress = () => {}, channels = dabChannels, dwell = 500,
        now = () => performance.now(), setTimer = setTimeout, clearTimer = clearTimeout }) {
        // Browser-Timer duerfen nicht mit der Scanner-Instanz als this aufgerufen werden.
        Object.assign(this, { tune, onProgress, channels, dwell, now,
            setTimer: (fn, delay) => setTimer(fn, delay), clearTimer: id => clearTimer(id) });
        this.run = null; this.waiting = null;
    }
    get active() { return this.run !== null; }
    needsSpectrum(frequency) { return !!this.waiting && !this.run?.cancelled && this.waiting.frequency === frequency && !this.waiting.probe.done; }
    observeSpectrum(spectrum, frequency, seconds) {
        if (!this.needsSpectrum(frequency)) return;
        const wait = this.waiting;
        if (wait.probe.observe(spectrum, seconds) === 'empty') wait.finish(false);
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
        if (this.now() >= wait.deadline) { wait.finish(false); return; }
        if (data.reset) { wait.probe = new DabSpectrumProbe(); return; }
        // Der Lock prueft DAB-Nullsymbol und Phasenreferenz, nicht nur den Pegel.
        // Keine Ensemble-ID, fertige Senderliste oder Mindestzahl FIC-Bloecke abwarten.
        if (data.quality?.locked || data.quality?.fibsOk > 0) wait.finish(true);
    }
    async start() {
        if (this.active) throw new Error('DAB scan already running');
        const run = this.run = { cancelled: false, error: null, found: [] };
        const cancelled = new Promise(resolve => { run.abort = resolve; });
        try {
            for (const [index, channel] of this.channels.entries()) {
                if (run.cancelled) break;
                const deadline = this.now() + this.dwell;
                this.onProgress({ channel, index: index + 1, total: this.channels.length, found: run.found.length });
                // Erst nach abgeschlossenem Tuning Daten der neuen Worker-Generation auswerten.
                await Promise.race([this.tune(channel.hz), cancelled]);
                if (run.cancelled) break;
                // USB-Tuning gehoert zum Zeitbudget. Langsame Hardware niemals parallel abstimmen.
                const remaining = deadline - this.now();
                if (remaining <= 0) continue;
                const found = await new Promise(resolve => {
                    const wait = { frequency: channel.hz, deadline, probe: new DabSpectrumProbe() };
                    wait.finish = value => {
                        if (this.waiting !== wait) return;
                        this.clearTimer(wait.timer); this.waiting = null; resolve(value);
                    };
                    this.waiting = wait;
                    wait.timer = this.setTimer(() => wait.finish(false), remaining);
                });
                if (found) run.found.push(channel.hz);
            }
            return { status: run.error ? 'error' : run.cancelled ? 'cancelled' : 'complete', channels: run.found, error: run.error };
        } catch (error) { return { status: 'error', channels: run.found, error }; }
        finally { this.waiting?.finish(false); this.run = null; }
    }
}
