const round = value => Math.round(value * 100) / 100;

export function timingSummary(values, count = values.length, total = values.reduce((sum, value) => sum + value, 0), maximum = Math.max(0, ...values)) {
    const sorted = values.slice().sort((a, b) => a - b);
    const percentile = fraction => sorted.length ? round(sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)]) : null;
    return { count, samples: sorted.length, meanMs: count ? round(total / count) : null, medianMs: percentile(.5), p95Ms: percentile(.95), maxMs: round(maximum), totalMs: round(total) };
}

// Ausgeschaltet werden weder Stichproben gesammelt noch Beobachter gestartet.
export class PerformanceDiagnostics {
    constructor({ context = () => ({}), now = () => performance.now(), logger = console,
        Observer = globalThis.PerformanceObserver, schedule = (callback, delay) => setTimeout(callback, delay), cancel = timer => clearTimeout(timer), hidden = () => globalThis.document?.hidden ?? false } = {}) {
        Object.assign(this, { context, now, logger, Observer, schedule, cancel, hidden });
        this.active = false; this.last = null; this.observers = [];
    }
    start(seconds = 10) {
        if (this.active) this.stop();
        const duration = Number.isFinite(seconds) ? Math.max(1, Math.min(60, seconds)) : 10;
        this.timings = new Map(); this.graphics = new Map(); this.metrics = new Map(); this.counters = new Map(); this.session = (this.session || 0) + 1;
        this.frames = 0; this.rafAt = this.drawAt = this.iqAt = null;
        this.backgroundMs = 0; this.startedAt = this.now(); this.hiddenAt = this.hidden() ? this.startedAt : null;
        this.startedSettings = this.context(); this.active = true; this.supported = [];
        for (const type of ['longtask', 'long-animation-frame']) {
            if (!this.Observer?.supportedEntryTypes?.includes(type)) continue;
            const observer = new this.Observer(list => this.entries(list.getEntries()));
            try { observer.observe({ type, buffered: false }); this.observers.push(observer); this.supported.push(type); }
            catch { observer.disconnect(); }
        }
        this.timer = this.schedule(() => this.stop(), duration * 1000);
        return `OpenSDR: Performance-Messung fuer ${duration} Sekunden gestartet. Tab sichtbar lassen.`;
    }
    record(name, duration) {
        if (!this.active || !Number.isFinite(duration) || duration < 0) return;
        let row = this.timings.get(name);
        if (!row) { row = { values: [], count: 0, total: 0, max: 0 }; this.timings.set(name, row); }
        row.count++; row.total += duration; row.max = Math.max(row.max, duration);
        if (row.values.length < 20000) row.values.push(duration);
    }
    present(name, image) {
        if (!this.active || this.hidden()) return;
        let row = this.graphics.get(name);
        if (!row) { row = { frames: 0, image: null }; this.graphics.set(name, row); }
        if (row.image !== image) { row.frames++; row.image = image; }
    }
    sample(name, value, unit) {
        if (!this.active || !Number.isFinite(value)) return;
        let row = this.metrics.get(name);
        if (!row) {
            row = { unit, values: [], count: 0, total: 0, min: value, max: value, first: value, last: value };
            this.metrics.set(name, row);
        }
        if (row.unit !== unit) return;
        row.count++; row.total += value; row.min = Math.min(row.min, value); row.max = Math.max(row.max, value); row.last = value;
        if (row.values.length < 20000) row.values.push(value);
    }
    count(name, amount = 1) {
        if (!this.active || !Number.isSafeInteger(amount) || amount < 0) return;
        this.counters.set(name, (this.counters.get(name) || 0) + amount);
    }
    entries(entries) {
        for (const entry of entries) {
            if (entry.startTime < this.startedAt || entry.startTime > this.now()) continue;
            const label = entry.entryType === 'longtask' ? 'Lange Hauptthread-Tasks' : 'Lange Browser-Frames';
            this.record(label, entry.duration);
            if (entry.entryType === 'long-animation-frame') {
                this.record('Blockierung in langen Frames', entry.blockingDuration);
            }
        }
    }
    visibilityChanged(hidden) {
        if (!this.active) return;
        if (hidden && this.hiddenAt === null) this.hiddenAt = this.now();
        else if (!hidden && this.hiddenAt !== null) { this.backgroundMs += this.now() - this.hiddenAt; this.hiddenAt = null; }
        this.rafAt = this.drawAt = null;
    }
    frame(timestamp, drawing) {
        if (!this.active || this.hidden()) return;
        if (this.rafAt !== null) this.record('Browser-Frameabstand', timestamp - this.rafAt);
        this.rafAt = timestamp;
        if (!drawing) return;
        if (this.drawAt !== null) this.record('Zeichenabstand', timestamp - this.drawAt);
        this.drawAt = timestamp; this.frames++;
        this.frameStarted = this.markedAt = this.now();
    }
    mark(name) {
        if (!this.active) return;
        const now = this.now(); this.record(name, now - this.markedAt); this.markedAt = now;
    }
    endFrame() { if (this.active) this.record('Zeichnen gesamt', this.now() - this.frameStarted); }
    receiver(receiver) {
        return {
            setSampleRate: rate => receiver.setSampleRate(rate),
            receiveSamples: block => {
                if (!this.active) return receiver.receiveSamples(block);
                const start = this.now();
                if (this.iqAt !== null) this.record('IQ-Blockabstand', start - this.iqAt);
                this.iqAt = start;
                try { return receiver.receiveSamples(block); }
                finally { this.record('IQ-Verarbeitung synchron', this.now() - start); }
            }
        };
    }
    stop() {
        if (!this.active) return this.last;
        this.cancel(this.timer);
        for (const observer of this.observers) { this.entries(observer.takeRecords()); observer.disconnect(); }
        this.observers = [];
        const end = this.now(), duration = end - this.startedAt;
        const background = this.backgroundMs + (this.hiddenAt === null ? 0 : end - this.hiddenAt);
        const visible = Math.max(0, duration - background);
        this.active = false;
        const timings = Object.fromEntries([...this.timings].map(([name, row]) => [name, timingSummary(row.values, row.count, row.total, row.max)]));
        const graphics = Object.fromEntries([...this.graphics].map(([name, row]) => [name, { frames: row.frames, fps: visible ? round(row.frames * 1000 / visible) : 0 }]));
        const metrics = Object.fromEntries([...this.metrics].map(([name, row]) => {
            const summary = timingSummary(row.values, row.count, row.total, row.max);
            return [name, { unit: row.unit, count: row.count, samples: row.values.length, min: round(row.min), max: round(row.max),
                mean: summary.meanMs, median: summary.medianMs, p95: summary.p95Ms, first: round(row.first), last: round(row.last) }];
        }));
        this.last = {
            format: 'opensdr-performance', timestamp: new Date().toISOString(), durationMs: round(duration), backgroundMs: round(background),
            frames: this.frames, drawFps: visible ? round(this.frames * 1000 / visible) : 0, targetFps: 30,
            supportedObservers: this.supported.slice(), settingsStart: this.startedSettings, settingsEnd: this.context(), timings, graphics,
            metrics, counters: Object.fromEntries(this.counters),
            note: 'drawFps zaehlt Zeichenlaeufe; graphics zaehlt unterschiedliche angezeigte 3D-Bilder (Historie Zieltakt 20 neue Zeilen/s). Hauptthread, DSP- und Grafik-Worker getrennt betrachten. Worker-Antwortzeit enthaelt Warteschlange und Nachrichtenlaufzeit. Grafikauftrag misst JavaScript/WebGL-Aufrufe und Bilduebergabe im Worker, keine isolierte GPU-Zeit. Keine separate USB-Worker-Zeit. Lange Tasks/Frames und Teilmessungen koennen sich ueberlappen; Zeiten nicht addieren.'
        };
        this.timings.clear();
        this.graphics.clear();
        this.metrics.clear(); this.counters.clear();
        this.logger.log(`OpenSDR Performance: ${this.last.drawFps} Zeichnungen/s (Ziel 30), ${round(duration / 1000)} s Messzeit, ${round(background / 1000)} s im Hintergrund.`);
        this.logger.table(timings);
        this.logger.log(JSON.stringify(this.last, null, 2));
        return this.last;
    }
}
