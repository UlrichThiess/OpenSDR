// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
// Die lokalisierte Anzeige vom Programmstart wiederverwenden. Der native
// Geraetedialog darf nur durch einen ausdruecklichen Klick geoeffnet werden.
export function beginFirmwareLoading(doc = document) {
    const overlay = doc.getElementById('startup-overlay');
    const shell = doc.querySelector('.app-shell');
    const choose = doc.getElementById('startup-usb');
    let visible = false;
    const timer = setTimeout(() => {
        if (doc.documentElement.hasAttribute('data-startup')) return;
        visible = true;
        shell.inert = true;
        shell.setAttribute('aria-busy', 'true');
        overlay.hidden = false;
    }, 1000);
    return {
        offerSelection(select) {
            choose.textContent = doc.getElementById('usb-start-title').textContent;
            choose.onclick = select;
            choose.hidden = false;
        },
        close() {
            clearTimeout(timer);
            choose.onclick = null;
            choose.hidden = true;
            if (!visible) return;
            overlay.hidden = true;
            shell.inert = false;
            shell.removeAttribute('aria-busy');
        }
    };
}
