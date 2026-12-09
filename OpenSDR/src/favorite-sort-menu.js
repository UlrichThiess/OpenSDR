export function initFavoriteSortMenu(area, menu, onSort, { includeItems = false } = {}) {
    const buttons = [...menu.querySelectorAll('[data-sort]')];
    const origin = area.querySelector('.preset-list');
    origin.tabIndex = 0;
    origin.setAttribute('aria-haspopup', 'menu'); origin.setAttribute('aria-controls', menu.id);
    const close = (restoreFocus = false) => {
        if (menu.hidden) return;
        menu.hidden = true;
        if (restoreFocus) origin.focus({ preventScroll: true });
    };
    menu.querySelector('.plot-menu-close').addEventListener('click', () => close(true));
    const open = (event, keyboard = false) => {
        // Rechtsklick auf einen Favoriten oeffnet weiterhin dessen Bearbeitung.
        if (event.target.closest('.preset, button, a, input, select, textarea') && !(includeItems && event.target.closest('.preset'))) { close(); return; }
        event.preventDefault(); event.stopPropagation();
        menu.hidden = false;
        const rect = origin.getBoundingClientRect();
        const x = keyboard || (!event.clientX && !event.clientY) ? rect.left + 12 : event.clientX;
        const y = keyboard || (!event.clientX && !event.clientY) ? rect.top + 12 : event.clientY;
        menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - menu.offsetWidth - 8))}px`;
        menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - menu.offsetHeight - 8))}px`;
        buttons[0].focus({ preventScroll: true });
    };
    area.addEventListener('contextmenu', event => open(event));
    area.addEventListener('keydown', event => {
        if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) open(event, true);
    });
    buttons.forEach(button => button.addEventListener('click', () => { if (!menu.hidden) { onSort(button.dataset.sort); close(true); } }));
    menu.addEventListener('keydown', event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); return; }
        if (event.key === 'Tab') { close(true); return; }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const current = Math.max(0, buttons.indexOf(document.activeElement));
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
            : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next].focus({ preventScroll: true });
    });
    document.addEventListener('pointerdown', event => { if (!menu.contains(event.target)) close(); });
    document.addEventListener('focusin', event => { if (!menu.contains(event.target)) close(); });
    document.addEventListener('scroll', event => { if (!menu.contains(event.target)) close(); }, true);
    document.addEventListener('visibilitychange', () => { if (document.hidden) close(); });
    window.addEventListener('resize', () => close()); window.addEventListener('blur', () => close());
    return { close };
}
