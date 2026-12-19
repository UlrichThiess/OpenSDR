import { bearingDegrees, distanceKm } from './locator.js';
import { t, locale } from './i18n.js';

export function hasPosition({ lat, lon }) {
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

export function siteDetails(site, center) {
    const { name, place, lat, lon } = site;
    const label = [name, place].filter(Boolean).join(' · ');
    if (!hasPosition(site)) return label;
    const coordinates = [label, t('Koordinaten') + ' ' + lat + '°, ' + lon + '°'].filter(Boolean).join(' · ');
    if (!center) return coordinates;
    const bearing = bearingDegrees(center, lat, lon);
    const distance = (Math.round(distanceKm(center, lat, lon) * 10) / 10).toLocaleString(locale);
    const direction = bearing === null ? '' : t('Richtung') + ' ' + Math.round(bearing) % 360 + '° · ';
    return coordinates + '\n' + direction + t('Entfernung') + ' ' + distance + ' km';
}
