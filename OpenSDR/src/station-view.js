import { sstvScheme } from './sstv/channels.js';
import { faxHelp } from './wfax/help.js';
import { targetLabel } from './eibi-codes.js';
import { bandName, bandRange } from './bands.js';
import { locatorAt } from './locator.js';
import { hasPosition, siteDetails } from './station-location.js';
import { t, tr, locale } from './i18n.js';
import { stationMode, isOnAir } from './stations.js';
import { MAX_HZ, radioFrequency } from './frequency.js';
import { repeaterInputHelp, repeaterStatus } from './repeaters.js';
import { powerText, scheduleText } from './station-schedule.js';

const compare = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' }).compare;

export function stationFrequency(row) {
    return radioFrequency(row.khz * 1000);
}

export function dialMode(mode) {
    return mode === 'NBFM' ? 'NFM' : mode === 'WBFM' ? 'WFM' : mode || t('Betriebsart unverändert');
}

export function stationLanguage(row, date = new Date(), showMode = false) {
    if (row.emission) return row.emission;
    if (showMode) return dialMode(stationMode(row));
    if (row.mode === 'SSTV' || row.mode === 'WFAX' || row.mode === 'DCF77' || row.mode === 'NAVTEX' || row.mode === 'APRS' || row.mode === 'HFDL') return row.mode;
    if (row.band === 'beacons' && row.source === 'EiBi') return stationMode(row);
    if (!Number.isFinite(row.start) || row.band === 'time') return row.language || '';
    const live = (row.sources || [row]).filter(source => !source.languageCode?.startsWith('-') && isOnAir(source, date));
    return [...new Set(live.map(source => source.language).filter(Boolean))].join(', ');
}
const values = {
    frequency: row => row.khz,
    name: row => row.station,
    language: stationLanguage,
    country: row => row.band === 'dx' ? row.utc : row.band === 'beacons' ?
        row.grid || (row.sites?.[0] && hasPosition(row.sites[0]) ? locatorAt(row.sites[0]) : '') : row.country || ''
};

export function sortStations(rows, { key, direction }, date = new Date(), showMode = false) {
    const languages = key === 'language' && new Map(rows.map(row => [row, stationLanguage(row, date, showMode)]));
    const read = languages ? row => languages.get(row) : values[key];
    return rows.sort((a, b) => {
        if (key === 'country' && a.band === 'dx' && b.band === 'dx') return (a.at - b.at) * direction;
        const order = key === 'frequency' ? a.khz - b.khz : compare(read(a), read(b));
        return order * direction || a.khz - b.khz;
    });
}

const line = (...parts) => parts.filter(part => part != null && part !== '' && part !== false).join(' · ');
const countries = new Intl.DisplayNames(locale, { type: 'region', fallback: 'none' });

export function stationBandName(band, withChannel = true) {
    if (band.allBands) return t('Alle Bänder');
    if (band.id === 'cb') return t('CB-Funk');
    const name = bandName(band);
    if (band.group === 'pirate') return name + ' ' + t('Piratensender');
    if (band.group === 'ham') {
        const label = name + ' ' + t('Amateurfunk');
        return withChannel && band.tuneHz ? label + ' (' + bandRange(band) + ')' : label;
    }
    if (band.group === 'sw') {
        if (band.id === 'sw-120' || band.id === 'sw-90') return name;
        return name + ' ' + (band.note === 'Tropenzone' ? t('Tropenband') : t('Rundfunk'));
    }
    return name;
}

export function stationRangeText(low, high, wholeKhz = false) {
    return radioFrequency(low, wholeKhz) + ' - ' + radioFrequency(high, wholeKhz);
}

// Nennwellenlaenge in Metern = 300 / Frequenz in MHz, ab UHF in Zentimetern.
const wavelength = new Intl.NumberFormat(locale, { maximumSignificantDigits: 5 });
export function wavelengthRange(low, high) {
    const cm = low >= 300e6;
    const length = hz => wavelength.format((cm ? 30e9 : 300e6) / hz) + (cm ? ' cm' : ' m');
    return length(high) + ' – ' + length(low);
}

export function stationBandHelp(band) {
    if (band.allBands) return '';
    const info = line(dialMode(band.mode), band.note && t(band.note));
    const range = (low, high) => stationRangeText(low, high) + '\n' + wavelengthRange(low, high);
    if (band.ranges && !band.compactRange) return band.ranges.map(r =>
        line(r.station, radioFrequency(r.tuneHz), r.emission) + '\n' + range(r.low, r.high)).join('\n');
    const gap = band.timeSignals;
    if (gap) return [stationBandName(band, false), range(band.low, gap.low), range(gap.high, band.high),
        line(stationRangeText(gap.low, gap.high), t('Normalfrequenzen und Zeitzeichen')), wavelengthRange(gap.low, gap.high)].join('\n');
    return [stationBandName(band, false), range(band.low, band.high), info].filter(Boolean).join('\n');
}

export function stationCount(count, band, bounds) {
    const label = count === 1 ? t('1 Eintrag') : tr`${count.toLocaleString(locale)} Einträge`;
    // Nur die Zusammenfassung runden. Filter, Sendefrequenzen und Hinweise bleiben Hz-genau.
    if (!bounds && band?.ranges && !band.compactRange && band.tuneHz) return line(label, bandRange(band), stationBandName(band, false));
    const low = bounds ? bounds.min : band?.low, high = bounds ? bounds.max : band?.high;
    const range = Number.isFinite(low) && Number.isFinite(high) &&
        stationRangeText(low, high, true);
    return line(label, range, band && stationBandName(band, false));
}

export function stationMapUrl(row) {
    for (const source of row.sources || [row]) {
        const site = source.sites?.find(hasPosition);
        if (!site) continue;
        // Eine Bogenminute entspricht bis zu 1,85 km. Auch gerundete Orte im Bild halten.
        const minute = value => Math.abs(value * 60 - Math.round(value * 60)) <= 0.00031;
        const zoom = Number.isFinite(source.start) && minute(site.lat) && minute(site.lon) ? 14 : 17;
        return 'https://www.google.com/maps/@?api=1&map_action=map&center=' +
            encodeURIComponent(site.lat + ',' + site.lon) + '&zoom=' + zoom + '&basemap=satellite';
    }
    return null;
}

function countryName(row) {
    return row.countryName || (/^[A-Z]{2}$/.test(row.country) && countries.of(row.country)) || row.country;
}

function stationFormat(row, mode) {
    if (mode === 'SSTV' && Number.isFinite(row.khz)) {
        const scheme = row.scheme ?? sstvScheme(Math.round(row.khz * 1000));
        return line(mode, scheme === 'NBFM' ? 'FM' : scheme);
    }
    return row.format || (mode && dialMode(mode));
}

// Nur Senderdaten ausgeben. Bei zusammengefassten Programmen kann der
// Standort aus einem anderen Datensatz als der kuerzeste Anzeigename kommen.
export function stationHelp(row, center = null, date = new Date()) {
    const sources = (row.sources || [row]).filter(source => !source.favorite);
    const schedule = Number.isFinite(row.start) && scheduleText(row);
    const mode = row.mode || (row.dvb ? 'DVB' : row.dab ? 'DAB' : stationMode(row));
    const name = row.displayName || row.station;
    const beacon = row.band === 'beacons', dx = row.band === 'dx';
    let title = dx ? name + ' (DX)' : name;
    if (beacon) {
        // EiBi unterscheidet mehrere Baken desselben Rufzeichens durch Zusaetze.
        const [call, ...suffix] = name.split(' ');
        title = line(call + ' (' + t('Bake') + ')', suffix.join(' ').replace(/^Beacon /, ''));
    }
    const operator = dx ? row.countryName || row.operator : beacon && row.local ? row.grid :
        row.operator || countryName(row) || sources.map(countryName).find(Boolean);
    // Bei lokalen Eintraegen enthaelt target z.B. den Multiplex oder eine Kanalbeschreibung.
    const target = !row.local && !row.fm && !row.dab && !row.dvb && !row.observation && targetLabel(row.target);
    const sites = sources.flatMap(source => source.sites || []);
    const site = sites.find(hasPosition) || sites[0];
    const location = site ? siteDetails({ ...site, name: row.siteLabel ?? site.name }, center, { multiline:true })
        : row.siteLabel;
    const direction = schedule?.direction;
    const withDistance = center && site && hasPosition(site);
    return [
        title,
        line(Number.isFinite(row.khz) && stationFrequency(row), stationFormat(row, mode), schedule?.power || powerText(row.powerWatts)),
        line(operator, target !== operator && target),
        dx && line(new Date(row.at).toISOString().slice(11,19) + ' UTC', row.spotter),
        dx && row.comment,
        row.world && row.info,
        Number.isFinite(row.slot) && 'IBP · +' + row.slot + ' s / 180 s · UTC',
        row.off && 'OFF · ' + row.off,
        row.khz * 1000 > MAX_HZ && t('Nur Verzeichnis, außerhalb des Abstimmbereichs'),
        withDistance ? line(location, direction) : location,
        !withDistance && direction,
        row.navtex?.schedule,
        ...(mode==='WFAX' ? faxHelp(row,date) : []),
        ...(!row.faxPlan && schedule?.times || []),
        row.repeater && repeaterStatus(row),
        row.repeater && repeaterInputHelp(row)
    ].filter(Boolean).join('\n');
}

// Nur die sichtbaren HFDL-Markierungen aktualisieren. Die Zeile bleibt
// dabei erhalten, samt Fokus, Scrollposition und laufender Mausbedienung.
export function markHfdl(element,row,activity) {
    if (!row.hfdl) return;
    const label=activity.label(row);
    element.dataset.hfdlHelp ??= element.dataset.help;
    element.classList.toggle('hfdl-active',Boolean(label));
    element.dataset.help=label ? element.dataset.hfdlHelp+'\n'+label : element.dataset.hfdlHelp;
}

export function stationCells(button, row, document = button.ownerDocument, center = null, date = new Date(), showMode = false) {
    const dx = row.band === 'dx';
    if (row.khz * 1000 > MAX_HZ) button.disabled = true;
    const url = dx ? 'https://www.spottedham.com/?q=' + encodeURIComponent(row.station) :
        values.country(row) && stationMapUrl(row);
    // Link und Abstimmtaste sind getrennte Ziele fuer Maus und Tastatur.
    const element = url ? document.createElement('div') : button;
    if (url) {
        element.className = 'station-row';
        button.className = 'station-tune';
        element.append(button);
    }
    element.dataset.help = stationHelp(row, center, date);
    for (const [key, read] of Object.entries(values)) {
        const map = key === 'country' && url;
        const cell = document.createElement(map ? 'a' : key === 'frequency' ? 'strong' : 'span');
        cell.className = 'station-' + key;
        cell.textContent = key === 'frequency' ? stationFrequency(row) : read(row, date, showMode) || '—';
        if (map) {
            cell.href = url;
            cell.target = '_blank';
            cell.rel = 'noopener noreferrer';
            cell.setAttribute('aria-label', values.country(row) + ' · ' + row.station + (dx ? ' · ' + t('DX-Cluster') : ' · Google Maps'));
            element.append(cell);
        } else button.append(cell);
    }
    return element;
}
