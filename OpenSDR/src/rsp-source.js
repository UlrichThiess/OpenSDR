// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { RSP_FILTERS, RSP_RATES, isRspDuo, sameRsp, rspIdentity, prepareRsp, deadline } from './rsp-usb.js';

export class RspProvider {
    constructor(getConfig, onDevice = () => {}) { this.getConfig = getConfig; this.onDevice = onDevice; this.identity = null; }
    async select() {
        const device = await navigator.usb.requestDevice({ filters: RSP_FILTERS });
        if (!isRspDuo(device)) throw new Error('Nur RSPduo wird derzeit unterstützt.');
        this.identity = rspIdentity(device); this.onDevice(this.identity); return device;
    }
    async get() {
        const known = this.identity ? (await navigator.usb.getDevices()).filter(d => sameRsp(d, this.identity)) : [];
        const device = known.length === 1 ? known[0] : await this.select();
        const base = new URL('vendor/openrsp/', document.baseURI).href;
        this.identity = await prepareRsp(device, base); this.onDevice(this.identity);
        const source = new RspSource(this.getConfig, new Worker(new URL('assets/rsp-worker.js', document.baseURI)));
        try { await source.rpc('open', { identity: this.identity, base }); return source; }
        catch (error) { await source.close().catch(() => {}); throw error; }
    }
}

export class RspSource {
    constructor(getConfig, worker) {
        this.getConfig = getConfig; this.worker = worker; this.rate = 2048000; this.frequency = 99500000;
        this.ppm = 0; this.running = false; this.closed = false; this.serial = 0; this.pending = new Map();
        worker.onmessage = ({ data }) => {
            const task = this.pending.get(data.id);
            if (!task) return;
            this.pending.delete(data.id);
            data.error ? task.reject(new Error(data.error)) : task.resolve(data.result);
        };
        worker.onerror = event => this.dispose(new Error(event.message || 'RSPduo-Worker fehlgeschlagen.'));
    }
    dispose(error) { this.running = false; this.closed = true; this.worker.terminate(); this.fail(error); }
    fail(error) { for (const task of this.pending.values()) task.reject(error); this.pending.clear(); }
    rpc(type, value) {
        if (this.closed) return Promise.reject(new Error('RSPduo-Verbindung beendet.'));
        const id = ++this.serial;
        return deadline(new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); this.worker.postMessage({ id, type, value }); }),
            20000, 'RSPduo-Zeitüberschreitung.', () => this.dispose(new Error('RSPduo antwortet nicht.')))
            .finally(() => this.pending.delete(id));
    }
    async configure() {
        await this.rpc('configure', { ...this.getConfig(this.frequency), hz: this.frequency, rate: this.rate, ppm: this.ppm });
    }
    async setSampleRate(rate) {
        if (!RSP_RATES.includes(String(rate))) throw new Error('Abtastrate wird vom RSPduo nicht unterstützt.');
        this.rate = rate; if (this.running) await this.configure(); return rate;
    }
    async setCenterFrequency(hz) {
        this.frequency = hz; if (this.running) await this.configure(); return hz;
    }
    async setParameter(name, value) {
        if (name === 'frequency_correction') this.ppm = value;
        // RTL-spezifische Parameter haben eigene, getrennte SDRplay-Einstellungen.
        if (this.running && (name === 'frequency_correction' || name === 'rsp_config')) await this.configure();
        return value;
    }
    async startReceiving() { await this.configure(); this.running = true; }
    readSamples(length) { return this.rpc('read', length); }
    async close() {
        if (this.closed) return;
        try { await this.rpc('close'); } finally {
            this.running = false; this.closed = true; this.worker.terminate(); this.fail(new Error('RSPduo-Verbindung beendet.'));
        }
    }
}
