// OpenSDR, GPL-3.0-or-later.
// Der Durchsatz misst USB-Eingaenge, die Stoerungen die Kontinuitaet.
// Ein schneller Folgeauftrag kann eine Luecke im Sekundenmittel verdecken.
const holdMs = 5000;
const losses = new Set(['gaps', 'droppedBytes', 'overflows', 'stops', 'timeouts']);

export class RspStability {
    constructor(usb, rate, report, host, history) {
        this.usb = usb;
        this.report = report;
        this.host = host;
        // bridge.cpp halbiert die Abtastrate unter 2 MS/s erst nach dem USB-Eingang.
        this.inputRate = rate < 2000000 ? 2 * rate : rate;
        this.history = history ?? { counts:{ errors:0, retries:0, pauses:0, gaps:0, droppedBytes:0,
            overflows:0, stops:0, timeouts:0, restarts:0 }, maxPauseMs:0 };
        this.start = this.now();
        this.bytes = usb.receivedBytes;
        this.lastReceived = this.start;
        this.slow = 0;
        this.timer = host.setInterval(() => this.sample(), 1000);
    }
    now() { return this.host.performance.now(); }
    expected() {
        return this.usb.samplesPerPacket ? this.inputRate * 1024 / this.usb.samplesPerPacket : null;
    }
    // Nur vollendete Transfers mit Nutzdaten. Zeitabstand der Browserantworten,
    // keine Messung auf dem USB-Bus. Kleine Abtastraten brauchen mehr Zeit.
    received() {
        const now = this.now(), delta = now - this.lastReceived;
        this.lastReceived = now;
        this.stopped = false;
        const expected = this.expected();
        if (!expected || delta < Math.max(100, 4000 * this.usb.transferBytes / expected)) return;
        const pauseMs = Math.round(delta);
        this.history.maxPauseMs = Math.max(this.history.maxPauseMs, pauseMs);
        this.event('pauses', 1, { pauseMs });
        this.usb.log.warn('usb-pause', 'RSPduo-USB-Transferpause.', { pauseMs, at:this.history.last.at });
    }
    event(kind, count = 1, details = {}) {
        if (this.closed || !count) return;
        const {counts} = this.history;
        counts[kind] += count;
        const now = this.now();
        const event = { kind, at:(this.host.Date || Date).now(), ...details };
        this.history.last = event;
        this.history.warningUntil = now + holdMs;
        if (losses.has(kind)) {
            this.history.loss = event;
            this.history.lossUntil = now + holdMs;
        }
        // Erste Stoerung und Eskalation sofort, Serien nur gebuendelt melden.
        // Die Sekundenmessung und ihre Bytebasis bleiben dabei unangetastet.
        if (now >= (this.nextReport ?? 0)) {
            this.nextReport = now + 250;
            this.sentKinds = new Set();
        }
        if (this.sentKinds.has(kind)) return;
        this.sentKinds.add(kind);
        this.emit(now);
    }
    sample(timeout = false) {
        if (this.closed) return;
        const now = this.now(), elapsedMs = now - this.start;
        if (!timeout && elapsedMs < 900) return;
        const received = this.usb.receivedBytes - this.bytes;
        this.bytes = this.usb.receivedBytes;
        this.start = now;
        this.elapsedMs = elapsedMs;
        this.actual = elapsedMs > 0 ? received * 1000 / elapsedMs : null;
        const expected = this.expected();
        this.slow = expected && this.actual < expected * .95 ? this.slow + 1 : 0;
        this.timeout = timeout;
        if (timeout || (!received && !this.stopped)) {
            this.stopped = true;
            this.nextReport = 0;
            this.event(timeout ? 'timeouts' : 'stops');
        } else this.emit(now);
    }
    emit(now) {
        const { counts, maxPauseMs, last, loss, lossUntil, warningUntil } = this.history;
        const event = now < lossUntil ? loss : now < warningUntil ? last : null;
        const expected = this.expected(), actual = this.actual ?? null;
        const ratio = expected && actual != null ? actual / expected : null;
        const warning = !!event || !!this.timeout || actual === 0 || this.slow >= 2;
        const status = now < lossUntil || actual === 0 || (ratio != null && ratio < .8) ? 'dropouts'
            : warning || (ratio != null && ratio < .95) ? 'uneven' : ratio == null ? 'measuring' : 'stable';
        this.report({ actual, expected, elapsedMs:this.elapsedMs ?? 0, timeout:!!this.timeout, warning, status,
            counts:{...counts}, maxPauseMs, event, lastEvent:last, lastLoss:loss });
    }
    stop() {
        this.host.clearInterval(this.timer);
        if (this.usb.readTimedOut) this.sample(true);
        this.closed = true;
    }
}
