import { AisDecoder } from './decoder.js';

let decoder;
self.onmessage = ({data:{I,Q,gap,width}}) => {
    if (gap || decoder?.width!==width) decoder = new AisDecoder(width);
    const messages = [];
    decoder.push(I,Q,message=>messages.push(message));
    self.postMessage(messages);
};
