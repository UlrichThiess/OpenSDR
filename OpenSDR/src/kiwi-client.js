import { channelScheme } from './channel-span.js';
import { navtexWidth, navtexTone } from './navtex/decoder.js';
import { validFilterWidth } from './receiver-profiles.js';
import { filterOffsets } from './rf-passband.js';
import { dgnssTone, dgnssWidth } from './dgnss/decoder.js';
import { dcfTone, dcfWidth } from './dcf77/decoder.js';
import { isFtMode } from './ft8/modes.js';
import { rttyTone } from './rtty.js';
import { KIWI_MODES, KIWI_WATERFALL_HZ, kiwiFm, kiwiProfile, kiwiSoundCommands } from './kiwi-profiles.js';
import { KiwiAdpcm } from './kiwi-adpcm.js';
import { KiwiAnalysis } from './kiwi-analysis.js';
import { kiwiTarget, logKiwiFailure } from './kiwi-directory.js';

export const KIWI_SPAN = 96000;
export { KIWI_MODES };

export function kiwiTuning(hz, mode, bandwidth, cw = 600, rate) {
    if (!Number.isFinite(hz) || hz < 0 || !KIWI_MODES.includes(mode)) throw new Error('mode');
    if (mode === 'DRM') {
        const {low,high} = filterOffsets(mode,Number(bandwidth)||10000,true,rate);
        return 'SET mod=iq low_cut='+low+' high_cut='+high+' freq='+(hz/1000).toFixed(3);
    }
    if (mode === 'STANAG' && !validFilterWidth(mode,bandwidth)) bandwidth = 3300;
    mode = isFtMode(mode) ? 'USB' : channelScheme(mode,hz);
    if (mode === 'NAVTEX') { mode = 'CW'; cw = navtexTone; if (!validFilterWidth('NAVTEX',bandwidth)) bandwidth = navtexWidth; }
    if (mode === 'DGNSS') { mode = 'CW'; cw = dgnssTone; if (!validFilterWidth('DGNSS',bandwidth)) bandwidth = dgnssWidth; }
    if (mode === 'DCF77') { mode = 'CW'; cw = dcfTone; if (!validFilterWidth('DCF77',bandwidth)) bandwidth = dcfWidth; }
    if (mode === 'RTTY') { mode = 'CW'; cw = rttyTone; }
    const offsets = filterOffsets(mode, Number(bandwidth) || 3000, true, rate, cw);
    if (mode === 'WFAX') mode = 'USB';
    const shift = mode === 'CW' ? Number(cw) : 0;
    const low = shift+offsets.low, high = shift+offsets.high;
    const carrier = hz-shift;
    return `SET mod=${mode === 'NBFM' ? 'nbfm' : mode.toLowerCase()} low_cut=${low} high_cut=${high} freq=${(carrier / 1000).toFixed(3)}`;
}

export function decodeKiwiMessage(buffer, decoder) {
    const bytes = new Uint8Array(buffer), view = new DataView(buffer);
    const tag = new TextDecoder().decode(bytes.subarray(0, 3));
    if (tag === 'MSG') return { tag, values: Object.fromEntries(new TextDecoder().decode(bytes.subarray(4)).trim().split(/\s+/).map(pair => {
        const index = pair.indexOf('='); return index < 0 ? [pair, ''] : [pair.slice(0, index), pair.slice(index + 1)];
    })) };
    if (tag === 'SND' && bytes.length >= 10) {
        const flags = bytes[3];
        const compressed = !!(flags & 0x10), restart = !!(flags & 0x20);
        if (flags & 8) {
            // Der I/Q-Modus hat vor den komplexen 16-Bit-Paaren zehn GPS-Bytes.
            if (compressed || bytes.length<=20 || (bytes.length-20)%4) return null;
            const I = new Float32Array((bytes.length-20)/4), Q = new Float32Array(I.length);
            const little = !!(flags & 0x80);
            if (!(flags & 0x40)) for (let i=0;i<I.length;i++) {
                I[i] = view.getInt16(20+4*i,little)/32768;
                Q[i] = view.getInt16(22+4*i,little)/32768;
            }
            return {tag,iq:true,I,Q,compressed,restart,overload:!!(flags & 2),sequence:view.getUint32(4,true),db:view.getUint16(8)/10-127};
        }
        if (bytes.length === 10 || (compressed ? !decoder : (bytes.length - 10) % 2)) return null;
        let samples;
        if (compressed) samples = decoder.decode(bytes.subarray(10), restart);
        else {
            samples = new Float32Array((bytes.length - 10) / 2);
            for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(10 + 2 * i, !!(flags & 0x80)) / 32768;
        }
        // Auch bei geschlossener Rauschsperre zuerst den ADPCM-Zustand fortschreiben.
        if (flags & 0x40) samples.fill(0);
        return { tag, samples, compressed, restart, overload: !!(flags & 2), sequence: view.getUint32(4, true), db: view.getUint16(8) / 10 - 127 };
    }
    // Nach W/F folgt ein Padding-Byte; danach drei little-endian uint32.
    if (tag === 'W/F' && bytes.length === 16 + 1024) return { tag, start: view.getUint32(4, true),
        zoom: view.getUint32(8, true) & 0xffff, values: Float32Array.from(bytes.subarray(16), value => value - 255) };
    return null;
}

// Fortlaufende Interpolation erhaelt Phase und Laenge ueber Paketgrenzen.
export class KiwiResampler {
    constructor(input, output) { this.step = input / output; this.reset(); }
    reset() { this.position = 0; this.previous = null; }
    process(samples) {
        if (!samples.length) return new Float32Array();
        const data = this.previous === null ? samples : Float32Array.of(this.previous, ...samples);
        const result = [];
        while (this.position < data.length - 1) {
            const index = Math.floor(this.position), mix = this.position - index;
            result.push(data[index] * (1 - mix) + data[index + 1] * mix); this.position += this.step;
        }
        this.position -= data.length - 1; this.previous = data[data.length - 1];
        return Float32Array.from(result);
    }
}

const waterfallTimeout = 5000;
const waterfallBins = 1024 * 2 ** 14;
const startTimeout = 5000;

// Eine Frist vom Empfaengerwechsel bis zum ersten Audiopaket.
export class KiwiStart {
    constructor() {
        this.controller = new AbortController();
        this.signal = this.controller.signal;
        this.expiresAt = performance.now() + startTimeout;
        this.timer = setTimeout(() => this.abort(new Error('timeout')), startTimeout);
    }
    clear() { clearTimeout(this.timer); }
    abort(reason) { this.controller.abort(reason); }
    check() {
        // Auch wenn der Browser einen Timer verspaetet ausfuehrt.
        if (performance.now() >= this.expiresAt) this.abort(new Error('timeout'));
        this.signal.throwIfAborted();
    }
    async wait(promise, signal = this.signal) {
        let cancel;
        const stopped = new Promise((_, reject) => {
            cancel = () => reject(signal.reason);
            if (signal.aborted) cancel();
            else signal.addEventListener('abort', cancel, { once: true });
        });
        try {
            const result = await Promise.race([promise, stopped]);
            this.check();
            signal.throwIfAborted();
            return result;
        } finally {
            signal.removeEventListener('abort', cancel);
        }
    }
}

export class KiwiClient {
    constructor({ url, player, tuning, profile = () => ({}), view, onError, onSamples, onIq, onSpectrumStatus = () => {}, makeSocket = url => new WebSocket(url) }) {
        Object.assign(this, { url, player, tuning, profile, view, onError, onSamples, onIq, onSpectrumStatus, makeSocket });
        this.trace = new KiwiAnalysis();
        this.session = Date.now() + Math.floor(Math.random() * 1000); this.closed = false;
        this.sampleVersion = 0; this.sampleTime = 0; this.maxFrequency = KIWI_WATERFALL_HZ; this.calibration = 0;
        this.spectrum = new Float32Array(1024);
        this.lastAudio = 0; this.db = -Infinity; this.sequence = null; this.frequencyOffset = 0;
        this.spectrumStatus = ''; this.reopened = false; this.restarted = false;
    }
    get sockets() { return [this.waterfall, this.sound].filter(Boolean); }
    send(socket, command) { if (socket?.readyState === 1) socket.send(command); }
    tuneSound() {
        const tuning = this.tuning();
        const { hz, mode, bandwidth, cw } = tuning;
        this.send(this.sound, kiwiTuning(hz - this.frequencyOffset, mode, bandwidth, cw, this.inputRate));
        this.applyProfile(tuning);
    }
    applyProfile(tuning = this.tuning()) {
        if (this.closed) return;
        const next = { ...kiwiProfile(this.profile(), tuning.mode), fm: kiwiFm(tuning) };
        if (tuning.mode === 'DRM') Object.assign(next, {compression:false,blanker:false,reduction:false,notch:false,squelch:0});
        if (this.readySound) {
            if (next.compression !== this.applied?.compression) {
                this.decoder = next.compression ? new KiwiAdpcm() : null;
                this.waitRestart = false;
            }
            for (const command of kiwiSoundCommands(next, this.applied)) this.send(this.sound, command);
            this.applied = next;
        }
    }
    setWaterfallRate(speed) {
        this.waterfallSpeed = speed;
        this.rateChanged = this.trace.time();
        this.stableSince = null;
        this.send(this.waterfall, 'SET wf_speed=' + speed);
    }
    adaptWaterfall({ status }) {
        if (this.closed || !this.readyWaterfall || this.noWaterfall) return;
        const now = this.trace.time();
        // Nach einem Wechsel das Messfenster erst mit neuen Paketen fuellen.
        if (now - this.rateChanged < 5000) return;
        if (status === 'stable') {
            this.stableSince ??= now;
            if (this.waterfallSpeed < 4 && now - this.stableSince >= 15000) this.setWaterfallRate(this.waterfallSpeed + 1);
        } else {
            this.stableSince = null;
            if (status === 'dropouts' && this.waterfallSpeed > 1) this.setWaterfallRate(this.waterfallSpeed - 1);
        }
    }
    measureLatency() {
        if (!this.readySound || !Number.isInteger(this.rxChannel) || this.rxChannel < 0) return;
        const now = this.trace.time();
        if (this.statsSent != null && now - this.statsSent < 15000) return;
        this.statsSent = now;
        this.send(this.sound, 'SET STATS_UPD ch=' + this.rxChannel);
    }
    waterfallView() {
        // Kiwi liefert 1024 Messpunkte pro Zeile. Nur so weit einzoomen,
        // dass die ganze sichtbare Achse weiterhin vom Server abgedeckt ist.
        const view = this.view?.();
        const width = view ? view.max - view.min : KIWI_SPAN;
        const zoom = Math.max(0, Math.min(14, Math.floor(Math.log2(this.maxFrequency / width))));
        const span = this.maxFrequency / 2 ** zoom;
        const middle = view ? (view.min + view.max) / 2 : this.tuning().hz;
        const center = Math.max(span / 2, Math.min(this.maxFrequency - span / 2, middle - this.frequencyOffset));
        return { zoom, center };
    }
    updateWaterfall(force = false) {
        if (!this.readyWaterfall || this.closed) return;
        const { zoom, center } = this.waterfallView();
        const command = `SET zoom=${zoom} cf=${center / 1000}`;
        if (!force && command === this.waterfallCommand) return;
        this.waterfallCommand = command;
        this.send(this.waterfall, command);
    }
    // Beim Ziehen nur die jeweils letzte Filterbreite an den Kiwi senden.
    // Wasserfall und fortlaufende Audio-Paketnummern bleiben erhalten.
    updateFilter() {
        if (!this.readySound || this.closed || this.filterTimer != null) return;
        this.filterTimer = setTimeout(() => {
            this.filterTimer = null;
            if (!this.closed) this.tuneSound();
        }, 60);
    }
    configure() {
        clearTimeout(this.filterTimer);
        this.filterTimer = null;
        this.trace.record('configure');
        if (this.readySound) this.tuneSound();
        this.updateWaterfall();
        this.frame = null; this.sequence = null;
    }
    start(attempt = new KiwiStart()) {
        this.expiresAt = attempt.expiresAt;
        const ready = new Promise((resolve, reject) => {
            attempt.check();
            this.rejectStart = reject;
            this.resolveStart = () => { this.rejectStart = null; resolve(); };
            this.keepalive = setInterval(() => {
                for (const socket of this.sockets) this.send(socket, 'SET keepalive');
                if (this.started) this.measureLatency();
                if (this.started && Date.now() - this.lastAudio > 15000) this.fail(new Error('timeout'));
            }, 5000);
            // W/F reserviert nach Moeglichkeit einen Kanal mit Spektrum.
            // Bei langsamem W/F nach kurzer Wartezeit parallel Ton anfordern.
            this.soundFallback = setTimeout(() => this.startSound(), Math.min(500, (this.expiresAt - performance.now()) / 2));
            this.openWaterfall();
        });
        return attempt.wait(ready).catch(error => {
            this.close();
            throw error;
        }).finally(() => attempt.clear());
    }
    startSound() {
        if (this.closed || this.sound) return;
        clearTimeout(this.soundFallback);
        if (performance.now() >= this.expiresAt) return this.fail(new Error('timeout'));
        try { this.sound = this.open('SND'); }
        catch (error) { this.fail(error); }
    }
    openWaterfall() {
        this.rxChannel = undefined; this.noWaterfall = false;
        try {
            this.waterfall = this.open('W/F');
            this.watchWaterfall();
        } catch (error) { this.waterfallLost(error.message, error.message !== 'socketBlocked'); }
    }
    spectrumNotice(code) {
        if (this.spectrumStatus === code) return;
        this.spectrumStatus = code;
        this.trace.record('spectrum', { status: code || 'ok' });
        this.onSpectrumStatus(code);
    }
    setupWaterfall() {
        for (const command of ['SET wf_comp=0', 'SET maxdb=0 mindb=-140', 'SET interp=13']) this.send(this.waterfall, command);
        this.setWaterfallRate(3);
        this.updateWaterfall(true);
        this.send(this.waterfall, 'SET keepalive');
    }
    watchWaterfall() {
        clearTimeout(this.wfTimer);
        this.wfTimer = setTimeout(() => {
            if (this.closed) return;
            if (!this.waterfall) {
                this.retryPending = false; this.reopened = true;
                this.openWaterfall();
                return;
            }
            if (!this.readyWaterfall) {
                // Ein spaetes wf_setup darf die laufende Audiowiedergabe
                // beim zweiten Versuch nicht durch ein close() gefaehrden.
                if (this.started && this.waterfall.readyState === 1) this.spectrumNotice('spectrumMissing');
                else this.waterfallLost('Zeitueberschreitung beim Aufbau von W/F');
                return;
            }
            if (this.restarted || this.reopened) {
                this.spectrumNotice('spectrumMissing');
                return;
            }
            // Der Kiwi kann beim Schliessen eines verbundenen W/F-Sockets
            // auch SND beenden. Darum den offenen Datenstrom neu anfordern.
            this.restarted = true;
            this.spectrumNotice('spectrumRetry');
            logKiwiFailure(this.url, 'Keine Spektrumsdaten seit 5 s', { stream: 'W/F', channel: this.rxChannel });
            this.send(this.waterfall, 'SET wf_speed=0');
            this.setupWaterfall();
            this.watchWaterfall();
        }, waterfallTimeout);
    }
    waterfallLost(reason, retry = true) {
        clearTimeout(this.wfTimer);
        const socket = this.waterfall;
        this.waterfall = null; this.readyWaterfall = false;
        if (socket) this.release(socket);
        logKiwiFailure(this.url, reason, { stream: 'W/F', channel: this.rxChannel });
        // Ein fehlender Wasserfall darf keinen freien Audiokanal blockieren.
        this.retryPending = retry && !this.noWaterfall && !this.reopened;
        this.spectrumNotice(this.retryPending ? 'spectrumRetry' : 'spectrumMissing');
        this.startSound();
        if (this.started && this.retryPending) this.watchWaterfall();
    }
    open(stream) {
        const url = new URL(this.session + '/' + stream, kiwiTarget(this.url));
        url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
        let socket;
        try { socket = this.makeSocket(url.href); }
        catch (error) {
            if (error.name === 'SecurityError') throw new Error('socketBlocked', { cause: error });
            throw error;
        }
        socket.binaryType = 'arraybuffer';
        const sound = stream === 'SND';
        const current = () => !this.closed && socket === (sound ? this.sound : this.waterfall);
        const failed = error => {
            if (!current()) return;
            if (sound) this.fail(error);
            else this.waterfallLost(error.message);
        };
        socket.onopen = () => {
            if (!current()) return;
            this.trace.record('open', { stream });
            if (sound) this.authSent = this.trace.time();
            this.send(socket, 'SET auth t=kiwi p=');
        };
        socket.onmessage = event => {
            if (!current() || !(event.data instanceof ArrayBuffer)) return;
            if (!this.started && performance.now() >= this.expiresAt) return this.fail(new Error('timeout'), stream);
            try { this.receive(stream, socket, decodeKiwiMessage(event.data, sound && this.decoder), event.data.byteLength); } catch (error) { failed(error); }
        };
        socket.onerror = socket.onclose = event => {
            if (!current()) return;
            this.trace.record('disconnect', { stream, code: event?.code, clean: event?.wasClean });
            failed(new Error('disconnected'));
        };
        return socket;
    }
    release(socket) {
        socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
        socket.close(1000);
    }
    receive(stream, socket, message, bytes) {
        if (!message) { this.trace.record('ignored', { stream }); return; }
        if (message.tag === 'MSG') {
            const v = message.values;
            if (v.too_busy !== undefined || v.down !== undefined || v.redirect !== undefined || (v.badp !== undefined && v.badp !== '0')) {
                const reason = v.too_busy !== undefined ? 'busy' : v.badp === '1' ? 'password' : 'rejected';
                if (stream === 'W/F' && (this.sound || reason === 'busy')) {
                    this.waterfallLost(reason, false);
                    return;
                }
                this.fail(new Error(reason), stream);
                return;
            }
            if (stream === 'SND' && v.audio_rate) this.send(socket, `SET AR OK in=${Math.round(Number(v.audio_rate))} out=${this.player.sampleRate}`);
            if (v.freq_offset !== undefined && Number.isFinite(Number(v.freq_offset))) this.frequencyOffset = Number(v.freq_offset) * 1000;
            if (Number.isFinite(Number(v.bandwidth)) && Number(v.bandwidth) > 0) this.maxFrequency = Number(v.bandwidth);
            if (this.readyWaterfall && (v.freq_offset !== undefined || v.bandwidth)) this.updateWaterfall();
            if (v.wf_cal && Number.isFinite(Number(v.wf_cal))) this.calibration = Number(v.wf_cal);
            if (stream === 'SND' && v.sample_rate && !this.readySound) {
                const rate = Number(v.sample_rate);
                if (!(rate >= 8000 && rate <= 24000)) throw new Error('rate');
                const player = this.player.player;
                this.trace.audio = { inputHz: rate, outputHz: this.player.sampleRate,
                    targetMs: player?.targetBuffer * 1000, limitMs: player?.maxBuffer * 1000,
                    baseLatencyMs: player?.context?.baseLatency * 1000, outputLatencyMs: player?.context?.outputLatency * 1000 };
                this.inputRate = rate;
                this.readySound = true; this.resampler = new KiwiResampler(rate, this.player.sampleRate);
                for (const command of ['SET ident_user=OpenSDR', 'SET genattn=0', 'SET gen=0 mix=-1']) this.send(socket, command);
                this.tuneSound(); this.send(socket, 'SET keepalive');
            }
            // Auch ohne W/F-Kanal ist die Laufzeit der ersten SND-Antwort messbar.
            if (stream === 'SND' && this.latencyMs == null && this.authSent != null && (v.badp === '0' || v.sample_rate)) {
                this.latencyMs = this.trace.time() - this.authSent;
            }
            if (v.rx_chan !== undefined) this.rxChannel = Number(v.rx_chan);
            if (stream === 'SND' && v.stats_cb !== undefined && Number.isFinite(this.statsSent)) {
                this.latencyMs = this.trace.time() - this.statsSent;
            }
            if (stream === 'W/F' && v.wf_setup !== undefined) {
                this.readyWaterfall = true;
                this.send(socket, 'SET ident_user=OpenSDR');
                this.setupWaterfall();
                const channels = Number(v.wf_chans);
                this.noWaterfall = channels === 0 || (v.wf_share !== '1' && this.rxChannel >= channels);
                if (this.noWaterfall) {
                    clearTimeout(this.wfTimer);
                    this.spectrumNotice('spectrumMissing');
                }
                this.startSound();
            }
        } else if (stream === 'SND' && message.tag === 'SND' && this.resampler) {
            const received = this.trace.time();
            if (!!message.iq !== (this.tuning().mode === 'DRM')) return;
            if (message.overload) this.overloadUntil = received + 3000;
            if (this.waitRestart && !message.restart) return;
            this.waitRestart = false;
            const sequenceGap = this.sequence !== null && message.sequence !== ((this.sequence + 1) >>> 0);
            if (sequenceGap) {
                console.warn('[OpenSDR:KiwiSDR] Audiopaketluecke', { previous: this.sequence, sequence: message.sequence });
                // Kein Interpolieren ueber eine Luecke. Bereits eingeplante
                // Audiobloecke weiter abspielen, sonst fehlen erneut 300 ms.
                this.resampler.reset();
                if (message.compressed && !message.restart) {
                    // Nach Paketverlust stimmt der Praediktor erst ab dem Neustart wieder.
                    this.waitRestart = true;
                    this.send(socket, 'SET reinit');
                    return;
                }
            }
            this.sequence = message.sequence; this.lastAudio = Date.now(); this.db = message.db;
            // Der Player liefert gefiltertes Audio an RTTY. Die separate
            // Signalanalyse behaelt die Originaldaten in der Kiwi-Abtastrate.
            let timing, blockMs;
            if (message.iq) {
                this.onIq?.(message.I,message.Q,this.inputRate,sequenceGap || message.restart);
                blockMs = message.I.length*1000/this.inputRate;
            } else {
                const audio = this.resampler.process(message.samples);
                timing = this.player.play(audio, audio, sequenceGap);
                this.onSamples?.(message.samples,sequenceGap);
                blockMs = audio.length*1000/this.player.sampleRate;
            }
            this.trace.packet('SND', { bytes, compressed: message.compressed, sequence: message.sequence, sequenceGap,
                blockMs: Math.round(blockMs * 10) / 10,
                aheadMs: Number.isFinite(timing?.aheadMs) ? Math.round(timing.aheadMs * 10) / 10 : null,
                reason: message.iq ? undefined : timing?.reason || (timing ? undefined : 'unscheduled'),
                context: this.player.player?.context?.state,
                processingMs: Math.round((this.trace.time() - received) * 10) / 10 }, received);
            if (!this.started) {
                this.started = true; this.measureLatency(); this.resolveStart();
                if (this.retryPending) this.watchWaterfall();
            }
        } else if (stream === 'W/F' && message.tag === 'W/F' && this.readyWaterfall) {
            // Alte Pakete nach Frequenzwechsel und leere Zeilen sind kein neues Spektrum.
            const start = message.start * this.maxFrequency / waterfallBins + this.frequencyOffset;
            const requested = this.waterfallView();
            const hz = requested.center + this.frequencyOffset;
            if (message.zoom !== requested.zoom || hz < start || hz > start + this.maxFrequency / 2 ** message.zoom ||
                !message.values.some(value => value !== message.values[0])) {
                this.trace.record('ignored', { stream, bytes }); return;
            }
            this.trace.packet('W/F', { bytes });
            this.frame = message; this.sampleVersion++; this.sampleTime = performance.now();
            this.noWaterfall = this.reopened = this.restarted = false;
            this.spectrumNotice('');
            this.watchWaterfall();
        }
    }
    frequency() { return this.frameCenter; }
    getSpectrum(output = this.spectrum) {
        output.fill(-Infinity);
        if (!this.frame) return output;
        const frame = this.frame, span = this.maxFrequency / 2 ** frame.zoom;
        const start = frame.start * this.maxFrequency / waterfallBins + this.frequencyOffset;
        this.frameRate = span;
        this.frameCenter = start + span / 2;
        // OpenSDR erwartet FFT-Reihenfolge: positive, dann negative Frequenzen.
        for (let i = 0; i < output.length; i++) {
            const bin = Math.floor((i / output.length + .5) % 1 * frame.values.length);
            output[i] = frame.values[bin] + this.calibration;
        }
        return output;
    }
    meter() { const active = !this.closed && this.started && Date.now() - this.lastAudio < 1500;
        return { active, rmsDb: this.db, peakDb: this.db, clipped: active && this.trace.time() < this.overloadUntil,
            unit: 'dBm', generation: this.session }; }
    fail(error, stream = 'SND') {
        if (this.closed) return;
        this.trace.record('failure', { stream, timeout: error.message === 'timeout' });
        logKiwiFailure(this.url, error.message, { stream });
        const reject = this.rejectStart; this.rejectStart = null; this.close();
        if (reject) reject(error); else this.onError(error);
    }
    close() {
        if (this.closed) return;
        this.trace.close();
        this.closed = true; clearTimeout(this.filterTimer); clearTimeout(this.soundFallback); clearTimeout(this.wfTimer); clearInterval(this.keepalive);
        for (const socket of this.sockets) this.release(socket);
        this.waterfall = this.sound = null;
        this.spectrumNotice('');
        this.rejectStart?.(new Error('cancelled')); this.rejectStart = null;
    }
}
