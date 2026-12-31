import { workspaceOn } from './workspace.js';
// Tastaturkuerzel respektieren Texteingaben, Auswahlfelder und modale Fenster.
export function shortcutBlocked(event, document) {
    const field = event.target?.closest?.('input, textarea, select, [role="textbox"]');
    const editing = field && !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color'].includes(field.type);
    return event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing
        || event.target?.isContentEditable || editing
        || !!(event.target?.ownerDocument || document).querySelector('dialog[open]');
}

export const modeKeys = { WBFM: 'Shift+W', USB: 'U', LSB: 'L', AM: 'A', NBFM: 'N', DMR: 'Shift+D', DRM: 'Shift+R', CW: 'C', RTTY: 'R', SSTV: 'S', WFAX: 'F', NAVTEX: 'Shift+N', STANAG: 'Shift+S', DCF77: 'T', DGNSS: 'G', 'ADS-B': 'B', AIS: 'I', APRS: 'P', HFDL: 'H', 'FT4/FT8': '4 8', DAB: 'D', DVB: 'V' };

export function wireModeShortcuts(buttons, layout, document = globalThis.document) {
    const byKey = new Map();
    for (const button of buttons) {
        const key = modeKeys[button.dataset.mode];
        if (!key) continue;
        button.setAttribute('aria-keyshortcuts', key);
        for (const shortcut of key.split(' ')) byKey.set(shortcut, button);
    }
    workspaceOn(document,'keydown', event => {
        const key = event.key?.toUpperCase();
        const button = (event.shiftKey && byKey.get('Shift+' + key)) || byKey.get(key);
        if (!button || button.disabled || shortcutBlocked(event, document)) return;
        event.preventDefault();
        if (event.repeat || button.getAttribute('aria-pressed') === 'true') return;
        layout.showPanel('mode');
        button.click();
    });
}

const openOverlay = 'dialog[open], .plot-menu:not([hidden]), #band-picker:not([hidden]), #settings-menu:not([hidden])';

export function wireStationTyping(field, win = window) {
    const panel = field.closest('.dock-panel');
    let hovering = false, autoFocus = false;
    function focusSearch() {
        const doc = field.ownerDocument;
        if (doc.activeElement !== field && field.getClientRects().length && !doc.querySelector(openOverlay)) {
            field.focus({preventScroll:true});
            autoFocus = true;
        }
    }
    function enter(event) {
        if (event.pointerType !== 'mouse' || event.buttons || hovering) return;
        hovering = true;
        focusSearch();
    }
    function leave() {
        if (autoFocus && field.ownerDocument.activeElement === field) field.blur();
        hovering = autoFocus = false;
    }
    panel.addEventListener('pointerenter',enter);
    panel.addEventListener('pointermove',enter);
    panel.addEventListener('pointerleave',leave);
    panel.addEventListener('pointercancel',leave);
    panel.addEventListener('paneldockend',leave);
    panel.addEventListener('click',event=>{
        if (hovering && event.target.closest('.station-row')) focusSearch();
    });
    field.addEventListener('pointerdown',()=>{ autoFocus = false; });

    // Nach einem Senderklick oder abgelehntem Fensterfokus kommt der erste
    // Tastendruck noch am alten Ziel an. Vor den globalen Kuerzeln abfangen.
    workspaceOn(win,'keydown',event=>{
        if (!hovering || event.target === field || event.defaultPrevented || event.isComposing ||
            event.ctrlKey || event.metaKey || event.altKey || !field.getClientRects().length) return;
        const doc = field.ownerDocument;
        const origin = event.target?.ownerDocument;
        if (doc.querySelector(openOverlay) || (origin && origin !== doc && origin.querySelector(openOverlay)) ||
            (origin === doc && event.target?.matches?.('input[type=date], input[type=time]'))) return;
        const key = event.key;
        // Nach Esc liegt der Fokus auf dem Kartensymbol. W muss hier auch
        // bei unveraenderter Mausposition die allgemeine Karte oeffnen.
        if (event.target?.id === 'station-map' && !event.shiftKey && key?.toUpperCase() === 'W') return;
        if (key?.length !== 1 && !['Backspace','Delete','Enter','Escape'].includes(key)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        field.focus({preventScroll:true});
        autoFocus = true;
        if (key === 'Enter' || key === 'Escape') {
            field.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,repeat:event.repeat,shiftKey:event.shiftKey}));
            return;
        }
        let start = field.selectionStart, end = field.selectionEnd;
        if (start === end && key === 'Backspace') start = Math.max(0,start-1);
        if (start === end && key === 'Delete') end = Math.min(field.value.length,end+1);
        field.setRangeText(key.length === 1 ? key : '',start,end,'end');
        field.dispatchEvent(new Event('input',{bubbles:true}));
    },true);
}

// Auch nach einem Klick auf ein Rufzeichen oder einen Listeneintrag
// soll Escape nur die Suche des zugehoerigen Fensters zuruecksetzen.
export function wireSearchEscape(fields, document = globalThis.document) {
    const searches = fields.map(field => ({field, panel:field.closest('.dock-panel')}));
    workspaceOn(document,'keydown', event => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.repeat ||
            event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
            (event.target?.ownerDocument || document).querySelector(openOverlay)) return;
        let search = searches.find(({field}) => field === event.target);
        if (!search) {
            if (shortcutBlocked(event, document)) return;
            search = searches.find(({panel}) => panel.ownerDocument===event.target?.ownerDocument && panel.matches(':hover')) ||
                searches.find(({panel}) => panel.contains(event.target));
        }
        const field = search?.field;
        if (!field?.value || !field.getClientRects().length) return;
        event.preventDefault();
        field.value = '';
        field.dispatchEvent(new Event('input',{bubbles:true}));
        field.focus({preventScroll:true});
    });
}

export function wireMapShortcut(open, document = globalThis.document) {
    workspaceOn(document,'keydown', event => {
        if (event.key?.toUpperCase() !== 'W' || event.shiftKey || shortcutBlocked(event, document)) return;
        event.preventDefault();
        if (!event.repeat) open();
    });
}

export function wireMuteShortcut(button, document = globalThis.document) {
    workspaceOn(document,'keydown', event => {
        if (!['m', 'M'].includes(event.key) || shortcutBlocked(event, document)) return;
        event.preventDefault();
        if (!event.repeat) button.click();
    });
}

export function wirePanelTitle(bar, toggle, isDragging, document = globalThis.document, window = globalThis.window) {
    let hovered = false;
    bar.addEventListener('pointerenter', event => { hovered = event.pointerType !== 'touch'; });
    bar.addEventListener('pointerleave', () => { hovered = false; });
    workspaceOn(window,'blur', () => { hovered = false; });
    workspaceOn(document,'keydown', event => {
        if (bar.ownerDocument && event.currentTarget!==bar.ownerDocument) return;
        if (event.key !== ' ' || !hovered || isDragging() || shortcutBlocked(event, document)) return;
        // Vor dem Frequenzeditor und der nativen Leertastenaktion von Buttons.
        event.preventDefault();
        if (!event.repeat) toggle();
    }, true);
}

export function wireRepeaterShortcut(toggle, document = globalThis.document) {
    workspaceOn(document,'keydown', event => {
        if (event.code !== 'NumpadAdd' || event.shiftKey || event.repeat || shortcutBlocked(event, document)) return;
        if (toggle()) event.preventDefault();
    });
}
