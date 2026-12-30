// STANAG 4285, Anhang A. Phasen in Vielfachen von 45 Grad.
// Die Trainingszeichen bleiben auch bei wechselnder Nutzdatenrate gleich.
export const baud = 2400, carrier = 1800, frame = 256, preamble = 80;
export const phase = new Uint8Array(frame);
export const dataSlots = [];
export const training = [];
for (let i=0, state=0b11010;i<preamble;i++) {
    phase[i] = (state&1)*4;
    state = (state>>1) | (((state^(state>>2))&1)<<4);
    training.push(i);
}
for (let i=preamble, state=511;i<frame;i++) {
    phase[i] = state&7;
    for (let n=0;n<3;n++) state = (state>>1) | (((state^(state>>4))&1)<<8);
    ((i-preamble)%48<32 ? dataSlots : training).push(i);
}
export const sync = Int8Array.from({length:preamble-1},(_,i)=>phase[i]===phase[i+1] ? 1 : -1);
export const cos = Float64Array.from({length:8},(_,i)=>Math.cos(i*Math.PI/4));
export const sin = Float64Array.from({length:8},(_,i)=>Math.sin(i*Math.PI/4));
// Bits in zeitlicher Reihenfolge, hoechstwertiges zuerst.
export const symbols = {1:[0,4], 2:[0,2,6,4], 3:[1,0,2,3,6,7,5,4]};
