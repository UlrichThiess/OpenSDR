// OpenSDR, GPL-3.0-or-later.
import { channels, DVB_RATE } from './channels.js';

let sequence = 0;
const samples = 2*DVB_RATE;

// Die Marken durchlaufen beide Worker in derselben Reihenfolge wie die I/Q-Bloecke.
// So zaehlt auch bei Rueckstau nur die Verarbeitung zwischen den beiden Marken.
export class DvbDiagnostic {
    constructor({ version, hz, receiver, preferredPlp, state, rf, worker, progress, finish }) {
        this.rf = rf;
        this.worker = worker;
        this.state = state;
        this.progress = progress;
        this.finish = finish;
        this.id = ++sequence;
        this.decoder = { version, frequencyHz:hz, channel:channels.find(c=>c.hz===hz)?.number ?? null,
            receiver, preferredPlp:preferredPlp ?? null, sampleRateHz:DVB_RATE, samples, durationSeconds:samples/DVB_RATE,
            format:'CF32 little-endian, interleaved I,Q, no header, before DC correction', initial:state() };
        this.stats = { decoderComplete:false, discardedSamples:0, maxPendingSamples:0, usb:[], usbGaps:[], segments:[],
            lockLosses:0, videoFrames:0, audioBlocks:0, unsupported:[] };
        this.count = 0;
        worker.onmessage = ({ data }) => this.stop(data);
        worker.onerror = worker.onmessageerror = e => this.fail(e);
        this.timeout = setTimeout(()=>this.fail(Error('DVB I/Q timeout')),10000);
    }
    get recording() { return this.count < samples && !this.closed; }
    capture({ rawIq, data={} }, pending, discarded) {
        if (!this.recording || !rawIq) return 0;
        const { I,Q,meanI,meanQ,offsetHz } = rawIq;
        const count = Math.min(I.length,samples-this.count);
        if (!this.count) {
            Object.assign(this.decoder,{ startedUtc:new Date().toISOString(), meanI, meanQ, offsetHz });
            this.rf.postMessage({ checkpoint:this.id });
        }
        const { rspGaps:gaps, rspDroppedBytes:droppedBytes, rspRestarts:restarts } = data;
        for (const {at,missing,estimated} of data.rspGapOffsets || []) {
            if (at<count) this.stats.usbGaps.push({ sample:this.count+at, missingSamples:missing, estimated:!!estimated });
        }
        const last = this.stats.usb.at(-1);
        if (!last || gaps!==last.gaps || droppedBytes!==last.droppedBytes || restarts!==last.restarts)
            this.stats.usb.push({ sample:this.count, gaps, droppedBytes, restarts });
        this.stats.maxPendingSamples = Math.max(this.stats.maxPendingSamples,pending);
        if (discarded) this.stats.discardedSamples += count;
        this.worker.postMessage({ I,Q,count },[I.buffer,Q.buffer]);
        this.count += count;
        const percent = Math.floor(100*this.count/samples);
        if (percent !== this.percent) this.progress(percent);
        this.percent = percent;
        return this.recording ? 0 : count;
    }
    endInput() {
        this.decoder.endedUtc = new Date().toISOString();
        clearTimeout(this.timeout);
        // Bei stehendem Decoder sind die Rohdaten trotzdem verwertbar.
        this.timeout = setTimeout(()=>this.save(false),4000);
        this.rf.postMessage({ checkpoint:-this.id });
    }
    observe(data) {
        if (this.saving || this.closed) return;
        const stats = this.stats;
        if (data.checkpoint===this.id) {
            this.segment = { lock:this.state().lock, start:data.counters, end:data.counters };
            stats.segments.push(this.segment);
            return;
        }
        if (!this.segment) return;
        if (data.counters) this.segment.end = data.counters;
        if (data.checkpoint===-this.id) return this.save(true);
        if ('lock' in data) {
            if (!data.lock) stats.lockLosses++;
            this.segment = { lock:data.lock, start:{}, end:{} };
            stats.segments.push(this.segment);
        }
        if (data.frame) stats.videoFrames++;
        if (data.pcm) stats.audioBlocks++;
        if (data.unsupported && !stats.unsupported.includes(data.unsupported)) stats.unsupported.push(data.unsupported);
    }
    save(complete) {
        this.saving = true;
        clearTimeout(this.timeout);
        this.timeout = setTimeout(()=>this.fail(Error('DVB ZIP timeout')),15000);
        const stats = this.stats;
        stats.decoderComplete = complete;
        stats.totals = {};
        for (const {start,end} of stats.segments) {
            for (const key of Object.keys(end)) stats.totals[key] = (stats.totals[key] || 0)+end[key]-(start[key] || 0);
        }
        this.decoder.final = this.state();
        this.worker.postMessage({ decoder:this.decoder, statistics:stats });
    }
    fail(error) {
        console.error('DVB diagnostic',error);
        this.stop(null,true);
    }
    stop(blob, failed=false) {
        if (this.closed) return;
        this.closed = true;
        clearTimeout(this.timeout);
        if (this.decoder.startedUtc && !this.decoder.endedUtc) this.rf.postMessage({ checkpoint:-this.id });
        this.worker.terminate();
        this.finish(blob,failed,this.decoder);
    }
}
