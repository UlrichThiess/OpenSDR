// Globale Ereignisse halten einen Zug auch nach verlorener Pointer-Erfassung aktiv.
// Nur ein echter Abbruch setzt zurueck; Loslassen uebernimmt ohne Wartezeit.
export function wirePointerDrag({ getDrag, move, finish }) {
    window.addEventListener('pointermove', event => {
        const drag = getDrag();
        if (!drag || drag.id !== event.pointerId) return;
        if (drag.pointerType === 'mouse' && !(event.buttons & 1)) finish(event);
        else move(event);
    }, true);
    window.addEventListener('pointerup', event => {
        if (getDrag()?.id === event.pointerId) finish(event);
    }, true);
    window.addEventListener('mouseup', event => {
        const drag = getDrag();
        if (drag?.pointerType === 'mouse' && event.button === 0) {
            finish({ pointerId: drag.id, clientX: event.clientX, clientY: event.clientY,
                altKey: event.altKey, shiftKey: event.shiftKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey });
        }
    }, true);
    window.addEventListener('pointercancel', event => {
        if (getDrag()?.id === event.pointerId) finish(event, true);
    }, true);
    window.addEventListener('blur', () => {
        const drag = getDrag();
        if (drag) finish({ pointerId: drag.id }, true);
    });
}
