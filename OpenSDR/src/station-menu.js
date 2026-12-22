import { radioFrequency } from './frequency.js';
import { t } from './i18n.js';
import { repeaterChoices, repeaterInputLabel, repeaterPreset, repeaterStatus } from './repeaters.js';

// Die virtuelle Liste ersetzt Zeilen beim Scrollen. Nur am Container lauschen
// und die Senderdaten bereits beim Oeffnen des Menues festhalten.
export function initStationMenu(list, menu, search, rowFor, saveFavorite, tune, selected = () => null) {
    const doc = list.ownerDocument, win = doc.defaultView;
    const [action, favorite] = menu.querySelectorAll('button');
    const buttons = [action, favorite];
    let origin, station;
    function addFrequency(label, preset) {
        const button = doc.createElement('button');
        button.type = 'button';
        button.setAttribute('role','menuitem');
        button.textContent = label;
        button.addEventListener('click', () => {
            close(true);
            tune(preset);
        });
        buttons.push(button);
        menu.append(button);
    }
    function close(restore = false) {
        if (menu.hidden) return;
        menu.hidden = true;
        for (const button of buttons.splice(2)) button.remove();
        if (restore && origin?.isConnected) origin.focus({ preventScroll:true });
        origin = station = null;
    }
    function open(event, keyboard = false) {
        const row = event.target.closest('.station-row');
        const item = row && rowFor(row);
        if (!item?.station?.trim()) return;
        event.preventDefault();
        event.stopPropagation();
        close();
        station = item;
        const choices = item.repeater && repeaterChoices(item);
        if (choices?.length) {
            const current = selected();
            if (current?.outputHz === Math.round(item.khz * 1000) && current.station === item.station &&
                current.country === item.country && current.inputHz === Math.round(current.khz * 1000)) {
                addFrequency(t('Ausgabe') + ' ' + radioFrequency(current.outputHz), repeaterPreset(item,current.inputHz,false));
            }
            for (const hz of choices) {
                const label = [repeaterInputLabel(item,hz), repeaterStatus(item)].filter(Boolean).join(' · ');
                addFrequency(label, repeaterPreset(item,hz));
            }
        }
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
            const step = event.key === 'ArrowDown' ? 1 : -1;
            const index = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
                (buttons.indexOf(doc.activeElement) + step + buttons.length) % buttons.length;
            buttons[index].focus({ preventScroll:true });
            return;
        }
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            close(true);
        } else if (event.key === 'Tab') close(true);
    });
    const outside = event => { if (!menu.hidden && !menu.contains(event.target)) close(); };
    doc.addEventListener('pointermove', event => {
        if (menu.hidden || event.pointerType !== 'mouse' || menu.contains(event.target)) return;
        // Abstand zur naechsten Kante bzw. Ecke des sichtbaren Menues.
        const rect = menu.getBoundingClientRect();
        const dx = Math.max(rect.left - event.clientX, 0, event.clientX - rect.right);
        const dy = Math.max(rect.top - event.clientY, 0, event.clientY - rect.bottom);
        if (Math.hypot(dx, dy) >= action.getBoundingClientRect().height) close();
    }, { capture: true, passive: true });
    doc.addEventListener('pointerdown', outside, true);
    doc.addEventListener('focusin', outside);
    doc.addEventListener('scroll', outside, true);
    win.addEventListener('resize', () => close());
    win.addEventListener('blur', () => close());
}
