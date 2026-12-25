import { DvbReceiver } from './terrestrial.js';
import { DVB_RATE } from './channels.js';
import { DigitalPassband } from '../digital-passband.js';

const passband = new DigitalPassband();

// Beim Suchlauf genuegt die gepruefte Signalisierung. Keine Nutzdaten
// in die Warteschlange des Audio-/Videodecoders stellen.
let rx,port;
self.onmessage = ({ data }) => {
    if (data.scan || data.port) {
        port=data.port || self;
        const send=data.scan
            ? block=>{ if (block.lock) self.postMessage({ detected:block.lock.standard }); }
            : (block,transfers=[])=>port.postMessage(block,transfers);
        passband.set(DVB_RATE, DVB_RATE);
        rx=new DvbReceiver(send,data.plp);
        return;
    }
    if (data.resync) { passband.reset(); rx.lost(); return; }
    passband.set(DVB_RATE, data.bandwidthHz);
    if (data.discontinuity) { passband.reset(); rx.lost(); }
    // Zeitbasis und Verstaerkung auch bei Paketluecken auf den
    // urspruenglichen USB-Block beziehen.
    const feed=(from,to)=>{
        const re=data.re.subarray(from,to), im=data.im.subarray(from,to);
        passband.process(re,im);
        rx.push(re,im, { from, length:data.re.length, receivedMs:data.receivedMs, gain:data.gain });
    };
    let start=0;
    for (const at of data.breaks || []) {
        if (at>start) feed(start,at);
        if (at || !data.discontinuity) { passband.reset(); rx.lost(); }
        start=at;
    }
    feed(start,data.re.length);
    port.postMessage({ consumed:data.re.length });
};
