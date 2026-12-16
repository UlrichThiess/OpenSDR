import regions, { countryContinents } from './kiwi-country-regions.js';
import { kiwiContinents, kiwiGps } from './kiwi-continents.js';

const cache = new Map();
export function contains(x, y, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[i], [bx, by] = ring[j];
        if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
    }
    return inside;
}

export function kiwiCountry(value) {
    const gps = kiwiGps(value);
    if (!gps) return 'unknown';
    const key = gps.join(',');
    if (cache.has(key)) return cache.get(key);
    const [y, x] = gps;
    let result = 'unknown', distance = .15 ** 2;
    const scale = Math.cos(y * Math.PI / 180);
    for (const [code, [west, south, east, north], rings] of regions) {
        if (x < west - .5 || x > east + .5 || y < south - .15 || y > north + .15) continue;
        if (contains(x, y, rings[0]) && !rings.slice(1).some(ring => contains(x, y, ring))) { result = code; break; }
        // Kuestenungenauigkeit abfangen; Inseln und Enklaven bleiben erhalten.
        for (const ring of rings) for (let i = 1; i < ring.length; i++) {
            const ax = (ring[i - 1][0] - x) * scale, ay = ring[i - 1][1] - y;
            const dx = (ring[i][0] - ring[i - 1][0]) * scale, dy = ring[i][1] - ring[i - 1][1];
            const t = dx || dy ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy))) : 0;
            const d = (ax + t * dx) ** 2 + (ay + t * dy) ** 2;
            if (d < distance) { distance = d; result = code; }
        }
    }
    if (cache.size >= 4000) cache.clear();
    cache.set(key, result);
    return result;
}

export function kiwiPlace(value) {
    return typeof value === 'string' ? value.normalize('NFC').replace(/[\x00-\x1f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180) : '';
}

const placeCountries = new Map();
const countryAliases = {
    US: ['USA', 'United States of America'], GB: ['UK', 'Great Britain'],
    CZ: ['Czech Republic', 'Czech', 'Česká republika'], KR: ['Republic of Korea'],
    SK: ['Slovak Republic', 'Slovenská republika'], BA: ['Bosnia and Herzegovina'],
    TZ: ['United Republic of Tanzania'], VN: ['Viet Nam']
};
const countryNameKey = value => value.normalize('NFKD').toLowerCase().replace(/[\p{M}\p{S}]/gu, '').trim().replace(/^the\s+/, '').replace(/[\p{P}\s]/gu, '');
const placeLanguages = new Set(['en', 'de', 'fr', 'it', 'nb', 'nn', 'rm', 'ca', 'eu', 'gl', 'cy', 'ga', 'lb', 'bs', 'hr', 'sr', 'sq', 'sw', 'af', 'ta', 'zh-Hant',
    ...Object.keys(countryContinents).map(country => new Intl.Locale('und-' + country).maximize().language)]);
const placeDisplays = [...placeLanguages].flatMap(locale => ['long', 'short'].map(style => new Intl.DisplayNames([locale], { type: 'region', style })));
let allCountryNames;

function placeCountryNames(country) {
    if (!placeCountries.has(country)) {
        const aliases = [country, ...(countryAliases[country] || []), ...placeDisplays.map(display => display.of(country))];
        placeCountries.set(country, new Set(aliases.map(countryNameKey)));
    }
    return placeCountries.get(country);
}

export function kiwiPlaceLabel(value, country) {
    const original = kiwiPlace(value);
    if (!original) return '';
    if (!Object.hasOwn(countryContinents, country)) {
        // Auch bei Land Alle oder fehlenden Koordinaten sind reine Laendernamen keine Orte.
        allCountryNames ||= new Set(Object.keys(countryContinents).flatMap(code => [...placeCountryNames(code)]));
        return allCountryNames.has(countryNameKey(original)) ? '' : original;
    }
    const aliases = placeCountryNames(country);
    let label = original, changed;
    do {
        changed = false;
        // Auch Leerzeichen trennen Laenderzusaetze; nie innerhalb eines Wortes kuerzen.
        for (const separator of label.matchAll(/[,;|/]|\s[-–—]\s|\(|\s+/gu)) {
            const before = label.slice(0, separator.index).trim();
            const suffix = label.slice(separator.index + separator[0].length);
            if (before && aliases.has(countryNameKey(suffix))) {
                label = before; changed = true; break;
            }
        }
    } while (changed);
    return aliases.has(countryNameKey(label)) ? '' : label;
}

export function normalizeKiwiSelection(value) {
    if (!value || ![...kiwiContinents, 'manual'].includes(value.continent)) return null;
    return { continent: value.continent, country: value.continent === 'manual' ? ''
        : Object.hasOwn(countryContinents, value.country) || value.country === 'unknown' ? value.country : '',
        place: value.continent === 'manual' ? '' : kiwiPlace(value.place) };
}

export function browserKiwiSelection(languages = globalThis.navigator?.languages || [globalThis.navigator?.language]) {
    const locales = [];
    for (const language of languages) {
        try { locales.push(new Intl.Locale(language)); } catch { /* Ungueltige Sprache ueberspringen. */ }
    }
    // Ausdrueckliche Region vor wahrscheinlicher Region einer reinen Sprache.
    const country = locales.find(locale => Object.hasOwn(countryContinents, locale.region))?.region
        || locales.map(locale => locale.maximize().region).find(code => Object.hasOwn(countryContinents, code));
    return country ? { continent: countryContinents[country], country, place: '' } : { continent: '', country: '', place: '' };
}
