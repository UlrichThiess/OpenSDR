// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { hardwareWidths } from './hardware-bandwidth.js';
import { RSP_RATES, RTL_RATES } from './rsp-usb.js';

const ftWidths = [1800, 2400, 2800, 3000, 3600];
export const receiverBandwidths = {
    WBFM: [60000, 80000, 100000, 120000, 150000, 180000, 200000, 220000], NBFM: [3000, 6000, 10000, 15000, 25000],
    AM: [3000, 6000, 10000, 15000, 25000],
    USB: [500, 1800, 2800, 3000, 6000], LSB: [500, 1800, 2800, 3000, 6000],
    CW: [50, 100, 250, 500, 1000], RTTY: [250, 500, 1000], SSTV: [3000, 6000, 10000, 15000],
    DCF77: [100, 250, 500, 1000], DGNSS: [250, 500, 1000],
    'FT4/FT8': ftWidths, FT4: ftWidths, FT8: ftWidths,
    DAB: [1500000, 1536000, 1600000, 1750000, 1900000, 2048000], DVB: [7000000, 7500000, 7800000, 8000000]
};
// Zusaetzliche Stufen einschliesslich der Hardwaregrenzen. Die Standardwerte
// fuer schmalbandige Aussendungen und die DAB-/DVB-Kanalraster bleiben erhalten.
const wideSteps = [1500,2000,2400,2800,3000,3600,4000,5000,6000,8000,10000,12000,15000,18000,20000,
    25000,30000,32000,40000,48000,50000,60000,75000,80000,96000,100000,120000,150000,180000,200000,
    220000,250000,300000,400000,500000,600000,750000,1000000,1500000,2000000,2400000,3000000,
    4000000,5000000,6000000,7000000,8000000];
export const fixedChannel = mode => mode === 'DAB' || mode === 'DVB';
export const singleSideband = mode => /^(USB|LSB|FT4|FT8)/.test(mode);
for (const [mode,steps] of Object.entries(receiverBandwidths)) {
    if (fixedChannel(mode)) continue;
    const max = singleSideband(mode) ? 4000000 : 8000000;
    receiverBandwidths[mode] = [...steps, ...wideSteps.filter(w => w > steps.at(-1) && w <= max)];
}
export function validFilterWidth(mode,width) {
    const steps = receiverBandwidths[mode];
    return !!steps && (fixedChannel(mode) ? steps.includes(width) :
        Number.isInteger(width) && width >= steps[0] && width <= steps.at(-1));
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
    if (validFilterWidth(mode,controls.bandwidth)) bandwidths[mode] = controls.bandwidth;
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
