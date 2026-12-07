import { locale, t } from './i18n.js';
import { tmcCountry } from './tmc-tables.js';

const validRegion = value => typeof value === 'string' && /^[1-9]\d?:[1-9]\d{0,4}$/.test(value)
    && Number(value.split(':')[0]) <= 63 && Number(value.split(':')[1]) < 64512;

export function normalizeTrafficFilter(value) {
    const regions = {};
    for (const [country, region] of Object.entries(value?.regions || {})) {
        if (/^[A-Z]{2}$/.test(country) && validRegion(region)) regions[country] = region;
    }
    // Alte Laenderwahl nur als Regionspraeferenz uebernehmen.
    // Das Empfangsland wird immer aus den Senderdaten ermittelt.
    if (/^[A-Z]{2}$/.test(value?.country) && validRegion(value?.region) && !regions[value.country]) regions[value.country] = value.region;
    return { regions };
}

export function matchesTrafficFilter(entry, filter) {
    const place = entry.geography;
    if (!filter?.country || !filter.region || filter.region === 'all') return true;
    if (!place?.country || place.country !== filter.country || !place.regions?.length) return true;
    return place.regions.includes(filter.region);
}

export function trafficFilterOptions(country, data = globalThis.OpenSDRTmcData) {
    const regions = new Map();
    for (const table of data?.tables || (data ? [data] : [])) {
        if (table.country !== country) continue;
        for (const [code, name] of Object.entries(table.regions || {})) regions.set(`${table.table}:${code}`, name);
    }
    return [...regions].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, locale));
}

export function initTrafficFilter({ region }, initial, onChange, data = globalThis.OpenSDRTmcData) {
    const preferences = normalizeTrafficFilter(initial);
    let country = null;
    const current = () => ({ country: country || '', region: preferences.regions[country] || 'all' });
    function setService(service) {
        const received = tmcCountry(service, data);
        if (received === country) return;
        country = received;
        const options = trafficFilterOptions(country, data);
        if (preferences.regions[country] && !options.some(option => option.id === preferences.regions[country])) delete preferences.regions[country];
        region.replaceChildren(...[{ id: 'all', name: t('Alle Regionen') }, ...options].map(entry => {
            const option = region.ownerDocument.createElement('option');
            option.value = entry.id; option.textContent = entry.name;
            return option;
        }));
        region.value = current().region;
        region.disabled = !options.length;
        onChange(current(), false);
    }
    region.addEventListener('change', () => {
        if (!country || region.disabled) return;
        if (region.value === 'all') delete preferences.regions[country];
        else preferences.regions[country] = region.value;
        onChange(current(), true);
    });
    setService(null);
    return { value: () => ({ regions: { ...preferences.regions } }), setService };
}
