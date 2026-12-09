// Copyright (c) 2026 Ulrich Thiess. MIT (siehe LICENSE-MIT.txt).
export function initMessage(element, text, close, { setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
    let timer = null;
    const hide = () => {
        clearTimer(timer); timer = null; element.hidden = true; text.textContent = ''; text.title = '';
    };
    close.addEventListener('click', hide);
    return (message, error = false) => {
        if (!message) { hide(); return; }
        // Wiederholte identische Ereignisse verlaengern nicht staendig die Anzeige.
        if (!element.hidden && text.textContent === message && element.classList.contains('error') === error) return;
        clearTimer(timer); text.textContent = message; text.title = message;
        element.classList.toggle('error', error); element.hidden = false;
        timer = setTimer(hide, error ? 12000 : 6000);
    };
}
