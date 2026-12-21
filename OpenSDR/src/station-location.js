import { bearingDegrees, distanceKm } from './locator.js';
import { locale } from './i18n.js';

export function hasPosition({ lat, lon }) {
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

export function siteDetails(site, center, { multiline = false } = {}) {
    const { name, place, lat, lon } = site;
    const separator = multiline ? '\n' : ' · ';
    const label = multiline ? (place || name) : [name, place].filter(Boolean).join(' · ');
    if (!hasPosition(site)) return label;
    const coordinates = [label, (site.approx ? '≈ ' : '') + lat + '°, ' + lon + '°'].filter(Boolean).join(separator);
    if (!center) return coordinates;
    const bearing = bearingDegrees(center, lat, lon);
    const distance = (Math.round(distanceKm(center, lat, lon) * 10) / 10).toLocaleString(locale);
    const direction = bearing === null ? '' : Math.round(bearing) % 360 + '° · ';
    return coordinates + separator + direction + distance + ' km';
}
