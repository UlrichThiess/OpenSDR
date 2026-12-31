import { distanceKm } from './locator.js';
import { locale, t } from './i18n.js';

// Laenderfilter fuer Eintraege ohne Position. Mit Radius auch Relais
// jenseits der Grenze einbeziehen. Kurzwelle bleibt vom Radius unabhaengig.
let cache;
export function regionalStations(sources, repeaters, areas, range) {
    const key = areas.join(',');
    if (cache?.sources === sources && cache.repeaters === repeaters && cache.areas === key && cache.range === range) return cache.rows;
    const rows = sources.filter(row => {
        if (row.world) {
            if (!range || row.khz < 30000 || row.band === 'sat') return true;
            const site = row.sites?.[0];
            return !Number.isFinite(site?.lat) || !Number.isFinite(site?.lon) || distanceKm(range, site.lat, site.lon) <= range.km;
        }
        if (range && row.band === 'beacons' && row.khz >= 30000 && row.khz < 3000000) {
            return row.sites?.some(site => distanceKm(range, site.lat, site.lon) <= range.km);
        }
        return !row.fm || areas.includes(row.country || 'DE');
    });
    function addSite(hz, station, country, city, lat, lon, format, meta) {
        const km = range && hz >= 30e6 && hz < 3e9 ? distanceKm(range, lat, lon) : Infinity;
        if (Number.isFinite(km) ? km > range.km : !areas.includes(country)) return;
        rows.push({ local:true, repeater:true, band:'ham', khz:hz / 1000, station, country, city,
            mode:/\bDMR\b/i.test(format) ? 'DMR' : 'NBFM', width:12500, format, language:'', operator:meta?.operator,
            inputs:meta?.inputs, access:meta?.access, suggestedInput:meta?.suggestedInput, inputStatus:meta?.inputStatus,
            aliases:['Relais Repeater', t('Relais'), meta?.alias, meta?.grid].filter(Boolean).join(' '),
            sites:[{ place:city, lat, lon, approx:meta?.approx }] });
    }
    for (const [hz, station, country, city, lat, lon, format, meta] of repeaters || []) {
        addSite(hz,station,country,city,lat,lon,format,meta);
        if (!meta?.otherSites) continue;
        for (const [place,y,x,mode,grid,access] of meta.otherSites) {
            addSite(hz,station,country,place,y,x,mode,{ inputs:meta.inputs, grid, access, approx:!!grid });
        }
    }
    cache = { sources, repeaters, areas:key, range, rows };
    return rows;
}

// Versatz zuerst in ganzen Hz berechnen. Die feste MHz-Schreibweise
// behaelt auch 12,5-kHz-Kanaele und feinere Frequenzen exakt bei.
const inputMHz = new Intl.NumberFormat('en-US', { useGrouping:false, minimumFractionDigits:3, maximumFractionDigits:6 });

export function repeaterStatus(row) {
    switch (row.inputStatus) {
        case 'historical': return t('Historische Angabe');
        case 'unconfirmed': return t('Unbestätigt');
        case 'unclear': return t('Frequenzpaar ungeklärt');
        case 'simplex': return t('Simplex ohne Versatz');
        case 'planned': return t('Geplant');
        case 'inactive': return t('Außer Betrieb');
        default: return '';
    }
}

// Unbestaetigte Hinweise sind nur nach expliziter Menueauswahl umschaltbar.
export function repeaterChoices(row) {
    return row.inputs ?? (row.suggestedInput ? [row.suggestedInput] : []);
}

export function repeaterInputLabel(row, inputHz) {
    const outputHz = row.outputHz ?? Math.round(row.khz * 1000);
    const offsetHz = inputHz - outputHz;
    return (offsetHz > 0 ? '+' : '') + offsetHz / 1e6 + ' MHz : ' + inputMHz.format(inputHz / 1e6) + ' MHz';
}

const toneHz = new Intl.NumberFormat(locale,{useGrouping:false,maximumFractionDigits:1});
const alternatives = new Intl.ListFormat(locale,{type:'disjunction'});

function accessLabel(methods) {
    if (!methods?.length) return '';
    return alternatives.format(methods.map(value=>value === 'carrier' ? t('Träger')
        : value === 1750 ? '1750 Hz' : 'CTCSS ' + toneHz.format(value) + ' Hz'));
}

// Gleiche Verfahren nur einmal nennen. Abweichende Toene direkt der
// jeweiligen Eingabe zuordnen, auch nach dem Umschalten auf Crossband.
export function repeaterInputHelp(row) {
    const inputs = repeaterChoices(row);
    const labels = inputs.map(hz=>repeaterInputLabel(row,hz));
    const tones = inputs.map(hz=>accessLabel(row.access?.[hz]));
    if (tones.every(tone=>tone===tones[0])) {
        return [labels.join(' · '),tones[0]].filter(Boolean).join(' · ');
    }
    return labels.map((label,i)=>[label,tones[i]].filter(Boolean).join(' · ')).join('\n');
}

// Die angeklickte Ausgabe bleibt auch nach einem Bandwechsel eindeutig.
// Nur die Kopie fuer den Empfaenger bekommt die aktuell abgehoerte Frequenz.
export function repeaterPreset(row, inputHz, listenInput = true) {
    if (!row?.repeater || !repeaterChoices(row).includes(inputHz)) return;
    const outputHz = row.outputHz ?? Math.round(row.khz * 1000);
    const hz = listenInput ? inputHz : outputHz;
    const station = { ...row, khz:hz / 1000, outputHz, inputHz };
    return { hz, mode:row.mode, station, fromList:true };
}

export function toggleRepeater({ hz, mode, tunedStation }, rows = []) {
    let row = tunedStation;
    if (!row) {
        // Bei manueller Abstimmung keine Auswahl zwischen Gleichwellen erraten.
        const matches = rows.filter(item => item.repeater && item.mode === mode && Math.round(item.khz * 1000) === hz);
        if (matches.length !== 1) return;
        row = matches[0];
    }
    if (!row.repeater || row.mode !== mode) return;
    const inputHz = row.inputHz ?? row.inputs?.[0];
    return repeaterPreset(row, inputHz, Math.round(row.khz * 1000) !== inputHz);
}
