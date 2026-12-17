import { DvbReceiver } from './terrestrial.js';

// Synchronisation und FFT. Status und Nutzdaten ueber denselben Port senden,
// damit eine neue Konfiguration immer vor dem ersten Datenblock ankommt.
let rx,port;
self.onmessage = ({ data }) => {
    if (data.port) {
        port=data.port;
        rx=new DvbReceiver((block,transfers=[])=>port.postMessage(block,transfers),data.plp);
        return;
    }
    rx.push(data.re,data.im);
    port.postMessage({ consumed:data.re.length });
};
