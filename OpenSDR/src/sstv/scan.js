// Die Frequenz 1500 bis 2300 Hz entspricht dem Wertebereich 0 bis 255.
// Die Farbkomponenten der PD- und Robot-Verfahren folgen BT.601.
function rgb(r, g, b) {
    const pixels = new Uint8ClampedArray(r.length * 4);
    for (let x = 0; x < r.length; x++) {
        const i = 4*x;
        pixels[i] = r[x];
        pixels[i+1] = g[x];
        pixels[i+2] = b[x];
        pixels[i+3] = 255;
    }
    return pixels;
}

function yuv(lines, cr, cb) {
    const width = cr.length;
    const pixels = new Uint8ClampedArray(width * lines.length * 4);
    let i = 0;
    for (const line of lines) {
        for (let x = 0; x < width; x++) {
            const y = 1.164 * (line[x]-16), v = cr[x]-128, u = cb[x]-128;
            pixels[i++] = y + 1.596*v;
            pixels[i++] = y - .813*v - .392*u;
            pixels[i++] = y + 2.017*u;
            pixels[i++] = 255;
        }
    }
    return pixels;
}

// Scottie synchronisiert zwischen Blau und Rot. Robot 36 uebertraegt
// die beiden Farbdifferenzen abwechselnd, PD immer paarweise mit zwei Y.
export function scanLine(frame, read, separator) {
    const {family, scan} = frame.mode;
    if (family === 'martin') {
        return rgb(read(1.716+2*scan,scan), read(.572,scan), read(1.144+scan,scan));
    }
    if (family === 'scottie') {
        return rgb(read(1.5,scan), read(-10.5-2*scan,scan), read(-9-scan,scan));
    }
    if (family === 'pd') {
        const channel = i => read(2.08+i*scan,scan);
        return yuv([channel(0),channel(3)],channel(1),channel(2));
    }
    const y = read(3,scan);
    const cr = read(9+scan,scan/2);
    if (frame.mode.vis === 12) return yuv([y],cr,read(15+1.5*scan,scan/2));
    // Nach spaetem Einstieg kann die erste empfangene Zeile ungerade sein.
    if (!frame.pair) {
        if (frame.partial && frame.row===frame.startRow && separator > 1900) return;
        frame.pair = {y,cr};
        return;
    }
    const pair = frame.pair;
    frame.pair = null;
    return yuv([pair.y,y],pair.cr,cr);
}
