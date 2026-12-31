import { aprsScheme } from './aprs/channels.js';
import { sstvScheme } from './sstv/channels.js';

export const KIWI_MODES = ['AM', 'DRM', 'USB', 'LSB', 'CW', 'RTTY', 'SSTV', 'WFAX', 'NAVTEX', 'STANAG', 'APRS', 'HFDL', 'DCF77', 'DGNSS', 'FT4/FT8', 'FT4', 'FT8', 'NBFM'];
// Der Kiwi meldet die tatsaechliche Breite unabhaengig vom Audiokanal.
export const KIWI_WATERFALL_HZ = 30000000;

export const kiwiDefaults = Object.freeze({
    agc: true, gain: 50, threshold: -100, slope: 6, decay: 1000, hang: false,
    blanker: false, reduction: false, notch: false, squelch: 0,
    compression: false
});

export function kiwiFm({ mode, hz }) {
    return mode === 'NBFM' || (mode === 'APRS' && aprsScheme(hz)==='NBFM') || (mode === 'SSTV' && sstvScheme(hz) === 'NBFM');
}

export function kiwiProfile(input, mode) {
    const settings = { ...kiwiDefaults };
    const limits = { gain: [0, 120], threshold: [-130, 0], slope: [0, 10], decay: [20, 5000, 10],
        squelch: [0, mode === 'NBFM' || mode === 'SSTV' || mode === 'APRS' ? 99 : 40] };
    for (const [key, fallback] of Object.entries(kiwiDefaults)) {
        const value = input?.[key];
        if (typeof fallback === 'boolean') {
            if (typeof value === 'boolean') settings[key] = value;
        } else {
            const [min, max, step = 1] = limits[key];
            if (Number.isInteger(value) && value >= min && value <= max && !(value % step)) settings[key] = value;
        }
    }
    return settings;
}

// Die gespeicherte Adresse bleibt auch nach einer Umbenennung oder HTTP-Weiterleitung gleich.
export function normalizeKiwiProfiles(input, receivers) {
    const result = {};
    for (const { url } of receivers) {
        const modes = input?.[url];
        if (!modes) continue;
        for (const mode of KIWI_MODES) {
            const values = modes[mode];
            if (values && typeof values === 'object' && !Array.isArray(values)) {
                (result[url] ??= {})[mode] = kiwiProfile(values, mode);
            }
        }
    }
    return result;
}

// Kiwi setzt bei der Wahl eines Algorithmus alle zugehoerigen Schalter zurueck.
export function kiwiSoundCommands(settings, previous = {}) {
    const { agc, gain, threshold, slope, decay, hang, blanker, reduction, notch, compression, squelch, fm } = settings;
    const commands = [];
    if (compression !== previous.compression) commands.push('SET compression=' + Number(compression));
    if (['agc', 'gain', 'threshold', 'slope', 'decay', 'hang'].some(key => settings[key] !== previous[key])) {
        commands.push(`SET agc=${+agc} hang=${+hang} thresh=${threshold} slope=${slope} decay=${decay} manGain=${gain}`);
    }
    if (blanker !== previous.blanker) {
        commands.push('SET nb algo=' + Number(blanker));
        if (blanker) commands.push('SET nb type=0 param=0 pval=100', 'SET nb type=0 param=1 pval=50', 'SET nb type=0 en=1');
    }
    if (reduction !== previous.reduction || notch !== previous.notch) {
        // Original-LMS mit getrennten Parametersaetzen fuer Rauschminderung und Kerbfilter.
        commands.push('SET nr algo=' + (reduction || notch ? 2 : 0));
        for (const [type, enabled] of [reduction, notch].entries()) {
            if (!enabled) continue;
            const values = type ? [48, .125, .99915, 0] : [1, .05, .98, 0];
            values.forEach((value, param) => commands.push(`SET nr type=${type} param=${param} pval=${value}`));
            commands.push(`SET nr type=${type} en=1`);
        }
    }
    if (squelch !== previous.squelch || fm !== previous.fm) {
        commands.push('SET squelch=' + Math.min(squelch, fm ? 99 : 40) + ' param=0');
    }
    return commands;
}
