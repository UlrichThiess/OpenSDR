// Unabhaengiger Testsender nach IS-GPS-200, Tabelle 20-XIV.
// Indizes 1..24 beziehen sich auf die Daten vor der Invertierung.
const taps = [
    [29,1,2,3,5,6,10,11,12,13,14,17,18,20,23],
    [30,2,3,4,6,7,11,12,13,14,15,18,19,21,24],
    [29,1,3,4,5,7,8,12,13,14,15,16,19,20,22],
    [30,2,4,5,6,8,9,13,14,15,16,17,20,21,23],
    [30,1,3,5,6,7,9,10,14,15,16,17,18,21,22,24],
    [29,3,5,6,8,9,10,11,13,15,19,22,23,24]
];

export function telegram({type=9,id=1001,z=123,sequence=0,health=0,bytes=[7,255,156,15,19,85]}={}, bits=[0,0]) {
    const words = [0x660000 | type << 10 | id, z << 11 | sequence << 8 | (bytes.length/3) << 3 | health];
    for (let i=0;i<bytes.length;i+=3) words.push(bytes[i]<<16 | bytes[i+1]<<8 | bytes[i+2]);
    for (const word of words) {
        const d = [null,...word.toString(2).padStart(24,'0').split('').map(Number)];
        d[29] = bits.at(-2);
        d[30] = bits.at(-1);
        for (let i=1;i<=24;i++) bits.push(d[i]^d[30]);
        for (const parity of taps) bits.push(parity.reduce((v,k)=>v^d[k],0));
    }
    return bits;
}

export function signal(bits, rate, fs, {offset=0,noise=0,sign=1,delay=.37}={}) {
    let seed = 41, phase = .82;
    return Float32Array.from({length:Math.ceil((bits.length+delay+3)*fs/rate)},(_,k)=>{
        const bit = bits[Math.floor(k*rate/fs-delay)] || 0;
        phase += 2*Math.PI*(600+offset+sign*(bit ? 1 : -1)*rate/4)/fs;
        seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
        return .4*Math.cos(phase) + noise*(seed/2147483648-1);
    });
}
