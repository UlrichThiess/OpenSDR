import { SstvDecoder } from './decoder.js';

let decoder;
self.onmessage = ({data:{samples,rate,interrupted}}) => {
    decoder ??= new SstvDecoder(rate, message =>
        self.postMessage(message, message.pixels ? [message.pixels.buffer] : []),interrupted);
    decoder.push(samples);
};
