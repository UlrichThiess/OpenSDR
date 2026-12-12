// Tastaturkuerzel respektieren Texteingaben, Auswahlfelder und modale Fenster.
export function shortcutBlocked(event, document) {
    const field = event.target?.closest?.('input, textarea, select, [role="textbox"]');
    const editing = field && !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color'].includes(field.type);
    return event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing
        || event.target?.isContentEditable || editing
        || !!document.querySelector('dialog[open]');
}

export function wireMuteShortcut(button, document = globalThis.document) {
    document.addEventListener('keydown', event => {
        if (!['m', 'M'].includes(event.key) || shortcutBlocked(event, document)) return;
        event.preventDefault();
        if (!event.repeat) button.click();
    });
}

export function wirePanelTitle(bar, toggle, isDragging, document = globalThis.document, window = globalThis.window) {
    let hovered = false;
    bar.addEventListener('pointerenter', event => { hovered = event.pointerType !== 'touch'; });
    bar.addEventListener('pointerleave', () => { hovered = false; });
    window.addEventListener('blur', () => { hovered = false; });
    document.addEventListener('keydown', event => {
        if (event.key !== ' ' || !hovered || isDragging() || shortcutBlocked(event, document)) return;
        // Vor dem Frequenzeditor und der nativen Leertastenaktion von Buttons.
        event.preventDefault();
        if (!event.repeat) toggle();
    }, true);
}
