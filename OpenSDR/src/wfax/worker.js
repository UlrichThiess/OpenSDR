import { WfaxDecoder } from './decoder.js';

let decoder;
self.onmessage = ({data:{samples,rate,gap,action,speed,shift}}) => {
    decoder ??= new WfaxDecoder(rate, message =>
        self.postMessage(message,message.pixels ? [message.pixels.buffer] : []));
    if (action==='start') return decoder.manual(speed);
    if (action==='stop') return decoder.finish('manual');
    if (shift) decoder.offset += shift;
    if (gap) decoder.gap(gap);
    if (samples) decoder.push(samples);
};
