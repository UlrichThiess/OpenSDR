import { Ft4Decoder } from '../ft4/decoder.js';
import { Ft8Decoder } from './decoder.js';

let decoder;
self.onmessage = ({ data }) => {
    decoder ??= data.mode === 'FT4' ? new Ft4Decoder(data.rate) : new Ft8Decoder(data.rate);
    const messages = decoder.push(data.samples);
    if (messages.length) self.postMessage(messages);
};
