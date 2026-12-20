import { targetLabel } from './eibi-codes.js';
import { bandName, bandRange } from './bands.js';
import { hasPosition, siteDetails } from './station-location.js';
import { t, tr, locale } from './i18n.js';
import { dialMode } from './radio-dial.js';
import { stationMode, isOnAir } from './stations.js';
import { radioFrequency } from './frequency.js';
import { scheduleText } from './station-schedule.js';

const compare = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' }).compare;

export function stationFrequency(row) {
    return radioFrequency(row.khz * 1000);
}

const mode = row => row.format || dialMode(stationMode(row));
export function stationLanguage(row, date = new Date()) {
    if (!Number.isFinite(row.start) || row.band === 'time') return row.language || '';
    const live = (row.sources || [row]).filter(source => !source.languageCode?.startsWith('-') && isOnAir(source, date));
    return [...new Set(live.map(source => source.language).filter(Boolean))].join(', ');
}
const values = {
    frequency: row => row.khz,
    name: row => row.station,
    language: stationLanguage,
    country: row => row.country || ''
};

export function sortStations(rows, { key, direction }, date = new Date()) {
    const languages = key === 'language' && new Map(rows.map(row => [row, stationLanguage(row, date)]));
    const read = languages ? row => languages.get(row) : values[key];
    return rows.sort((a, b) => {
        const order = key === 'frequency' ? a.khz - b.khz : compare(read(a), read(b));
        return order * direction || a.khz - b.khz;
    });
}

const line = (...parts) => parts.filter(part => part != null && part !== '' && part !== false).join(' · ');
const countries = new Intl.DisplayNames(locale, { type: 'region', fallback: 'none' });

const field = (label, value) => value != null && value !== '' && label + ' ' + value;

export function stationBandName(band, withChannel = true) {
    if (band.id === 'fm') return t('UKW');
    if (band.id === 'cb') return t('CB-Funk');
    const name = bandName(band);
    if (band.group === 'pirate') return name + ' · ' + t('Piratensender');
    if (band.group === 'ham') {
        const label = name + ' ' + t('Amateurfunk');
        return withChannel && band.tuneHz ? label + ' · ' + bandRange(band) : label;
    }
    if (band.group === 'sw') {
        if (band.id === 'sw-120' || band.id === 'sw-90') return name.replace(' · ', ' ');
        return name + ' ' + (band.note === 'Tropenzone' ? t('Tropenband') : t('KW-Rundfunk'));
    }
    return name;
}

export function stationRangeText(low, high, wholeKhz = false) {
    return radioFrequency(low, wholeKhz) + ' - ' + radioFrequency(high, wholeKhz);
}

export function stationBandHelp(band) {
    const info = line(dialMode(band.mode), band.note && t(band.note));
    const gap = band.timeSignals;
    if (gap) return [stationBandName(band, false), stationRangeText(band.low, gap.low),
        stationRangeText(gap.high, band.high), line(stationRangeText(gap.low, gap.high), t('Normalfrequenzen und Zeitzeichen'))].join('\n');
    return [stationBandName(band, false), stationRangeText(band.low, band.high), info].filter(Boolean).join('\n');
}

export function stationCount(count, band, bounds) {
    const label = count === 1 ? t('1 Eintrag') : tr`${count.toLocaleString(locale)} Einträge`;
    // Nur die Zusammenfassung runden. Filter, Sendefrequenzen und Hinweise bleiben Hz-genau.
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

function scheduleDetails(row, { times, direction }, center) {
    const site = row.sites?.[0];
    const location = site ? siteDetails({ ...site, name: row.siteLabel ?? site.name }, center, { multiline: true })
        : field(t('Standortkennung'), row.siteCode);
    // Ohne Empfaengerposition steht der Antennenazimut allein unter den Koordinaten.
    const hasDistance = center && site && hasPosition(site);
    const country = countryName(row), target = targetLabel(row.target);
    return [
        line(country, target !== country && target),
        hasDistance ? line(location, direction) : location,
        !hasDistance && direction,
        row.signalInfo,
        ...times
    ];
}

function sourceDetails(row, center) {
    if (row.favorite) return [];
    if (row.local && !row.dvb) {
        const sites = row.sites?.map(site => siteDetails(site, center, { multiline: true }));
        return [
            line(row.demo ? t('Testsignal') : t('Radioskala'),
                row.station, row.alias !== row.station && row.alias, row.target, countryName(row)),
            line(field(t('Kanal'), row.channel), row.width && radioFrequency(row.width), field(t('Programm-ID'), row.service)),
            ...new Set(sites || []),
            row.live && line(row.fm ? 'RDS' : 'DAB', row.live, row.pi && 'PI ' + row.pi)
        ];
    }
    if (row.fm) return [
        line('OnAir', row.station, row.city, countryName(row)),
        line(row.services, row.bandwidth && row.bandwidth + ' MHz', Number.isFinite(row.snr) && 'SNR ' + row.snr + ' dB'),
        line(field(t('Beobachtungen'), row.reports), [row.firstSeen, row.lastSeen].filter(Boolean).join(' – '))
    ];
    if (row.dab || row.dvb) {
        const data = row.parameters || {};
        const info = row.dab ? [
            line(field('SubCh', data.subch), field('PTY', data.pty), field('Start CU', data.start), field('CU', data.size)),
            data.eep && line('EEP', field('Opt.', data.eep.opt), field('Lev.', data.eep.lev)), field('UEP', data.uep)
        ] : [
            line(field('PMT PID', data.pmt), field('Video PID', data.videoPid), field('Audio PID', data.audioPid)),
            data.hbbtv && !row.internet && 'HbbTV', row.internet && line(data.video, data.audio, row.locked && t('Verschlüsselt'))
        ];
        return [row.target, line(field(t('Kanal'), row.channel), field(t('Programm-ID'), row.service)), ...info];
    }
    return [line(countryName(row), targetLabel(row.target), row.language)];
}

export function stationHelp(row, center = null) {
    const schedule = Number.isFinite(row.start) && scheduleText(row);
    const lines = [row.displayName || row.station, line(stationFrequency(row), mode(row), schedule?.power)];
    if (schedule) lines.push(...scheduleDetails(row, schedule, center));
    else for (const source of row.sources || [row]) lines.push(...sourceDetails(source, center));
    return [...new Set(lines.filter(Boolean))].join('\n');
}

export function stationCells(button, row, document = button.ownerDocument, center = null, date = new Date()) {
    const url = row.country && stationMapUrl(row);
    // Link und Abstimmtaste sind getrennte Ziele fuer Maus und Tastatur.
    const element = url ? document.createElement('div') : button;
    if (url) {
        element.className = 'station-row';
        button.className = 'station-tune';
        element.append(button);
    }
    element.dataset.help = stationHelp(row, center);
    for (const [key, read] of Object.entries(values)) {
        const map = key === 'country' && url;
        const cell = document.createElement(map ? 'a' : key === 'frequency' ? 'strong' : 'span');
        cell.className = 'station-' + key;
        cell.textContent = key === 'frequency' ? stationFrequency(row) : read(row, date) || '—';
        if (map) {
            cell.href = url;
            cell.target = '_blank';
            cell.rel = 'noopener noreferrer';
            cell.setAttribute('aria-label', row.country + ' · ' + row.station + ' · Google Maps');
            element.append(cell);
        } else button.append(cell);
    }
    return element;
}
