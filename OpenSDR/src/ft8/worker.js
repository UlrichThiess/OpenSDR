import { Ft8Decoder } from './decoder.js';

let decoder;
self.onmessage = ({ data }) => {
    decoder ??= new Ft8Decoder(data.rate);
    const messages = decoder.push(data.samples);
    if (messages.length) self.postMessage(messages);
};
