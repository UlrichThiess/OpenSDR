// Unabhaengige Senderseite fuer Paket-/OFDM-Tests (keine Decoderimporte).
export const checksum = bytes => {
    let crc = 65535;
    for (const byte of bytes) for (let bit = 7; bit >= 0; bit--) {
        const feedback = ((crc >> 15) ^ (byte >> bit)) & 1;
        crc = ((crc << 1) & 65535) ^ (feedback ? 0x1021 : 0);
    }
    return crc ^ 65535;
};
const u16 = n => [n >> 8, n & 255];
export const protect = bytes => [...bytes, ...u16(checksum(bytes))];
export const componentFrame = (id, body) => {
    const data = protect(body), header = [id, ...u16(data.length)];
    return [...header, ...u16(checksum([...header, ...data.slice(0, 13)])), ...data];
};
// Festes SNI-Layout aus dem oeffentlich dokumentierten TomTom-Beispiel
// (binarybase/mhi2-here-online-traffic, backend/tpeg_encode.c). Der CRC 2c4e
// stammt aus dessen Mitschnitt, nicht aus unserem Decoder oder Testencoder.
export const capturedSni = Uint8Array.from([
    0, 0, 68, 0x2c, 0x4e, 3, 0, 0, 37, 8, ...Buffer.from('TTS TPEG'), 27, ...Buffer.from('TomTom TPEG traffic service'),
    1, 0, 12, 0, 125, 1, 0, 0, 0, 5, 2, 0, 0, 0, 7, 14, 0, 7, 0, 1, 3, 1, 2, 1, 0, 0x70, 0xff
]);
export function tecMessage({ id = 42, version = 1, expires = 2147483647, cancel = false, effect = 6, cause = 3, location = 100, country = 1, table = 1, reference } = {}) {
    const mmc = [1, 8, 7, id, version, ...u16(expires >>> 16), ...u16(expires & 65535), cancel ? 64 : 0];
    const event = [3, 10, 3, effect, 8, 100, 4, 4, 3, cause, 1, 0];
    const lrc = reference || [2, 9, 0, 2, 6, 5, ...u16(location), country, table, 0];
    const body = [0, ...mmc, ...(cancel ? [] : [...event, ...lrc])];
    return [0, body.length, ...body];
}
export function transport(components, encrypted = 0, service = [0xe0, 0x10, 1]) {
    const body = [...service, encrypted, ...components.flatMap(c => Array.from(c))];
    const first = [255, 15, ...u16(body.length)], crc = checksum([...first, 1, ...body.slice(0, 11)]);
    return Uint8Array.from([...first, ...u16(crc), 1, ...body]);
}
export const tecTransport = (options = {}) => transport([capturedSni, componentFrame(1, [0, 1, ...tecMessage(options)])]);
export function packets(frame, { address = 1, startIndex = 0 } = {}) {
    const group = protect([64, 0, ...frame]), result = [];
    for (let p = 0, index = startIndex; p < group.length; p += 19, index++) {
        const body = group.slice(p, p + 19), flags = (p === 0 ? 8 : 0) | (p + 19 >= group.length ? 4 : 0);
        result.push(Uint8Array.from(protect([((index & 3) << 4) | flags | (address >> 8), address & 255, body.length, ...body, ...Array(19 - body.length).fill(0)])));
    }
    return result;
}
export const paddingPacket = () => Uint8Array.from(protect([12, 0, 0, ...Array(19).fill(0)]));
function multiply(a, b) {
    let result = 0;
    while (b) { if (b & 1) result ^= a; b >>= 1; a <<= 1; if (a & 256) a ^= 0x11d; }
    return result;
}
export function rsEncode(data) {
    let generator = [1], alpha = 1;
    for (let root = 0; root < 16; root++) {
        const next = Array(generator.length + 1).fill(0);
        for (let i = 0; i < generator.length; i++) { next[i] ^= generator[i]; next[i + 1] ^= multiply(generator[i], alpha); }
        generator = next; alpha = multiply(alpha, 2);
    }
    const work = [...data, ...Array(16).fill(0)];
    for (let i = 0; i < data.length; i++) {
        const coefficient = work[i];
        for (let k = 0; k < generator.length; k++) work[i + k] ^= multiply(coefficient, generator[k]);
    }
    return Uint8Array.from([...data, ...work.slice(-16)]);
}
export function fecBlock(packetList) {
    const data = Uint8Array.from(packetList.flatMap(packet => Array.from(packet)));
    if (data.length > 2256 || data.length % 24) throw new Error('Bad test packets');
    const block = new Uint8Array(2472);
    block.set(data);
    for (let p = data.length; p < 2256; p += 24) block.set(paddingPacket(), p);
    const parity = new Uint8Array(198);
    for (let row = 0; row < 12; row++) {
        const word = rsEncode(Uint8Array.from({ length: 188 }, (_, col) => block[col * 12 + row]));
        for (let col = 0; col < 16; col++) parity[col * 12 + row] = word[188 + col];
    }
    for (let n = 0; n < 9; n++) block.set([(n << 2) | 3, 254, ...parity.subarray(n * 22, n * 22 + 22)], 2256 + n * 24);
    return block;
}

export function fig(extension, data) { return [data.length + 1, extension, ...data]; }
export function fib(...figs) {
    const data = figs.flat();
    if (data.length > 30) throw new Error('Test FIB overflow');
    return Uint8Array.from(protect([...data, ...Array(30 - data.length).fill(255)]));
}
export const tpegFibs = [
    fib(fig(0x22, [0xe0, 0x10, 0, 1, 1, 0xc0, 6])),
    fib(fig(3, [0, 0x10, 5, 12, 1]), fig(14, [13])),
    fib(fig(0x28, [0xe0, 0x10, 0, 1, 0, 0x80, 1])),
    fib(fig(0x2d, [0xe0, 0x10, 0, 1, 1, 0, 0x80]))
];
