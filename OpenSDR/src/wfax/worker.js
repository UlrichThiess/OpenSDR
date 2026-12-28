import { faxDeviation } from './channels.js';
import { filteredRows } from './denoise.js';
import { WfaxDecoder } from './decoder.js';

let decoder;
self.onmessage = ({data:{samples,rate,gap,action,speed,shift,hz}}) => {
    decoder ??= new WfaxDecoder(rate, filteredRows(message =>
        self.postMessage(message,message.pixels ? [message.pixels.buffer] : [])),faxDeviation(hz));
    if (action==='start') return decoder.manual(speed);
    if (shift) decoder.offset += shift;
    if (gap) decoder.gap(gap);
    if (samples) decoder.push(samples);
};
