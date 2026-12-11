// Copyright (c) 2026 Ulrich Thiess. MIT (siehe LICENSE-MIT.txt).
export function initMessage(element, text, { setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
    let timer = null, held = false;
    const hide = () => {
        clearTimer(timer); timer = null; element.hidden = true; text.textContent = ''; text.title = '';
    };
    const show = (message, error = false) => {
        if (held) return;
        if (!message) { hide(); return; }
        // Wiederholte identische Ereignisse verlaengern nicht staendig die Anzeige.
        if (!element.hidden && text.textContent === message && element.classList.contains('error') === error) return;
        clearTimer(timer); text.textContent = message; text.title = message;
        element.classList.toggle('error', error); element.hidden = false;
        timer = setTimer(hide, error ? 12000 : 6000);
    };
    show.hold = message => {
        held = false; show(message, true); clearTimer(timer); timer = null; held = true;
    };
    show.release = () => { held = false; hide(); };
    return show;
}
