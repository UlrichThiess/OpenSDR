import { PowerScan, powerStep } from './coarse.js';
import { subtract, subtractTail } from './subtract.js';
import {
    ChannelBank,
    rate as subrate,
    inputRate as rate,
    filterSize,
    inputStep,
    frameSize,
    interval,
    fullWindow,
    earlyWindow
} from './sync.js';
import { decode } from './metrics.js';
import { DeepSearch } from './deep-search.js';
import { Ft8Calls, unpackFt8 } from './message.js';
import { FtInput } from './input.js';

export class Ft8Decoder {
    constructor(sampleRate, onSync) {
        this.onSync = onSync;
        this.input = new FtInput(sampleRate, rate, filterSize, inputStep, 'FT8');
        this.bank = new ChannelBank();
        this.power = new PowerScan();
        this.deep = new DeepSearch();
        this.calls = new Ft8Calls();
        this.recent = [];
        this.changed = false;
        this.hops = 0;
    }

    push(samples) {
        return this.input.push(samples, (audio, results) => this.scan(audio, results));
    }

    scan(audio, results) {
        this.bank.add(audio, this.hops++, this.deep.bank);
        if (this.hops % (powerStep / inputStep) === 0) {
            this.power.push(audio.subarray(-powerStep), this.recent, ({ start, hz, bits }) => {
                if (this.recent.some(e => Math.abs(e.hz - hz) < 2 && Math.abs(e.start - start) < interval)) return;
                this.emit(this.bank.forFrequency(hz), start, hz, bits);
            });
        }
        if (this.hops % interval) return;
        if (this.onSync) {
            const match = this.bank.measureSync(this.hops, interval);
            if (match) this.onSync(match);
        }
        if (this.hops < 11 * subrate) return;
        this.recent = this.recent.filter(e => this.hops - e.start < 17 * subrate);
        for (const signal of this.recent) {
            if (signal.bits && this.hops - signal.start >= frameSize) {
                subtractTail(this.bank.channels, signal);
                signal.bits = null;
                this.changed = true;
            }
        }

        // Nach einem Abzug nur die betroffenen Teilbaender erneut
        // untersuchen. Der Rueckblick erfasst versetzte Stationen.
        for (let round = 0; round < 4; round++) {
            const peaks = [];
            const span = round ? 14 * interval : interval;
            for (const channel of this.bank.channels) {
                if (round > 0 && !channel.dirty) continue;
                if (round > 0) channel.dirty = false;
                const end = this.hops - fullWindow,
                    early = this.hops - earlyWindow;
                channel.find(end - span, end, 3, peaks);
                channel.find(early - span, early, 2, peaks);
            }
            peaks.sort((a, b) => b.score - a.score);
            for (const peak of peaks.slice(0, 32)) this.tryPeak(peak);
            if (!this.changed) break;
            this.changed = false;
        }
        this.deep.scan(this.hops, this.bank, this.recent, this.calls, results);
    }

    tryPeak({ channel, start, hz, groups, score }) {
        // Bei guter Synchronisation auch die benachbarten Zeitlagen
        // pruefen. Eine zweite Station kann das Maximum verschieben.
        for (const dt of score > 0.38 ? [0, -2, 2] : [0]) {
            const bits = decode(channel.symbols(start + dt, hz, groups), score);
            if (!bits) continue;
            this.emit(channel, start, hz, bits);
            return;
        }
    }

    emit(channel, start, hz, bits) {
        const text = unpackFt8(bits, this.calls);
        if (
            !text ||
            this.recent.some(
                e => e.text === text && Math.abs(e.hz - hz) < 14 && Math.abs(start - e.start) < 3 * subrate
            )
        )
            return;
        const { time, freq } = subtract(this.bank.channels, { channel, start, hz, bits }, this.hops);
        this.recent.push({
            start: time,
            hz: freq,
            text,
            channel,
            bits: time + frameSize > this.hops ? bits : null,
            pending: bits,
            stop: this.hops
        });
        this.changed = true;
    }
}
