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
    if (data.discontinuity) rx.lost();
    rx.push(data.re,data.im);
    port.postMessage({ consumed:data.re.length });
};
