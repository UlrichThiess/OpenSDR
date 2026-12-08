export async function copyText(text) {
    if (globalThis.navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return;
    }
    // Fuer lokale Aufrufe ohne Clipboard API: im Klickereignis kopieren.
    const active = document.activeElement, selection = document.getSelection();
    const ranges = selection ? Array.from({ length: selection.rangeCount }, (_, index) => selection.getRangeAt(index).cloneRange()) : [];
    const input = document.createElement('textarea');
    input.value = text; input.readOnly = true;
    input.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;';
    document.body.append(input);
    try {
        input.focus({ preventScroll: true }); input.select();
        if (!document.execCommand('copy')) throw new Error('Clipboard unavailable');
    } finally {
        input.remove(); active?.focus({ preventScroll: true });
        if (selection) {
            selection.removeAllRanges();
            for (const range of ranges) selection.addRange(range);
        }
    }
}
