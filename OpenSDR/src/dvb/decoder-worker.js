import T2Worker from './t2-worker.js?worker&inline';
import { DVB_RATE } from './channels.js';
import { T2Queue } from './t2-queue.js';
import { T2Fec } from './t2-baseband.js';
import { Fec } from './fec.js';
import { Transport } from './transport.js';
import { Media, mp2Module } from './media.js';
import demo from './demo.js';
import { DemoPlayback } from './demo-playback.js';

function send(data, transfers = []) {
    if (data.pcm || data.frame) data.sentAt = performance.timeOrigin+performance.now();
    self.postMessage(data,transfers);
}
let stream = 0, loop;
let table, media, fec, preferred, mp2, faad, selected, multiplex;
function counters() {
    const t2 = fec instanceof T2Fec;
    return { packets:fec?.good || 0, rsErrors:t2 ? 0 : fec?.errors || 0,
        skippedBbFrames:t2 ? fec.skipped || 0 : 0, bbFrames:t2 ? fec.blocks : 0, fecFailures:t2 ? fec.fecFailures : 0,
        bbHeaderErrors:t2 ? fec.errors-fec.fecFailures : 0, ...(t2 ? fec.stats : {}) };
}
function interrupt() {
    table.discontinuity();
    // Kein Programmwechsel: bereits empfangene Bilder bis zur Luecke abspielen.
    media?.discontinuity();
}
function clear() {
    media?.close(); media = null; selected = null;
    send({ rows:[], id:null });
    table = new Transport((rows,id) => {
        const row = rows.find(r => r.id === id);
        const key = row ? [id,row.videoPid,row.video,row.audioPid,row.audio].join('/') : null;
        if (key !== selected) {
            media?.close(); selected = key;
            media = row ? new Media(send, mp2, faad, ++stream) : null;
        }
        send({ rows,id });
    },(codec,data,pts) => {
        if (loop) loop.add(codec,data,pts);
        else media?.push(codec,data,pts);
    },preferred,transportGap=>{
        if (transportGap.track==='video') media?.videoGap();
        send({ transportGap, sentAt:performance.timeOrigin+performance.now() });
    });
}

function demoLoop() {
    const bytes = Uint8Array.from(atob(demo), c => c.charCodeAt(0));
    loop?.stop();
    loop = new DemoPlayback(mp2,send);
    table.discontinuity();
    for (let at = 0; at < bytes.length; at += 188) table.push(bytes.subarray(at,at+188));
    for (const pid of table.pes.keys()) table.finish(pid);
    loop.start(media);
}

self.onmessage = async ({ data }) => {
    if ('presented' in data) {
        if (data.presented === media?.stream) media.presented();
        return;
    }
    if ('select' in data) {
        const previous = media;
        preferred = data.select;
        table?.select(preferred);
        if (loop && previous !== media) demoLoop();
        return;
    }
    preferred = data.preferred;
    try { mp2 = await mp2Module(data.mp2); } catch { send({ unsupported:'MP2' }); }
    if (data.faad) {
        try { faad = await mp2Module(data.faad); } catch { faad = null; }
    }
    clear();
    if (data.demo) { demoLoop(); return; }
    let times = {};
    const timing = (name,value) => (times[name] ??= []).push(value);
    // Auch bei stehendem RF-Worker den Zustand des Videodecoders melden.
    self.setInterval?.(() => {
        send({ status:media?.statistics() || {}, times, sentAt:performance.timeOrigin+performance.now() });
        times = {};
    },200);
    const count=Math.max(0,Math.min(4,(self.navigator?.hardwareConcurrency || 4)-2));
    const queue=new T2Queue(()=>new T2Worker(), count, block=>{
        if ('lock' in block) {
            const previous = counters();
            if (!block.lock) {
                fec = null;
                interrupt();
            } else {
                // Ein verlorener Lock allein aendert den Multiplex nicht.
                const {standard,network,system,plp}=block.lock;
                const key=[standard,network,system,plp].join('/');
                if (multiplex && multiplex!==key) clear();
                else if (standard==='DVB-T2' && fec) interrupt();
                multiplex=key;
                if (standard==='DVB-T2') fec = new T2Fec(block.lock.config,p=>table.push(p));
            }
            send({ lock:block.lock, counters:previous });
        }
        if (block.skipped) {
            fec.skipped=(fec.skipped || 0)+block.skipped;
            fec.position=0;
            interrupt();
        }
        const started = performance.now();
        if (block.frames) {
            if (block.stats) fec.record(block.stats);
            for (const bb of block.frames) fec.accept(bb);
        }
        if (block.group) fec?.receive(block.group);
        const stats=block.stats || (block.group && fec?.decoder?.stats);
        if (stats && (stats.fecUncorrectable || stats.fecWorkerLost || stats.fecExtended || stats.fecBudgetExhausted)) {
            const firstBlock=fec.blocks-(block.frames?.length ?? block.group.blocks);
            const failures=block.group ? fec.decoder.failures : block.failures;
            // Die Zellen aller FEC-Bloecke sind ueber dieselbe TI-Gruppe verteilt.
            const details=failures?.length ? { signal:block.group?.signal ?? block.signal,
                failures:failures.map(({offset,...info})=>({block:firstBlock+offset,...info})) } : {};
            send({ fecGroup:{ firstBlock, ...stats, ...details },
                sentAt:performance.timeOrigin+performance.now() });
        }
        if ('rate' in block) {
            if (fec) interrupt();
            fec = new Fec(block.rate,p => table.push(p));
        }
        if (block.soft) fec?.push(block.soft);
        if (block.frames || block.group || block.soft) timing('decoderWorkMs',performance.now()-started);
        if (block.consumed) {
            if (block.arrived != null) timing('decoderOrderWaitMs',performance.now()-block.arrived);
            send({ consumed:block.consumed, packets:fec?.good || 0, errors:(fec?.errors || 0)+(fec?.skipped || 0),
                counters:counters(), rf:block.rf, sentAt:performance.timeOrigin+performance.now() });
        }
    },DVB_RATE,timing);
    data.port.onmessage = ({data:block})=>{
        if (block.sentAt) {
            block.arrived = performance.now();
            timing('decoderWaitMs',Math.max(0,performance.timeOrigin+block.arrived-block.sentAt));
        }
        queue.push(block);
        // Nur bei Rueckstau den bereits demodulierten Anteil melden.
        // Die geordneten Quittungen fuer Diagnose und Zaehler bleiben erhalten.
        if (block.consumed && queue.pending>=DVB_RATE/2) send({ fecPending:queue.pending });
    };
};
