import { t } from './i18n.js';
import { normalizeAudioFilter, maxAudioFilters, verticalSlope } from './audio-filter.js';

export const maxFilterPresetBytes = 1024 * 1024;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const numeric = (value, key) => !Object.hasOwn(value, key) || Number.isFinite(value[key]);
const boolean = (value, key) => !Object.hasOwn(value, key) || typeof value[key] === 'boolean';

export function createFilterPreset(filter, now = new Date()) {
    return { format: 'opensdr-audio-filter', version: 1, savedAt: now.toISOString(), filter: normalizeAudioFilter(filter) };
}

export function parseFilterPreset(text) {
    if (new TextEncoder().encode(text).length > maxFilterPresetBytes) throw new Error(t('Die Sicherungsdatei ist zu groß (maximal 1 MB).'));
    let value;
    try { value = JSON.parse(text.replace(/^\uFEFF/, '')); }
    catch { throw new Error(t('Die Datei enthält kein gültiges JSON.')); }
    if (!record(value) || !['opensdr-audio-filter', 'opensdr-settings', 'websdr-settings'].includes(value.format)) throw new Error(t('Diese Datei enthält keine Filtereinstellungen.'));
    if (value.version !== 1) throw new Error(t('Diese Version der Sicherungsdatei wird nicht unterstützt.'));
    // Auch aus einer Gesamtsicherung ausschliesslich die Audiofilter uebernehmen.
    const filter = value.format === 'opensdr-audio-filter' ? value.filter : value.preferences?.audioFilter;
    const validEdge = edge => record(edge) && ['frequency', 'attenuation'].every(key => numeric(edge, key))
        && (edge.slope === verticalSlope || numeric(edge, 'slope')) && boolean(edge, 'enabled');
    const validBand = band => record(band) && ['filter', 'peak', 'notch'].includes(band.type)
        && ['id', 'frequency', 'bandwidth', 'slope', 'gain'].every(key => numeric(band, key)) && boolean(band, 'enabled');
    if (!record(filter) || !boolean(filter, 'bypass') || !numeric(filter, 'gain')
        || !['highpass', 'lowpass'].every(key => !Object.hasOwn(filter, key) || validEdge(filter[key]))
        || !Array.isArray(filter.bands) || filter.bands.length > maxAudioFilters || !filter.bands.every(validBand)) {
        throw new Error(t('Die Filterdatei enthält ungültige Parameter.'));
    }
    return normalizeAudioFilter(filter);
}

export function initAudioFilterFiles({ snapshot, restore, close, report }) {
    const input = document.getElementById('audio-filter-file'), load = document.getElementById('audio-filter-load');
    let loading = false;
    document.getElementById('audio-filter-save').addEventListener('click', () => {
        close();
        let url;
        try {
            const preset = createFilterPreset(snapshot());
            url = URL.createObjectURL(new Blob([JSON.stringify(preset, null, 2) + '\n'], { type: 'application/json' }));
            const link = document.createElement('a'); link.href = url;
            link.download = `opensdr-filter-${preset.savedAt.replace(/[:.]/g, '-')}.json`;
            document.body.append(link); link.click(); link.remove();
            report(t('Die Filtereinstellungen wurden zum Herunterladen bereitgestellt.'));
        } catch { report(t('Die Filtereinstellungen konnten nicht als Datei gesichert werden.'), true); }
        finally { if (url) setTimeout(() => URL.revokeObjectURL(url), 1000); }
    });
    load.addEventListener('click', () => {
        close(); if (loading) return;
        input.value = ''; input.click();
    });
    input.addEventListener('change', async () => {
        const file = input.files?.[0]; if (!file || loading) return;
        loading = true; load.disabled = true;
        try {
            if (file.size > maxFilterPresetBytes) throw new Error(t('Die Sicherungsdatei ist zu groß (maximal 1 MB).'));
            const filter = parseFilterPreset(await file.text());
            await restore(filter); report(t('Filtereinstellungen geladen.'));
        } catch (error) { report(error.message || t('Die Sicherungsdatei konnte nicht gelesen werden.'), true); }
        finally { loading = false; load.disabled = false; input.value = ''; }
    });
}
