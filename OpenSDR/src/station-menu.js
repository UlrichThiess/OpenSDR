// Die virtuelle Liste ersetzt Zeilen beim Scrollen. Nur am Container lauschen
// und die Senderdaten bereits beim Oeffnen des Menues festhalten.
export function initStationMenu(list, menu, search, rowFor, saveFavorite) {
    const doc = list.ownerDocument, win = doc.defaultView;
    const [action, favorite] = menu.querySelectorAll('button');
    let origin, station;
    function close(restore = false) {
        if (menu.hidden) return;
        menu.hidden = true;
        if (restore && origin?.isConnected) origin.focus({ preventScroll:true });
        origin = station = null;
    }
    function open(event, keyboard = false) {
        const row = event.target.closest('.station-row');
        const item = row && rowFor(row);
        if (!item?.station?.trim()) return;
        event.preventDefault();
        event.stopPropagation();
        station = item;
        origin = event.target.closest('button, a') || row.querySelector('button');
        const rect = row.getBoundingClientRect();
        const atRow = keyboard || (!event.clientX && !event.clientY);
        const x = atRow ? rect.left + 12 : event.clientX;
        const y = atRow ? rect.top + 12 : event.clientY;
        menu.hidden = false;
        menu.style.left = Math.max(8, Math.min(x, win.innerWidth - menu.offsetWidth - 8)) + 'px';
        menu.style.top = Math.max(8, Math.min(y, win.innerHeight - menu.offsetHeight - 8)) + 'px';
        action.focus({ preventScroll:true });
    }
    list.addEventListener('contextmenu', event => open(event));
    list.addEventListener('keydown', event => {
        if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) open(event, true);
    });
    action.addEventListener('click', () => {
        if (menu.hidden) return;
        search.value = station.station.trim();
        close();
        search.dispatchEvent(new Event('input', { bubbles:true }));
        search.focus({ preventScroll:true });
        search.select();
    });
    favorite.addEventListener('click', () => {
        if (menu.hidden) return;
        const item = station;
        close(true);
        saveFavorite(item);
    });
    menu.addEventListener('keydown', event => {
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
            event.preventDefault();
            event.stopPropagation();
            const first = event.key === 'Home' || (event.key !== 'End' && doc.activeElement === favorite);
            (first ? action : favorite).focus({ preventScroll:true });
            return;
        }
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            close(true);
        } else if (event.key === 'Tab') close(true);
    });
    const outside = event => { if (!menu.hidden && !menu.contains(event.target)) close(); };
    doc.addEventListener('pointerdown', outside, true);
    doc.addEventListener('focusin', outside);
    doc.addEventListener('scroll', outside, true);
    win.addEventListener('resize', () => close());
    win.addEventListener('blur', () => close());
}
