import { navtexTone } from './navtex/decoder.js';
import { Demodulator } from '@jtarrio/signals/demod/demodulator.js';
import { registerDemod } from '@jtarrio/signals/demod/modes.js';
import { ConfigWBFM } from '@jtarrio/signals/demod/demod-wbfm.js';
import { FilterTransition } from './channel-filter.js';
import { NarrowReceiver } from './narrow-receiver.js';
import { WideReceiver, wideChannel } from './wide-receiver.js';
import { WfmReceiver } from './wfm.js';

registerDemod('WBFM', WfmReceiver, ConfigWBFM);

// Bei geaenderter Zwischenrate braucht der neue Signalweg eine kurze
// Einschwingzeit. Nur den dazu benoetigten Anfang der I/Q-Bloecke kopieren.
class ChannelChange {
    constructor(old, current, input, output) {
        this.current = current;
        this.ratio = input/output;
        this.fade = new FilterTransition(old, output, Math.ceil(output * .009));
    }
    getMode() { return this.current.getMode(); }
    demodulate(I, Q, offset) {
        const fade = this.fade;
        if (!fade.remaining) return this.current.demodulate(I, Q, offset);
        const length = Math.ceil((fade.remaining+2)*this.ratio);
        const old = fade.previous.demodulate(I.slice(0, length), Q.slice(0, length), offset);
        const result = this.current.demodulate(I, Q, offset);
        fade.mix(result.left, result.right, old.left, old.right);
        if (!fade.remaining) fade.previous = null;
        return result;
    }
}

export class ReceiverAudio extends Demodulator {
    constructor(controls, player, { useFftFilter = true } = {}) {
        const options = { WBFM: { deemphasizerTc: 50, useFftFilter }, CW: { toneFrequency: 600 } };
        super({ modeOptions: options, player });
        this.audioOptions = options;
        this.inputRate = 1024000;
        this.configureAudio(controls);
    }
    getScheme(mode, previous) {
        const before = previous?.getMode();
        const same = before?.scheme === mode.scheme && before.wfax === mode.wfax && before.navtex === mode.navtex;
        if (previous instanceof ChannelChange) {
            if (same && previous.fade.remaining) return previous;
            previous = previous.current;
        }
        const wide = wideChannel(mode);
        if (same && wide === (previous instanceof WideReceiver)) {
            if (!wide) {
                previous.setMode(mode);
                return previous;
            }
            if (previous.mode.bandwidth === mode.bandwidth && previous.mode.maxF === mode.maxF &&
                previous.mode.stereo === mode.stereo) return previous;
        }
        const Receiver = wide ? WideReceiver : mode.scheme === 'WBFM' ? WfmReceiver : NarrowReceiver;
        const options = mode.navtex ? {toneFrequency:navtexTone} : this.modeOptions[mode.scheme];
        const next = new Receiver(this.inRate, this.player.sampleRate, mode, options);
        return same ? new ChannelChange(previous, next, this.inRate, this.player.sampleRate) : next;
    }
    setSampleRate(rate) { this.inputRate = rate; super.setSampleRate(rate); }
    configureAudio(controls) {
        this.audioOptions.WBFM.deemphasizerTc = Number(controls.deemphasis) === 75 ? 75 : 50;
        const tone = Number(controls['cw-tone']);
        this.audioOptions.CW.toneFrequency = Number.isFinite(tone) ? Math.max(300, Math.min(1200, tone)) : 600;
        super.setSampleRate(this.inputRate);
    }
}
