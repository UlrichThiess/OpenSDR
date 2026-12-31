import { FFT } from '@jtarrio/signals/dsp/fft.js';
import { BufferedAudioPlayer } from './audio-player.js';
import { AudioFilterProcessor } from './audio-filter.js';

const db = (power) => power > 1e-12 ? 10 * Math.log10(power) : -120;

// Analyse des Stereo-Audios nach Demodulation/Rauschsperre, vor dem Lautstaerkeregler.
export class AudioAnalysis {
    constructor(sampleRate = 48000, size = 2048, diagnostics = () => null, playback = null) {
        this.diagnostics = diagnostics;
        this.playback = playback;
        this.sectionSize = Math.max(1, Math.round(sampleRate * .02));
        this.sampleRate = sampleRate;
        this.setSize(size);
        this.reset();
    }
    setSize(size) {
        if (size === this.size) return;
        const previous = { left: this.left, right: this.right, size: this.size, position: this.position, count: this.count || 0 };
        this.fft = FFT.ofLength(size); this.size = this.fft.length;
        this.left = new Float32Array(this.size); this.right = new Float32Array(this.size);
        this.input = new Float32Array(this.size);
        this.inputRight = new Float32Array(this.size);
        this.spectrum = new Float32Array(this.size / 2);
        this.window = Float32Array.from({ length: this.size }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / (this.size - 1)));
        this.scale = (2 / (this.window.reduce((sum, value) => sum + value, 0) / this.size)) ** 2;
        // Neueste PCM-Samples erhalten; Pegelmessung und Audioausgabe nicht zuruecksetzen.
        this.count = Math.min(previous.count, this.size); this.position = 0;
        for (let i = 0; i < this.count; i++) {
            const old = (previous.position + previous.size - this.count + i) % previous.size;
            this.left[this.size - this.count + i] = previous.left[old];
            this.right[this.size - this.count + i] = previous.right[old];
        }
        this.spectrum.fill(-120); this.dirty = this.count > 0;
    }
    reset() {
        this.generation = (this.generation || 0) + 1;
        this.left.fill(0); this.right.fill(0); this.spectrum.fill(-120);
        this.position = 0; this.count = 0; this.energy = 0; this.peak = 0;
        this.updatedAt = -Infinity; this.clipUntil = -Infinity; this.dirty = false;
        this.queue = []; this.playbackGeneration = null; this.analyzedAt = null;
    }
    schedule(left, right, timing) {
        if (timing.generation !== this.playbackGeneration) {
            this.reset(); this.playbackGeneration = timing.generation;
        }
        const length = Math.min(left.length, right.length);
        if (!length) return;
        // Decoder-/Filterpuffer duerfen sofort wiederverwendet werden.
        this.queue.push({ left: left.slice(0, length), right: right.slice(0, length),
            startAt: timing.startAt, endAt: timing.endAt, position: 0 });
        // Auch bei eingeklapptem Fenster/Hintergrundtab begrenzter Speicher.
        while (this.queue.length > 1 && this.queue[0].endAt < timing.endAt - (this.bufferSeconds ?? 1)) this.queue.shift();
        // Blockdiagnose behaelt ihre bisherige Bedeutung; Abschnitte nicht als
        // zusaetzliche Decoderbloecke oder Clipping-Ereignisse zaehlen.
        if (this.diagnostics()?.active) {
            let energy = 0, peak = 0;
            for (let i = 0; i < length; i++) {
                const l = Number.isFinite(left[i]) ? left[i] : 0, r = Number.isFinite(right[i]) ? right[i] : 0;
                energy += (l * l + r * r) / 2; peak = Math.max(peak, Math.abs(l), Math.abs(r));
            }
            this.recordBlock(energy / length, peak);
        }
    }
    advance(now) {
        const clock = this.playback(now);
        if (clock.generation !== this.playbackGeneration || !clock.running) {
            if (this.queue.length || this.count) this.reset();
            this.playbackGeneration = clock.generation;
        }
        if (!clock.running) return;
        let changed = false;
        while (this.queue.length) {
            const block = this.queue[0], length = block.left.length;
            const played = Math.min(length, Math.max(0, Math.floor((clock.time - block.startAt) * this.sampleRate + 1e-6)));
            const end = played === length ? length : Math.floor(played / this.sectionSize) * this.sectionSize;
            while (block.position < end) {
                const next = Math.min(end, block.position + this.sectionSize);
                this.analyzedAt = block.startAt + next / this.sampleRate;
                this.push(block.left.subarray(block.position, next), block.right.subarray(block.position, next),
                    now - (clock.time - this.analyzedAt) * 1000, false);
                block.position = next; changed = true;
            }
            if (block.position < length) break;
            this.queue.shift();
        }
        const diagnostics = this.diagnostics();
        if (changed && diagnostics?.active) diagnostics.sample('Audioanalyse-Abstand zur Wiedergabe',
            Math.max(0, clock.time - this.analyzedAt) * 1000, 'ms');
    }
    recordBlock(energy, peak) {
        const diagnostics = this.diagnostics();
        if (diagnostics?.active) {
            diagnostics.sample('Audio-Block RMS', db(energy), 'dBFS');
            diagnostics.sample('Audio-Blockspitze', db(peak ** 2), 'dBFS');
            diagnostics.count('Audio-Bloecke ab 0 dBFS', peak >= 1 ? 1 : 0);
        }
    }
    push(left, right = left, now = performance.now(), measure = true) {
        const length = Math.min(left.length, right.length);
        if (!length) return;
        let energy = 0, peak = 0;
        for (let i = 0; i < length; i++) {
            const l = Number.isFinite(left[i]) ? left[i] : 0, r = Number.isFinite(right[i]) ? right[i] : 0;
            energy += (l * l + r * r) / 2; peak = Math.max(peak, Math.abs(l), Math.abs(r));
            this.left[this.position] = l; this.right[this.position] = r;
            this.position = (this.position + 1) % this.size;
        }
        energy /= length;
        if (measure) this.recordBlock(energy, peak);
        const alpha = 1 - Math.exp(-length / this.sampleRate / (energy > this.energy ? .04 : .35));
        this.energy += (energy - this.energy) * alpha; this.peak = peak;
        if (peak >= 1) this.clipUntil = now + 750;
        this.count = Math.min(this.size, this.count + length); this.updatedAt = now; this.dirty = true;
    }
    read(now = performance.now()) {
        if (this.playback) this.advance(now);
        const active = this.count > 0 && now - this.updatedAt < 500;
        if (!active) return { active: false, rmsDb: -Infinity, peakDb: -Infinity, clipped: false, spectrum: this.spectrum };
        if (this.dirty) {
            let leftMean = 0, rightMean = 0;
            for (let i = 0; i < this.size; i++) { leftMean += this.left[i]; rightMean += this.right[i]; }
            leftMean /= this.size; rightMean /= this.size;
            for (let i = 0; i < this.size; i++) {
                const source = (this.position + i) % this.size;
                this.input[i] = (this.left[source] - leftMean) * this.window[i];
                this.inputRight[i] = (this.right[source] - rightMean) * this.window[i];
            }
            // Zwei reelle Kanaele in einer komplexen FFT: Die Summe der Leistungen
            // bei +f und -f ergibt denselben Stereomittelwert wie zwei einzelne FFTs.
            // Gegenphase bleibt erhalten; die Audiosamples werden nicht gemischt.
            const [real, imag] = this.fft.transform(this.input, this.inputRight);
            for (let i = 0; i < this.spectrum.length; i++) {
                const mirror = i ? this.size - i : 0;
                this.spectrum[i] = db((real[i] ** 2 + imag[i] ** 2 + real[mirror] ** 2 + imag[mirror] ** 2) * this.scale / 4);
            }
            this.dirty = false;
        }
        return { active: true, rmsDb: db(this.energy), peakDb: db(this.peak ** 2), clipped: now < this.clipUntil, spectrum: this.spectrum };
    }
}

// Oeffentliche Player-Schnittstelle; keine Aenderungen an der Fremdbibliothek.
export class MonitoredPlayer {
    constructor(player, filter, diagnostics = () => null) {
        player ??= new BufferedAudioPlayer(undefined, diagnostics);
        this.player = player; this.analysis = new AudioAnalysis(player.sampleRate, 2048, diagnostics,
            player.playbackState ? now => player.playbackState(now) : null);
        this.filter = new AudioFilterProcessor(player.sampleRate, filter);
        this.generation = 0;
    }
    get sampleRate() { return this.player.sampleRate; }
    start() { this.generation++; this.analysis.reset(); this.filter.reset(); return this.player.start?.() ?? Promise.resolve(); }
    resume() { return this.player.resume?.() ?? Promise.resolve(); }
    reset() { this.generation++; this.player.reset?.(); this.analysis.reset(); this.filter.reset(); }
    stop() { this.generation++; this.analysis.reset(); this.filter.reset(); return this.player.stop?.() ?? Promise.resolve(); }
    setDigital(value) {
        if (this.digital !== value) {
            this.generation++;
            this.analysis.reset();
            this.filter.reset();
            this.digital = value;
        }
        this.player.setDigital?.(value);
        // Die DRM-Anlieferung umfasst mindestens 1,2 s. Die bereits
        // eingeplanten Abschnitte bis zur tatsaechlichen Ausgabe behalten.
        this.analysis.bufferSeconds = Math.max(1,this.player.maxBuffer || 0);
    }
    setFilter(value) { this.filter.set(value); }
    playbackState(now) { return this.player.playbackState?.(now); }
    play(left, right, gaps) {
        const [l, r] = this.filter.process(left, right);
        return this.playProcessed(l, r, gaps);
    }
    playProcessed(left, right = left, gaps) {
        const timing = this.player.play(left, right);
        if (this.analysis.playback) {
            if (timing) this.analysis.schedule(left, right, timing);
        } else this.analysis.push(left, right);
        // Kiwi wird hier gefiltert, USB und Testsignal schon im Worker.
        // Erst nach der Wiedergabeplanung auswerten, unabhaengig von Stumm und Lautstaerke.
        this.onFiltered?.(left, this.sampleRate, gaps);
        return timing;
    }
    setVolume(value) { this.player.setVolume(value); }
    getVolume() { return this.player.getVolume(); }
    setMuted(value) { this.player.setMuted(value); }
    getMuted() { return this.player.getMuted(); }
}
