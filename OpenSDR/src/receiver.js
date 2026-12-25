import { Demodulator } from '@jtarrio/signals/demod/demodulator.js';
import { registerDemod } from '@jtarrio/signals/demod/modes.js';
import { ConfigWBFM } from '@jtarrio/signals/demod/demod-wbfm.js';
import { WideReceiver, wideChannel } from './wide-receiver.js';
import { WfmReceiver } from './wfm.js';

registerDemod('WBFM', WfmReceiver, ConfigWBFM);

// Nur oeffentliche Signals-Methoden verwenden; der Audioausgang bleibt erhalten.
export class ReceiverAudio extends Demodulator {
    constructor(controls, player, { useFftFilter = true } = {}) {
        const options = { WBFM: { deemphasizerTc: 50, useFftFilter }, CW: { toneFrequency: 600 } };
        super({ modeOptions: options, player });
        this.audioOptions = options;
        this.inputRate = 1024000;
        this.configureAudio(controls);
    }
    getScheme(mode, previous) {
        if (!wideChannel(mode)) return super.getScheme(mode,previous instanceof WideReceiver ? undefined : previous);
        if (previous instanceof WideReceiver && previous.mode.scheme === mode.scheme &&
            previous.mode.bandwidth === mode.bandwidth && previous.mode.maxF === mode.maxF &&
            previous.mode.stereo === mode.stereo) return previous;
        return new WideReceiver(this.inRate,this.player.sampleRate,mode,this.modeOptions[mode.scheme]);
    }
    setSampleRate(rate) { this.inputRate = rate; super.setSampleRate(rate); }
    configureAudio(controls) {
        this.audioOptions.WBFM.deemphasizerTc = Number(controls.deemphasis) === 75 ? 75 : 50;
        const tone = Number(controls['cw-tone']);
        this.audioOptions.CW.toneFrequency = Number.isFinite(tone) ? Math.max(300, Math.min(1200, tone)) : 600;
        super.setSampleRate(this.inputRate);
    }
}
