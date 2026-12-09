import { t } from './i18n.js';
import { initFavorites } from './favorites.js';
import { normalizeAudioFilter } from './audio-filter.js';
import { normalizeAudioFilterFavorites, saveAudioFilterFavorite, parseFilterPreset, maxFilterPresetBytes } from './audio-filter-presets.js';
import { panelMinHeight } from './layout.js';

export function initAudioFilterFavorites({ initial, snapshotFilter, restoreFilter, close, onChange, onGrow, report }) {
    const $ = id => document.getElementById(`audio-filter-${id}`);
    const list = $('presets'), region = $('favorites'), panel = list.closest('.dock-panel');
    const dialog = $('favorite-dialog'), form = $('favorite-form'), name = $('favorite-name');
    const file = $('file'), load = $('load');
    let items = normalizeAudioFilterFavorites(initial), editing = null, draft, loading = false, previousHeight = 0, initialized = false;
    const signature = value => JSON.stringify(normalizeAudioFilter(value));
    const grow = () => {
        region.hidden = !items.length;
        if (panel.classList.contains('is-collapsed')) return;
        const height = items.length ? region.getBoundingClientRect().height + 7 : 0;
        const extra = initialized ? height - previousHeight : panelMinHeight('audio') + height - panel.getBoundingClientRect().height;
        previousHeight = height; initialized = true;
        if (extra > 0) onGrow(extra);
    };
    const open = index => {
        close(); editing = Number.isInteger(index) ? index : null;
        draft = normalizeAudioFilter(editing === null ? snapshotFilter() : items[editing].filter);
        let next = 1; while (items.some(row => row.name === `${t('Filter')} ${next}`)) next++;
        name.value = editing === null ? `${t('Filter')} ${next}` : items[editing].name;
        name.setCustomValidity('');
        $('favorite-title').textContent = editing === null ? t('Filterfavorit sichern') : t('Favorit bearbeiten');
        dialog.showModal(); name.focus(); name.select();
    };
    const render = initFavorites(list, {
        getItems: () => items, label: row => row.name, details: row => row.name,
        isActive: row => !!row && signature(row.filter) === signature(snapshotFilter()),
        fallbackFocus: () => $('button'), onRender: grow,
        onChange: rows => { items = normalizeAudioFilterFavorites(rows); onChange(); },
        onSelect: row => { restoreFilter(row.filter); render.refreshActive(); }, onEdit: open
    });
    $('save').addEventListener('click', () => open());
    name.addEventListener('input', () => name.setCustomValidity(''));
    form.addEventListener('submit', event => {
        event.preventDefault();
        if (event.submitter?.value === 'cancel') { dialog.close(); return; }
        try {
            items = saveAudioFilterFavorite(items, name.value, draft, editing);
            render(); onChange(); dialog.close();
        } catch (error) { name.setCustomValidity(error.message); name.reportValidity(); }
    });
    dialog.addEventListener('close', () => $('button').focus({ preventScroll: true }));
    // Bereits vorhandene Filterdateien lassen sich weiter als Favorit importieren.
    load.addEventListener('click', () => { close(); if (!loading) { file.value = ''; file.click(); } });
    file.addEventListener('change', async () => {
        const selected = file.files?.[0]; if (!selected || loading) return;
        loading = true; load.disabled = true;
        try {
            if (selected.size > maxFilterPresetBytes) throw new Error(t('Die Sicherungsdatei ist zu groß (maximal 1 MB).'));
            const filter = parseFilterPreset(await selected.text());
            const label = (selected.name || t('Filter')).replace(/\.json$/i, '').trim() || t('Filter');
            items = saveAudioFilterFavorite(items, label, filter);
            render(); restoreFilter(filter); onChange(); report(t('Filtereinstellungen geladen.'));
        } catch (error) { report(error.message || t('Die Sicherungsdatei konnte nicht gelesen werden.'), true); }
        finally { loading = false; load.disabled = false; file.value = ''; }
    });
    const observer = new ResizeObserver(grow); observer.observe(region);
    render();
    return { snapshot: () => normalizeAudioFilterFavorites(items), refreshActive: render.refreshActive };
}
