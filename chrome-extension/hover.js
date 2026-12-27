// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
(() => {
    const popup = location.href === 'about:blank';
    if (window !== window.top || (!popup && !isOpenSdrUrl(location.href))) return;

    function isReceiver(win) {
        return win && !win.closed && win === win.top && isOpenSdrUrl(win.location.href) &&
            win.document.querySelector('.app-shell > header.topbar #connect') &&
            win.document.querySelector('main .dock-panel[data-panel]');
    }

    function belongsToOpenSdr() {
        if (!popup) return isReceiver(window);
        // Nur vom laufenden Empfaenger ausgekoppelte Originalansichten.
        // Ein leerer Tab oder ein gleichlautender Titel reicht nicht aus.
        try {
            return location.href === 'about:blank' && isReceiver(window.opener) &&
                document.querySelector('body.desktop-host > .dock-panel[data-panel], body.desktop-host > dialog#muf-dialog[open]');
        } catch { return false; } // Der Oeffner hat die Seite gewechselt.
    }

    let timer, inside = false, sequence = 0;
    function leave() {
        clearTimeout(timer);
        inside = false;
    }

    function stillHere(ticket) {
        return inside && ticket === sequence && !document.hidden && !document.hasFocus() &&
            document.documentElement.matches(':hover') && Boolean(belongsToOpenSdr());
    }

    function enter(event) {
        if (!event.isTrusted || event.pointerType !== 'mouse' || event.buttons || inside || document.hidden) return;
        inside = true;
        if (!belongsToOpenSdr()) return;
        document.documentElement.dataset.opensdrFocus = 'extension';
        if (document.hasFocus()) return;
        const ticket = ++sequence;
        timer = setTimeout(async () => {
            if (!stillHere(ticket)) return;
            try {
                await chrome.runtime.sendMessage({type:'opensdr-hover',ticket});
            } catch {
                // Die Erweiterung wurde waehrend des Betriebs neu geladen.
                delete document.documentElement.dataset.opensdrFocus;
            }
        },150);
    }

    // Beim Aufwachen des Service Workers kann der Zeiger bereits woanders sein.
    chrome.runtime.onMessage.addListener((message,sender,reply) => {
        if (sender.id === chrome.runtime.id && message?.type === 'opensdr-check') {
            reply(stillHere(message.ticket));
        }
    });
    window.addEventListener('pointerover',enter,true);
    window.addEventListener('pointermove',enter,true);
    window.addEventListener('pointerout',event => {
        if (!event.relatedTarget && event.pointerType === 'mouse') leave();
    },true);
    for (const type of ['pointerdown','pointercancel','dragstart','pagehide','blur']) {
        window.addEventListener(type,leave,true);
    }
    document.addEventListener('visibilitychange',leave);
})();
