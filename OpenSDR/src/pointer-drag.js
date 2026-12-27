import { workspaceOn } from './workspace.js';
// Globale Ereignisse halten einen Zug auch nach verlorener Pointer-Erfassung aktiv.
// Nur ein echter Abbruch setzt zurueck; Loslassen uebernimmt ohne Wartezeit.
export function wirePointerDrag({ getDrag, move, finish }) {
    workspaceOn(window,'pointermove', event => {
        const drag = getDrag();
        if (!drag || drag.id !== event.pointerId) return;
        if (drag.pointerType === 'mouse' && !(event.buttons & 1)) finish(event);
        else move(event);
    }, true);
    workspaceOn(window,'pointerup', event => {
        if (getDrag()?.id === event.pointerId) finish(event);
    }, true);
    workspaceOn(window,'mouseup', event => {
        const drag = getDrag();
        if (drag?.pointerType === 'mouse' && event.button === 0) {
            finish({ pointerId: drag.id, clientX: event.clientX, clientY: event.clientY,
                altKey: event.altKey, shiftKey: event.shiftKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey });
        }
    }, true);
    workspaceOn(window,'pointercancel', event => {
        if (getDrag()?.id === event.pointerId) finish(event, true);
    }, true);
    workspaceOn(window,'blur', () => {
        const drag = getDrag();
        if (drag) finish({ pointerId: drag.id }, true);
    });
}
