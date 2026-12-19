// Nur Laufzeiten und Zustandswechsel. Keine Nutzdaten, Namen, Adressen oder Abstimmfrequenzen.
const precision = value => Number.isFinite(value) ? Math.round(value * 10) / 10 : null;
const windowMs = 60000;

export class KiwiAnalysis {
    constructor(now = () => performance.now()) {
        this.now = now;
        this.origin = now();
        this.utc = Date.now();
        this.events = [];
        this.last = {};
        this.environment();
    }
    time() { return this.end ?? precision(this.now() - this.origin); }
    record(type, fields = {}, ms = this.time()) {
        if (this.end !== undefined) return;
        this.events.push({ ms, type, ...fields });
        while (this.events.length > 8192 || this.events[0].ms < ms - windowMs) this.events.shift();
    }
    environment() {
        const visibility = globalThis.document?.visibilityState, online = globalThis.navigator?.onLine;
        if (this.visibility !== visibility || this.online !== online) {
            this.visibility = visibility; this.online = online;
            this.record('browser', { visibility, online });
        }
    }
    frame() {
        const ms = this.time();
        if (this.last.frame != null && ms - this.last.frame >= 80) {
            this.record('frame-delay', { intervalMs: precision(ms - this.last.frame) });
        }
        this.last.frame = ms;
    }
    packet(stream, fields, ms = this.time()) {
        const previous = this.last[stream];
        this.last[stream] = ms;
        this.record(stream, { intervalMs: precision(ms - previous), ...fields }, ms);
    }
    close() {
        this.record('stop');
        this.end = this.time();
    }
    snapshot(version) {
        const end = this.time();
        const events = this.events.filter(event => event.ms >= end - windowMs);
        const summary = {};
        for (const stream of ['SND', 'W/F']) {
            const rows = events.filter(row => row.type === stream);
            summary[stream] = { packets: rows.length, lastPacketAgoMs: precision(end - this.last[stream]),
                maxIntervalMs: Math.max(0, ...rows.map(row => row.intervalMs)) };
        }
        const audio = events.filter(row => row.type === 'SND');
        const levels = audio.map(row => row.aheadMs).filter(Number.isFinite);
        summary.minBufferMs = levels.length ? Math.min(...levels) : null;
        summary.sequenceGaps = audio.filter(row => row.sequenceGap).length;
        summary.bufferEvents = audio.reduce((counts, row) => {
            if (row.reason) counts[row.reason] = (counts[row.reason] ?? 0) + 1;
            return counts;
        }, {});
        summary.maxFrameDelayMs = Math.max(0, ...events.filter(row => row.type === 'frame-delay').map(row => row.intervalMs));
        return { version, source: 'KiwiSDR', startUtc: new Date(this.utc).toISOString(),
            fromMs: Math.max(0, end - windowMs), toMs: end, stopped: this.end !== undefined,
            visibility: this.visibility, online: this.online, audio: this.audio, summary, events };
    }
}

export function saveKiwiAnalysis(trace, version) {
    const data = JSON.stringify(trace.snapshot(version));
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    link.href = url;
    link.download = 'OpenSDR-KiwiSDR-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
    try { link.click(); } finally { setTimeout(() => URL.revokeObjectURL(url), 60000); }
}
