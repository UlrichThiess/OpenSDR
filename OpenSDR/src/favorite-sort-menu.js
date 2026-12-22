import { initContextMenu } from './context-menu.js';

export function initFavoriteSortMenu(area, menu, onSort, { includeItems = false } = {}) {
    const buttons = [...menu.querySelectorAll('[data-sort]')];
    const origin = area.querySelector('.preset-list');
    return initContextMenu(area, menu, buttons, button => onSort(button.dataset.sort), {
        origin,
        // Rechtsklick auf einen Favoriten oeffnet weiterhin dessen Bearbeitung.
        accepts: target => !target.closest('.preset, button, a, input, select, textarea') ||
            (includeItems && target.closest('.preset'))
    });
}
