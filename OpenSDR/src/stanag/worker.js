import { StanagDecoder } from './decoder.js';

let decoder;
self.onmessage = ({data:{samples,rate,profile,gap}}) => {
    if (gap || decoder?.rate!==rate || decoder.requested!==profile) {
        decoder = new StanagDecoder(rate,profile);
        self.postMessage({locked:false,quality:0,frames:0,bits:[]});
    }
    const before = decoder.frames;
    const block = decoder.push(samples);
    if (block.frames!==before || block.bits.length) self.postMessage(block);
};
