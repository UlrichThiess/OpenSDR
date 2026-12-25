import { consoleDiagnostics } from './console-diagnostics.js';
import { ReceptionDiagnostics } from './reception-diagnostics.js';
// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
export const DAB_RATE = 2048000;
// Band-III-Kanaele (MHz), einschliesslich der in Deutschland verwendeten N-Kanaele.
export const dabChannels = [
    ['5A',174.928],['5B',176.640],['5C',178.352],['5D',180.064],
    ['6A',181.936],['6B',183.648],['6C',185.360],['6D',187.072],
    ['7A',188.928],['7B',190.640],['7C',192.352],['7D',194.064],
    ['8A',195.936],['8B',197.648],['8C',199.360],['8D',201.072],
    ['9A',202.928],['9B',204.640],['9C',206.352],['9D',208.064],
    ['10A',209.936],['10N',210.096],['10B',211.648],['10C',213.360],['10D',215.072],
    ['11A',216.928],['11N',217.088],['11B',218.640],['11C',220.352],['11D',222.064],
    ['12A',223.936],['12N',224.096],['12B',225.648],['12C',227.360],['12D',229.072],
    ['13A',230.784],['13B',232.496],['13C',234.208],['13D',235.776],['13E',237.488],['13F',239.200]
].map(([name, mhz]) => ({ name, hz: Math.round(mhz * 1e6) }));
export const nearestDabChannel = hz => dabChannels.reduce((best, row) => Math.abs(row.hz - hz) < Math.abs(best.hz - hz) ? row : best, dabChannels[0]);

// FIC-Tabellen kommen stueckweise: gespeicherte Programm-ID nicht vorschnell ersetzen.
export function dabServiceChoice(stations, selected, complete = false, elapsed = 0) {
    const playable = stations.filter(row => ['DAB', 'DAB+'].includes(row.format) && row.start !== undefined);
    if (!playable.length || playable.some(row => row.sid === selected)) return null;
    if (selected !== null && !complete && elapsed < 8000) return null;
    return (playable.find(row => row.format === 'DAB+') || playable[0]).sid;
}

export function createDabWorker() {
    if (!globalThis.OpenSDRDab) throw new Error('vendor/dab/runtime.js');
    const url = URL.createObjectURL(new Blob([globalThis.OpenSDRDab.source], { type: 'text/javascript' }));
    try { return new Worker(url); } finally { URL.revokeObjectURL(url); }
}

// Kontinuierliche lineare Audio-Interpolation; Phase und letzter Sample bleiben blockuebergreifend erhalten.
export class DabPcm {
    constructor(outputRate = 48000) { this.outputRate = outputRate; this.reset(); }
    reset() { this.rate = 0; this.position = 0; this.tail = null; }
    convert(pcm, rate) {
        if (!Number.isFinite(rate) || rate < 8000 || rate > 96000 || pcm.length % 2) throw new Error('Invalid DAB PCM');
        if (this.rate !== rate) { this.reset(); this.rate = rate; }
        if (rate === this.outputRate) {
            const left = new Float32Array(pcm.length / 2), right = new Float32Array(left.length);
            for (let i = 0; i < left.length; i++) { left[i] = pcm[2 * i]; right[i] = pcm[2 * i + 1]; }
            return { left, right };
        }
        const input = this.tail ? new Float32Array(pcm.length + 2) : pcm;
        if (this.tail) { input.set(this.tail); input.set(pcm, 2); }
        const frames = input.length / 2, step = rate / this.outputRate;
        const count = Math.max(0, Math.ceil((frames - 1 - this.position) / step));
        const left = new Float32Array(count), right = new Float32Array(count);
        for (let i = 0; i < count; i++, this.position += step) {
            const n = Math.floor(this.position), f = this.position - n;
            left[i] = input[2 * n] * (1 - f) + input[2 * n + 2] * f;
            right[i] = input[2 * n + 1] * (1 - f) + input[2 * n + 3] * f;
        }
        this.position -= frames - 1; this.tail = input.slice(-2);
        return { left, right };
    }
}

export class DabReceiver {
    constructor(player, onUpdate, makeWorker = createDabWorker, codecs = globalThis.OpenSDRDab?.codecs, diagnostics = () => null, log = consoleDiagnostics) {
        this.diagnostics = diagnostics; this.log = log; this.health = new ReceptionDiagnostics(log); this.measurements = new Map(); this.serial = 0;
        this.player = player; this.onUpdate = onUpdate; this.makeWorker = makeWorker; this.codecs = codecs;
        this.pcm = new DabPcm(player.sampleRate); this.rate = DAB_RATE;
        this.worker = null; this.generation = 0; this.running = false; this.enabled = false;
        this.frequency = null; this.selected = null; this.pending = 0; this.ready = false; this.failed = false;
    }
    setSampleRate(rate) { if (rate !== this.rate) this.reset(); this.rate = rate; }
    setEnabled(enabled) { if (this.enabled !== enabled) { this.enabled = enabled; this.reset(); } this.sync(); }
    setRunning(running) { this.running = running; this.failed = false; if (!running) this.close(); else this.sync(); }
    sync() {
        if (!this.enabled || !this.running) { this.close(); return; }
        if (this.worker || this.failed) return;
        try {
            const worker = this.worker = this.makeWorker();
            worker.onerror = worker.onmessageerror = event => { if (worker === this.worker) this.fail(event.message || 'Ungültige DAB-Worker-Antwort.'); };
            worker.onmessage = ({ data }) => {
                if (worker !== this.worker) return;
                if (data.error) { this.fail(data.error); return; }
                if (data.ready) { this.ready = true; this.reset(); return; }
                if (data.generation !== this.generation) return;
                if (data.quality) this.pending = Math.max(0, this.pending - 1);
                const request = this.measurements.get(data.measurement);
                this.measurements.delete(data.measurement);
                const diagnostics = this.diagnostics(), measure = !!(request && diagnostics?.active && request.session === diagnostics.session);
                if (measure) {
                    diagnostics.record('DAB Worker-Antwortzeit', performance.now() - request.start);
                    diagnostics.record('DAB Kernverarbeitung Worker', data.workMs);
                    for (const [name, time] of Object.entries(data.timings || {})) diagnostics.record(name, time);
                    diagnostics.sample('DAB-Synchronisationsverluste gesamt', data.quality?.lost, 'Verluste');
                    diagnostics.count('DAB-Audioeinheiten fehlerhaft', data.sel?.unitsBad || 0);
                }
                this.health.dab(data, { frequencyHz: this.frequency, serviceId: this.selected });
                const audioAt = measure ? performance.now() : 0;
                if (data.pcm?.length) {
                    const audio = this.pcm.convert(data.pcm, data.rate);
                    if (audio.left.length) this.player.play(audio.left, audio.right);
                }
                const displayAt = measure ? performance.now() : 0;
                if (measure) diagnostics.record('DAB Audioaufbereitung Hauptthread', displayAt - audioAt);
                this.onUpdate(data);
                if (measure) diagnostics.record('DAB Anzeige Hauptthread', performance.now() - displayAt);
            };
            worker.postMessage({ init: this.codecs });
        } catch (error) { this.fail(error.message); }
    }
    fail(error) { this.log.error('dab-worker', String(error), { frequencyHz: this.frequency, serviceId: this.selected, pendingBlocks: this.pending }); this.close(); this.failed = true; this.onUpdate({ error }); }
    close() { this.health.reset(); this.worker?.terminate(); this.worker = null; this.ready = false; this.pending = 0; this.measurements.clear(); this.generation++; this.pcm.reset(); }
    reset(frequency = this.frequency, selected = this.selected) {
        this.health.reset();
        this.frequency = frequency; this.selected = selected; this.generation++; this.pending = 0; this.measurements.clear(); this.pcm.reset(); this.failed = false;
        if (this.worker && this.ready) {
            this.worker.postMessage({ reset: true, generation: this.generation });
            if (selected !== null) this.worker.postMessage({ select: selected, generation: this.generation });
        }
        this.onUpdate({ reset: true });
    }
    select(sid) {
        this.health.resetDabService();
        this.selected = sid; this.generation++; this.pending = 0; this.measurements.clear(); this.pcm.reset();
        if (this.worker && this.ready) this.worker.postMessage({ select: sid, generation: this.generation });
    }
    receiveSamples(block) {
        if (!this.enabled || !this.running || !this.ready || this.rate !== DAB_RATE || block.frequency !== this.frequency) return;
        // Keine unbegrenzte Warteschlange: langsame Rechner muessen neu synchronisieren.
        if (this.pending * block.I.length > DAB_RATE) { this.fail('DAB decoder overload'); return; }
        const diagnostics = this.diagnostics(), measure = !!diagnostics?.active, start = measure ? performance.now() : 0;
        const re = block.I.slice(), im = block.Q.slice(); this.pending++;
        if (this.pending * block.I.length > DAB_RATE / 2) this.log.warn('dab-backlog', 'DAB-Verarbeitung staut sich.', { queuedMs: this.pending * block.I.length / DAB_RATE * 1000, pendingBlocks: this.pending });
        const measurement = measure ? ++this.serial : undefined;
        if (measure) this.measurements.set(measurement, { start, session: diagnostics.session });
        this.worker.postMessage({ re, im, bandwidthHz:this.bandwidthHz, generation: this.generation, measurement }, [re.buffer, im.buffer]);
        if (measure) {
            diagnostics.record('DAB Versand Hauptthread', performance.now() - start);
            diagnostics.sample('DAB-Auftraege offen', this.pending, 'Bloecke');
        }
    }
}

export class DabDemo {
    constructor(makeWorker = createDabWorker) { this.makeWorker = makeWorker; this.worker = null; this.pending = null; this.queue = Promise.resolve(); this.closed = false; }
    read(length, frequency) {
        const task = this.queue.then(() => this.readBlock(length, frequency));
        this.queue = task.catch(() => {});
        return task;
    }
    async readBlock(length, frequency) {
        if (this.closed) throw new Error('DAB demo stopped');
        if (!this.worker) {
            const worker = this.worker = this.makeWorker();
            worker.onmessage = ({ data }) => { const pending = this.pending; this.pending = null; if (data.error) pending?.reject(new Error(data.error)); else pending?.resolve(data); };
            worker.onerror = event => { this.pending?.reject(new Error(event.message)); this.pending = null; };
            await this.request({ demoInit: globalThis.OpenSDRDab.demo });
        }
        return this.request({ demoRead: { length, frequency } });
    }
    request(data) { return new Promise((resolve, reject) => { this.pending = { resolve, reject }; this.worker.postMessage(data); }); }
    close() { this.closed = true; this.pending?.reject(new Error('DAB demo stopped')); this.pending = null; this.worker?.terminate(); this.worker = null; }
}
