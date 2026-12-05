export const preferencesKey = 'websdr-preferences-v1';
export const bandwidthOptions = {
    WBFM: [150000], NBFM: [3000, 6000, 10000, 15000, 25000],
    AM: [3000, 6000, 10000, 15000, 25000],
    USB: [500, 1800, 2800, 3000, 6000], LSB: [500, 1800, 2800, 3000, 6000],
    CW: [50, 100, 250, 500, 1000]
};
export const controlDefaults = {
    source: 'usb', agc: true, gain: 25, bandwidth: null, 'sample-rate': '2048000',
    'direct-sampling': 'off', ppm: 0, stereo: false, volume: 55,
    averaging: '1.2', zoom: 0, contrast: 100,
    'station-search': '', 'station-band': 'all', 'station-now': true,
    'station-date': '', 'station-time': '',
    'band-group': 'all', 'band-search': ''
};
const object = (value) => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const range = (value, min, max, fallback) => Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
const choice = (value, values, fallback) => values.includes(value) ? value : fallback;
const bool = (value, fallback) => typeof value === 'boolean' ? value : fallback;

export function normalizePreferences(value, now = new Date()) {
    const config = object(value), input = object(config.controls), details = object(config.details), scope = object(config.scope);
    const mode = choice(config.mode, Object.keys(bandwidthOptions), 'WBFM');
    const controls = { ...controlDefaults };
    for (const id of ['agc', 'stereo', 'station-now']) controls[id] = bool(input[id], controls[id]);
    for (const [id, min, max] of [['gain', 0, 49], ['ppm', -200, 200], ['volume', 0, 100], ['contrast', 50, 200]]) controls[id] = range(input[id], min, max, controls[id]);
    for (const [id, values] of [['source', ['usb', 'demo']], ['sample-rate', ['1024000', '2048000', '2400000']], ['direct-sampling', ['off', 'q', 'i']], ['averaging', ['0.3', '1.2', '2.5']], ['station-band', ['all', 'sw', 'fm']]]) controls[id] = choice(input[id], values, controls[id]);
    controls.zoom = Number.isFinite(input.zoom) ? Math.max(0, Math.min(5, Math.round(input.zoom * 2) / 2)) : controls.zoom;
    controls.bandwidth = choice(input.bandwidth, bandwidthOptions[mode], null);
    controls['station-search'] = typeof input['station-search'] === 'string' ? input['station-search'].slice(0, 500) : '';
    controls['band-search'] = typeof input['band-search'] === 'string' ? input['band-search'].slice(0, 100) : '';
    controls['band-group'] = choice(input['band-group'], ['all', 'ham', 'sw', 'broadcast', 'bos', 'air', 'marine', 'personal', 'utility'], 'all');
    const followNow = bool(config.followNow, true);
    const iso = now.toISOString();
    const date = input['station-date'];
    const validDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
    controls['station-date'] = !followNow && validDate ? date : iso.slice(0, 10);
    controls['station-time'] = !followNow && typeof input['station-time'] === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(input['station-time']) ? input['station-time'] : iso.slice(11, 16);
    return {
        version: 1, hz: range(config.hz, 100000, 1766000000, 99500000), mode,
        step: choice(config.step, Array.from({ length: 10 }, (_, i) => 10 ** i), 10000),
        followNow, controls,
        scope: { levelOffset: range(scope.levelOffset, -120, 120, 0), snrMax: range(scope.snrMax, 10, 120, 60) },
        details: { direct: bool(details.direct, false), presets: bool(details.presets, false), filters: bool(details.filters, false) }
    };
}

export function readLocal(key, fallback = null, storage) {
    try { return JSON.parse((storage ?? globalThis.localStorage).getItem(key)) ?? fallback; }
    catch { return fallback; }
}

export function writeLocal(key, value, storage) {
    try { (storage ?? globalThis.localStorage).setItem(key, JSON.stringify(value)); return true; }
    catch { return false; }
}
