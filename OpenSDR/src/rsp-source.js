// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { APP_VERSION } from './version.js';
import { RSP_FILTERS, RSP_RATES, isRspDuo, sameRsp, rspIdentity, rspBootloader, prepareRsp, deadline } from './rsp-usb.js';

export class RspProvider {
    constructor(getConfig, onDevice = () => {}, usb = globalThis.navigator?.usb) {
        this.getConfig = getConfig; this.onDevice = onDevice; this.usb = usb;
        this.identity = null; this.device = null; this.selection = null;
    }
    select() {
        // requestDevice unmittelbar im Klick-Handler aufrufen, vor jeder Warteschlange.
        this.selection = this.usb.requestDevice({ filters: RSP_FILTERS }).then(device => {
            this.useDevice(device);
            return device;
        });
        // Radio.start kann noch auf andere Befehle warten; Ablehnung sofort behandeln.
        this.selection.catch(() => {});
        return this.selection;
    }
    selectForStart() {
        return this.select();
    }
    useDevice(device) {
        if (!isRspDuo(device)) throw new Error('Nur RSPduo wird derzeit unterstützt.');
        this.device = device; this.identity = rspIdentity(device);
        this.selection = Promise.resolve(device); this.onDevice(this.identity);
    }
    async restore() {
        if (!this.identity || !this.usb) return;
        const identity = this.identity;
        const known = (await this.usb.getDevices()).filter(device => sameRsp(device, identity));
        // Eine inzwischen angeklickte Auswahl hat Vorrang vor der Wiederherstellung.
        if (!this.selection && this.identity === identity && known.length === 1) this.device = known[0];
    }
    async getDevice() {
        const selected = this.selection ? await this.selection : this.device;
        if (selected) {
            const identity = rspIdentity(selected);
            const known = (await this.usb.getDevices()).filter(device => sameRsp(device, identity));
            // WebUSB kann den abgemeldeten ROM-Lader noch kurz mit auflisten.
            const ready = known.filter(device => !rspBootloader(device));
            if (ready.length === 1) { this.device = ready[0]; return this.device; }
            if (known.length === 1) { this.device = known[0]; return this.device; }
        }
        this.device = null; this.selection = null;
        // Hier fehlt die Benutzeraktion. Niemals nachtraeglich einen Dialog oeffnen.
        throw new Error('Bitte „Empfang starten“ anklicken und RSPduo erneut freigeben.');
    }
    async prepareDevice(device) {
        const loading = this.beginFirmware?.();
        try {
            const base = new URL('vendor/openrsp/', document.baseURI).href;
            return await prepareRsp(device, base, this.usb, fetch, loading);
        } finally { loading?.close(); }
    }
    async get() {
        const device = await this.getDevice();
        if (rspBootloader(device)) this.useDevice(await this.prepareDevice(device));
        const base = new URL('vendor/openrsp/', document.baseURI).href;
        const source = new RspSource(this.getConfig, new Worker(new URL('assets/rsp-worker.js?v='+APP_VERSION, document.baseURI)), this.onRecovery, this.onThroughput);
        try { await source.rpc('open', { identity: this.identity, base }); return source; }
        catch (error) { await source.close().catch(() => {}); throw error; }
    }
}

export class RspSource {
    constructor(getConfig, worker, onRecovery, onThroughput) {
        this.onThroughput = onThroughput;
        this.getConfig = getConfig; this.worker = worker; this.rate = 2048000; this.frequency = 99500000;
        this.ppm = 0; this.running = false; this.closed = false; this.serial = 0; this.pending = new Map();
        worker.onmessage = ({ data }) => {
            if (data.throughput) {
                if (!this.closed && !this.closing) this.onThroughput?.(data.throughput);
                return;
            }
            if (data.recovery) { onRecovery?.(data.recovery); return; }
            const task = this.pending.get(data.id);
            if (!task) return;
            this.pending.delete(data.id);
            data.error ? task.reject(new Error(data.error)) : task.resolve(data.result);
        };
        worker.onerror = event => this.dispose(new Error(event.message || 'RSPduo-Worker fehlgeschlagen.'));
    }
    dispose(error) { this.running = false; this.closed = true; this.worker.terminate(); this.fail(error); this.onThroughput?.(null); }
    fail(error) { for (const task of this.pending.values()) task.reject(error); this.pending.clear(); }
    rpc(type, value) {
        if (this.closed || this.closing) return Promise.reject(new Error('RSPduo-Verbindung beendet.'));
        const id = ++this.serial;
        return deadline(new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); this.worker.postMessage({ id, type, value,
                ...(type==='read' && this.rate===8000000 ? {sentAt:Date.now()} : {}) }); }),
            type === 'configure' || type === 'read' ? 30000 : 20000, 'RSPduo-Zeitüberschreitung.', () => this.dispose(new Error('RSPduo antwortet nicht.')))
            .finally(() => this.pending.delete(id));
    }
    async configure() {
        const config = { ...this.getConfig(this.frequency), hz: this.frequency, rate: this.rate, ppm: this.ppm };
        if (this.lastRate !== config.rate || this.lastTuner !== config.tuner) this.onThroughput?.(null);
        this.lastRate = config.rate; this.lastTuner = config.tuner;
        await this.rpc('configure', config);
    }
    async setRateAndFrequency(rate, hz) {
        this.frequency = hz;
        return this.setSampleRate(rate);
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
    close() {
        if (this.closing) return this.closing;
        if (this.closed) return Promise.resolve();
        this.onThroughput?.(null);
        this.closing = this.rpc('close').finally(() => {
            this.running = false; this.closed = true; this.worker.terminate(); this.fail(new Error('RSPduo-Verbindung beendet.'));
        });
        return this.closing;
    }
}
