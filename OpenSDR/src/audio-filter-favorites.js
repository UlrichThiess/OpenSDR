import { byId } from './workspace.js';
import { t } from './i18n.js';
import { initFavorites, sortFavorites } from './favorites.js';
import { initFavoriteSortMenu } from './favorite-sort-menu.js';
import { normalizeAudioFilter } from './audio-filter.js';
import { normalizeAudioFilterFavorites, saveAudioFilterFavorite, fixedAudioFilterFavorites, ft8Passband, stanagPassband, hfdlPassband, aprsPassband, navtexPassband, dgnssPassband, dcfPassband, sstvPassband, wfaxPassband, rttyPassband, audioFilterFavoriteDetails } from './audio-filter-presets.js';
import { panelMinHeight } from './layout.js';

export function initAudioFilterFavorites({ initial, initialSort, snapshotFilter, restoreFilter, close, onChange, onGrow, onMinimum = () => {} }) {
    const $ = id => byId(`audio-filter-${id}`);
    const list = $('presets'), region = $('favorites'), panel = list.closest('.dock-panel');
    const dialog = $('favorite-dialog'), form = $('favorite-form'), name = $('favorite-name');
    let fixed = fixedAudioFilterFavorites(), previousFilter, shiftHz;
    let items = normalizeAudioFilterFavorites(initial), sort = initialSort === 'name' ? 'name' : 'manual';
    let editing = null, draft, previousHeight = 0, initialized = false, previousOpen = region.open;
    const visible = () => sortFavorites([...fixed, ...items], sort);
    const signature = value => JSON.stringify(normalizeAudioFilter(value));
    const isActive = row => !!row && signature({ ...row.filter, bypass: false }) === signature(snapshotFilter());
    const grow = () => {
        if (panel.classList.contains('is-collapsed')) return;
        const height = region.getBoundingClientRect().height + 7;
        const extra = initialized ? height - previousHeight : panelMinHeight('audio') + height - panel.getBoundingClientRect().height;
        const collapsed = initialized && previousOpen && !region.open;
        previousHeight = height; previousOpen = region.open; initialized = true;
        // Beim Zuklappen erst die Mindesthoehe senken, dann den Platz der Liste freigeben.
        // Aufklappen vergroessert vor der neuen Mindesthoehe, ohne doppelt zu wachsen.
        if (collapsed && extra < 0) { onMinimum(panelMinHeight('audio') + height); onGrow(extra); return; }
        if (extra > 0) onGrow(extra);
        onMinimum(panelMinHeight('audio') + height);
    };
    const open = index => {
        const row = Number.isInteger(index) ? visible()[index] : null;
        if (row && fixed.includes(row)) return;
        close(); editing = row ? items.indexOf(row) : null;
        draft = normalizeAudioFilter(editing === null ? snapshotFilter() : items[editing].filter);
        let next = 1; while (items.some(row => row.name === `${t('Filter')} ${next}`)) next++;
        name.value = editing === null ? `${t('Filter')} ${next}` : items[editing].name;
        name.setCustomValidity('');
        $('favorite-title').textContent = editing === null ? t('Filterfavorit sichern') : t('Favorit bearbeiten');
        dialog.showModal(); name.focus(); name.select();
    };
    const render = initFavorites(list, {
        getItems: visible, getSort: () => sort, label: row => row.name, details: audioFilterFavoriteDetails,
        isMutable: row => !fixed.includes(row), contextEdit: true,
        isActive,
        fallbackFocus: () => $('graph'), onRender: grow,
        onChange: (rows, reordered) => {
            items = normalizeAudioFilterFavorites(rows.filter(row => !fixed.includes(row)));
            if (reordered) sort = 'manual';
            onChange();
        },
        onSelect: row => {
            restoreFilter({ ...row.filter, bypass: isActive(row) });
            render.refreshActive();
        },
        onEdit: open
    });
    initFavoriteSortMenu(region, $('sort-menu'), by => { sort = by; render(); onChange(); });
    region.addEventListener('toggle', () => { grow(); onChange(); });
    $('save').addEventListener('click', () => open());
    name.addEventListener('input', () => name.setCustomValidity(''));
    form.addEventListener('submit', event => {
        event.preventDefault();
        if (event.submitter?.value === 'cancel') { dialog.close(); return; }
        try {
            if (fixed.some(row => row.name.toLowerCase() === name.value.trim().toLowerCase())) throw new Error(t('Ein Filterfavorit mit diesem Namen ist bereits vorhanden.'));
            items = saveAudioFilterFavorite(items, name.value, draft, editing);
            render(); onChange(); dialog.close();
        } catch (error) { name.setCustomValidity(error.message); name.reportValidity(); }
    });
    dialog.addEventListener('close', () => $('graph').focus({ preventScroll: true }));
    const observer = new ResizeObserver(grow); observer.observe(region);
    render();
    return { snapshot: () => normalizeAudioFilterFavorites(items), sort: () => sort, refreshActive: render.refreshActive,
        savedFilter: () => previousFilter || snapshotFilter(),
        setDecoder(mode) {
            if (mode) {
                previousFilter ??= snapshotFilter();
                const band = mode === 'STANAG' ? stanagPassband : mode === 'HFDL' ? hfdlPassband : mode === 'APRS' ? aprsPassband : mode === 'NAVTEX' ? navtexPassband : mode === 'DGNSS' ? dgnssPassband : mode === 'DCF77' ? dcfPassband : mode === 'WFAX' ? wfaxPassband : mode === 'SSTV' ? sstvPassband : ft8Passband;
                restoreFilter(band().filter);
            } else if (previousFilter) {
                const restored = previousFilter;
                previousFilter = undefined;
                restoreFilter(restored);
            }
        },
        setRtty(profile, filter) {
            if (shiftHz === profile?.shiftHz) {
                if (profile && filter) restoreFilter(filter);
                return;
            }
            shiftHz = profile?.shiftHz;
            fixed = fixedAudioFilterFavorites(profile);
            if (profile) {
                previousFilter ??= snapshotFilter();
                restoreFilter(filter ?? rttyPassband(profile).filter);
            } else {
                const restored = previousFilter;
                previousFilter = undefined;
                restoreFilter(restored);
            }
            render();
        },
        collapse() {
            // Der Layout-Reset legt die Fensterhoehe selbst fest.
            previousOpen = false;
            region.open = false;
        }
    };
}
