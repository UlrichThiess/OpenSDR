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
    if (data.checkpoint) { port.postMessage(data); return; }
    if (data.resync) { rx.lost(); return; }
    const startMs = data.sentAt && performance.now();
    if (data.discontinuity) rx.lost();
    let start=0;
    for (const at of data.breaks || []) {
        if (at>start) rx.push(data.re.subarray(start,at),data.im.subarray(start,at));
        if (at || !data.discontinuity) rx.lost();
        start=at;
    }
    rx.push(data.re.subarray(start),data.im.subarray(start));
    const reply = { consumed:data.re.length };
    if (data.sentAt) {
        const end = performance.now();
        reply.rf = { rfWaitMs:Math.max(0,performance.timeOrigin+startMs-data.sentAt), rfWorkMs:end-startMs };
        reply.sentAt = performance.timeOrigin+end;
    }
    port.postMessage(reply);
};
