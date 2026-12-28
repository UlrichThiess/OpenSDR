import { hardwareWidths, maxRfZoom } from './hardware-bandwidth.js';
import { MIN_HZ, MAX_HZ } from './frequency.js';
import { rc28Settings } from './rc28.js';
import { normalizeKiwiSelection } from './kiwi-countries.js';
import { normalizeKiwiProfiles } from './kiwi-profiles.js';
import { normalizeKiwiReceivers } from './kiwi-directory.js';
import { normalizeReceiverProfiles, receiverBandwidths, validFilterWidth } from './receiver-profiles.js';
import { RSP_RATES, RTL_RATES } from './rsp-usb.js';
import { normalizeLocator } from './locator.js';
import { savedChannels } from './dvb/channels.js';
import { normalizeDabChannels } from './dab-scan.js';
import { normalizeTrafficFilter } from './traffic-filter.js';
import { spectrumSizes } from './spectrum-style.js';
import { waterfallPaletteIds } from './waterfall-colors.js';
import { normalizeAudioFilter } from './audio-filter.js';
import { normalizeAudioFilterFavorites } from './audio-filter-presets.js';
export { readLocal, writeLocal } from './settings-storage.js';
// Bestehende Speicherschluessel fuer die Umbenennung zu OpenSDR beibehalten.
export const preferencesKey = 'websdr-preferences-v1';
export const bandwidthOptions = receiverBandwidths;
export const controlDefaults = {
    'help-enabled': true, 'news-ticker-enabled': true, 'radio-dial-enabled': true, 'all-panels': false, 'sstv-autosave': false,
    'dvb-service': '', 'dab-service': '', source: 'usb', 'usb-receiver': 'rtl', 'rtl-sample-rate': '2048000', 'rsp-sample-rate': '2048000', 'rsp-device-serial': '',
    'rsp-tuner': '1', 'rsp-antenna': 'sma', 'rsp-lna': '3', 'rsp-gr': 40, 'rsp-agc': true,
    'rsp-bias': false, 'rsp-fm-notch': false, 'rsp-dab-notch': false, 'rsp-am-notch': false, agc: true, gain: 25, 'rate-auto':true, 'hardware-bandwidth':'0', bandwidth: null, 'sample-rate': '2048000',
    'direct-sampling': 'off', ppm: 0, stereo: false, volume: 55,
    averaging: '0.3', 'waterfall-speed': 'normal', 'audio-meter-mode': 'bar', 'rf-meter-mode': 'bar', zoom: 0, contrast: 100,
    'peak-hold': 'off', 'audio-level-offset': 0, 'audio-contrast': 100, 'audio-split': 50, 'rf-split': 100 / 3, 'rf-meter-height': 110, 'audio-meter-height': 110,
    'audio-frequency-min': 20, 'audio-frequency-max': 20000, 'audio-filter-height': 120,
    'audio-averaging': '0.3', 'audio-peak-hold': 'off', 'audio-waterfall-speed': 'normal',
    'waterfall-palette': 'classic', 'audio-waterfall-palette': 'classic',
    'spectrum-view': '2d', 'audio-spectrum-view': '2d', 'spectrum-palette': 'gray', 'audio-spectrum-palette': 'gray', 'spectrum-resolution': '1024', 'audio-spectrum-resolution': '1024',
    'spectrum-angle': 0, 'audio-spectrum-angle': 0,
    'bias-tee': false, squelch: 0, deemphasis: '50', 'cw-tone': 600, 'buffers-per-second': '20',
    // Die Senderliste startet unabhaengig vom zuletzt gewaehlten Band mit Alle.
    'station-search': '', 'station-area': 'all', 'station-band': 'all', 'station-spectrum': false, 'station-radius': true, 'station-now': false,
    'station-date': '', 'station-time': '',
    'band-locator': '', 'band-radius': '', 'band-search': ''
};
const object = (value) => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const range = (value, min, max, fallback) => Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
const choice = (value, values, fallback) => values.includes(value) ? value : fallback;
const bool = (value, fallback) => typeof value === 'boolean' ? value : fallback;
const bound = value => Number.isFinite(value) ? Math.max(-360, Math.min(120, Math.round(value))) : null;

export function migrateDisplayControls(input) {
    const controls = { ...input };
    // 2.3.3.5 speicherte die umgekehrte Einstellung, auch in Teilsicherungen.
    if (!Object.hasOwn(controls, 'all-panels') && typeof controls['matching-panels'] === 'boolean') {
        controls['all-panels'] = !controls['matching-panels'];
    }
    delete controls['matching-panels'];
    for (const prefix of ['', 'audio-']) {
        const old = prefix + 'spectrum-perspective', angle = prefix + 'spectrum-angle';
        if (!Object.hasOwn(controls, angle) && Number.isFinite(controls[old])) controls[angle] = Math.atan(controls[old] / 100) * 180 / Math.PI;
        delete controls[old];
    }
    if (!Object.hasOwn(controls, 'zoom') && Object.hasOwn(controls, 'waterfall-zoom')) controls.zoom = controls['waterfall-zoom'];
    delete controls['waterfall-zoom'];
    for (const edge of ['min', 'max']) {
        const shared = 'audio-frequency-' + edge, previous = 'audio-waterfall-frequency-' + edge;
        if (!Object.hasOwn(controls, shared) && Object.hasOwn(controls, previous)) controls[shared] = controls[previous];
        delete controls[previous];
    }
    return controls;
}

export function migratePlotControls(input) {
    const controls = migrateDisplayControls(input);
    // Alte gemeinsam gespeicherte Werte einmalig auf die getrennten Diagramme uebertragen.
    for (const [target, source] of [
        ['audio-averaging', 'averaging'], ['audio-peak-hold', 'peak-hold'],
        ['audio-waterfall-speed', 'waterfall-speed']
    ]) if (!Object.hasOwn(controls, target) && Object.hasOwn(controls, source)) controls[target] = controls[source];
    return controls;
}

export function normalizePreferences(value, now = new Date()) {
    const config = object(value), input = migratePlotControls(object(config.controls)), details = object(config.details), scope = object(config.scope);
    const mode = choice(config.mode, Object.keys(bandwidthOptions), 'WBFM');
    const controls = { ...controlDefaults };
    for (const id of ['help-enabled', 'news-ticker-enabled', 'radio-dial-enabled', 'all-panels', 'sstv-autosave', 'agc', 'rate-auto', 'stereo', 'station-spectrum', 'station-radius', 'station-now', 'bias-tee', 'rsp-bias', 'rsp-agc', 'rsp-fm-notch', 'rsp-dab-notch', 'rsp-am-notch']) controls[id] = bool(input[id], controls[id]);
    // Bisherigen Ein/Aus-Schalter auch aus alten JSON-Sicherungen uebernehmen.
    for (const id of ['peak-hold', 'audio-peak-hold']) controls[id] = choice(input[id], ['10', '20', '30', 'Infinity', 'off'], input[id] === true ? 'Infinity' : 'off');
    controls['audio-level-offset'] = range(input['audio-level-offset'], -120, 120, 0);
    controls['audio-contrast'] = range(input['audio-contrast'], 50, 200, 100);
    controls['audio-split'] = Number.isFinite(input['audio-split']) ? Math.max(0, Math.min(100, input['audio-split'])) : 50;
    controls['audio-filter-height'] = range(input['audio-filter-height'], 120, 2000, 120);
    controls['rf-split'] = Number.isFinite(input['rf-split']) ? Math.max(0, Math.min(100, input['rf-split'])) : controlDefaults['rf-split'];
    for (const id of ['rf-meter-height', 'audio-meter-height']) controls[id] = range(input[id], 72, 165, 110);
    controls['audio-frequency-min'] = range(input['audio-frequency-min'], 20, 19950, 20);
    controls['audio-frequency-max'] = range(input['audio-frequency-max'], 70, 20000, 20000);
    controls['audio-averaging'] = choice(input['audio-averaging'], ['0.05', '0.3', '1.2', '2.5'], '0.3');
    controls['audio-waterfall-speed'] = choice(input['audio-waterfall-speed'], ['fast', 'normal', 'slow'], 'normal');
    for (const id of ['waterfall-palette', 'audio-waterfall-palette']) controls[id] = choice(input[id], waterfallPaletteIds, 'classic');
    for (const id of ['spectrum-palette', 'audio-spectrum-palette']) controls[id] = choice(input[id], waterfallPaletteIds, 'gray');
    controls['spectrum-resolution'] = choice(input['spectrum-resolution'], [...spectrumSizes, '32768'], controls['spectrum-resolution']);
    controls['audio-spectrum-resolution'] = choice(input['audio-spectrum-resolution'], spectrumSizes, controls['audio-spectrum-resolution']);
    for (const id of ['spectrum-view', 'audio-spectrum-view']) controls[id] = choice(input[id], ['2d', '3d'], '2d');
    for (const id of ['spectrum-angle', 'audio-spectrum-angle']) controls[id] = range(input[id], -45, 45, 0);
    for (const [id, min, max] of [['gain', 0, 49], ['ppm', -200, 200], ['volume', 0, 100], ['contrast', 50, 200], ['cw-tone', 300, 1200]]) controls[id] = range(input[id], min, max, controls[id]);
    controls.squelch = Number.isFinite(input.squelch) ? Math.max(0, Math.min(6, Math.round(input.squelch * 10) / 10)) : 0;
    for (const id of ['audio-meter-mode', 'rf-meter-mode']) controls[id] = choice(input[id], ['needle', 'bar'], 'bar');
    const kiwiReceivers = normalizeKiwiReceivers(config.kiwiReceivers);
    controls.source = kiwiReceivers.some(row => 'kiwi:' + row.url === input.source) ? input.source : input.source === 'demo' ? 'demo' : 'usb';
    controls['usb-receiver'] = choice(input['usb-receiver'], ['rtl', 'sdrplay'], input.source === 'sdrplay' ? 'sdrplay' : 'rtl');
    const rsp = controls['usb-receiver'] === 'sdrplay';
    for (const [id, values] of [['sample-rate', rsp ? RSP_RATES : RTL_RATES], ['direct-sampling', ['off', 'q', 'i']], ['averaging', ['0.05', '0.3', '1.2', '2.5']], ['waterfall-speed', ['fast', 'normal', 'slow']], ['deemphasis', ['50', '75']], ['buffers-per-second', ['10', '20', '40']]]) controls[id] = choice(input[id], values, controls[id]);
    controls['rtl-sample-rate'] = choice(input['rtl-sample-rate'], RTL_RATES, !rsp ? controls['sample-rate'] : '2048000');
    controls['rsp-sample-rate'] = choice(input['rsp-sample-rate'], RSP_RATES, rsp ? controls['sample-rate'] : '2048000');
    controls['rsp-tuner'] = choice(input['rsp-tuner'], ['1', '2'], '1');
    controls['rsp-antenna'] = choice(input['rsp-antenna'], ['sma', 'hiz'], 'sma');
    controls['rsp-lna'] = String(range(Number(input['rsp-lna']), 0, 9, 3));
    controls['rsp-gr'] = range(input['rsp-gr'], 20, 59, 40);
    controls['rsp-device-serial'] = typeof input['rsp-device-serial'] === 'string' ? input['rsp-device-serial'].slice(0, 128) : '';
    const autoZoom = controls.source === 'usb' && controls['rate-auto'] && !['DAB','DVB','ADS-B'].includes(mode) && input['hardware-bandwidth'] != null;
    const reference = controls.source.startsWith('kiwi:') ? 96000 : mode === 'ADS-B' ? 2400000 : mode === 'DAB' ? 2048000 : mode === 'DVB' ? 8000000
        : Number(autoZoom ? (rsp ? RSP_RATES : RTL_RATES).at(-1) : controls['sample-rate']);
    const zoomLimit = Math.log2(maxRfZoom(reference));
    controls.zoom = Number.isFinite(input.zoom) ? Math.max(0, Math.min(zoomLimit, input.zoom)) : controls.zoom;
    const frequencyLimit = .5 - .5 / 2 ** controls.zoom;
    const frequencyOffset = Number.isFinite(scope.frequencyOffset) ? Math.max(-frequencyLimit, Math.min(frequencyLimit, scope.frequencyOffset)) : 0;
    controls['dab-service'] = /^\d{1,5}$/.test(input['dab-service']) && Number(input['dab-service']) <= 65535 ? String(input['dab-service']) : '';
    controls['dvb-service'] = /^\d{1,5}$/.test(input['dvb-service']) && Number(input['dvb-service']) <= 65535 ? String(input['dvb-service']) : '';
    if (mode === 'DVB' && (rsp || controls.source === 'demo')) { controls['sample-rate'] = '8000000'; controls['direct-sampling'] = 'off'; }
    if (mode === 'ADS-B') { controls['sample-rate'] = '2400000'; controls['direct-sampling'] = 'off'; }
    if (mode === 'DAB') { controls['sample-rate'] = '2048000'; controls['direct-sampling'] = 'off'; }
    controls['hardware-bandwidth'] = choice(input['hardware-bandwidth'], hardwareWidths(rsp ? 'sdrplay' : 'rtl').map(String), '0');
    controls.bandwidth = validFilterWidth(mode,input.bandwidth) ? input.bandwidth : null;
    const query = input['station-search'] || input['radio-dial-search'];
    controls['station-search'] = typeof query === 'string' ? query.slice(0, 500) : '';
    controls['band-search'] = typeof input['band-search'] === 'string' ? input['band-search'].slice(0, 100) : '';
    controls['station-band'] = typeof input['station-band'] === 'string' && /^[a-z0-9-]{1,60}$/.test(input['station-band']) ? input['station-band'] : 'all';
    if (['sw-60a','sw-60b'].includes(controls['station-band'])) controls['station-band'] = 'sw-60';
    if (controls['station-band'] === 'adsb-uat') controls['station-band'] = 'adsb';
    const area = input['station-area'] ?? input['band-group'];
    if (area === 'beacons') controls['station-band'] = controls['station-band'].replace(/^beacons-/, 'ham-');
    const migratedArea = area === 'beacons' ? 'ham' : area === 'longwave' ? 'frequency' : area;
    controls['station-area'] = choice(migratedArea, ['all', 'ham', 'dx', 'sw', 'frequency', 'broadcast', 'bos', 'air', 'marine', 'personal', 'utility', 'pirate'], 'all');
    controls['band-locator'] = normalizeLocator(input['band-locator']);
    const km = Number(input['band-radius']);
    controls['band-radius'] = Number.isFinite(km) && km > 0 ? String(km) : '';
    const followNow = bool(config.followNow, true);
    const iso = now.toISOString();
    const date = input['station-date'];
    const validDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
    controls['station-date'] = !followNow && validDate ? date : iso.slice(0, 10);
    // Der Sendeplan arbeitet minutengenau. Nur manuell gesetzte Sekunden gehoeren in die Sicherung.
    controls['station-time'] = !followNow && typeof input['station-time'] === 'string' && /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(input['station-time']) ? input['station-time'] : iso.slice(11, 16);
    return {
        version: 1, hz: range(config.hz, MIN_HZ, MAX_HZ, 99500000), mode,
        rc28: rc28Settings(config.rc28),
        step: choice(config.step, Array.from({ length: 10 }, (_, i) => 10 ** i), 10000),
        kiwiProfiles: normalizeKiwiProfiles(config.kiwiProfiles, kiwiReceivers),
        followNow, controls, kiwiReceivers, kiwiSelection: normalizeKiwiSelection(config.kiwiSelection), muted: bool(config.muted, false), adMuteEnabled: bool(config.adMuteEnabled, false),
        trafficFilter: normalizeTrafficFilter(config.trafficFilter),
        ...(Number.isInteger(config.autoFilterHz) && config.autoFilterHz > 0 && config.autoFilterHz <= 8000000
            ? { autoFilterHz:config.autoFilterHz } : {}),
        receiverProfiles: normalizeReceiverProfiles(config.receiverProfiles),
        audioFilter: normalizeAudioFilter(config.audioFilter),
        audioFilterFavorites: normalizeAudioFilterFavorites(config.audioFilterFavorites),
        audioFilterFavoriteSort: choice(config.audioFilterFavoriteSort, ['name', 'manual'], 'manual'),
        favoriteSort: choice(config.favoriteSort, ['band-frequency', 'band-name', 'frequency', 'name', 'manual'], 'manual'),
        dvbChannels: savedChannels(config.dvbChannels),
        dabChannels: { usb: normalizeDabChannels(config.dabChannels?.usb), demo: normalizeDabChannels(config.dabChannels?.demo), sdrplay: normalizeDabChannels(config.dabChannels?.sdrplay) },
        scope: { levelOffset: range(scope.levelOffset, -120, 120, 0), spectrumMin: bound(scope.spectrumMin), spectrumMax: bound(scope.spectrumMax), audioMin: bound(scope.audioMin), audioMax: bound(scope.audioMax), frequencyOffset },
        details: { filters: bool(details.filters, false), audioFilterFavorites: bool(details.audioFilterFavorites, false),
            rdsMusic: bool(details.rdsMusic, false), rdsWeather: bool(details.rdsWeather, false), rdsTraffic: bool(details.rdsTraffic, false) }
    };
}
