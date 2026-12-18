// OpenSDR, GPL-3.0-or-later.
import { channels, DVB_RATE } from './channels.js';

const utc = at => new Date(performance.timeOrigin + at).toISOString();
const before = 5 * DVB_RATE, after = DVB_RATE;

// Im Empfangspfad nur zwei native Kopien, Umwandlung erst im ZIP-Worker.
// Ganze Bloecke behalten, damit der DC-Startwert zum ersten Sample passt.
export class DvbDiagnostic {
    constructor() {
        this.blocks = [];
        this.samples = 0;
        this.queue = [];
    }
    raw({ I,Q }, { meanI,meanQ,offset }) {
        let iq;
        while (this.blocks.length && this.samples - this.blocks[0].count + I.length >= before) {
            const oldest = this.blocks.shift();
            this.samples -= oldest.count;
            if (!oldest.pinned) iq = oldest.iq;
        }
        if (iq?.length !== 2*I.length) iq = new Float32Array(2*I.length);
        iq.set(I);
        iq.set(Q,I.length);
        return { iq, meanI, meanQ, offsetHz:offset, count:I.length };
    }
    input({ rawIq, data={} }, pending, discarded) {
        const { rspGaps:gaps, rspDroppedBytes:droppedBytes, rspRestarts:restarts, rspGapOffsets=[] } = data;
        const info = { receivedUtc:utc(performance.now()), usbSentAtMs:data.rspSentAt, pending, discarded, gaps, droppedBytes, restarts, rspGapOffsets, rspGain:data.rspGain };
        // Pro weitergereichtem Block kommt genau eine geordnete Quittung zurueck.
        if (!discarded) this.queue.push(info);
        if (!rawIq) return;
        const block = { ...rawIq, info };
        this.blocks.push(block);
        this.samples += block.count;
        if (this.shot && this.shot.remaining) {
            const count = Math.min(block.count,this.shot.remaining);
            block.pinned = true;
            this.shot.blocks.push(block);
            this.shot.remaining -= count;
        }
    }
    consumed({ counters }) {
        const info = this.queue.shift();
        if (info) Object.assign(info,{ decodedUtc:utc(performance.now()), counters });
    }
    mark({ version, hz, receiver, preferredPlp, state, history, finish, createWorker, at }) {
        if (this.shot) return;
        const triggerUtc = utc(at);
        history.event('dropout',{ sample:this.samples },at);
        const decoder = { version, frequencyHz:hz, channel:channels.find(c=>c.hz===hz)?.number ?? null,
            receiver, preferredPlp:preferredPlp ?? null, sampleRateHz:DVB_RATE, triggerUtc, triggerSample:this.samples,
            format:'CI16 little-endian, interleaved I,Q, divide by 32768, no header, before DC correction', initial:state() };
        // Nur Referenzen festhalten. Der Ring laeuft fuer spaetere Klicks weiter.
        for (const block of this.blocks) block.pinned = true;
        this.shot = { blocks:this.blocks.slice(), remaining:after, decoder, state, history, finish, createWorker };
        // Auch bei blockiertem USB/Decoder abschliessen. Etwas Nachlauf fuer die FEC.
        this.timer = setTimeout(()=>this.save(),1500);
    }
    save() {
        const shot = this.shot;
        if (!shot) return;
        this.shot = null;
        clearTimeout(this.timer);
        const { decoder, history, state, blocks, finish, createWorker } = shot;
        const report = history.report(decoder.version);
        report.triggerUtc = decoder.triggerUtc;
        decoder.final = state();
        const stats = { blocks:[], usbGaps:[], discardedSamples:0, maxPendingSamples:0, decoderComplete:true };
        let samples = 0;
        for (const { count:length, info, meanI, meanQ, offsetHz } of blocks) {
            const count = Math.min(length,decoder.triggerSample + after - samples);
            const { rspGapOffsets, ...details } = info;
            stats.blocks.push({ sample:samples, count, meanI, meanQ, offsetHz, ...details });
            for (const { at, missing, estimated } of rspGapOffsets) {
                if (at<count) stats.usbGaps.push({ sample:samples+at, missingSamples:missing, estimated:!!estimated });
            }
            if (info.discarded) stats.discardedSamples += count;
            else if (!info.decodedUtc) stats.decoderComplete = false;
            stats.maxPendingSamples = Math.max(stats.maxPendingSamples,info.pending);
            samples += count;
        }
        if (samples) {
            const { meanI, meanQ, offsetHz } = blocks[0];
            Object.assign(decoder,{ samples, durationSeconds:samples/DVB_RATE, meanI, meanQ, offsetHz,
                firstBlockUtc:blocks[0].info.receivedUtc, lastBlockUtc:blocks.at(-1).info.receivedUtc });
        }
        let worker, timeout, done = false;
        const complete = (blob,error) => {
            if (done) return;
            done = true;
            clearTimeout(timeout);
            worker?.terminate();
            for (const block of blocks) block.pinned = false;
            // Ein ausgefallener Worker kann noch Puffer besitzen.
            if (error) {
                console.error('DVB ZIP',error);
                this.blocks = this.blocks.filter(b=>b.iq.byteLength);
                this.samples = this.blocks.reduce((n,b)=>n+b.count,0);
            }
            finish(blob,report,decoder,stats);
        };
        if (!samples) return complete();
        try {
            worker = createWorker();
            worker.onmessage = ({ data })=>{
                if (data.iq) blocks[data.index].iq = data.iq;
                else complete(data);
            };
            worker.onerror = worker.onmessageerror = e=>complete(null,e);
            timeout = setTimeout(()=>complete(null,Error('DVB ZIP timeout')),15000);
            blocks.forEach(({ iq },index)=>{
                worker.postMessage({ iq,index,count:stats.blocks[index].count },[iq.buffer]);
            });
            worker.postMessage({ decoder, statistics:stats, history:report });
        } catch (e) { complete(null,e); }
    }
}
