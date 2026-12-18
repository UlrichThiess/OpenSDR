// OpenSDR, GPL-3.0-or-later.
import { PlpDecoder } from './t2-fec.js';

let decoder, key;
self.onmessage = ({ data:{ config,group,posted,reserve } }) => {
    const start = performance.now();
    const next=[config.mod,config.cod,config.short,config.rotation].join('/');
    if (key!==next) {
        decoder=new PlpDecoder(config);
        key=next;
    }
    const frames=[], buffers=[];
    decoder.decode(group.data,group.blocks,group.interleaved,bb=>{
        frames.push(bb);
        if (bb) buffers.push(bb.buffer);
    },group.weight,reserve && start+performance.timeOrigin-posted<30);
    const end = performance.now();
    self.postMessage({frames,failures:decoder.failures,stats:decoder.stats,wait:Math.max(0,performance.timeOrigin+start-posted),work:end-start,sentAt:performance.timeOrigin+end},buffers);
};
