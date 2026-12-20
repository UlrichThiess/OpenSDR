import { locale, t, tr } from './i18n.js';
import { formatTime } from './stations.js';

const number = new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: 3 });
const line = (...parts) => parts.filter(Boolean).join(' · ');
const dayMonth = value => /^\d{4}$/.test(value) ? value.slice(0, 2) + '.' + value.slice(2) + '.' : value;
const fullDate = value => String(value).replace(/^(....)(..)(..)$/, '$3.$2.$1');
function broadcastDates(row) {
    if (row.from && row.until) return fullDate(row.from) + ' – ' + fullDate(row.until);
    const start = dayMonth(row.startDate), end = dayMonth(row.endDate);
    if (start && end) return start + ' – ' + end;
    if (start) return tr`ab ${start}`;
    if (end) return tr`bis ${end}`;
}

function powerText(watts) {
    if (!Number.isFinite(watts) || watts <= 0) return '';
    return watts >= 1000 ? number.format(watts / 1000) + ' kW' : number.format(watts) + ' W';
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
    if (!Number.isFinite(bearing)) return '';
    return bearing ? bearing + '°' : t('Rundstrahlung');
}

function powerInfo(row) {
    const f = row.hfcc;
    const conflict = f?.previous && f.previous !== f.watts;
    const power = powerText(row.powerWatts);
    const planned = conflict && row.powerWatts === f.watts;
    return line(planned ? power + ' (HFCC)' : power,
        conflict && (planned ? t('Standortangabe') + ' ' + powerText(f.previous) : 'HFCC ' + powerText(f.watts)),
        f?.only && t('HFCC-Sendeplan'));
}

// Liste und Skala verwenden dieselben Angaben. Der Zeitfilter aendert den Hinweis nicht.
const cache = new WeakMap();
export function scheduleText(row) {
    if (cache.has(row)) return cache.get(row);
    const sources = row.sources || [row];
    const direction = [...new Set(sources.map(transmitDirection).filter(Boolean))].join(' / ');
    const powers = sources.map(powerInfo);
    const common = powers.every(power => power === powers[0]);
    const times = sources.map((slot, i) => line(formatTime(slot.start) + '–' + formatTime(slot.end) + ' UTC',
        dayNames(slot), broadcastDates(slot), slot.extra, !common && powers[i], slot.language));
    const text = { direction, power: common ? powers[0] : '', times:[...new Set(times)] };
    cache.set(row, text);
    return text;
}
