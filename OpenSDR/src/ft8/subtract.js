import { costas, gray, rate, symbol, mask, channelDelay, frameSize as size } from './sync.js';

const tau = Math.PI * 2;
const re = new Float64Array(size),
    im = new Float64Array(size);
const envRe = new Float64Array(size + 1),
    envIm = new Float64Array(size + 1);
const phi = new Float64Array(size);

// Phasenkorrektur am geglaetteten Uebergang zweier GFSK-Symbole, BT=2.
const ramp = new Float64Array(symbol + 1);
for (let i = 0; i < symbol; i++) {
    const a = 2 * Math.PI * Math.sqrt(2 / Math.log(2));
    for (let j = 0; j < 320; j++) {
        const d = (j + 0.5) / 640;
        ramp[i] += (d * Math.exp(-((a * (d + i / symbol)) ** 2)) * a) / (640 * Math.sqrt(Math.PI));
    }
}

function reference(bits) {
    const tones = new Uint8Array(79);
    for (const n of [0, 36, 72]) tones.set(costas, n);
    for (let i = 0; i < 58; i++)
        tones[i + (i < 29 ? 7 : 14)] = gray[bits[i * 3] * 4 + bits[i * 3 + 1] * 2 + bits[i * 3 + 2]];
    for (let k = 0; k < 79; k++) {
        const t = tones[k],
            up = t - (tones[k - 1] ?? t),
            down = (tones[k + 1] ?? t) - t;
        for (let i = 0; i < symbol; i++)
            phi[k * symbol + i] = tau * ((t * i) / symbol + up * ramp[i] + down * ramp[symbol - i]);
    }
}

function mix(center, hz) {
    const delta = (tau * (hz - center)) / rate;
    for (let i = 0; i < size; i++) {
        const angle = phi[i] + delta * i;
        re[i] = Math.cos(angle);
        im[i] = Math.sin(angle);
    }
}

// Halbe Symbole korrelieren. Die Phasendifferenz zwischen
// aufeinanderfolgenden Abschnitten ergibt den Frequenzfehler.
function refine(ch, start, n) {
    let best = 0,
        time = start,
        offset = 0;
    for (let dt = -7; dt <= 7; dt++) {
        let total = 0,
            x = 0,
            y = 0,
            r = 0,
            j = 0,
            xx = 0,
            yy = 0;
        for (let i = 0; i < n; i++) {
            const k = (i + start + dt) & mask;
            x += ch.re[k] * re[i] + ch.im[k] * im[i];
            y += ch.im[k] * re[i] - ch.re[k] * im[i];
            if ((i & 15) === 15) {
                r += xx * x + yy * y;
                j += xx * y - yy * x;
                total += x * x + y * y;
                xx = x;
                yy = y;
                x = y = 0;
            }
        }
        total += 2 * Math.hypot(r, j);
        if (total > best) {
            best = total;
            time = start + dt;
            offset = (Math.atan2(j, r) * rate) / (16 * tau);
        }
    }
    return { time, offset };
}
const waveRe = new Float64Array(size),
    waveIm = new Float64Array(size);
// Die komplexe Amplitude lokal mitteln, damit der Abzug auch
// einem schwankenden Signalpegel und langsamer Drift folgt.
function envelope(ch, start, n, radius = 24) {
    let power = 0;
    let x = 0,
        y = 0;
    for (let i = 0; i < n; i++) {
        const k = (i + start) & mask;
        x += ch.re[k] * re[i] + ch.im[k] * im[i];
        y += ch.im[k] * re[i] - ch.re[k] * im[i];
        envRe[i + 1] = x;
        envIm[i + 1] = y;
    }
    for (let i = 0; i < n; i++) {
        const l = Math.max(0, i - radius),
            h = Math.min(n, i + radius + 1);
        const a = (envRe[h] - envRe[l]) / (h - l);
        const b = (envIm[h] - envIm[l]) / (h - l);
        power += a * a + b * b;
        waveRe[i] = a * re[i] - b * im[i];
        waveIm[i] = b * re[i] + a * im[i];
    }
    return power / n;
}
const fir = Float64Array.from({ length: 25 }, (_, i) => {
    const u = i - 12;
    const a = (tau * u) / 24;
    return (
        (u ? Math.sin((Math.PI * u * 32) / 55) / (Math.PI * u) : 32 / 55) *
        (0.42 + 0.5 * Math.cos(a) + 0.08 * Math.cos(2 * a))
    );
});
// In das Raster des jeweiligen Nachbarkanals drehen (50/200 Hz)
// und vor dem Abzug dessen Tiefpass beruecksichtigen.
function remove(ch, center, start, n) {
    const shift = (center - ch.center) / 50;
    for (let i = 0; i < n; i++) {
        const k = ((start + i - channelDelay) * shift) & 3;
        const a = waveRe[i],
            b = waveIm[i];
        re[i] = k === 0 ? a : k === 1 ? -b : k === 2 ? -a : b;
        im[i] = k === 0 ? b : k === 1 ? a : k === 2 ? -b : -a;
    }
    for (let i = 0; i < n; i++) {
        let a = 0,
            b = 0;
        for (let l = Math.max(0, i - 12), h = Math.min(n, i + 13); l < h; l++) {
            a += fir[12 + l - i] * re[l];
            b += fir[12 + l - i] * im[l];
        }
        const k = (i + start) & mask;
        ch.re[k] -= a;
        ch.im[k] -= b;
    }
    ch.invalidate();
}

// Das Maximum aus drei Zeitlagen interpolieren. Zwischen zwei
// Abtastwerten liegen 5 ms. Schon ein Bruchteil davon hinterlaesst
// bei starken Sendern genug Restenergie, um Nachbarn zu verdecken.
function adjustPhase(ch, start, n, available) {
    let x = 0,
        y = 0,
        z = 0;
    // Nur vollstaendige Symbole verwenden, die in allen drei
    // Zeitlagen vorliegen. Sonst wuerde die spaeteste benachteiligt.
    const limit = Math.min(n, available - 1);
    for (let k = -1; k <= 1; k++) {
        let total = 0,
            r = 0,
            j = 0;
        for (let i = 0; i < limit; i++) {
            const index = (start + i + k) & mask;
            const a = ch.re[index],
                b = ch.im[index];
            r += a * re[i] + b * im[i];
            j += b * re[i] - a * im[i];
            if ((i + 1) % symbol === 0) {
                total += r * r + j * j;
                r = j = 0;
            }
        }
        if (!k) y = total;
        else if (k < 0) x = total;
        else z = total;
    }
    const frac = Math.max(-0.75, Math.min(0.75, (z - x) / (2 * (2 * y - x - z)) || 0));
    for (let i = 0; i < n - 1; i++) {
        const d = Math.atan2(im[i + 1] * re[i] - re[i + 1] * im[i], re[i] * re[i + 1] + im[i] * im[i + 1]) * frac;
        const c = Math.cos(d),
            s = Math.sin(d);
        const a = re[i],
            b = im[i];
        re[i] = a * c + b * s;
        im[i] = b * c - a * s;
    }
}

export function subtract(channels, signal, end, precise = false) {
    const { channel, bits, hz, start } = signal;
    reference(bits);
    mix(channel.center, hz);
    const { time, offset } = refine(channel, start, Math.min(end - start, size) - 8);
    const freq = Math.abs(offset) < 4 ? hz + offset : hz;
    mix(channel.center, freq);
    const n = Math.min(end - time, size);
    if (precise) adjustPhase(channel, time, n, end - time);
    // Die kuerzere Mittelung folgt schnellen Pegelaenderungen.
    const power = envelope(channel, time, n, precise ? 8 : 24);
    for (const ch of channels) {
        if (Math.abs(ch.center - (hz + 22)) > 95) continue;
        remove(ch, channel.center, time, n);
    }
    return { time, freq, power };
}

// Nach einem fruehen Treffer den spaeter empfangenen Rest abziehen.
export function subtractTail(channels, { channel, start, hz, bits, stop }) {
    const n = start + size - stop;
    if (n < 35) return;
    reference(bits);
    phi.copyWithin(0, stop - start);
    mix(channel.center, hz);
    envelope(channel, stop, n);
    for (const ch of channels) if (Math.abs(ch.center - (hz + 22)) <= 95) remove(ch, channel.center, stop, n);
}
