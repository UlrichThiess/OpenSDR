import { moveOverlay, workspaceOn } from './workspace.js';
import { radioFrequency } from './frequency.js';
import { t } from './i18n.js';
import { repeaterChoices, repeaterInputLabel, repeaterPreset, repeaterStatus } from './repeaters.js';

// Die virtuelle Liste ersetzt Zeilen beim Scrollen. Nur am Container lauschen
// und die Senderdaten bereits beim Oeffnen des Menues festhalten.
export function initStationMenu(list, menu, search, rowFor, saveFavorite, tune, selected = () => null, canTune = () => true) {
    const doc = list.ownerDocument, win = doc.defaultView;
    const [action, favorite] = menu.querySelectorAll('button');
    const buttons = [action, favorite];
    let origin, station, sourceRow;
    function addFrequency(label, preset) {
        if (!preset || !canTune(preset.hz)) return;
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
        origin = station = sourceRow = null;
    }
    function open(event, keyboard = false) {
        const row = event.target.closest('.station-row');
        const item = row && rowFor(row);
        if (!item?.station?.trim()) return;
        event.preventDefault();
        event.stopPropagation();
        close();
        sourceRow = row;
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
        moveOverlay(menu,list);
        const view = list.ownerDocument.defaultView;
        menu.hidden = false;
        menu.style.left = Math.max(8, Math.min(x, view.innerWidth - menu.offsetWidth - 8)) + 'px';
        menu.style.top = Math.max(8, Math.min(y, view.innerHeight - menu.offsetHeight - 8)) + 'px';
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
        search.dispatchEvent(new CustomEvent('input', { bubbles:true, detail:{alternatives:true} }));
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
                (buttons.indexOf(list.ownerDocument.activeElement) + step + buttons.length) % buttons.length;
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
    // Zeile und Menue bilden zusammen die aktive Flaeche. Zellwechsel und
    // der direkte Weg ins Menue sind erlaubt, Nachbarzeilen schliessen es.
    const inside = node => node && (menu.contains(node) || sourceRow?.contains(node));
    const leave = event => {
        if (menu.hidden || event.pointerType !== 'mouse') return;
        if (event.type === 'pointerout') {
            if (inside(event.target) && !inside(event.relatedTarget)) close();
        } else if (!inside(event.target)) close();
    };
    for (const type of ['pointerout','pointerover','pointermove']) {
        workspaceOn(doc,type, leave, { capture:true, passive:true });
    }
    workspaceOn(doc,'pointerdown', outside, true);
    workspaceOn(doc,'focusin', outside);
    workspaceOn(doc,'scroll', outside, true);
    workspaceOn(win,'resize', () => close());
    workspaceOn(win,'blur', () => close());
}
