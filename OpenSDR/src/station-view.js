import { bandName, bandRange } from './bands.js';
import { hasPosition, siteDetails } from './station-location.js';
import { t, tr, locale } from './i18n.js';
import { dialMode } from './radio-dial.js';
import { formatTime, stationMode, programKey, isOnAir } from './stations.js';

const khz = new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: 3 });
const mhz = new Intl.NumberFormat(locale, { useGrouping: false, minimumFractionDigits: 3, maximumFractionDigits: 6 });
const compare = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' }).compare;

export function stationFrequency(row) {
    const hz = Math.round(row.khz * 1000);
    return hz <= 1000000 ? khz.format(hz / 1000) + ' kHz' : mhz.format(hz / 1000000) + ' MHz';
}

const mode = row => row.format || dialMode(stationMode(row));
const schedule = row => Number.isFinite(row.start) ? formatTime(row.start) + '–' + formatTime(row.end) : mode(row);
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
const dayMonth = value => /^\d{4}$/.test(value) ? value.slice(0, 2) + '.' + value.slice(2) + '.' : value;
const countries = new Intl.DisplayNames(locale, { type: 'region', fallback: 'none' });

const fullDate = value => String(value).replace(/^(....)(..)(..)$/, '$3.$2.$1');
function broadcastDates(row) {
    if (row.from && row.until) return fullDate(row.from) + ' – ' + fullDate(row.until);
    const start = dayMonth(row.startDate), end = dayMonth(row.endDate);
    if (start && end) return start + ' – ' + end;
    if (start) return tr`ab ${start}`;
    if (end) return tr`bis ${end}`;
}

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
    const format = hz => khz.format(wholeKhz ? Math.round(hz / 1000) : hz / 1000) + ' kHz';
    return format(low) + ' - ' + format(high);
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

function powerText(watts) {
    if (!Number.isFinite(watts) || watts <= 0) return '';
    return watts >= 1000 ? khz.format(watts / 1000) + ' kW' : khz.format(watts) + ' W';
}

const weekday = new Intl.DateTimeFormat(locale, { weekday:'short', timeZone:'UTC' });
function dayNames(row) {
    if (!row.days) return t('Täglich');
    if (!row.hfcc?.only) return row.days;
    const label = day => weekday.format(Date.UTC(2024, 0, Number(day)));
    const days = [...row.days];
    return days.length > 2 && Number(days.at(-1)) - Number(days[0]) === days.length - 1
        ? label(days[0]) + '–' + label(days.at(-1)) : days.map(label).join(', ');
}

function transmitDirection(row) {
    const bearing = row.hfcc?.azimuth;
    if (bearing == null) return '';
    return bearing ? t('Senderichtung') + ' ' + bearing + '°' : t('Rundstrahlung');
}

function scheduleDetails(row, sources, center) {
    const site = row.sites?.[0];
    const location = site ? siteDetails({ ...site, name: row.siteLabel ?? site.name }, center, { multiline: true })
        : field(t('Standortkennung'), row.siteCode);
    return [
        line(countryName(row), row.target !== countryName(row) && row.target),
        location,
        row.signalInfo,
        ...sources.map(source => line(schedule(source) + ' UTC', dayNames(source),
            broadcastDates(source), source.extra, transmitDirection(source), source.language))
    ];
}

function sourceDetails(row, center) {
    if (row.local && !row.dvb) {
        const sites = row.sites?.map(site => siteDetails(site, center, { multiline: true }));
        return [
            line(row.favorite ? t('Favoriten') : row.demo ? t('Testsignal') : t('Radioskala'),
                row.station, row.alias !== row.station && row.alias, row.target, countryName(row)),
            line(field(t('Kanal'), row.channel), row.width && khz.format(row.width / 1000) + ' kHz', field(t('Programm-ID'), row.service)),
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
    return [line(countryName(row), row.target, row.language)];
}

export function stationHelp(row, favorites = [], center = null) {
    const sources = row.sources || [row];
    const conflict = sources.find(item => item.hfcc?.previous && item.hfcc.previous !== item.hfcc.watts)?.hfcc;
    const otherPower = conflict && (row.powerWatts === conflict.watts
        ? t('Standortangabe') + ' ' + powerText(conflict.previous) : 'HFCC ' + powerText(conflict.watts));
    const power = powerText(row.powerWatts);
    const lines = [row.displayName || row.station, line(stationFrequency(row), mode(row),
        conflict && row.powerWatts === conflict.watts ? power + ' (HFCC)' : power, otherPower,
        row.hfcc?.only && t('HFCC-Sendeplan'))];
    if (Number.isFinite(row.start)) lines.push(...scheduleDetails(row, sources, center));
    else for (const source of sources) lines.push(...sourceDetails(source, center));
    for (const favorite of favorites) {
        if (favorite.hz !== Math.round(row.khz * 1000) || favorite.mode !== (row.dab ? 'DAB' : stationMode(row))) continue;
        if (favorite.service != null && favorite.service !== row.service) continue;
        if (programKey(favorite.name) === programKey(row.station)) lines.push(line(t('Favoriten'), favorite.name));
    }
    return [...new Set(lines.filter(Boolean))].join('\n');
}

export function stationCells(button, row, favorites, document = button.ownerDocument, center = null, date = new Date()) {
    const url = row.country && stationMapUrl(row);
    // Link und Abstimmtaste sind getrennte Ziele fuer Maus und Tastatur.
    const element = url ? document.createElement('div') : button;
    if (url) {
        element.className = 'station-row';
        button.className = 'station-tune';
        element.append(button);
    }
    element.dataset.help = stationHelp(row, favorites, center);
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
