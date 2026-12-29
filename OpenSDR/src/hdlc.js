// Die FCS wird inklusive der empfangenen beiden Pruefbytes geprueft.
export function hdlcPayload(bits, length, maxBytes, minBytes) {
    const bytes = new Uint8Array(maxBytes);
    let count = 0, ones = 0, crc = 0xffff;
    for (let k = 0; k < length; k++) {
        const bit = bits[k];
        if (ones === 5) {
            if (bit) return;
            ones = 0;
            continue;
        }
        ones = bit ? ones+1 : 0;
        if (count >= bytes.length*8) return;
        bytes[count >> 3] |= bit << (count & 7);
        count++;
        crc = (crc >>> 1) ^ ((bit ^ crc) & 1 ? 0x8408 : 0);
    }
    if ((count & 7) || count < minBytes*8 || crc !== 0xf0b8) return;
    return bytes.subarray(0,count/8-2);
}
