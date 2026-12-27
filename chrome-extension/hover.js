// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
(() => {
    const popup = location.href === 'about:blank' || isOpenSdrUrl(location.href,true);
    if (window !== window.top || (!popup && !isOpenSdrUrl(location.href))) return;

    function isReceiver(win) {
        return win && !win.closed && win === win.top && isOpenSdrUrl(win.location.href) &&
            win.document.querySelector('.app-shell > header.topbar #connect') &&
            win.document.querySelector('main .dock-panel[data-panel]');
    }

    function belongsToOpenSdr() {
        if (!popup) return isReceiver(window);
        try {
            return (location.href === 'about:blank' || isOpenSdrUrl(location.href,true)) && isReceiver(window.opener) &&
                document.querySelector('body.desktop-host > .dock-panel[data-panel], body.desktop-host > dialog#muf-dialog[open]');
        } catch { return false; } // Der Oeffner hat die Seite gewechselt.
    }

    let current, registered = false;
    function leave() {
        const port = current;
        current = null;
        port?.disconnect();
    }

    function unregister() {
        leave();
        registered = false;
        delete document.documentElement.dataset.opensdrFocus;
        delete document.documentElement.dataset.opensdrDesktop;
    }

    function register() {
        if (registered || !belongsToOpenSdr()) return;
        try {
            registered = true;
            const data = document.documentElement.dataset;
            data.opensdrFocus = 'extension';
            if (!popup) data.opensdrDesktop = '1';
            chrome.runtime.sendMessage('opensdr-ready').catch(unregister);
        } catch { unregister(); }
    }

    function enter(event) {
        if (!event.isTrusted || (event.pointerType && event.pointerType !== 'mouse') || event.buttons) return;
        if (!registered) register();
        if (!registered || current || document.hidden || document.hasFocus()) return;
        // Der Port gehoert genau diesem Dokument. Kein Rueckruf ueber die
        // Tab-ID und kein CSS :hover, das in inaktiven Fenstern fehlen kann.
        try {
            const port = chrome.runtime.connect({name:'opensdr-hover'});
            current = port;
            port.onDisconnect.addListener(()=>{
                if (current === port) current = null;
            });
            port.onMessage.addListener(message=>{
                if (current !== port) return;
                if (message === 'check' && !document.hidden && !document.hasFocus() && belongsToOpenSdr()) {
                    port.postMessage('confirm');
                } else leave();
            });
        } catch { unregister(); }
    }

    // Beim Laden kann der Empfaenger noch starten oder das Fenster leer sein.
    document.addEventListener('DOMContentLoaded',register,{once:true});
    window.addEventListener('pageshow',register);
    for (const type of ['pointerover','pointermove','mouseover','mousemove']) window.addEventListener(type,enter,true);
    for (const type of ['pointerout','mouseout']) window.addEventListener(type,event=>{
        if (!event.relatedTarget) leave();
    },true);
    for (const type of ['pointerdown','mousedown','pointercancel','dragstart','pagehide']) {
        window.addEventListener(type,leave,true);
    }
    window.addEventListener('focus',leave);
    document.addEventListener('visibilitychange',leave);
})();
