import { moveOverlay, workspaceOn } from './workspace.js';
// Gemeinsame Bedienung fuer die Kontextmenues der Favoriten und RTTY-Ausgabe.
export function initContextMenu(area, menu, buttons, onSelect, { origin = area, accepts = () => true } = {}) {
    origin.tabIndex = 0;
    origin.setAttribute('aria-haspopup', 'menu'); origin.setAttribute('aria-controls', menu.id);
    const close = (restoreFocus = false) => {
        if (menu.hidden) return;
        menu.hidden = true;
        if (restoreFocus) origin.focus({ preventScroll: true });
    };
    menu.querySelector('.plot-menu-close')?.addEventListener('click', () => close(true));
    const open = (event, keyboard = false) => {
        if (!accepts(event.target)) { close(); return; }
        event.preventDefault(); event.stopPropagation();
        moveOverlay(menu,origin);
        const view = origin.ownerDocument?.defaultView || window;
        menu.hidden = false;
        const rect = origin.getBoundingClientRect();
        const x = keyboard || (!event.clientX && !event.clientY) ? rect.left + 12 : event.clientX;
        const y = keyboard || (!event.clientX && !event.clientY) ? rect.top + 12 : event.clientY;
        menu.style.left = `${Math.max(8, Math.min(x, view.innerWidth - menu.offsetWidth - 8))}px`;
        menu.style.top = `${Math.max(8, Math.min(y, view.innerHeight - menu.offsetHeight - 8))}px`;
        (buttons.find(button => !button.disabled) || menu).focus({ preventScroll: true });
    };
    area.addEventListener('contextmenu', event => open(event));
    area.addEventListener('keydown', event => {
        if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) open(event, true);
    });
    buttons.forEach(button => button.addEventListener('click', event => {
        if (menu.hidden || button.disabled) return;
        close(true);
        onSelect(button, event);
    }));
    menu.addEventListener('keydown', event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); return; }
        if (event.key === 'Tab') { close(true); return; }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const current = Math.max(0, buttons.indexOf((menu.ownerDocument || document).activeElement));
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
            : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next].focus({ preventScroll: true });
    });
    workspaceOn(document,'pointerdown', event => { if (!menu.contains(event.target)) close(); });
    workspaceOn(document,'focusin', event => { if (!menu.contains(event.target)) close(); });
    // Die RTTY-Ausgabe scrollt beim Empfang laufend weiter.
    workspaceOn(document,'scroll', event => { if (event.target !== area && !menu.contains(event.target)) close(); }, true);
    workspaceOn(document,'visibilitychange', () => { if ((menu.ownerDocument || document).hidden) close(); });
    workspaceOn(window,'resize', () => close()); workspaceOn(window,'blur', () => close());
    return { close };
}
