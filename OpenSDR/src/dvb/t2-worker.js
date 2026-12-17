// OpenSDR, GPL-3.0-or-later.
import { PlpDecoder } from './t2-fec.js';

let decoder, key;
self.onmessage = ({ data:{ config,group } }) => {
    const next=[config.mod,config.cod,config.short,config.rotation].join('/');
    if (key!==next) {
        decoder=new PlpDecoder(config);
        key=next;
    }
    const frames=[], buffers=[];
    decoder.decode(group.data,group.blocks,group.interleaved,bb=>{
        frames.push(bb);
        if (bb) buffers.push(bb.buffer);
    },group.weight);
    self.postMessage(frames,buffers);
};
