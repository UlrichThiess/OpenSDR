import { kiwiApi, fetchKiwi, kiwiDiagnostics, logKiwiFailure } from './kiwi-directory.js';

export const KIWI_SPAN = 96000;
export const KIWI_MODES = ['AM', 'USB', 'LSB', 'CW', 'NBFM'];

export function kiwiTuning(hz, mode, bandwidth, cw = 600) {
    if (!Number.isFinite(hz) || hz < 0 || !KIWI_MODES.includes(mode)) throw new Error('mode');
    const width = Math.min(10000, Math.max(100, Number(bandwidth) || 3000));
    const low = mode === 'USB' ? 100 : mode === 'LSB' ? -width : mode === 'CW' ? cw - width / 2 : -width / 2;
    const high = mode === 'USB' ? width : mode === 'LSB' ? -100 : mode === 'CW' ? cw + width / 2 : width / 2;
    const carrier = mode === 'CW' ? hz - cw : hz;
    return `SET mod=${mode === 'NBFM' ? 'nbfm' : mode.toLowerCase()} low_cut=${Math.round(low)} high_cut=${Math.round(high)} freq=${(carrier / 1000).toFixed(3)}`;
}

export function decodeKiwiMessage(buffer) {
    const bytes = new Uint8Array(buffer), view = new DataView(buffer);
    const tag = new TextDecoder().decode(bytes.subarray(0, 3));
    if (tag === 'MSG') return { tag, values: Object.fromEntries(new TextDecoder().decode(bytes.subarray(4)).trim().split(/\s+/).map(pair => {
        const index = pair.indexOf('='); return index < 0 ? [pair, ''] : [pair.slice(0, index), pair.slice(index + 1)];
    })) };
    if (tag === 'SND' && bytes.length >= 10) {
        const flags = bytes[3];
        // Bis zur Bestaetigung von compression=0 koennen alte Pakete eintreffen.
        if (flags & 0x18 || (bytes.length - 10) % 2) return null;
        const samples = new Float32Array((bytes.length - 10) / 2);
        for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(10 + 2 * i, !!(flags & 0x80)) / 32768;
        return { tag, samples, sequence: view.getUint32(4, true), db: view.getUint16(8) / 10 - 127 };
    }
    // Nach W/F folgt ein Padding-Byte; danach drei little-endian uint32.
    if (tag === 'W/F' && bytes.length === 16 + 1024) return { tag, start: view.getUint32(4, true),
        zoom: view.getUint32(8, true) & 0xffff, values: Float32Array.from(bytes.subarray(16), value => value - 255) };
    return null;
}

// Fortlaufende Interpolation erhaelt Phase und Laenge ueber Paketgrenzen.
export class KiwiResampler {
    constructor(input, output) { this.step = input / output; this.position = 0; this.previous = null; }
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

export class KiwiClient {
    constructor({ url, player, tuning, onError, onWarning = () => {}, makeSocket = url => new WebSocket(url), diagnose = fetchKiwi }) {
        Object.assign(this, { url, player, tuning, onError, onWarning, makeSocket, diagnose });
        this.session = Date.now() + Math.floor(Math.random() * 1000); this.sockets = []; this.closed = false;
        this.sampleVersion = 0; this.sampleTime = 0; this.maxFrequency = 30000000; this.calibration = 0;
        this.lastAudio = 0; this.db = -Infinity; this.sequence = null; this.frequencyOffset = 0;
    }
    send(socket, command) { if (socket?.readyState === 1) socket.send(command); }
    configure() {
        const { hz, mode, bandwidth, cw } = this.tuning();
        this.send(this.sound, kiwiTuning(hz - this.frequencyOffset, mode, bandwidth, cw));
        const zoom = Math.max(0, Math.min(14, Math.floor(Math.log2(this.maxFrequency / KIWI_SPAN))));
        const span = this.maxFrequency / 2 ** zoom;
        const center = Math.max(span / 2, Math.min(this.maxFrequency - span / 2, hz - this.frequencyOffset));
        this.send(this.waterfall, `SET zoom=${zoom} cf=${center / 1000}`);
        this.frame = null; this.sequence = null;
    }
    async start() {
        return new Promise((resolve, reject) => {
            this.rejectStart = reject;
            this.deadline = setTimeout(() => this.fail(new Error('timeout')), 15000);
            this.resolveStart = () => { clearTimeout(this.deadline); this.rejectStart = null; resolve(); };
            this.sound = this.open('SND');
            this.keepalive = setInterval(() => {
                for (const socket of this.sockets) this.send(socket, 'SET keepalive');
                if (this.started && Date.now() - this.lastAudio > 15000) this.fail(new Error('timeout'));
            }, 5000);
        });
    }
    open(stream) {
        const url = kiwiApi('stream', { url: this.url, session: this.session, stream });
        url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
        const socket = this.makeSocket(url.href); this.sockets.push(socket); socket.binaryType = 'arraybuffer';
        socket.onopen = () => this.send(socket, 'SET auth t=kiwi p=');
        socket.onmessage = event => {
            if (this.closed || !(event.data instanceof ArrayBuffer)) return;
            try { this.receive(stream, socket, decodeKiwiMessage(event.data)); } catch (error) { this.fail(error); }
        };
        socket.onerror = () => this.socketFailed(stream);
        socket.onclose = () => this.socketFailed(stream);
        return socket;
    }
    socketFailed(stream) {
        if (this.closed) return;
        if (stream === 'W/F' && this.warned) return;
        // HTTP-Fehler der Gegenstelle koennen erst nach dem fehlgeschlagenen
        // Upgrade abgefragt werden. Empfang sofort freigeben, Diagnose begrenzen.
        this.diagnose('error', { url: this.url, session: this.session, stream }, AbortSignal.timeout(2000))
            .then(data => { if (data.error) logKiwiFailure(this.url, 'WebSocket ' + stream + ': ' + data.error, { stream, reason: data.error, ...kiwiDiagnostics(data) }); })
            .catch(() => { /* Alter/fehlender Relay: allgemeine Meldung bleibt. */ });
        if (stream === 'SND') this.fail(new Error('disconnected'));
        else { this.warned = true; logKiwiFailure(this.url, 'WebSocket W/F unterbrochen'); this.onWarning('waterfall'); }
    }
    receive(stream, socket, message) {
        if (!message) return;
        if (message.tag === 'MSG') {
            const v = message.values;
            if (v.too_busy !== undefined || v.down !== undefined || v.redirect !== undefined || (v.badp !== undefined && v.badp !== '0')) {
                if (stream === 'W/F') { socket.close(); this.socketFailed(stream); return; }
                throw new Error(v.too_busy !== undefined ? 'busy' : v.badp === '1' ? 'password' : 'rejected');
            }
            if (v.audio_rate) this.send(socket, `SET AR OK in=${Math.round(Number(v.audio_rate))} out=${this.player.sampleRate}`);
            if (v.freq_offset !== undefined && Number.isFinite(Number(v.freq_offset))) this.frequencyOffset = Number(v.freq_offset) * 1000;
            if (v.bandwidth && Number(v.bandwidth) > 0) this.maxFrequency = Number(v.bandwidth);
            if (v.wf_cal && Number.isFinite(Number(v.wf_cal))) this.calibration = Number(v.wf_cal);
            if (v.sample_rate && !this.readySound) {
                const rate = Number(v.sample_rate);
                if (!(rate >= 8000 && rate <= 24000)) throw new Error('rate');
                this.readySound = true; this.resampler = new KiwiResampler(rate, this.player.sampleRate);
                for (const command of ['SET ident_user=OpenSDR', 'SET compression=0', 'SET squelch=0 max=0',
                    'SET genattn=0', 'SET gen=0 mix=-1', 'SET agc=1 hang=0 thresh=-100 slope=6 decay=1000 manGain=50']) this.send(socket, command);
                this.configure(); this.send(socket, 'SET keepalive');
            }
            if (v.wf_setup !== undefined) {
                for (const command of ['SET wf_comp=0', 'SET maxdb=0 mindb=-140', 'SET wf_speed=3', 'SET interp=13']) this.send(socket, command);
                this.configure(); this.send(socket, 'SET keepalive');
            }
        } else if (message.tag === 'SND' && this.resampler) {
            if (this.sequence !== null && message.sequence !== ((this.sequence + 1) >>> 0)) {
                console.warn('[OpenSDR:KiwiSDR] Audiopaketluecke', { previous: this.sequence, sequence: message.sequence });
                this.player.reset();
            }
            this.sequence = message.sequence; this.lastAudio = Date.now(); this.db = message.db;
            const audio = this.resampler.process(message.samples); this.player.play(audio, audio);
            if (!this.started) { this.started = true; this.resolveStart(); this.waterfall = this.open('W/F'); }
        } else if (message.tag === 'W/F') {
            this.frame = message; this.sampleVersion++; this.sampleTime = performance.now();
        }
    }
    getSpectrum(output) {
        output.fill(-Infinity);
        if (!this.frame) return;
        const frame = this.frame, span = this.maxFrequency / 2 ** frame.zoom;
        const start = frame.start * this.maxFrequency / (1024 * 2 ** 14) + this.frequencyOffset;
        // OpenSDR erwartet FFT-Reihenfolge: positive, dann negative Frequenzen.
        for (let i = 0; i < output.length; i++) {
            const hz = this.tuning().hz + (i < output.length / 2 ? i : i - output.length) * KIWI_SPAN / output.length;
            const bin = Math.floor((hz - start) / span * frame.values.length);
            if (bin >= 0 && bin < frame.values.length) output[i] = frame.values[bin] + this.calibration;
        }
    }
    meter() { const active = !this.closed && this.started && Date.now() - this.lastAudio < 1500;
        return { active, rmsDb: this.db, peakDb: this.db, clipped: false, unit: 'dBm', generation: this.session }; }
    fail(error) {
        if (this.closed) return;
        logKiwiFailure(this.url, error.message, { stream: 'SND' });
        const reject = this.rejectStart; this.rejectStart = null; this.close();
        if (reject) reject(error); else this.onError(error);
    }
    close() {
        if (this.closed) return;
        this.closed = true; clearTimeout(this.deadline); clearInterval(this.keepalive);
        for (const socket of this.sockets) { socket.onmessage = socket.onerror = socket.onclose = null; socket.close(); }
        this.rejectStart?.(new Error('cancelled')); this.rejectStart = null;
    }
}
