import { ChannelBank, rate, channelDelay, frameSize, interval, fullWindow, earlyWindow } from './sync.js';
import { searchPower } from './power-sync.js';
import { subtract, subtractTail } from './subtract.js';
import { deepDecode } from './metrics.js';
import { unpackFt8, messageFields } from './message.js';

const byScore = (a, b) => b.score - a.score;
const offsets = [
    [-2, 0],
    [2, 0],
    [0, 0.5],
    [0, -0.5]
];

// Der zweite Durchgang bekommt dieselben Teilbanddaten, verwendet aber
// einen feineren Abzug. Neue Treffer koennen die primaere Suche nicht
// mehr verdecken. Beide Suchen liefern eine gemeinsame Meldungsliste.
export class DeepSearch {
    constructor() {
        this.bank = new ChannelBank();
        this.confirmed = [];
    }

    scan(now, primary, recent, calls, results) {
        this.confirmed = this.confirmed.filter(e => now - e.start < 17 * rate);
        for (const e of this.confirmed) {
            if (e.bits && now - e.start >= frameSize) {
                subtractTail(this.bank.channels, e);
                e.bits = null;
            }
        }
        for (const e of recent) {
            if (!e.pending) continue;
            this.confirm(this.bank.forFrequency(e.hz), e.start, e.hz, e.pending, e.text, now, results);
            e.pending = null;
        }
        for (let round = 0; round < 3; round++) {
            const peaks = [],
                power = [];
            const end = now - fullWindow,
                early = now - earlyWindow;
            for (const ch of this.bank.channels) {
                if (round && !ch.dirty) continue;
                const span = ch.dirty ? 14 * interval : interval;
                ch.dirty = false;
                searchPower(ch, end - span, end, 3, power);
                searchPower(ch, early - span, early, 2, power);
                ch.find(end - span, end, 3, peaks);
                ch.find(early - span, early, 2, peaks);
            }
            const before = this.confirmed.length;
            // Die beiden Bewertungen haben unterschiedliche Skalen.
            // Kandidaten pro Verfahren begrenzen, damit der Worker nachkommt.
            peaks.sort(byScore);
            power.sort(byScore);
            for (const p of [...peaks.slice(0, 30), ...power.slice(0, 18)]) {
                const bits = this.tryPeak(p, primary, recent);
                if (!bits) continue;
                const text = unpackFt8(bits, calls);
                if (text) this.confirm(p.channel, p.start, p.hz, bits, text, now, results);
            }
            if (this.confirmed.length === before) break;
        }
    }

    tryPeak({ channel, groups, hz, start, score, powerOnly }, primary, recent) {
        if (this.confirmed.some(e => Math.abs(e.hz - hz) < 1.9 && Math.abs(e.start - start) < 9)) return;
        // Nach einem Signalabzug wird der Cache des betroffenen Teilbands geleert.
        const tried = (channel.tried ??= []);
        if (tried.some(e => Math.abs(e.hz - hz) < 0.27 && Math.abs(e.start - start) < 2)) return;
        tried.push({ hz, start });
        if (tried.length > 30) tried.shift();

        let bits = deepDecode(channel.symbols(start, hz, groups), groups);
        if (bits) return bits;
        // Bei einer Nachbarstation auch die langsamer gemittelte
        // Amplitude der ersten Suche ausprobieren.
        if (
            score > (powerOnly ? 0.36 : 0.245) &&
            recent.some(e => Math.abs(hz - e.hz) < 47 && Math.abs(start - e.start) < 3 * rate)
        ) {
            const other = primary.channels[(channel.center - 100) / 50];
            bits = deepDecode(other.symbols(start, hz, groups), groups);
            if (bits) return bits;
        }
        if (score <= (powerOnly ? 0.41 : 0.44)) return;
        for (const [dt, df] of offsets) {
            bits = deepDecode(channel.symbols(start + dt, hz + df, groups), groups);
            if (bits) return bits;
        }
    }

    confirm(channel, start, hz, bits, text, now, results) {
        let imagePower = 0;
        for (const e of this.confirmed) {
            if (e.text !== text) continue;
            const df = Math.abs(e.hz - hz),
                dt = Math.abs(start - e.start);
            if (df < 14 && dt < 3 * rate) return;
            // Bei einem starken Traeger koennen in 50 oder 100 Hz Abstand
            // schwache Kopien auftreten. Gleich starke Sender erhalten.
            if (dt < 16 && (Math.abs(df - 50) < 1.5 || Math.abs(df - 100) < 1.5)) {
                imagePower = Math.max(imagePower, e.power);
            }
        }
        const { time, freq, power } = subtract(this.bank.channels, { channel, start, hz, bits }, now, true);
        this.confirmed.push({
            start: time,
            hz: freq,
            power,
            channel,
            text,
            bits: time + frameSize > now ? bits : null,
            stop: now
        });
        if (imagePower > 16 * power) return;
        results.push({ time: (time - channelDelay) / rate, hz: Math.round(freq), text, ...messageFields(text,bits) });
    }
}
