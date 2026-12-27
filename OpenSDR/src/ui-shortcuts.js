import { workspaceOn } from './workspace.js';
// Tastaturkuerzel respektieren Texteingaben, Auswahlfelder und modale Fenster.
export function shortcutBlocked(event, document) {
    const field = event.target?.closest?.('input, textarea, select, [role="textbox"]');
    const editing = field && !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color'].includes(field.type);
    return event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing
        || event.target?.isContentEditable || editing
        || !!(event.target?.ownerDocument || document).querySelector('dialog[open]');
}

export const modeKeys = { WBFM: 'Shift+W', USB: 'U', LSB: 'L', AM: 'A', NBFM: 'N', CW: 'C', RTTY: 'R', SSTV: 'S', DCF77: 'T', DGNSS: 'G', 'FT4/FT8': '4 8', DAB: 'D', DVB: 'V' };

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

// Auch nach einem Klick auf ein Rufzeichen oder einen Listeneintrag
// soll Escape nur die Suche des zugehoerigen Fensters zuruecksetzen.
export function wireSearchEscape(fields, document = globalThis.document) {
    const searches = fields.map(field => ({field, panel:field.closest('.dock-panel')}));
    workspaceOn(document,'keydown', event => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.repeat ||
            event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
            (event.target?.ownerDocument || document).querySelector('dialog[open], .plot-menu:not([hidden]), #band-picker:not([hidden]), #settings-menu:not([hidden])')) return;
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

export function wireMapShortcut(button, document = globalThis.document) {
    workspaceOn(document,'keydown', event => {
        if (event.key?.toUpperCase() !== 'W' || event.shiftKey || shortcutBlocked(event, document)) return;
        event.preventDefault();
        if (!event.repeat) button.click();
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
