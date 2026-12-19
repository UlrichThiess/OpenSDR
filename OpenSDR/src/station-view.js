import { bandName, bandRange } from './bands.js';
import { bearingDegrees, distanceKm } from './locator.js';
import { t, tr, locale } from './i18n.js';
import { dialMode } from './radio-dial.js';
import { formatTime, stationMode, programKey } from './stations.js';

const khz = new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: 3 });
const mhz = new Intl.NumberFormat(locale, { useGrouping: false, minimumFractionDigits: 3, maximumFractionDigits: 6 });
const compare = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' }).compare;

export function stationFrequency(row) {
    const hz = Math.round(row.khz * 1000);
    return hz <= 1000000 ? khz.format(hz / 1000) + ' kHz' : mhz.format(hz / 1000000) + ' MHz';
}

const mode = row => row.format || dialMode(stationMode(row));
const schedule = row => Number.isFinite(row.start) ? formatTime(row.start) + '–' + formatTime(row.end) : mode(row);
const detail = row => [row.language, (row.dab || row.dvb) && row.channel, row.target].filter(Boolean).join(' · ');
const values = {
    frequency: row => row.khz,
    name: row => row.station,
    detail,
    country: row => row.country || ''
};

export function sortStations(rows, { key, direction }) {
    const read = values[key];
    return rows.sort((a, b) => {
        const order = key === 'frequency' ? a.khz - b.khz : compare(read(a), read(b));
        return order * direction || a.khz - b.khz;
    });
}

const line = (...parts) => parts.filter(part => part != null && part !== '' && part !== false).join(' · ');
const dayMonth = value => /^\d{4}$/.test(value) ? value.slice(0, 2) + '.' + value.slice(2) + '.' : value;
const field = (label, value) => value != null && value !== '' && label + ' ' + value;

export function stationBandName(band) {
    if (band.id === 'fm') return t('UKW');
    if (band.id === 'cb') return t('CB-Funk');
    const name = bandName(band);
    if (band.group === 'ham') {
        const label = name + ' ' + t('Amateurfunk');
        return band.tuneHz ? label + ' · ' + bandRange(band) : label;
    }
    if (band.group === 'sw') {
        if (band.id === 'sw-120' || band.id === 'sw-90') return name.replace(' · ', ' ');
        return name + ' ' + (band.note === 'Tropenzone' ? t('Tropenband') : t('KW-Rundfunk'));
    }
    return name;
}

export function stationCount(count, band, bounds) {
    const label = count === 1 ? t('1 Eintrag') : tr`${count.toLocaleString(locale)} Einträge`;
    if (band) {
        const name = stationBandName(band);
        return band.group === 'sw' || band.group === 'ham' || band.id === 'cb' || band.id === 'sw'
            ? tr`${label} im ${name}` : label + ' · ' + name;
    }
    if (!bounds) return label;
    const low = khz.format(Math.ceil(bounds.min) / 1000) + ' kHz';
    const high = khz.format(Math.floor(bounds.max) / 1000) + ' kHz';
    return tr`${label} zwischen ${low} und ${high}`;
}

function hasPosition({ lat, lon }) {
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

function siteDetails(site, center) {
    const { name, place, lat, lon } = site;
    if (!hasPosition(site)) return line(name, place);
    const coordinates = line(name, place, field(t('Koordinaten'), lat + '°, ' + lon + '°'));
    if (!center) return coordinates;
    const bearing = bearingDegrees(center, lat, lon);
    return coordinates + '\n' + line(bearing !== null && field(t('Richtung'), Math.round(bearing) % 360 + '°'),
        field(t('Entfernung'), (Math.round(distanceKm(center, lat, lon) * 10) / 10).toLocaleString(locale) + ' km'));
}

export function stationMapUrl(row) {
    for (const source of row.sources || [row]) {
        const site = source.sites?.find(hasPosition);
        if (site) return 'https://www.google.com/maps/@?api=1&map_action=map&center=' +
            encodeURIComponent(site.lat + ',' + site.lon) + '&zoom=17&basemap=satellite';
    }
    return null;
}

function sourceDetails(row, center) {
    if (row.local && !row.dvb) {
        const sites = row.sites?.map(site => siteDetails(site, center));
        return [
            line(row.favorite ? t('Favoriten') : row.demo ? t('Testsignal') : t('Radioskala'),
                row.station, row.alias !== row.station && row.alias, row.target, row.country),
            line(field(t('Kanal'), row.channel), row.width && khz.format(row.width / 1000) + ' kHz', field(t('Programm-ID'), row.service)),
            ...new Set(sites || []),
            row.live && line(row.fm ? 'RDS' : 'DAB', row.live, row.pi && 'PI ' + row.pi)
        ];
    }
    if (row.fm) return [
        line('OnAir', row.station, row.city, row.country),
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
    return [
        line('EiBi', row.country, row.language && field(t('Sprache'), row.language), field(t('Zielgebiet'), row.target)),
        line(schedule(row) + ' UTC', row.days || t('Täglich'), (row.startDate || row.endDate) && [dayMonth(row.startDate) || '…', dayMonth(row.endDate) || '…'].join(' – ')),
        line(row.remarks, field(t('Priorität'), row.priority), row.extra)
    ];
}

export function stationHelp(row, favorites = [], center = null) {
    const lines = [row.station, line(stationFrequency(row), mode(row))];
    for (const source of row.sources || [row]) lines.push(...sourceDetails(source, center));
    for (const favorite of favorites) {
        if (favorite.hz !== Math.round(row.khz * 1000) || favorite.mode !== (row.dab ? 'DAB' : stationMode(row))) continue;
        if (favorite.service != null && favorite.service !== row.service) continue;
        if (programKey(favorite.name) === programKey(row.station)) lines.push(line(t('Favoriten'), favorite.name));
    }
    return [...new Set(lines.filter(Boolean))].join('\n');
}

export function stationCells(button, row, favorites, document = button.ownerDocument, center = null) {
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
        cell.textContent = key === 'frequency' ? stationFrequency(row) : read(row) || '—';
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
