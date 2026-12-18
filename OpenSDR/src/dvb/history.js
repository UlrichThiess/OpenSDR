// OpenSDR, GPL-3.0-or-later. Nur Zaehler und Messwerte, keine Medienpuffer.
const round = value => Math.round(value * 1000) / 1000;
const utc = at => new Date(performance.timeOrigin + at).toISOString();

export class DvbHistory {
    constructor(context, sample, host = globalThis) {
        this.host = host;
        this.context = context;
        this.sample = sample;
        this.rows = [];
    }
    start() {
        if (this.active) return;
        this.active = true;
        this.previous = null;
        this.origin = this.lastTick = performance.now();
        this.rows = [];
        this.row();
        this.timer = this.host.setInterval?.(() => {
            const now = performance.now();
            this.measure('mainTimerDelayMs', Math.max(0, now - this.lastTick - 100));
            this.lastTick = now;
            this.sample(now);
        }, 100);
        this.longTasks = false;
        if (this.host.PerformanceObserver?.supportedEntryTypes?.includes('longtask')) {
            this.observer = new this.host.PerformanceObserver(list => this.tasks(list.getEntries()));
            this.observer.observe({ type:'longtask' });
            this.longTasks = true;
        }
    }
    tasks(entries) {
        for (const e of entries) {
            if (e.startTime < this.origin) continue;
            this.measure('mainLongTaskMs', e.duration, e.startTime);
            this.event('longTask', { durationMs:round(e.duration) }, e.startTime);
        }
    }
    stop() {
        if (!this.active) return;
        if (this.timer != null) this.host.clearInterval(this.timer);
        this.tasks(this.observer?.takeRecords() || []);
        this.observer?.disconnect();
        this.observer = null;
        this.end = performance.now();
        this.row(this.end);
        this.active = false;
    }
    row(now = performance.now()) {
        if (!this.active || now < this.origin) return;
        const second = Math.floor((now - this.origin) / 1000);
        const last = this.rows.at(-1)?.second ?? -1;
        if (second > last) {
            // Nach einem angehaltenen Tab hoechstens ein Fenster nachtragen.
            for (let i = Math.max(last+1, second-59); i <= second; i++) {
                this.rows.push({ second:i, context:this.context(), counts:{ decoded:0, drawn:0, discarded:0 },
                    metrics:{}, events:[] });
            }
            if (this.rows.length > 60) this.rows.splice(0, this.rows.length - 60);
        }
        return this.rows[second - this.rows[0].second];
    }
    count(name, n = 1, now) {
        const row = this.row(now);
        if (row && n) row.counts[name] = (row.counts[name] || 0) + n;
    }
    measure(name, value, now) {
        if (!Number.isFinite(value)) return;
        const row = this.row(now);
        if (!row) return;
        const m = row.metrics[name] ??= { min:value, max:value, total:0, n:0 };
        m.min = Math.min(m.min,value);
        m.max = Math.max(m.max,value);
        m.total += value;
        m.n++;
    }
    event(type, details = {}, now = performance.now()) {
        const row = this.row(now);
        if (!row) return;
        // Bei vielen TS-Luecken den zugehoerigen FEC-Befund erhalten.
        if (row.events.length < 128 || (type==='fecGroup' && details.failures && row.events.length<256)) row.events.push({ utc:utc(now), type, ...details });
        else row.counts.omittedEvents = (row.counts.omittedEvents || 0) + 1;
    }
    input(data, previous, pending, rate) {
        if (!this.active) return;
        const now = performance.now();
        this.measure('pendingSignalMs', pending * 1000 / rate);
        this.measure('usbBufferedBlocks', data.rspBufferedBlocks);
        this.measure('usbBufferedSamples', data.rspBufferedSamples);
        this.measure('usbWorkerWaitMs', data.rspWaitMs);
        this.measure('usbReadMs', data.rspReadMs);
        if (data.rspSentAt) this.measure('usbToMainMs', Math.max(0,performance.timeOrigin+now-data.rspSentAt));
        const gaps = data.rspGapOffsets || [];
        const delta = key => Math.max(0, (data[key] ?? 0) - (previous?.[key] ?? data[key]));
        const added = Math.max(gaps.length, delta('rspGaps'));
        this.count('usbGaps',added);
        for (const g of gaps) {
            this.event('usbGap',{ sampleOffset:g.at, missingSamples:g.missing, estimated:!!g.estimated,
                offsetMs:round(1000*g.at/rate) },now);
        }
        if (added && !gaps.length) this.event('usbGap',{ count:added },now);
        for (const key of ['rspRestarts','rspDroppedBytes']) {
            const n = delta(key);
            if (n) { this.count(key,n); this.event(key,{ added:n },now); }
        }
    }
    decoder(data) {
        if (!this.active) return;
        const now = performance.now();
        const sent = data.sentAt ? Math.min(now,data.sentAt-performance.timeOrigin) : now;
        if (data.sentAt) this.measure('decoderToMainMs',now-sent);
        if (data.fecGroup) this.event('fecGroup',data.fecGroup,sent);
        if (data.videoError) this.event('videoError',data.videoError,sent);
        if (data.transportGap) {
            this.count(data.transportGap.track+'PacketErrors',1,sent);
            this.event('transportGap',data.transportGap,sent);
        }
        if (data.frame) {
            this.count('decoded',1,sent);
            this.measure('decodeLatencyMs',data.decodeLatencyMs,sent);
        }
        if (data.rf) for (const [k,v] of Object.entries(data.rf)) this.measure(k,v);
        if (data.status) {
            for (const [k,values] of Object.entries(data.times)) for (const value of values) this.measure(k,value,sent);
            for (const [k,v] of Object.entries(data.status.metrics || {})) this.measure(k,v,sent);
            for (const [k,v] of Object.entries(data.status.counts || {})) this.count(k,v,sent);
        }
        if (data.pcm) this.count('audioBlocks',1,sent);
        if (data.unsupported) this.event('unsupported',{codec:data.unsupported});
        if (data.counters) {
            for (const [k,v] of Object.entries(data.counters)) {
                if (Number.isFinite(v)) this.count(k, v >= (this.previous?.[k] ?? 0) ? v-(this.previous?.[k] ?? 0) : v);
            }
            this.previous = data.counters;
        }
        if ('lock' in data) {
            this.previous = null;
            if (!data.lock) this.count('lockLosses');
            this.event(data.lock ? 'lock' : 'lockLost',{ plp:data.lock?.plp });
        }
    }
    report(version) {
        if (this.active) {
            this.tasks(this.observer?.takeRecords() || []);
            this.sample(performance.now());
            this.row();
        }
        const end = this.active ? performance.now() : this.end;
        const start = this.origin + this.rows[0].second*1000;
        const seconds = this.rows.map(({ second, metrics, ...row }) => {
            const at = this.origin + second*1000;
            const values = {};
            for (const [name,m] of Object.entries(metrics)) {
                values[name] = { n:m.n, min:round(m.min), mean:round(m.total/m.n), max:round(m.max) };
            }
            return { utc:utc(at), durationMs:round(Math.min(1000,end-at)), ...row, metrics:values };
        });
        return { format:'opensdr-dvb-history', version, startUtc:utc(start), endUtc:utc(end),
            durationMs:round(end-start), longTaskObserver:this.longTasks, logicalCpus:globalThis.navigator?.hardwareConcurrency,
            notes:'Zähler je Intervall. Positives avOffsetMs bedeutet Bild vor Ton. decoderBusyPct misst den Zeitanteil mit offenen WebCodecs-Aufträgen. USB-Zeitstempel beziehen sich auf den Blockempfang. Ab 500 ms FEC-Rückstau wird der bereits demodulierte Anteil (fecPendingMs) getrennt vom übrigen Rückstand (rfPendingMs) gemeldet. fecGroup.utc ist die Decoderzeit. failures nennt die Blocknummern ab 0 seit dem Lock. signal enthält gemeinsame Messungen der verschachtelten Blöcke, Zeit aus USB-Blockende und Sampleposition geschätzt.',
            seconds };
    }
}
