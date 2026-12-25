import { locale } from './i18n.js';
import { receiverBandwidths } from './receiver-profiles.js';
import { kiwiBandwidth } from './rf-passband.js';
import { dcfWidth } from './dcf77/decoder.js';
import { dgnssWidth } from './dgnss/decoder.js';
import { isFtMode } from './ft8/modes.js';
import { rttyCenter, rttyProfile } from './rtty.js';
import { sstvWidth } from './sstv/channels.js';

const defaults = { WBFM:150000, NBFM:10000, AM:15000, USB:2800, LSB:2800, CW:50,
    DCF77:dcfWidth, DGNSS:dgnssWidth, DAB:1536000, DVB:8000000 };
const number = new Intl.NumberFormat(locale, { maximumFractionDigits:3 });

export function bandwidthLabel(hz) {
    if (hz >= 1e6) return number.format(hz/1e6) + ' MHz';
    return hz >= 1000 ? number.format(hz/1000) + ' kHz' : hz + ' Hz';
}

export function selectBandwidth(field, mode, hz, requested, kiwi = false) {
    const widths = receiverBandwidths[mode];
    const standard = mode === 'SSTV' ? sstvWidth(hz) : mode === 'RTTY' ? rttyProfile(rttyCenter(hz)).bandwidthHz :
        isFtMode(mode) ? 3000 : defaults[mode];
    const width = widths.includes(requested) ? requested : standard;
    const available = kiwi ? widths.filter(w => kiwiBandwidth(w) === w) : widths;
    field.replaceChildren(...available.map(value => {
        const option = field.ownerDocument.createElement('option');
        option.textContent = bandwidthLabel(value);
        option.value = String(value);
        return option;
    }));
    field.value = String(kiwi ? kiwiBandwidth(width) : width);
    field.disabled = available.length < 2;
    return Number(field.value);
}

export function setAnalogBandwidth(params, width) {
    // Signals kennt WFM nur mit 150 kHz. Der eigene Worker liest die zusaetzliche Breite.
    if (params.mode.scheme === 'WBFM') params.mode = { ...params.mode, bandwidth:width };
    else params.setBandwidth(width);
}
