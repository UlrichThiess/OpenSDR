import { T2Fec } from './t2-baseband.js';
import { Fec } from './fec.js';
import { Transport } from './transport.js';
import { Media, mp2Module } from './media.js';
import demo from './demo.js';

const send = (data, transfers = []) => self.postMessage(data,transfers);
let table, media, fec, preferred, mp2, faad, selected;
function clear() {
    media?.close(); media = null; selected = null;
    send({ rows:[], id:null });
    table = new Transport((rows,id) => {
        const row = rows.find(r => r.id === id);
        const key = row ? [id,row.videoPid,row.video,row.audioPid,row.audio].join('/') : null;
        if (key !== selected) {
            media?.close(); selected = key;
            media = row ? new Media(send, mp2, faad) : null;
        }
        send({ rows,id });
    },(codec,data,pts) => media?.push(codec,data,pts),preferred);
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
                table.cc.clear(); at = 0;
            }
        }
    },10000*188/bytes.length);
}

self.onmessage = async ({ data }) => {
    if ('select' in data) { preferred = data.select; table?.select(preferred); return; }
    preferred = data.preferred;
    try { mp2 = await mp2Module(data.mp2); } catch { send({ unsupported:'MP2' }); }
    if (data.faad) {
        try { faad = await mp2Module(data.faad); } catch { faad = null; }
    }
    clear();
    if (data.demo) { demoLoop(); return; }
    data.port.onmessage = ({data: block}) => {
        if ('lock' in block) {
            if (!block.lock) { fec = null; clear(); }
            else if (block.lock.standard==='DVB-T2') {
                clear(); fec = new T2Fec(block.lock.config,p=>table.push(p));
            }
            send({ lock:block.lock });
        }
        if (block.group) fec?.receive(block.group);
        if ('rate' in block) { clear(); fec = new Fec(block.rate,p => table.push(p)); }
        if (block.soft) fec?.push(block.soft);
        if (block.consumed) send({ consumed:block.consumed, packets:fec?.good || 0, errors:fec?.errors || 0 });
    };
};
