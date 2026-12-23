// Copyright (c) 2026 Ulrich Thiess. MIT (siehe LICENSE-MIT.txt).
export function initMessage(element, text, { reportError, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
    let timer = null;
    const hide = () => {
        clearTimer(timer); timer = null; element.hidden = true; text.textContent = ''; text.dataset.help = '';
    };
    const show = (message, error = false, detail) => {
        if (error && message) { hide(); reportError(message, detail); return; }
        if (!message) { hide(); return; }
        // Wiederholte identische Ereignisse verlaengern nicht staendig die Anzeige.
        if (!element.hidden && text.textContent === message) return;
        clearTimer(timer); text.textContent = message; text.dataset.help = message;
        element.hidden = false; timer = setTimer(hide, 6000);
    };
    show.withLink = (message, link) => {
        show(message);
        text.append(' ', link);
    };
    show.hold = (message, detail) => show(message, true, detail);
    show.release = hide;
    return show;
}
