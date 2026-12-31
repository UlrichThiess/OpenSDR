import { appWorker } from './app-worker.js';
import { consoleDiagnostics } from './console-diagnostics.js';
import { ReceptionDiagnostics } from './reception-diagnostics.js';
import { getMode } from '@jtarrio/signals/demod/modes.js';

export class AnalogReceiver {
    constructor(controls, player, { makeWorker = () => appWorker('analog-worker.js'),
        accepts = () => true, diagnostics = () => null, timeout = 10000, log = consoleDiagnostics } = {}) {
        Object.assign(this, { player, makeWorker, accepts, diagnostics, timeout, log });
        this.health = new ReceptionDiagnostics(log);
        this.mode = getMode('WBFM'); this.rate = 1024000; this.epoch = 0; this.reset = 0;
        this.serial = 0; this.pending = new Map(); this.worker = null; this.failure = null;
        this.configureAudio(controls);
        this.rds = {
            enabled: true, stationName: '', onData: () => {},
            setEnabled: enabled => { if (this.rds.enabled !== enabled) { this.rds.enabled = enabled; this.rds.reset(); } },
            reset: () => { this.health.reset(); this.epoch++; this.reset++; this.rds.stationName = ''; }
        };
    }
    setSampleRate(rate) { if (rate !== this.rate) { this.rate = rate; this.rds.reset(); } }
    setMode(mode) { if (mode.scheme !== this.mode.scheme || mode.drm !== this.mode.drm || mode.dmr !== this.mode.dmr || mode.rtty !== this.mode.rtty || mode.dcf77 !== this.mode.dcf77 || mode.dgnss !== this.mode.dgnss || mode.navtex !== this.mode.navtex) this.rds.reset(); this.mode = { ...mode }; }
    getMode() { return { ...this.mode }; }
    configureAudio(controls) { this.controls = { deemphasis: controls.deemphasis, 'cw-tone': controls['cw-tone'] }; }
    setVolume(value) { this.player.setVolume(value); }
    getVolume() { return this.player.getVolume(); }
    open() {
        if (this.failure) throw this.failure;
        if (this.worker) return this.worker;
        const worker = this.worker = this.makeWorker();
        worker.onmessage = ({ data }) => {
            if (worker !== this.worker) return;
            const request = this.pending.get(data.id);
            if (!request) return;
            this.pending.delete(data.id); clearTimeout(request.timer);
            if (data.error) { request.reject(new Error(data.error)); this.fail(new Error(data.error)); }
            else request.resolve(data.result);
        };
        worker.onerror = event => { if (worker === this.worker) this.fail(new Error(event.message || 'Audio-/RDS-Worker fehlgeschlagen.')); };
        worker.onmessageerror = () => { if (worker === this.worker) this.fail(new Error('Audio-/RDS-Worker: Ungültige Antwort.')); };
        return worker;
    }
    fail(error) {
        this.log.error('analog-worker', error.message || String(error), { pendingBlocks: this.pending.size, stack: error.stack });
        this.failure = error; this.worker?.terminate(); this.worker = null;
        for (const request of this.pending.values()) { clearTimeout(request.timer); request.reject(error); }
        this.pending.clear();
    }
    close() {
        this.health.reset(); this.epoch++; this.worker?.terminate(); this.worker = null; this.failure = null;
        // Normales Beenden darf keinen nachtraeglichen Empfangsfehler erzeugen.
        for (const request of this.pending.values()) { clearTimeout(request.timer); request.resolve(null); }
        this.pending.clear();
    }
    async process(block) {
        if (!this.accepts(block)) return;
        if (this.pending.size >= 2) throw new Error('Audio-/RDS-Verarbeitung: Zu viele ausstehende IQ-Blöcke.');
        const worker = this.open(), epoch = this.epoch, audioGeneration = this.player.generation || 0;
        const diagnostics = this.diagnostics(), measure = !!diagnostics?.active;
        const measurement = diagnostics?.session;
        const start = measure ? performance.now() : 0;
        const id = ++this.serial, I = block.I.slice(), Q = block.Q.slice();
        const resultPromise = new Promise((resolve, reject) => {
            const timer = setTimeout(() => this.fail(new Error('Audio-/RDS-Worker antwortet nicht.')), this.timeout);
            this.pending.set(id, { resolve, reject, timer });
            try {
                worker.postMessage({ id, block: { I, Q, frequency: block.frequency }, measure,
                    config: { rate: this.rate, outputRate: this.player.sampleRate, mode: this.mode, controls: this.controls,
                        ...((this.mode.drm || this.mode.dmr) && {dmrSlot:this.dmrSlot,gaps:block.data?.rspGaps}),
                        rdsEnabled: this.rds.enabled, reset: this.reset, audioGeneration, filter: this.player.filter.config }
                }, [I.buffer, Q.buffer]);
            } catch (error) { this.fail(error); }
        });
        if (measure) {
            diagnostics.record('Worker-Versand Hauptthread', performance.now() - start);
            diagnostics.sample?.('DSP-Auftraege offen', this.pending.size, 'Bloecke');
        }
        const result = await resultPromise;
        const measuredReply = measure && diagnostics.active && diagnostics.session === measurement;
        if (measuredReply) {
            diagnostics.record('Worker-Antwortzeit', performance.now() - start);
            for (const [name, duration] of Object.entries(result?.timings || {})) diagnostics.record(name, duration);
        }
        if (!result || worker !== this.worker || epoch !== this.epoch || audioGeneration !== (this.player.generation || 0) || !this.accepts(block)) return;
        this.health.processing(result.workMs, block.I.length / this.rate * 1000, { decoder: this.mode.scheme });
        if (result.drm) {
            this.onDrm?.(result.left,result.right,48000,result.restart);
            return;
        }
        this.health.rds(result.diagnostics, this.rds.enabled && this.mode.scheme === 'WBFM');
        for (const data of result.messages) if (data.tmc) this.health.tmc(data.tmc);
        const outputAt = measuredReply ? performance.now() : 0;
        this.rds.stationName = result.stationName;
        if (result.dmr?.length) this.onDmr?.(result.dmr);
        this.onAudio?.(result.left);
        this.player.playProcessed(result.left, result.right, block.data?.rspGaps);
        for (const data of result.messages) this.rds.onData(data);
        if (measuredReply) diagnostics.record('Audioausgabe + RDS-Anzeige Hauptthread', performance.now() - outputAt);
    }
}

// Radio haelt genau zwei Leseauftraege offen. Erst nach der DSP-Antwort wird
// weitergelesen; dadurch bleibt auch bei langsamen Rechnern die Queue begrenzt.
export class AnalogProcessingSource {
    constructor(source, receiver) { this.source = source; this.receiver = receiver; this.closed = false; }
    setSampleRate(rate) { return this.source.setSampleRate(rate); }
    setCenterFrequency(hz) { return this.source.setCenterFrequency(hz); }
    setParameter(name, value) { return this.source.setParameter(name, value); }
    startReceiving() { return this.source.startReceiving(); }
    async readSamples(length) {
        const diagnostics = this.receiver.diagnostics?.(), measure = !!diagnostics?.active;
        const session = diagnostics?.session, start = measure ? performance.now() : 0;
        const block = await this.source.readSamples(length);
        if (!this.closed && measure && diagnostics.active && diagnostics.session === session) {
            diagnostics.record('IQ-Daten warten', performance.now() - start);
            diagnostics.sample('IQ-Blockdauer', block.I.length / this.receiver.rate * 1000, 'ms');
            const data = block.data || {};
            diagnostics.sample('RSP-Rohpuffer', data.rspBufferedBlocks, 'Bloecke');
            diagnostics.sample('RSP-IQ-Restpuffer', data.rspBufferedSamples / this.receiver.rate * 1000, 'ms');
            diagnostics.sample('RSP-Verworfene Bytes gesamt', data.rspDroppedBytes, 'Bytes');
            diagnostics.sample('RSP-Paketluecken gesamt', data.rspGaps, 'Luecken');
        }
        if (!this.closed) await this.receiver.process(block);
        return block;
    }
    close() { this.closed = true; this.receiver.close(); return this.source.close(); }
}
