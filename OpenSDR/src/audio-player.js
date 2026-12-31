import { consoleDiagnostics } from './console-diagnostics.js';
// Copyright (c) 2026 Ulrich Thiess. MIT (siehe LICENSE-MIT.txt).
// Jeder neue Block beginnt am ENDE des vorherigen, auch bei wechselnder Laenge.
// Die Fremdbibliotheken bleiben unveraendert.
export class BufferedAudioPlayer {
    constructor(createContext = () => new AudioContext({ sampleRate: 48000, latencyHint: 'playback' }), diagnostics = () => null, log = consoleDiagnostics) {
        this.diagnostics = diagnostics; this.log = log;
        this.createContext = createContext; this.sampleRate = 48000;
        this.context = null; this.output = null; this.sources = new Set();
        this.volume = 0; this.muted = false; this.active = false; this.nextAt = null;
        this.targetBuffer = .12; this.maxBuffer = .8;
        this.generation = 0;
    }
    setDigital(digital) {
        // DRM liefert jeweils einen kompletten Superframe (1,2 s).
        this.maxBuffer = digital === 'DRM' ? 4 : .8;
        const target = digital === 'DRM' ? .45 : digital ? .3 : .12;
        if (target !== this.targetBuffer) { this.targetBuffer = target; this.reset(); }
    }
    start() {
        this.active = true;
        if (!this.context || this.context.state === 'closed') {
            this.context = this.createContext();
            this.output = this.context.createGain();
            this.updateGain();
            this.output.connect(this.context.destination);
            this.context.onstatechange = () => {
                // Nach Unterbrechungen niemals alte Audio-Bloecke nachspielen.
                const state = this.context?.state;
                if (this.active && state !== 'running') {
                    this.interrupted = true; this.log.warn('audio-context', 'Audioausgabe vom Browser unterbrochen.', { state });
                } else if (this.active && this.interrupted) {
                    this.interrupted = false; this.log.info('audio-resumed', 'Audioausgabe wieder aktiv.');
                }
                if (state !== 'running') this.reset();
            };
        }
        return this.resume();
    }
    resume() {
        if (!this.active || !this.context || this.context.state === 'running') return Promise.resolve();
        this.reset();
        return this.context.resume();
    }
    play(left, right = left) {
        const context = this.context;
        if (!this.active || !context || context.state !== 'running') return;
        const length = Math.min(left.length, right.length);
        if (!length) return;
        const now = context.currentTime, duration = length / this.sampleRate;
        const diagnostics = this.diagnostics();
        const aheadMs = this.nextAt === null ? null : (this.nextAt - now) * 1000;
        const reason = this.nextAt === null ? 'Audio-Pufferstarts' : this.nextAt < now ? 'Audio-Puffer leer'
            : this.nextAt < now + .005 ? 'Audio-Puffer knapp' : this.nextAt + duration > now + this.maxBuffer ? 'Audio-Rueckstau verworfen' : null;
        if (reason && reason !== 'Audio-Pufferstarts') {
            this.log.warn('audio-buffer', reason, { aheadMs: Math.round(aheadMs), blockMs: Math.round(duration * 1000), sampleRate: this.sampleRate });
        }
        if (diagnostics?.active) {
            for (const name of ['Audio-Pufferstarts', 'Audio-Puffer leer', 'Audio-Puffer knapp', 'Audio-Rueckstau verworfen']) diagnostics.count(name, name === reason ? 1 : 0);
            if (this.nextAt !== null) diagnostics.sample('Audio-Vorlauf vor Block', aheadMs, 'ms');
            diagnostics.sample('Audio-Blockdauer', duration * 1000, 'ms');
        }
        if (this.nextAt === null || this.nextAt < now + .005 || this.nextAt + duration > now + this.maxBuffer) {
            this.reset(); this.nextAt = now + this.targetBuffer;
        }
        const buffer = context.createBuffer(2, length, this.sampleRate);
        buffer.copyToChannel(left.subarray(0, length), 0);
        buffer.copyToChannel(right.subarray(0, length), 1);
        const source = context.createBufferSource(); source.buffer = buffer;
        source.connect(this.output);
        source.onended = () => { this.sources.delete(source); source.disconnect(); };
        this.sources.add(source);
        const startAt = this.nextAt;
        source.start(startAt);
        this.nextAt += duration;
        if (diagnostics?.active) diagnostics.sample('Audio-Vorlauf nach Block', (this.nextAt - now) * 1000, 'ms');
        return { startAt, endAt: this.nextAt, generation: this.generation, reason, aheadMs };
    }
    playbackState(now = performance.now()) {
        const context = this.context, running = !!(this.active && context?.state === 'running');
        if (!running) return { running, generation: this.generation, time: 0 };
        // Ausgabeposition auf dieselbe Uhr wie requestAnimationFrame beziehen.
        // Ohne Hardware-Zeitstempel bleibt die gemeldete Latenz eine Naeherung.
        let time = context.currentTime - (context.baseLatency || 0) - (context.outputLatency || 0);
        const stamp = context.getOutputTimestamp?.();
        if (stamp && stamp.performanceTime > 0 && Number.isFinite(stamp.contextTime)) {
            time = stamp.contextTime + (now - stamp.performanceTime) / 1000;
        }
        return { running, generation: this.generation, time: Math.max(0, Math.min(context.currentTime, time)) };
    }
    reset() {
        this.generation++;
        for (const source of this.sources) {
            source.onended = null;
            try { source.stop(); } catch { /* Bereits beendeter Block. */ }
            source.disconnect();
        }
        this.sources.clear(); this.nextAt = null;
    }
    stop() {
        this.active = false; this.interrupted = false; this.reset();
        const context = this.context;
        this.context = null;
        this.output?.disconnect(); this.output = null;
        if (!context) return Promise.resolve();
        context.onstatechange = null;
        return context.state === 'closed' ? Promise.resolve() : context.close();
    }
    setVolume(value) {
        this.volume = Math.max(0, Math.min(1, Number(value) || 0));
        this.updateGain();
    }
    getVolume() { return this.volume; }
    setMuted(value) { this.muted = Boolean(value); this.updateGain(); }
    getMuted() { return this.muted; }
    updateGain() { if (this.output) this.output.gain.value = this.muted ? 0 : this.volume; }
}
