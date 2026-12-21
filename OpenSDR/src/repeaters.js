import { distanceKm } from './locator.js';
import { t } from './i18n.js';

// Laenderfilter fuer Eintraege ohne Position. Mit Radius auch Relais
// jenseits der Grenze einbeziehen. Kurzwelle bleibt vom Radius unabhaengig.
let cache;
export function regionalStations(sources, repeaters, areas, range) {
    const key = areas.join(',');
    if (cache?.sources === sources && cache.repeaters === repeaters && cache.areas === key && cache.range === range) return cache.rows;
    const rows = sources.filter(row => !row.fm || areas.includes(row.country || 'DE'));
    for (const [hz, station, country, city, lat, lon, format, meta] of repeaters || []) {
        const km = range && hz >= 30e6 && hz < 3e9 ? distanceKm(range, lat, lon) : Infinity;
        if (Number.isFinite(km) ? km > range.km : !areas.includes(country)) continue;
        rows.push({ local:true, repeater:true, band:'ham', khz:hz / 1000, station, country, city,
            mode:'NBFM', width:12500, format, language:'', operator:meta?.operator,
            aliases:['Relais Repeater', t('Relais'), meta?.alias, meta?.grid].filter(Boolean).join(' '),
            sites:[{ place:city, lat, lon, approx:meta?.approx }] });
    }
    cache = { sources, repeaters, areas:key, range, rows };
    return rows;
}
