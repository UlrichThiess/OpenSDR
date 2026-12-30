import { stationDefaults, stationReceiverKey } from './station-profiles.js';
import { wireMapShortcut } from './ui-shortcuts.js';
import { initFocusInstall } from './focus-extension.js';
import { fitSettingsMenu } from './menu-position.js';
import { updateReceiverProfile } from './receiver-profiles.js';
import { t } from './i18n.js';
import { normalizePreferences, preferencesKey, migratePlotControls, migrateDisplayControls } from './preferences.js';
import { normalizeLayout, migrateRfLayout, layoutKey } from './layout.js';
import { normalizeFavorites } from './favorites.js';
import { normalizeRdsHistory, rdsHistoryKey, rdsFields, historyStationName } from './rds-history.js';
import { storeLocalSettings } from './settings-storage.js';

export const maxBackupBytes = 1024 * 1024;
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const zones = ['top', 'left', 'main', 'side', 'bottom'];

export function createBackup({ preferences, layout, favorites, rdsHistory }, now = new Date()) {
    return { format: 'opensdr-settings', version: 1, savedAt: now.toISOString(),
        preferences: normalizePreferences(preferences, now), layout: normalizeLayout(layout), favorites: normalizeFavorites(favorites),
        rdsHistory: normalizeRdsHistory(rdsHistory) };
}

export function parseBackup(text, current, now = new Date()) {
    if (text.length > maxBackupBytes) throw new Error(t('Die Sicherungsdatei ist zu groß (maximal 1 MB).'));
    let value;
    try { value = JSON.parse(text.replace(/^\uFEFF/, '')); }
    catch { throw new Error(t('Die Datei enthält kein gültiges JSON.')); }
    if (!record(value) || (Object.hasOwn(value, 'format') && !['opensdr-settings', 'websdr-settings'].includes(value.format))) throw new Error(t('Diese Datei ist keine OpenSDR-Einstellungssicherung.'));
    if (Object.hasOwn(value, 'version') && value.version !== 1) throw new Error(t('Diese Version der Sicherungsdatei wird nicht unterstützt.'));
    const has = (object, key) => Object.hasOwn(object, key);
    const validObject = (object, key) => !has(object, key) || record(object[key]);
    if (!validObject(value, 'preferences') || !validObject(value, 'layout') || (has(value, 'favorites') && !Array.isArray(value.favorites))) throw new Error(t('Die Sicherungsdatei enthält ungültige Parameter.'));
    if (has(value, 'rdsHistory')) {
        if (!record(value.rdsHistory) || !Array.isArray(value.rdsHistory.stations)
            || !value.rdsHistory.stations.every(station => record(station) && historyStationName(station)
                && validObject(station, 'records') && validObject(station, 'frequencyPis')
                && (!has(station, 'frequencies') || Array.isArray(station.frequencies))
                && rdsFields.every(field => !has(station.records ?? {}, field) || Array.isArray(station.records[field])))) throw new Error(t('Die Sicherungsdatei enthält ungültige Parameter.'));
        if (value.rdsHistory.version !== 1) throw new Error(t('Diese Version der Sicherungsdatei wird nicht unterstützt.'));
    }
    const preferences = value.preferences ?? {};
    let layout = value.layout ?? {};
    if (!['controls', 'scope', 'details', 'dvbChannels', 'dabChannels', 'trafficFilter', 'rc28', 'audioFilter', 'receiverProfiles', 'kiwiProfiles', 'stationProfiles', 'adsbSort'].every(key => validObject(preferences, key))
        || !['heights', 'collapsed'].every(key => validObject(layout, key))
        || !zones.every(zone => !has(layout, zone) || (Array.isArray(layout[zone]) && layout[zone].every(id => typeof id === 'string')))) throw new Error(t('Die Sicherungsdatei enthält ungültige Parameter.'));
    if (has(preferences, 'kiwiSelection') && preferences.kiwiSelection !== null && !record(preferences.kiwiSelection)) throw new Error(t('Die Sicherungsdatei enthält ungültige Parameter.'));
    if (preferences.kiwiProfiles && Object.values(preferences.kiwiProfiles).some(modes =>
        !record(modes) || Object.values(modes).some(settings => !record(settings)))) throw new Error(t('Die Sicherungsdatei enthält ungültige Parameter.'));
    if (preferences.receiverProfiles && (!validObject(preferences.receiverProfiles, 'devices')
        || Object.values(preferences.receiverProfiles.devices ?? {}).some(profile => !record(profile) || !validObject(profile, 'controls') || !validObject(profile, 'bandwidths')))) throw new Error(t('Die Sicherungsdatei enthält ungültige Parameter.'));
    if (has(preferences, 'version') && preferences.version !== 1) throw new Error(t('Diese Version der Sicherungsdatei wird nicht unterstützt.'));
    layout = migrateRfLayout(layout);
    const base = createBackup(current, now);
    const mergedPreferences = { ...base.preferences, ...preferences };
    for (const key of ['controls', 'scope', 'details', 'dvbChannels', 'dabChannels', 'trafficFilter', 'rc28']) mergedPreferences[key] = { ...base.preferences[key], ...preferences[key] };
    if (has(preferences, 'audioFilterFavorites') && (!Array.isArray(preferences.audioFilterFavorites)
        || preferences.audioFilterFavorites.some(row => !record(row) || typeof row.name !== 'string' || !row.name.trim() || !record(row.filter)
            || !['highpass', 'lowpass'].every(key => validObject(row.filter, key))
            || (has(row.filter, 'bands') && !Array.isArray(row.filter.bands))))) {
        throw new Error(t('Die Sicherungsdatei enthält ungültige Parameter.'));
    }
    if (preferences.audioFilter) {
        if (!['highpass', 'lowpass'].every(key => validObject(preferences.audioFilter, key))
            || (has(preferences.audioFilter, 'bands') && !Array.isArray(preferences.audioFilter.bands))) throw new Error(t('Die Sicherungsdatei enthält ungültige Parameter.'));
        mergedPreferences.audioFilter = { ...base.preferences.audioFilter, ...preferences.audioFilter };
        for (const edge of ['highpass', 'lowpass']) mergedPreferences.audioFilter[edge] = { ...base.preferences.audioFilter[edge], ...preferences.audioFilter[edge] };
    }
    const controls = migrateDisplayControls(preferences.controls ?? {});
    mergedPreferences.controls = { ...base.preferences.controls, ...controls };
    // Alte Kiwi-Zoomwerte beziehen sich auch beim Import auf 96 kHz.
    if (typeof controls.source === 'string' && controls.source.startsWith('kiwi:') &&
        has(controls, 'zoom') && !has(preferences, 'kiwiWaterfallHz')) delete mergedPreferences.kiwiWaterfallHz;
    // Fruehere vollstaendige Exporte liessen offene Fenster und automatische
    // Hoehen weg. Nur diese eindeutig vollstaendigen Dateien vervollstaendigen;
    // bei Teilsicherungen bedeuten fehlende Angaben weiterhin keine Aenderung.
    const fullLayout = has(value, 'format') && value.version === 1 && typeof value.savedAt === 'string'
        && Number.isFinite(Date.parse(value.savedAt)) && has(value, 'preferences') && has(value, 'favorites')
        && ['width', 'leftWidth', 'heights', 'collapsed', ...zones].every(key => has(layout, key));
    if (!has(preferences, 'receiverProfiles')) {
        if (fullLayout) mergedPreferences.receiverProfiles = {};
        else if (mergedPreferences.receiverProfiles.selected) updateReceiverProfile(mergedPreferences.receiverProfiles, mergedPreferences.receiverProfiles.selected, controls, mergedPreferences.mode);
    }
    const savedLayout = fullLayout ? normalizeLayout(layout) : layout;
    if (!has(preferences, 'stationProfiles')) {
        if (fullLayout) mergedPreferences.stationProfiles = {};
        else if (has(preferences,'followNow') || Object.keys(stationDefaults).some(id=>has(controls,id))) {
            // Teilsicherungen mit den bisherigen Einzelfeldern auch im aktiven Profil anwenden.
            const key = stationReceiverKey(mergedPreferences.controls, mergedPreferences.receiverProfiles.selected);
            const view = mergedPreferences.stationProfiles.devices[key];
            if (view) {
                Object.assign(view.controls,controls);
                if (has(preferences,'followNow')) view.followNow = preferences.followNow;
                if (has(controls,'station-search')) delete view.before;
            }
        }
    }
    mergedPreferences.adsbSort = fullLayout ? preferences.adsbSort ?? {} :
        { ...base.preferences.adsbSort, ...preferences.adsbSort };
    if (fullLayout && !has(preferences, 'kiwiProfiles')) mergedPreferences.kiwiProfiles = {};
    if (fullLayout && !has(preferences, 'audioFilterFavorites')) mergedPreferences.audioFilterFavorites = [];
    if (fullLayout && !has(preferences, 'audioFilterFavoriteSort')) mergedPreferences.audioFilterFavoriteSort = 'manual';
    // Alte vollstaendige Sicherungen hatten noch keine Audiofilter.
    if (fullLayout && !has(preferences, 'audioFilter')) mergedPreferences.audioFilter = undefined;
    else if (fullLayout && !has(preferences.audioFilter, 'gain')) mergedPreferences.audioFilter.gain = 0;
    if (fullLayout) mergedPreferences.controls = { ...mergedPreferences.controls, ...migratePlotControls(controls) };
    const mergedLayout = { ...base.layout, ...layout, heights: { ...base.layout.heights, ...savedLayout.heights }, collapsed: { ...base.layout.collapsed, ...savedLayout.collapsed } };
    // Nur aufgefuehrte Fenster umsetzen; fehlende Fenster behalten ihre Spalte/Reihenfolge.
    const moved = new Set(zones.flatMap(zone => layout[zone] ?? []));
    for (const zone of zones) mergedLayout[zone] = [...(layout[zone] ?? []), ...base.layout[zone].filter(id => !moved.has(id))];
    return createBackup({ preferences: mergedPreferences, layout: mergedLayout, favorites: has(value, 'favorites') ? value.favorites : base.favorites,
        rdsHistory: has(value, 'rdsHistory') ? value.rdsHistory : base.rdsHistory }, now);
}

export function storeBackup(backup, storage = globalThis.localStorage) {
    const entries = [[preferencesKey, backup.preferences], [layoutKey, backup.layout], ['websdr-presets', backup.favorites], [rdsHistoryKey, backup.rdsHistory]];
    try {
        storeLocalSettings(entries, storage);
    } catch {
        throw new Error(t('Die Einstellungen konnten nicht lokal gespeichert werden. Laden wurde abgebrochen.'));
    }
}

export function initSettingsMenu({ snapshot, restore, resetLayout, report, openMuf }) {
    const button = document.getElementById('settings-button');
    const menu = document.getElementById('settings-menu');
    const wrapper = button.parentElement;
    const input = document.getElementById('settings-file');
    const items = () => [...menu.querySelectorAll('select, input, button')].filter(item => !item.disabled && item.type !== 'hidden' && !item.closest?.('[hidden]'));
    const position = fitSettingsMenu(button, menu);
    let loading = false;
    const close = (focus = false) => {
        menu.hidden = true; button.setAttribute('aria-expanded', 'false');
        if (focus) button.focus();
    };
    const checkFocus = initFocusInstall(() => close(true));
    const open = (index = 0) => {
        checkFocus();
        menu.hidden = false; position(); button.setAttribute('aria-expanded', 'true'); items().at(index)?.focus();
    };
    button.addEventListener('click', () => { if (menu.hidden) open(); else close(true); });
    button.addEventListener('keydown', (event) => {
        if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
        event.preventDefault(); open(event.key === 'ArrowUp' ? -1 : 0);
    });
    wrapper.addEventListener('keydown', (event) => {
        if (menu.hidden) return;
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); }
        // Pfeiltasten im nativen Dropdown aendern die Quelle; Tab folgt den Feldern.
        else if (event.target !== button && event.target.tagName !== 'SELECT' && !['text', 'number'].includes(event.target.type) && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
            event.preventDefault();
            const enabled = items(), index = enabled.indexOf(document.activeElement);
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? enabled.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + enabled.length) % enabled.length;
            enabled[next]?.focus();
        }
    });
    document.addEventListener('pointerdown', (event) => { if (!wrapper.contains(event.target)) close(); });
    wrapper.addEventListener('focusout', (event) => { if (!wrapper.contains(event.relatedTarget)) close(); });
    window.addEventListener('blur', () => close());

    const showMap = restore => {
        close(true);
        openMuf(button,restore);
    };
    document.getElementById('settings-muf').addEventListener('click', () => showMap(false));
    wireMapShortcut(() => showMap(true));
    document.getElementById('settings-reset-layout').addEventListener('click', () => {
        close(true);
        if (!loading) resetLayout();
    });
    document.getElementById('settings-reset-all').addEventListener('click', async () => {
        close(true);
        if (loading || !window.confirm(t('Alle Einstellungen, das Layout, die Favoriten und die RDS-Verläufe zurücksetzen?'))) return;
        loading = true; button.disabled = true;
        try { await restore(createBackup({})); }
        catch { report(t('Zurücksetzen konnte nicht gespeichert werden. Die bisherigen Einstellungen bleiben erhalten.'), true); }
        finally { loading = false; button.disabled = false; }
    });

    document.getElementById('settings-save').addEventListener('click', () => {
        close(true);
        try {
            const backup = createBackup(snapshot());
            const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2) + '\n'], { type: 'application/json' }));
            const link = document.createElement('a');
            link.href = url; link.download = `opensdr-settings-${backup.savedAt.replace(/[:.]/g, '-')}.json`;
            document.body.append(link); link.click(); link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            report(t('Die Sicherung wurde zum Herunterladen bereitgestellt.'));
        } catch { report(t('Die Einstellungen konnten nicht als Datei gesichert werden.'), true); }
    });
    document.getElementById('settings-load').addEventListener('click', () => {
        close(true);
        if (loading) return;
        input.value = ''; input.click();
    });
    input.addEventListener('change', async () => {
        const file = input.files?.[0];
        if (!file || loading) return;
        loading = true; button.disabled = true;
        try {
            if (file.size > maxBackupBytes) throw new Error(t('Die Sicherungsdatei ist zu groß (maximal 1 MB).'));
            const text = await file.text();
            const current = createBackup(snapshot());
            const backup = parseBackup(text, current);
            const supplied = JSON.parse(text.replace(/^\uFEFF/, ''));
            // Eine ausdruecklich geladene Sicherung gilt auch dann verbindlich,
            // wenn die laufende Ansicht scheinbar schon dieselben Werte zeigt.
            if (!['preferences', 'layout', 'favorites', 'rdsHistory'].some(key => Object.hasOwn(supplied, key))) {
                report(t('Keine Änderungen: Fehlende oder unbekannte Parameter bleiben unverändert.'));
                return;
            }
            await restore(backup);
        } catch (error) { report(error.message || t('Die Sicherungsdatei konnte nicht gelesen werden.'), true); }
        finally { loading = false; button.disabled = false; input.value = ''; }
    });
}
