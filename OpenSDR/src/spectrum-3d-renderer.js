import { appWorker } from './app-worker.js';
import { consoleDiagnostics } from './console-diagnostics.js';
import { SpectrumProfileTransfer } from './spectrum-profile-transfer.js';

// Nur fertige Bilder kommen auf den Hauptthread. Langsame Grafiktreiber duerfen
// weder USB noch Audio aufhalten; maximal ein Bildauftrag bleibt ausstehend.
export class Spectrum3DRenderer {
    constructor({ makeWorker = () => appWorker('spectrum-3d-worker.js'),
        supported = () => typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined',
        schedule = (callback, delay) => setTimeout(callback, delay), cancel = timer => clearTimeout(timer),
        diagnostics = () => null, label = '3D', now = () => performance.now(), onCapability = () => {}, log = consoleDiagnostics } = {}) {
        Object.assign(this, { makeWorker, supported, schedule, cancel, diagnostics, label, now, onCapability, log });
        this.transfer = new SpectrumProfileTransfer();
        this.serial = 0; this.epoch = 0; this.pending = null; this.worker = null; this.image = null; this.failed = false;
    }
    reset() {
        this.epoch++; this.image?.bitmap.close(); this.image = null; this.lastProfiles = this.lastColors = null; this.lastKey = null;
        this.transfer.reset();
    }
    reportCapability(capability) {
        if (!capability || JSON.stringify(capability) === JSON.stringify(this.capability)) return;
        this.capability = capability; this.onCapability(capability, this.label);
    }
    fail(error, capability = { ...this.capability, status: 'failed' }) {
        this.error = error?.message || error || "Grafik-Worker fehlgeschlagen";
        if (capability.status === 'failed') this.log.error('graphics-worker-' + this.label, String(this.error), { display: this.label, stack: error?.stack });
        this.worker?.terminate(); this.worker = null;
        if (this.pending) this.cancel(this.pending.timer);
        this.pending = null; this.failed = true; this.reset();
        this.reportCapability(capability);
    }
    open() {
        if (this.worker) return this.worker;
        if (this.failed) return null;
        if (!this.supported()) { this.reportCapability({ status: 'unsupported' }); return null; }
        const worker = this.worker = this.makeWorker();
        worker.onmessage = ({ data }) => {
            const request = this.pending;
            if (worker !== this.worker || !request || data.id !== request.id) { data.bitmap?.close(); return; }
            this.pending = null; this.cancel(request.timer);
            if (data.unavailable || !data.bitmap) { this.fail(data.error, data.capability); return; }
            this.reportCapability(data.capability);
            if (request.epoch !== this.epoch) { data.bitmap.close(); return; }
            const measurement = request.measurement;
            if (measurement?.diagnostics.active && measurement.session === measurement.diagnostics.session) {
                measurement.diagnostics.record(`${this.label} Antwortzeit`, this.now() - measurement.started);
                measurement.diagnostics.record(`${this.label} Grafikauftrag`, data.renderMs);
            }
            this.image?.bitmap.close(); this.image = { bitmap: data.bitmap, key: request.key, profiles: request.profiles };
        };
        worker.onerror = worker.onmessageerror = event => { if (worker === this.worker) this.fail(event.message); };
        return worker;
    }
    paint(ctx, options) {
        try {
            const worker = this.open();
            if (!worker) return false;
            const transform = ctx.getTransform(), scaleX = Math.hypot(transform.a, transform.b), scaleY = Math.hypot(transform.c, transform.d);
            const width = Math.max(1, Math.round(options.width * scaleX)), height = Math.max(1, Math.round(options.height * scaleY));
            const lineWidth = (options.ratio ?? 1) * scaleX * (options.colorProfiles ? 1 : .6);
            const { bounds, colorBounds = bounds, palette, contrast = 100, planes, profiles, colorProfiles } = options;
            const key = JSON.stringify([width, height, lineWidth, bounds.min, bounds.max, palette, contrast, planes]);
            // Der automatische Rauschboden aendert sich mit jedem FFT. Seine Farben
            // duerfen wie die Profile einen Grafikauftrag nachlaufen, sonst wird nie
            // ein fertiges Bild verwendet. Geometrie und Bedienwerte muessen passen.
            const frameKey = JSON.stringify([key, colorBounds.min, colorBounds.max]);
            const changed = frameKey !== this.lastKey || profiles.length !== this.lastProfiles?.length ||
                profiles.some((profile, i) => profile !== this.lastProfiles[i] || colorProfiles?.[i] !== this.lastColors?.[i]);
            if (!this.pending && changed) {
                // Beide Profilarten nutzen denselben Cache. Nur neue Zeilen uebertragen.
                const id = ++this.serial, profileData = this.transfer.encode(colorProfiles ? profiles.concat(colorProfiles) : profiles);
                const timer = this.schedule(() => this.fail(), 15000);
                const diagnostics = this.diagnostics();
                const measurement = diagnostics?.active ? { diagnostics, session: diagnostics.session, started: this.now() } : null;
                this.pending = { id, key, epoch: this.epoch, timer, profiles: profiles.slice(), measurement };
                this.lastKey = frameKey; this.lastProfiles = profiles.slice(); this.lastColors = colorProfiles?.slice();
                worker.postMessage({ id, measure: !!measurement, options: { width, height, lineWidth, bounds, colorBounds, palette, contrast, planes, profileData } }, profileData.updates.map(row => row.values.buffer));
            }
            // Nach Zoom, Groessenaenderung oder anderer Farbskala keine alten Achsen zeigen.
            if (!this.image || this.image.key !== key) return false;
            ctx.drawImage(this.image.bitmap, 0, 0, options.width, options.height);
            this.diagnostics()?.present(this.label, this.image);
            return true;
        } catch (error) { this.fail(error); return false; }
    }
}
