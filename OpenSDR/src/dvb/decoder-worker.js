import T2Worker from './t2-worker.js?worker&inline';
import { consoleDiagnostics } from '../console-diagnostics.js';
import { DVB_RATE } from './channels.js';
import { T2Queue } from './t2-queue.js';
import { T2Fec } from './t2-baseband.js';
import { Fec } from './fec.js';
import { Transport } from './transport.js';
import { Media, mp2Module } from './media.js';
import demo from './demo.js';
import { DemoPlayback } from './demo-playback.js';

function send(data, transfers = []) {
    self.postMessage(data,transfers);
}
let stream = 0, loop;
let table, media, fec, preferred, mp2, faad, selected, multiplex;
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
    const count=Math.max(0,Math.min(4,(self.navigator?.hardwareConcurrency || 4)-2));
    const queue=new T2Queue(()=>new T2Worker(), count, block=>{
        if ('lock' in block) {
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
            send({ lock:block.lock });
        }
        if (block.skipped) {
            fec.skipped=(fec.skipped || 0)+block.skipped;
            fec.position=0;
            interrupt();
        }
        const before = fec?.fecFailures ?? 0;
        if (block.frames) {
            if (block.stats) fec.record(block.stats);
            for (const bb of block.frames) fec.accept(bb);
        }
        if (block.group) fec?.receive(block.group);
        const failed = (fec?.fecFailures ?? 0) - before;
        const signal = block.signal || block.group?.signal;
        if (failed > 0 && signal && !block.stats?.fecWorkerLost) {
            // Der Decoder kann weit hinter dem Empfang liegen. Fuer den USB-Vergleich
            // das geschaetzte Zeitfenster der I/Q-Daten separat ausgeben.
            consoleDiagnostics.warn('dvb-t2-fec', 'DVB-T2 · Nicht korrigierbare FEC-Blöcke.', {
                frequencyHz:data.frequencyHz, failed, total:fec.fecFailures,
                estimatedStartUtc:signal.first?.estimatedUtc, estimatedEndUtc:signal.last?.estimatedUtc,
                decodedUtc:new Date().toISOString()
            });
        }
        if ('rate' in block) {
            if (fec) interrupt();
            fec = new Fec(block.rate,p => table.push(p));
        }
        if (block.soft) fec?.push(block.soft);
        if (block.consumed) send({ consumed:block.consumed, packets:fec?.good || 0 });
    },DVB_RATE);
    data.port.onmessage = ({data:block})=>{
        queue.push(block);
        // Nur bei Rueckstau den bereits demodulierten Anteil melden.
        // Geordnete Quittungen bleiben fuer die Synchronisation erhalten.
        if (block.consumed && queue.pending>=DVB_RATE/2) send({ fecPending:queue.pending });
    };
};
