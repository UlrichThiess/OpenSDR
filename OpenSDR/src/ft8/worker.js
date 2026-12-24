import { Ft4Decoder } from '../ft4/decoder.js';
import { Ft8Decoder } from './decoder.js';

let decoder;
self.onmessage = ({ data }) => {
    const Decoder = data.mode === 'FT4' ? Ft4Decoder : Ft8Decoder;
    decoder ??= new Decoder(data.rate, quality => self.postMessage({ quality }));
    const messages = decoder.push(data.samples);
    if (messages.length) self.postMessage(messages);
};
