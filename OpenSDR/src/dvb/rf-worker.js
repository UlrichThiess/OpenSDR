import { Terrestrial } from './ofdm.js';

// Eigener Thread fuer Synchronisation und FFT. Die Softbits gehen direkt zur Fehlerkorrektur.
let rx, port;
self.onmessage = ({ data }) => {
    if (data.port) {
        port = data.port;
        rx = new Terrestrial(rate => {
            port.postMessage({ rate });
            return { push(soft) { port.postMessage({ soft }); } };
        }, lock => {
            if (!lock) port.postMessage({ lost:true });
            self.postMessage({ lock });
        });
        return;
    }
    rx.push(data.re,data.im);
    port.postMessage({ consumed: data.re.length });
};
