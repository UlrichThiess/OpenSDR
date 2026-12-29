import { faxDeviation } from './channels.js';
import { trackFrame } from './slant.js';
import { filteredRows } from './denoise.js';
import { WfaxDecoder } from './decoder.js';

let decoder;
self.onmessage = ({data:{samples,rate,gap,action,hz}}) => {
    if (action==='start') return decoder?.startManual();
    if (action==='stop') return decoder?.stopManual();
    if (!decoder) {
        const send = message=>self.postMessage(message,message.pixels ? [message.pixels.buffer] : []);
        decoder = new WfaxDecoder(rate,filteredRows(trackFrame(send)),faxDeviation(hz));
    }
    if (gap) decoder.gap(gap);
    if (samples) decoder.push(samples);
};
