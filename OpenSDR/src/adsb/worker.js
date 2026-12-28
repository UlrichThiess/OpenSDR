import { AdsbDecoder } from './decoder.js';

let decoder;
self.onmessage=({data:{I,Q,rate,uat,width,gap}})=>{
    if (gap || !decoder || decoder.rate!==rate || decoder.uat!==uat) decoder=new AdsbDecoder(rate,uat);
    const messages=[];
    decoder.push(I,Q,row=>messages.push(row),width);
    self.postMessage(messages);
};
