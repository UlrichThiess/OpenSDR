import { HfdlDecoder } from './decoder.js';

let decoder;
self.onmessage=({data:{samples,rate,gap}})=>{
    if (gap || rate!==decoder?.rate) decoder=new HfdlDecoder(rate);
    self.postMessage(decoder.push(samples));
};
