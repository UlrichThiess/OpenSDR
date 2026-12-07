import { locale, t } from './i18n.js';
import { tmcCountries } from './tmc-tables.js';

export function normalizeTrafficFilter(value) {
    const country = typeof value?.country === 'string' && /^[A-Z]{2}$/.test(value.country) ? value.country : 'all';
    const region = country !== 'all' && typeof value?.region === 'string' && /^[1-9]\d?:[1-9]\d{0,4}$/.test(value.region)
        && Number(value.region.split(':')[0]) <= 63 && Number(value.region.split(':')[1]) < 64512 ? value.region : 'all';
    return { country, region, unlocated: typeof value?.unlocated === 'boolean' ? value.unlocated : true };
}

export function matchesTrafficFilter(entry, filter) {
    const place = entry.geography;
    if (!place?.country) return filter.unlocated;
    if (filter.country === 'all') return true;
    if (place.country !== filter.country) return false;
    if (filter.region === 'all') return true;
    if (!place.regions?.length) return filter.unlocated;
    return place.regions.includes(filter.region);
}

export function trafficFilterOptions(data = globalThis.OpenSDRTmcData) {
    const result = new Map(), names = new Intl.DisplayNames([locale], { type: 'region' });
    for (const country of tmcCountries) result.set(country, { id: country, name: names.of(country), regions: [] });
    for (const table of data?.tables || (data ? [data] : [])) {
        if (!/^[A-Z]{2}$/.test(table.country)) continue;
        if (!result.has(table.country)) result.set(table.country, { id: table.country, name: names.of(table.country), regions: [] });
        result.get(table.country).regions.push(...Object.entries(table.regions || {}).map(([code, name]) => ({ id: `${table.table}:${code}`, name })));
    }
    const sort = (a, b) => a.name.localeCompare(b.name, locale);
    return [...result.values()].map(country => ({ ...country, regions: country.regions.sort(sort) })).sort(sort);
}

export function initTrafficFilter({ country, region, unlocated }, initial, onChange, data = globalThis.OpenSDRTmcData) {
    const options = trafficFilterOptions(data);
    let value = normalizeTrafficFilter(initial);
    const fill = (element, entries, all) => {
        element.replaceChildren(...[{ id: 'all', name: all }, ...entries].map(entry => {
            const option = element.ownerDocument.createElement('option');
            option.value = entry.id; option.textContent = entry.name;
            return option;
        }));
    };
    fill(country, options, t('Alle Länder'));
    if (!options.some(option => option.id === value.country)) value.country = 'all';
    country.value = value.country;
    const regions = () => {
        const available = options.find(option => option.id === value.country)?.regions || [];
        fill(region, available, t('Alle Regionen'));
        if (!available.some(option => option.id === value.region)) value.region = 'all';
        region.value = value.region;
        region.disabled = !available.length;
    };
    regions(); unlocated.checked = value.unlocated;
    country.addEventListener('change', () => {
        value.country = country.value; value.region = 'all'; regions(); onChange({ ...value });
    });
    region.addEventListener('change', () => { value.region = region.value; onChange({ ...value }); });
    unlocated.addEventListener('change', () => { value.unlocated = unlocated.checked; onChange({ ...value }); });
    onChange({ ...value });
    return { value: () => ({ ...value }) };
}
