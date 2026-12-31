import { eibiTarget } from './eibi-codes.js';
import { language, t } from './i18n.js';

// Der Schluessel bleibt auch beim Umsortieren und Einfuegen von CSV-Zeilen stabil.
export function scheduleKey(row) {
    return [row.khz, row.start, row.end, row.days, row.country, row.station, row.siteCode,
        row.languageCode, row.targetCode, row.startDate, row.endDate].join('|');
}

// Grobe Regionen der ITU-CIRAF-Karte. Teilzonen sind nicht mit Staatsgrenzen identisch.
const zones = [
    [1,9,'NAm'], [10,10,'CAm'], [11,11,'Car'], [12,16,'SAm'], [17,18,'NEu'], [19,26,'NAs'],
    [27,27,'WEu'], [28,28,'CEu'], [29,29,'EEu'], [30,31,'CAs'], [32,35,'As'], [36,36,'SEu'],
    [37,38,'NAf'], [39,39,'ME'], [40,40,'As'], [41,41,'SAs'], [42,45,'FE'], [46,46,'WAf'],
    [47,48,'Af'], [49,51,'SEA'], [52,53,'Af'], [54,54,'SEA'], [55,56,'Oc'], [57,57,'SAf'],
    [58,60,'Oc'], [61,65,'Oc'], [66,66,'SAO'], [67,68,'NAO'], [76,76,'NAO'], [81,82,'SAO']
];

export function targetRegions(ciraf) {
    if (ciraf === '1-85') return 'Glo';
    const result = new Set();
    for (const part of ciraf.split(',')) {
        const match = /^(\d+)(?:-(\d+))?[NESW]*$/.exec(part.trim());
        if (!match) continue;
        for (const [low, high, code] of zones) {
            if (low <= Number(match[2] || match[1]) && high >= Number(match[1])) result.add(code);
        }
    }
    return [...result].join(',');
}

const localNames = new Intl.DisplayNames(language, { type:'language', fallback:'none' });
const englishNames = new Intl.DisplayNames('en', { type:'language', fallback:'none' });
const codes = { chn:'cmn', arb:'ar', pst:'ps', pbt:'ps', orm:'om', oro:'om', mly:'ms', var:'mul' };
function languages(raw, table) {
    const labels = new Set(), aliases = new Set();
    for (const key of raw.match(/[A-Za-z]{3}/g) || []) {
        const code = codes[key.toLowerCase()] || key.toLowerCase();
        if (code === 'und') continue;
        const en = englishNames.of(code) || table[key];
        const name = localNames.of(code) || en;
        if (name) labels.add(name);
        if (en) aliases.add(en);
    }
    return { label:[...labels].join(', '), aliases:[...aliases].join(' ') };
}

export function applyHfcc(rows, data) {
    if (!data) return rows;
    const patches = new Map(data.patches);
    const result = rows.map(row => {
        const patch = patches.get(scheduleKey(row));
        if (!patch) return row;
        const [loc, kw, azimuth, brc, lang, ciraf, digital] = patch;
        const site = data.sites[loc], watts = kw * 1000;
        const names = !row.language && languages(lang, data.languages);
        const area = !row.target && eibiTarget(targetRegions(ciraf));
        // Die Leistung im Sendernamen ist explizit, andere EiBi-Werte gelten fuer den Standort.
        const powerWatts = row.displayName && row.powerWatts ? row.powerWatts : watts;
        return { ...row, sites:row.sites || (site && [site]), powerWatts,
            format:digital ? 'DRM' : row.format, ...(digital && {mode:'DRM',width:10000}),
            hfcc:{ loc, brc, azimuth, watts, previous:row.powerWatts, ciraf },
            language:row.language || names.label, target:row.target || area.label,
            aliases:[row.aliases, 'HFCC', brc, data.broadcasters[brc], loc, !row.language && names.aliases,
                !row.target && area.aliases].filter(Boolean).join(' ') };
    });
    for (const [khz, start, end, days, from, until, country, loc, kw, azimuth, brc, lang, ciraf, digital] of data.additions) {
        const site = data.sites[loc], countryName = eibiTarget(country).label;
        const names = languages(lang, data.languages), area = eibiTarget(targetRegions(ciraf));
        const station = brc === 'NEW' ? t('Programm unbekannt') : data.broadcasters[brc];
        result.push({ khz, start, end, days, from, until, country, countryName, station,
            siteCode:loc, sites:site && [site], powerWatts:kw * 1000, format:digital ? 'DRM' : 'AM',
            ...(digital && {mode:'DRM',width:10000}),
            hfcc:{ loc, brc, azimuth, ciraf, only:true }, language:names.label, target:area.label,
            aliases:['HFCC', brc, countryName, loc, names.aliases, area.aliases].filter(Boolean).join(' ') });
    }
    return result;
}
