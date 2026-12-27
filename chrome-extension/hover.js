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

    const mac = /^mac/i.test(navigator.userAgentData?.platform || navigator.platform);
    let current, mounted, registered = false, lastMove, macExit = false;
    function rememberMove(event) {
        if (!mac || !event.type.endsWith('move')) return;
        lastMove = {timeStamp:event.timeStamp,x:Math.floor(event.clientX),y:Math.floor(event.clientY)};
        macExit = false;
    }

    function outside(event) {
        if (!current || event.relatedTarget) return;
        // In inaktiven Mac-Fenstern stellt Chrome teils ein aelteres
        // Leave erst nach der Bewegung zu, auch mit anderer Position.
        // Bei gleichem Zeitpunkt muss es derselbe Bildpunkt sein.
        if (mac && event.isTrusted && !event.buttons && lastMove &&
            event.clientX >= 0 && event.clientX < window.innerWidth &&
            event.clientY >= 0 && event.clientY < window.innerHeight) {
            const duplicate = event.timeStamp === lastMove.timeStamp &&
                Math.floor(event.clientX) === lastMove.x && Math.floor(event.clientY) === lastMove.y;
            if (event.timeStamp < lastMove.timeStamp || duplicate) {
                macExit = true;
                return;
            }
        }
        leave();
    }

    function clear() {
        current = null;
        lastMove = null;
        macExit = false;
    }

    function leave() {
        const port = current;
        clear();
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
            mounted?.disconnect();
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
        if (!registered || document.hidden) return;
        if (document.hasFocus()) {
            // Bei schneller Rueckkehr kann das andere Fenster nach dem
            // kuenstlichen Leave keinen zweiten Austritt mehr melden.
            if (mac && event.type === 'pointerover' && !event.relatedTarget) {
                try { chrome.runtime.sendMessage('opensdr-return').catch(unregister); }
                catch { unregister(); }
            }
            return;
        }
        rememberMove(event);
        if (current) return;
        // Der Port gehoert genau diesem Dokument. Kein Rueckruf ueber die
        // Tab-ID und kein CSS :hover, das in inaktiven Fenstern fehlen kann.
        try {
            const port = chrome.runtime.connect({name:'opensdr-hover'});
            current = port;
            port.onDisconnect.addListener(()=>{
                if (current === port) clear();
            });
            port.onMessage.addListener(message=>{
                if (current !== port) return;
                if (message === 'check' && !document.hidden && !document.hasFocus() && belongsToOpenSdr()) {
                    port.postMessage(macExit ? 'confirm-mac' : 'confirm');
                } else leave();
            });
        } catch { unregister(); }
    }

    // Beim Laden kann der Empfaenger noch starten oder das Fenster leer sein.
    document.addEventListener('DOMContentLoaded',()=>{
        register();
        if (popup && !registered && document.body?.dataset.opensdrWindow === 'popup') {
            // Der Oeffner setzt die Ansicht erst nach dem Laden ein.
            mounted = new MutationObserver(register);
            mounted.observe(document.body,{childList:true});
        }
    },{once:true});
    window.addEventListener('pageshow',register);
    for (const type of ['pointerover','pointermove','mouseover','mousemove']) window.addEventListener(type,enter,true);
    for (const type of ['pointerout','mouseout']) window.addEventListener(type,outside,true);
    for (const type of ['pointerdown','mousedown','pointercancel','dragstart','pagehide']) {
        window.addEventListener(type,leave,true);
    }
    window.addEventListener('focus',leave);
    document.addEventListener('visibilitychange',leave);
})();
