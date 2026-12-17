import T2Worker from './t2-worker.js?worker&inline';
import { DVB_RATE } from './channels.js';
import { T2Queue } from './t2-queue.js';
import { T2Fec } from './t2-baseband.js';
import { Fec } from './fec.js';
import { Transport } from './transport.js';
import { Media, mp2Module } from './media.js';
import demo from './demo.js';

const send = (data, transfers = []) => self.postMessage(data,transfers);
let stream = 0, demoTicks = 0;
let table, media, fec, preferred, mp2, faad, selected, multiplex;
function counters() {
    const t2 = fec instanceof T2Fec;
    return { packets:fec?.good || 0, rsErrors:t2 ? 0 : fec?.errors || 0,
        skippedBbFrames:t2 ? fec.skipped || 0 : 0, bbFrames:t2 ? fec.blocks : 0, fecFailures:t2 ? fec.fecFailures : 0,
        bbHeaderErrors:t2 ? fec.errors-fec.fecFailures : 0 };
}
function interrupt() {
    table.discontinuity();
    media?.close();
    media = selected ? new Media(send, mp2, faad, ++stream) : null;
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
    },(codec,data,pts) => media?.push(codec,data,pts == null ? null : pts + demoTicks),preferred);
}

function demoLoop() {
    const bytes = Uint8Array.from(atob(demo), c => c.charCodeAt(0));
    // Paketweise einspeisen. Beide Programme nutzen dieselbe Tabellen- und Medienverarbeitung wie der Empfaenger.
    let at = 0;
    setInterval(() => {
        for (let i = 0; i < 10; i++) {
            table.push(bytes.subarray(at,at+188)); at += 188;
            if (at === bytes.length) {
                for (const pid of table.pes.keys()) table.finish(pid);
                table.cc.clear(); at = 0; demoTicks += 90000;
            }
        }
    },10000*188/bytes.length);
}

self.onmessage = async ({ data }) => {
    if ('presented' in data) {
        if (data.presented === media?.stream) media.presented();
        return;
    }
    if ('select' in data) { preferred = data.select; table?.select(preferred); return; }
    preferred = data.preferred;
    try { mp2 = await mp2Module(data.mp2); } catch { send({ unsupported:'MP2' }); }
    if (data.faad) {
        try { faad = await mp2Module(data.faad); } catch { faad = null; }
    }
    clear();
    if (data.demo) { demoLoop(); return; }
    let recording = false;
    const count=Math.max(0,Math.min(4,(self.navigator?.hardwareConcurrency || 4)-2));
    const queue=new T2Queue(()=>new T2Worker(), count, block=>{
        if (block.checkpoint) {
            recording = block.checkpoint > 0;
            send({ checkpoint:block.checkpoint, counters:counters() });
            return;
        }
        if ('lock' in block) {
            const previous = recording ? counters() : undefined;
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
            table.discontinuity();
        }
        if (block.frames) for (const bb of block.frames) fec.accept(bb);
        if (block.group) fec?.receive(block.group);
        if ('rate' in block) {
            if (fec) interrupt();
            fec = new Fec(block.rate,p => table.push(p));
        }
        if (block.soft) fec?.push(block.soft);
        if (block.consumed) send({ consumed:block.consumed, packets:fec?.good || 0, errors:(fec?.errors || 0)+(fec?.skipped || 0),
            counters:recording ? counters() : undefined });
    },DVB_RATE);
    data.port.onmessage = ({data:block})=>queue.push(block);
};
