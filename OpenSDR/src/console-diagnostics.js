// Lokale Ereignisdiagnose: erste Meldung sofort, Wiederholungen gebuendelt.
export class ConsoleDiagnostics {
    constructor({ logger = console, now = Date.now, schedule = (fn, delay) => setTimeout(fn, delay), cancel = id => clearTimeout(id),
        context = () => ({}), interval = 5000, capacity = 64 } = {}) {
        Object.assign(this, { logger, now, schedule, cancel, context, interval, capacity });
        this.entries = new Map();
    }
    emit(row) {
        try {
            this.logger[row.level]?.(`[OpenSDR ${new Date(row.time).toISOString()}] ${row.message}`,
                { ...row.context, ...row.details, occurrences: row.count });
        } catch { /* Diagnose darf den Empfang nicht unterbrechen. */ }
        row.count = 0;
    }
    report(level, key, message, details = {}) {
        const time = this.now(), id = `${level}:${key}:${message}`;
        let context = {};
        try { context = { ...this.context() }; } catch { /* Noch nicht initialisiert. */ }
        let row = this.entries.get(id);
        if (!row) {
            if (this.entries.size >= this.capacity) {
                const [oldKey, old] = this.entries.entries().next().value;
                this.cancel(old.timer); if (old.count) this.emit(old); this.entries.delete(oldKey);
            }
            row = { level, message, context, details: { ...details }, time, count: 1 };
            this.entries.set(id, row); this.emit(row);
            row.timer = this.schedule(() => this.finish(id), this.interval);
            row.timer?.unref?.();
        } else {
            row.context = context; row.details = { ...details }; row.time = time; row.count++;
        }
    }
    finish(id) {
        const row = this.entries.get(id);
        if (!row) return;
        if (!row.count) { this.entries.delete(id); return; }
        this.emit(row);
        row.timer = this.schedule(() => this.finish(id), this.interval);
        row.timer?.unref?.();
    }
    flush() {
        for (const row of this.entries.values()) { this.cancel(row.timer); if (row.count) this.emit(row); }
        this.entries.clear();
    }
    info(key, message, details) { this.report('info', key, message, details); }
    warn(key, message, details) { this.report('warn', key, message, details); }
    error(key, message, details) { this.report('error', key, message, details); }
}

export const consoleDiagnostics = new ConsoleDiagnostics();
