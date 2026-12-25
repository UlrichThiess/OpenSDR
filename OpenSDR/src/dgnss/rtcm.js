// RTCM 2.x auf dem Funkweg: MSB zuerst, 24 Daten- und 6 Pruefbits.
// Die beiden hoechsten Bits im Schieberegister sind D29* und D30*
// des vorhergehenden Wortes, auch ueber Telegrammgrenzen hinweg.
const checks = [0xbb1f3480,0x5d8f9a40,0xaec7cd00,0x5763e680,0x6bb1f340,0x8b7a89c0];

function unpack(word) {
    if (word & 0x40000000) word ^= 0x3fffffc0;
    let parity = 0;
    for (const mask of checks) {
        let v = (word & mask) >>> 6;
        v ^= v >>> 16;
        v ^= v >>> 8;
        v ^= v >>> 4;
        parity = (parity << 1) | ((0x6996 >>> (v & 15)) & 1);
    }
    return parity === (word & 63) ? (word >>> 6) & 0xffffff : null;
}

function payload(type, words) {
    const bytes = Uint8Array.from(words.flatMap(w => [w >>> 16, w >>> 8, w]));
    const data = new DataView(bytes.buffer);
    if (type === 1 || type === 9 || type === 31 || type === 34) {
        if (type === 34 && words.length <= 1) return { fill:true };
        // Pro Satellit 40 Bit. Nur das letzte 24-Bit-Wort darf Fuellbits enthalten.
        const count = Math.floor(bytes.length / 5);
        if (!count || Math.ceil(count * 5 / 3) !== words.length) return null;
        const corrections = [];
        for (let i=0; i<count*5; i+=5) {
            const scale = bytes[i] & 128 ? 16 : 1;
            const range = data.getInt16(i+1), speed = data.getInt8(i+3);
            const valid = range !== -32768 && speed !== -128;
            corrections.push({
                satellite:(bytes[i] & 31) || 32, udre:(bytes[i] >> 5) & 3,
                prc:valid ? range * scale * .02 : null,
                rrc:valid ? speed * scale * .002 : null,
                ...(type < 31 ? { iod:bytes[i+4] } : { tb:bytes[i+4] & 127 })
            });
        }
        return { corrections };
    }
    if (type === 3 || type === 32) {
        return words.length === 4 ? { ecef:[0,4,8].map(i => data.getInt32(i) / 100) } : null;
    }
    if (type === 6) return words.length <= 1 ? { fill:true } : null;
    if (type === 16) return { text:String.fromCharCode(...bytes).replace(/[^ -~]/g,' ').trim() };
    return words.length ? { words } : null;
}

export class RtcmStream {
    word = 0;
    bits = 0;
    next = 0;
    aligned = false;
    words = [];

    push(bit) {
        this.word = (this.word << 1) | bit;
        this.bits++;
        if (this.bits < 30 || this.bits < this.next) return;
        if (!this.words.length) {
            const prefix = (this.word >>> 22) & 255;
            let first = null;
            if (prefix === 0x66 || prefix === 0x99) {
                // Bei Einstieg direkt am Wortanfang fehlen bis zu zwei Vorbits.
                const mask = this.bits === 30 ? 3 : this.bits === 31 ? 2 : 0;
                for (let seed=0; seed<=mask; seed++) {
                    if (seed & ~mask) continue;
                    const candidate = unpack(this.word | (seed << 30));
                    if (candidate !== null && candidate >>> 16 === 0x66) {
                        first = candidate;
                        break;
                    }
                }
            }
            if (first === null) {
                if (this.aligned) return this.error('header');
                return;
            }
            this.words.push(first);
            this.next = this.bits + 30;
            return;
        }
        const value = unpack(this.word);
        if (value === null) return this.error('parity');
        this.words.push(value);
        this.next = this.bits + 30;
        const [first, second] = this.words;
        const length = (second >>> 3) & 31, z = second >>> 11;
        if (z >= 6000) return this.error('header');
        if (this.words.length < length + 2) return;
        const type = ((first >>> 10) & 63) || 64;
        const content = payload(type,this.words.slice(2));
        if (!content) return this.error('length');
        this.words = [];
        this.aligned = true;
        return { type, id:first & 1023, z, sequence:(second >>> 8) & 7, health:second & 7, length, ...content };
    }

    error(error) {
        const confirmed = this.aligned || this.words.length >= 2;
        this.words = [];
        this.aligned = false;
        this.next = 0;
        return { error, confirmed };
    }
}
