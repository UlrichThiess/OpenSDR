import { DrmDecoder } from './decoder.js';

let decoder;
self.onmessage = ({data})=>{
    const {I,Q,rate,restart,select,epoch} = data;
    try {
        decoder ??= new DrmDecoder();
        if (select!=null) decoder.select(select);
        if (!I) return;
        if (restart) decoder.reset();
        decoder.push(I,Q,rate,result=>{
            self.postMessage({epoch,result},result.pcm ? [result.pcm.buffer] : []);
        });
    } catch (error) {
        decoder = null;
        self.postMessage({epoch,error:String(error)});
    } finally {
        if (I) self.postMessage({ack:I.length});
    }
};
