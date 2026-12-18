import { DvbReceiver } from './terrestrial.js';

// Beim Suchlauf genuegt die gepruefte Signalisierung. Keine Nutzdaten
// in die Warteschlange des Audio-/Videodecoders stellen.
let rx,port;
self.onmessage = ({ data }) => {
    if (data.scan || data.port) {
        port=data.port || self;
        const send=data.scan
            ? block=>{ if (block.lock) self.postMessage({ detected:block.lock.standard }); }
            : (block,transfers=[])=>port.postMessage(block,transfers);
        rx=new DvbReceiver(send,data.plp);
        return;
    }
    if (data.resync) { rx.lost(); return; }
    const startMs = data.sentAt && performance.now();
    if (data.discontinuity) rx.lost();
    // Zeitbasis und Verstaerkung auch bei Paketluecken auf den
    // urspruenglichen USB-Block beziehen.
    const feed=(from,to)=>rx.push(data.re.subarray(from,to),data.im.subarray(from,to),
        { from, length:data.re.length, receivedMs:data.receivedMs, gain:data.gain });
    let start=0;
    for (const at of data.breaks || []) {
        if (at>start) feed(start,at);
        if (at || !data.discontinuity) rx.lost();
        start=at;
    }
    feed(start,data.re.length);
    const reply = { consumed:data.re.length };
    if (data.sentAt) {
        const end = performance.now();
        reply.rf = { rfWaitMs:Math.max(0,performance.timeOrigin+startMs-data.sentAt), rfWorkMs:end-startMs };
        reply.sentAt = performance.timeOrigin+end;
    }
    port.postMessage(reply);
};
