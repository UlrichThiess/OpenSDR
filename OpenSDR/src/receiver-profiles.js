// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { hardwareWidths, rspWidths, rtlWidths } from './hardware-bandwidth.js';
import { DAB_RATE } from './dab.js';
import { DVB_RATE } from './dvb/channels.js';
import { RSP_RATES, RTL_RATES } from './rsp-usb.js';

const ftWidths = [1800, 2400, 2800, 3000, 3600];
// Uebliche Sprach- und Rundfunkfilter. Sonderbreiten fuer Favoriten
// bleiben zusaetzlich verfuegbar und bestimmen nicht die Auto-Vorgabe.
export const ssbSpeechWidths = [1800, 2000, 2100, 2200, 2300, 2400, 2500, 2600, 2700, 2800, 3000, 3200, 3400, 3600];
export const amWidths = [3000, 3600, 4000, 4500, 5000, 6000, 7000, 8000, 9000, 10000, 12000, 15000];
const ssbWidths = [500, ...ssbSpeechWidths, 6000];
export const receiverBandwidths = {
    WBFM: [10000, 60000, 80000, 100000, 120000, 150000, 180000, 200000, 220000], NBFM: [3000, 6000, 10000, 12500, 15000, 20000, 25000],
    AM: [...amWidths, 25000], USB: ssbWidths, LSB: ssbWidths,
    CW: [50, 100, 250, 500, 600, 1000], RTTY: [250, 500, 1000], SSTV: [3000, 6000, 10000, 15000],
    DCF77: [100, 250, 500, 1000], DGNSS: [250, 500, 1000],
    'FT4/FT8': ftWidths, FT4: ftWidths, FT8: ftWidths,
    DAB: [1500000, 1536000, 1600000, 1750000, 1900000, 2048000], DVB: [7000000, 7500000, 7800000, 8000000]
};
// Die Menuevorgaben sind keine Begrenzung fuer das Ziehen oder die Eingabe in Hz.
const hardwareSpan = Math.max(rspWidths.at(-1), rtlWidths.at(-1));
export const singleSideband = mode => /^(USB|LSB|FT4|FT8)/.test(mode);

// Nur das verfuegbare I/Q-Spektrum begrenzt die Wahl. DAB und DVB
// verarbeiten ihre I/Q-Daten jeweils mit einer festen Abtastrate.
export function filterMaximum(mode, capacity = hardwareSpan) {
    const rate = mode === 'DAB' ? DAB_RATE : mode === 'DVB' ? DVB_RATE : hardwareSpan;
    return Math.floor(Math.min(rate, capacity) / (singleSideband(mode) ? 2 : 1));
}

export function validFilterWidth(mode,width) {
    return Object.hasOwn(receiverBandwidths,mode) && Number.isInteger(width) && width > 0 && width <= filterMaximum(mode);
}
const shared = { 'rate-auto':true, 'hardware-bandwidth':'0', 'sample-rate': '2048000', ppm: 0, stereo: false, squelch: 0, deemphasis: '50', 'cw-tone': 600, 'buffers-per-second': '20' };
const defaults = {
    rtl: { ...shared, agc: true, gain: 25, 'direct-sampling': 'off', 'bias-tee': false },
    sdrplay: { ...shared, 'rsp-tuner': '1', 'rsp-antenna': 'sma', 'rsp-lna': '3', 'rsp-gr': 40, 'rsp-agc': true,
        'rsp-bias': false, 'rsp-fm-notch': false, 'rsp-dab-notch': false, 'rsp-am-notch': false }
};
const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const kindOf = key => /^(rtl|sdrplay)(:[0-9a-f]{4}:[0-9a-f]{4}:[\s\S]{0,128})?$/.exec(key)?.[1];
const rateField = kind => kind === 'sdrplay' ? 'rsp-sample-rate' : 'rtl-sample-rate';
export function receiverKey(device, kind) {
    return `${kind}:${device.vendorId.toString(16).padStart(4, '0')}:${device.productId.toString(16).padStart(4, '0')}:${(device.serialNumber || '').slice(0, 128)}`;
}
function normalizeControls(value, kind) {
    const input = object(value), controls = { ...defaults[kind] };
    for (const [id, fallback] of Object.entries(controls)) if (typeof fallback === 'boolean' && typeof input[id] === 'boolean') controls[id] = input[id];
    for (const [id, min, max, factor = 1] of [['ppm', -200, 200], ['gain', 0, 49], ['rsp-gr', 20, 59], ['cw-tone', 300, 1200], ['squelch', 0, 6, 10]]) {
        if (Object.hasOwn(controls, id) && Number.isFinite(input[id])) controls[id] = Math.max(min, Math.min(max, Math.round(input[id] * factor) / factor));
    }
    for (const [id, values] of [['hardware-bandwidth', hardwareWidths(kind).map(String)], ['sample-rate', kind === 'sdrplay' ? RSP_RATES : RTL_RATES], ['direct-sampling', ['off', 'i', 'q']],
        ['rsp-tuner', ['1', '2']], ['rsp-antenna', ['sma', 'hiz']], ['rsp-lna', Array.from({ length: 10 }, (_, n) => String(n))],
        ['deemphasis', ['50', '75']], ['buffers-per-second', ['10', '20', '40']]]) {
        if (Object.hasOwn(controls, id) && values.includes(input[id])) controls[id] = input[id];
    }
    return controls;
}
export function normalizeReceiverProfiles(value) {
    const input = object(value), devices = {};
    for (const [key, profile] of Object.entries(object(input.devices)).slice(0, 128)) {
        const kind = kindOf(key); if (!kind) continue;
        const bandwidths = {};
        for (const mode of Object.keys(receiverBandwidths)) {
            if (validFilterWidth(mode,profile?.bandwidths?.[mode])) bandwidths[mode] = profile.bandwidths[mode];
        }
        devices[key] = { controls: normalizeControls(profile?.controls, kind), bandwidths };
    }
    return { selected: Object.hasOwn(devices, input.selected) ? input.selected : null, devices };
}
export function updateReceiverProfile(profiles, key, controls, mode) {
    const kind = kindOf(key); if (!kind) return;
    const previous = profiles.devices[key] || { controls: defaults[kind], bandwidths: {} };
    const next = { ...previous.controls, ...controls };
    if (mode === 'DAB' || mode === 'DVB') {
        next['sample-rate'] = controls[rateField(kind)] ?? previous.controls['sample-rate'];
        next['direct-sampling'] = previous.controls['direct-sampling'];
    } else next['sample-rate'] = controls['sample-rate'] ?? controls[rateField(kind)] ?? previous.controls['sample-rate'];
    const bandwidths = { ...previous.bandwidths };
    if (controls.bandwidth === null) delete bandwidths[mode];
    else if (validFilterWidth(mode,controls.bandwidth)) bandwidths[mode] = controls.bandwidth;
    profiles.devices[key] = { controls: normalizeControls(next, kind), bandwidths };
}
export class ReceiverProfiles {
    constructor(value, legacy = {}) {
        this.value = normalizeReceiverProfiles(value); this.active = null;
        for (const kind of ['rtl', 'sdrplay']) if (!this.value.devices[kind]) {
            updateReceiverProfile(this.value, kind, { ...legacy, 'sample-rate': legacy[rateField(kind)] }, 'WBFM');
        }
    }
    capture(controls, mode) {
        if (controls.source === 'demo') this.active = null;
        if (this.active && controls.source === 'usb') {
            const kind = kindOf(this.active);
            updateReceiverProfile(this.value, this.active, { ...controls, 'sample-rate': controls[rateField(kind)] ?? controls['sample-rate'] }, mode);
        }
    }
    select(device, kind, controls, mode) {
        this.capture(controls, mode);
        const key = receiverKey(device, kind);
        const profile = this.value.devices[key] ||= structuredClone(this.value.devices[kind]);
        this.active = this.value.selected = key;
        return { ...profile.controls, [rateField(kind)]: profile.controls['sample-rate'],
            bandwidth: profile.bandwidths[mode] ?? controls.bandwidth };
    }
    current(mode) {
        const profile = this.value.devices[this.active];
        return profile ? { ...profile.controls, bandwidth: profile.bandwidths[mode] } : null;
    }
    snapshot(controls, mode) {
        this.capture(controls, mode);
        return normalizeReceiverProfiles(this.value);
    }
}
