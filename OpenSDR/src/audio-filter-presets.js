import { faxPassband } from './wfax/channels.js';
import { rttyTone, rttyTones } from './rtty.js';
import { t, locale } from './i18n.js';
import { normalizeAudioFilter, maxAudioFilters, verticalSlope } from './audio-filter.js';

export const maxFilterPresetBytes = 1024 * 1024;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const numeric = (value, key) => !Object.hasOwn(value, key) || Number.isFinite(value[key]);
const boolean = (value, key) => !Object.hasOwn(value, key) || typeof value[key] === 'boolean';

export function createFilterPreset(filter, now = new Date()) {
    return { format: 'opensdr-audio-filter', version: 1, savedAt: now.toISOString(), filter: normalizeAudioFilter(filter) };
}

export function parseFilterPreset(text) {
    if (new TextEncoder().encode(text).length > maxFilterPresetBytes) throw new Error(t('Die Sicherungsdatei ist zu groß (maximal 1 MB).'));
    let value;
    try { value = JSON.parse(text.replace(/^\uFEFF/, '')); }
    catch { throw new Error(t('Die Datei enthält kein gültiges JSON.')); }
    if (!record(value) || !['opensdr-audio-filter', 'opensdr-settings', 'websdr-settings'].includes(value.format)) throw new Error(t('Diese Datei enthält keine Filtereinstellungen.'));
    if (value.version !== 1) throw new Error(t('Diese Version der Sicherungsdatei wird nicht unterstützt.'));
    // Auch aus einer Gesamtsicherung ausschliesslich die Audiofilter uebernehmen.
    const filter = value.format === 'opensdr-audio-filter' ? value.filter : value.preferences?.audioFilter;
    const validEdge = edge => record(edge) && ['frequency', 'attenuation'].every(key => numeric(edge, key))
        && (edge.slope === verticalSlope || numeric(edge, 'slope')) && boolean(edge, 'enabled');
    const validBand = band => record(band) && ['filter', 'peak', 'notch'].includes(band.type)
        && ['id', 'frequency', 'bandwidth', 'slope', 'gain'].every(key => numeric(band, key)) && boolean(band, 'enabled');
    if (!record(filter) || !boolean(filter, 'bypass') || !numeric(filter, 'gain')
        || !['highpass', 'lowpass'].every(key => !Object.hasOwn(filter, key) || validEdge(filter[key]))
        || !Array.isArray(filter.bands) || filter.bands.length > maxAudioFilters || !filter.bands.every(validBand)) {
        throw new Error(t('Die Filterdatei enthält ungültige Parameter.'));
    }
    return normalizeAudioFilter(filter);
}

export const maxFilterFavorites = 30;

export function audioFilterFavoriteDetails(row) {
    const filter = normalizeAudioFilter(row.filter), number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
    const frequency = hz => hz%1 === .5 ? hz.toLocaleString(locale) : number.format(hz);
    const db = value => `${value > 0 ? '+' : ''}${number.format(value)} dB`;
    const state = enabled => t(enabled ? 'Aktiv' : 'Aus');
    const slope = value => value === verticalSlope ? t('Senkrecht') : `${number.format(value)} dB/${t('Oktave')}`;
    return [row.name, `${t('Grundpegel')}: ${db(filter.gain)} · ${t('Filter')}: ${state(!filter.bypass)}`,
        ...[[t('Tief'), filter.highpass], [t('Hoch'), filter.lowpass]].map(([name, edge]) => `${name}: ${t('Frequenz')}: ${number.format(edge.frequency)} Hz · ${t('Flanke (dB/Okt.)').split(' (')[0]}: ${slope(edge.slope)} · ${t('Pegel (dB)').split(' (')[0]}: ${db(filter.gain - (edge.slope ? edge.attenuation : 0))} · ${state(edge.enabled)}`),
        ...filter.bands.map((band, index) => `${t('Filter')} ${index + 1} (F${index + 1}): ${t('Frequenz')}: ${frequency(band.frequency)} Hz · ${t('Bandbreite')}: ${number.format(band.bandwidth)} Hz · ${t('Pegel (dB)').split(' (')[0]}: ${db(filter.gain + band.gain)} · ${t('Flanke (dB/Okt.)').split(' (')[0]}: ${slope(band.slope)} · ${state(band.enabled)}`)
    ].join('\n');
}

const passband = (name, lower, upper, slope = 96) => ({ name: `${name} (${lower}–${upper} Hz)`,
    filter: normalizeAudioFilter({ bypass: false, gain: 0,
        highpass: { frequency: lower, slope, attenuation: 96 },
        lowpass: { frequency: upper, slope, attenuation: 96 }, bands: [] }) });

export const stanagPassband = () => passband('STANAG 4285', 200, 3400);
export const hfdlPassband = () => passband('HFDL', 120, 2850);
export const aprsPassband = () => passband('APRS', 300, 3200);
export const navtexPassband = () => passband('NAVTEX / SITOR-B', 1400, 2000);
export const dgnssPassband = () => passband('DGNSS', 350, 850);
export const dcfPassband = () => passband('DCF77', 500, 700);
export const wfaxPassband = () => passband(t('Wetterfax'), faxPassband.low, faxPassband.high);
// Tiefe CW-Kennungen nach dem Bild und leicht verstimmte SSB-Signale einbeziehen.
export const sstvPassband = () => passband('SSTV', 500, 2600);
export const ft8Passband = () => passband('FT8 / FT4', 100, 4000);

export function rttyPassband({bandwidthHz}) {
    return passband('RTTY',rttyTone-bandwidthHz/2,rttyTone+bandwidthHz/2);
}

// CW um 600 Hz; RTTY mit 2125/2295 Hz (170 Hz Shift).
// RTTY: zwei getrennte Peaks fuer Mark/Space, Breite jeweils pro Ton.
// https://icomuk.co.uk/files/icom/PDF/advancedManuals/IC-7300_Full_English%20v6.pdf
export function fixedAudioFilterFavorites(rtty = null) {
    // Im RTTY-Modus dem aktiven Tonpaar folgen, in USB/LSB die
    // Standardtoene fuer extern abgestimmte RTTY-Signale verwenden.
    const tones = rtty ? rttyTones(rtty) : [2125,2295];
    const shift = tones[1]-tones[0];
    const bandwidth = shift === 85 ? 70 : 150;
    return [
        ...[100, 250, 500].map(width => ({ name: `CW 600 Hz (${width} Hz)`, filter: normalizeAudioFilter({ bypass: false,
            highpass: { frequency: 600 - width / 2, slope: verticalSlope },
            lowpass: { frequency: 600 + width / 2, slope: verticalSlope }, bands: [] }) })),
        // Ein zusammenhaengender Durchlass erhaelt auch die Tonwechsel.
        ...(rtty?.bandwidthHz ? [rttyPassband(rtty)] : []),
        { name: `RTTY ${shift} Hz (2 × ${bandwidth} Hz)`, filter: normalizeAudioFilter({ bypass: false, gain: -96,
            // Grundpegel -96 dB und je +96 dB ergeben 0 dB absoluten Pegel pro Tonfilter.
            // Steile Flanken begrenzen die Ueberhoehung zwischen den beiden Peaks.
            bands: tones.map((frequency, index) => ({ id: index + 1, type: 'filter', frequency, bandwidth,
                slope: 96, gain: 96 })) }) },
        // Durchgehende Datenbandpaesse: Nutztoene, Synchronisation und Seitenbaender erhalten.
        // WEFAX: 1900 Hz Mitte, 800/850 Hz Tonabstand; NAVTEX hier auf 1700 Hz Audiomitte abstimmen.
        wfaxPassband(),
        navtexPassband(),
        sstvPassband(),
        // PSK auf 1000 Hz abstimmen; die schmalen Grenzen benoetigen steilere Flanken.
        passband('PSK31', 950, 1050, verticalSlope),
        passband('PSK63', 900, 1100, verticalSlope),
        ft8Passband(),
        passband(`SSB ${t('Normal')}`, 300, 2700, 48),
        passband(`SSB ${t('Schmal')}`, 300, 1800, 48),
        passband(`SSB ${t('Weit')}`, 200, 3000, 48)
    ];
}

export function normalizeAudioFilterFavorites(value) {
    if (!Array.isArray(value)) return [];
    return value.filter(row => record(row) && typeof row.name === 'string' && row.name.trim() && record(row.filter))
        .slice(0, maxFilterFavorites).map(row => ({ name: row.name.trim().slice(0, 32), filter: normalizeAudioFilter(row.filter) }));
}

export function saveAudioFilterFavorite(items, name, filter, editing = null) {
    const result = normalizeAudioFilterFavorites(items), clean = String(name).trim().slice(0, 32);
    if (!clean) throw new Error(t('Bitte einen Namen eingeben.'));
    const existing = result.findIndex(row => row.name.toLowerCase() === clean.toLowerCase());
    const index = Number.isInteger(editing) ? editing : existing;
    if (Number.isInteger(editing) && existing >= 0 && existing !== editing) throw new Error(t('Ein Filterfavorit mit diesem Namen ist bereits vorhanden.'));
    if (index < 0 && result.length >= maxFilterFavorites) throw new Error(t('Maximal 30 Filterfavoriten.'));
    const row = { name: clean, filter: normalizeAudioFilter(filter) };
    if (index >= 0 && index < result.length) result[index] = row; else result.push(row);
    return result;
}
