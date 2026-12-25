// Eigene Empfangsbereichsdaten aus den in BANDPLAN.md verlinkten Primaerquellen.
// Nationale Sonderbereiche werden nicht auf andere Laender uebertragen.
// Einschliesslich transkontinentaler Staaten und Gebiete mit eigener Sprachregion.
export const europe = 'AD AL AM AT AX AZ BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GE GG GI GR HR HU IE IM IS IT JE KZ LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM TR UA VA XK'.split(' ');
export const countries = Object.freeze({ ...Object.fromEntries(europe.map(code => [code, '1'])), US: '2', CA: '2', AU: '3', NZ: '3' });

export function browserBandCountry(languages = []) {
    for (const tag of languages) {
        try {
            const locale = new Intl.Locale(String(tag).replaceAll('_', '-'));
            const country = locale.region || ({ en: 'GB', pt: 'PT', ca: 'ES', eu: 'ES', gl: 'ES' })[locale.language] || locale.maximize().region;
            if (Object.hasOwn(countries, country)) return country;
        } catch { /* Nicht normgerechte Eintraege ueberspringen. */ }
    }
    return 'region';
}
export const browserCountry = typeof window === 'undefined' ? 'DE' :
    browserBandCountry(navigator.languages?.length ? navigator.languages : [navigator.language]);
export const resolvedCountry = code => code === 'auto' ? browserCountry : code;
export function normalizeBandPlan(region = '1', country = 'DE') {
    country = resolvedCountry(country);
    if (Object.hasOwn(countries, country)) return { region: countries[country], country };
    return { region: ['1', '2', '3'].includes(region) ? region : '1', country: 'region' };
}
const regional = {
    '1': { 'ham-6': [[50, 54]] },
    '2': { 'ham-160': [[1.8, 2]], 'ham-80': [[3.5, 4]], 'ham-40': [[7, 7.3]], 'ham-6': [[50, 54]], 'ham-4': [], 'ham-2': [[144, 148]], 'ham-70cm': [[420, 450]], 'sw-75': [], 'sw-41': [[7.3, 7.45]], lw: [], mw: [[.525, 1.705]], fm: [[88, 108]] },
    '3': { 'ham-160': [[1.8, 2]], 'ham-80': [[3.5, 3.9]], 'ham-6': [[50, 54]], 'ham-4': [], 'ham-2': [[144, 148]], lw: [] }
};
const national = {
    DE: { 'ham-6': [[50, 52]] },
    AT: { 'ham-6': [[50, 52]], 'ham-4': [] },
    CH: { 'ham-6': [[50, 52]], 'ham-4': [[70, 70.0375], [70.1125, 70.5]] },
    FR: { 'ham-160': [[1.81, 1.85]], 'ham-6': [[50, 52]], 'ham-4': [] },
    NL: { 'ham-160': [[1.81, 1.88]], 'ham-6': [[50, 52]] },
    GB: { 'ham-6': [[50, 52]], 'ham-23cm': [[1240, 1325]], 'ham-60': [[5.2585, 5.264], [5.276, 5.284], [5.2885, 5.292], [5.298, 5.307], [5.313, 5.323], [5.333, 5.338], [5.354, 5.358], [5.362, 5.3745], [5.378, 5.382], [5.395, 5.4015], [5.4035, 5.4065]] },
    US: {},
    CA: { 'ham-70cm': [[430, 450]] },
    AU: { 'ham-160': [[1.8, 1.875]], 'ham-80': [[3.5, 3.7], [3.776, 3.8]], 'ham-60': [], 'ham-40': [[7, 7.3]], 'ham-70cm': [[430, 450]] },
    NZ: { 'ham-2200': [[.13, .19]], 'ham-160': [[1.8, 1.95]], 'ham-40': [[7, 7.3]] }
};
const row = (id, name, low, high, mode = 'NBFM', group = 'ham', note = '') => ({ id, group, name, low: Math.round(low * 1e6), high: Math.round(high * 1e6), mode, note });
export function bandsForPlan(bands, region = '1', country = 'DE') {
    ({ region, country } = normalizeBandPlan(region, country));
    const changes = { ...regional[region], ...national[country] };
    const result = [];
    for (const original of bands) {
        if ((original.group === 'bos' || original.id === 'freenet') && country !== 'DE') continue;
        if (['dab', 'tv'].includes(original.id) && !europe.includes(country)) continue;
        if (['pmr', 'lpd', 'srd-433', 'srd-868'].includes(original.id) && region !== '1') continue;
        let band = { ...original };
        if (band.id === 'ham-4' && country !== 'DE') band.note = 'Landesabhängige Teilbereiche';
        if (band.id === 'cb' && country !== 'DE') { band.low = 26965000; band.note = 'Kanalmitten 1–40 · auch AM/SSB'; }
        const ranges = changes[band.id];
        if (!ranges) { result.push(band); continue; }
        ranges.forEach(([low, high], index) => result.push({ ...band, low: Math.round(low * 1e6), high: Math.round(high * 1e6),
            id: ranges.length > 1 ? `${band.id}-${index + 1}` : band.id,
            segment: ranges.length > 1 ? index + 1 : null }));
    }
    if (country === 'US' || country === 'CA') {
        result.push(row('ham-125cm-data', '1,25 m · Daten', 219, 220, null), row('ham-125cm', '1,25 m', 222, 225), row('ham-33cm', '33 cm', 902, 928));
        // USB-Abstimmung liegt 1,5 kHz unter der veroeffentlichten Kanalmitte.
        for (const hz of [5330500, 5346500, 5371500, 5403500]) result.push({ ...row(`ham-60-${country.toLowerCase()}-${hz}`, '60 m · USB-Kanal', hz / 1e6, (hz + 2800) / 1e6, 'USB'), tuneHz: hz });
    }
    if (country === 'CA') result.push(row('ham-125cm-special', '1,25 m · Sonderbereich', 220, 222, 'NBFM', 'ham', 'Besondere Nutzungsbedingungen'));
    if (country === 'NZ') result.push(row('ham-11-nz', '11 m · Sonderbereich', 26.95, 27.3, 'NBFM', 'ham', 'Besondere Nutzungsbedingungen'), row('ham-33cm', '33 cm', 915, 928));
    const order = ['ham', 'sw', 'broadcast', 'bos', 'air', 'marine', 'personal', 'utility', 'pirate', 'frequency'];
    return result.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.low - b.low);
}
