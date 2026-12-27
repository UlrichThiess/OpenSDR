// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
(() => {
    // Nach einem Erweiterungsupdate kann der Empfaenger schon laufen.
    // Nur die eigene, gleichurspruengliche Hilfsseite direkt im Empfaenger
    // darf dessen Eingaben beobachten. Das Ziel bleibt der eigene Chrome-Tab.
    const bridge = window !== window.top;
    if (bridge) {
        try {
            if (window.parent !== window.top || !isOpenSdrFocusFrame(location.href) ||
                window.frameElement?.id !== 'opensdr-focus-frame' ||
                new URL('focus.html',window.parent.location.href).href !== location.href ||
                !isReceiver(window.parent)) return;
        } catch { return; }
    }
    const host = bridge ? window.parent : window;
    const doc = host.document;
    const popup = host.location.href === 'about:blank' || isOpenSdrUrl(host.location.href,true);
    if (!popup && !isOpenSdrUrl(host.location.href)) return;

    function isReceiver(win) {
        return win && !win.closed && win === win.top && isOpenSdrUrl(win.location.href) &&
            win.document.querySelector('.app-shell > header.topbar #connect') &&
            win.document.querySelector('main .dock-panel[data-panel]');
    }

    function belongsToOpenSdr() {
        if (!popup) return isReceiver(host);
        try {
            return (location.href === 'about:blank' || isOpenSdrUrl(location.href,true)) && isReceiver(host.opener) &&
                doc.querySelector('body.desktop-host > .dock-panel[data-panel], body.desktop-host > dialog#muf-dialog[open]');
        } catch { return false; } // Der Oeffner hat die Seite gewechselt.
    }

    function connectReceiver() {
        // Das neue Popup hat bereits das aktuelle Inhaltsskript. Die
        // Hilfsseite nur laden, wenn der alte Tab noch keines hat.
        const opener = host.opener;
        if (!opener || !/^https?:/.test(opener.location.href)) return;
        const main = opener.document;
        if (!main.dispatchEvent(new Event('opensdr-focus-check',{cancelable:true}))) return;
        const frame = main.createElement('iframe');
        frame.id = 'opensdr-focus-frame';
        frame.hidden = true;
        frame.src = new URL('focus.html',opener.location.href).href;
        main.getElementById(frame.id)?.remove();
        main.body.append(frame);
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
            event.clientX >= 0 && event.clientX < host.innerWidth &&
            event.clientY >= 0 && event.clientY < host.innerHeight) {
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
        delete doc.documentElement.dataset.opensdrFocus;
    }

    function register() {
        if (registered || !belongsToOpenSdr()) return;
        try {
            mounted?.disconnect();
            registered = true;
            const data = doc.documentElement.dataset;
            data.opensdrFocus = 'extension';
            chrome.runtime.sendMessage('opensdr-ready').catch(unregister);
        } catch { unregister(); return; }
        if (popup) {
            try { connectReceiver(); } catch { /* Der Haupttab wurde bereits geschlossen. */ }
        }
    }

    function enter(event) {
        if (!chrome.runtime?.id || !event.isTrusted || (event.pointerType && event.pointerType !== 'mouse') || event.buttons) return;
        if (!registered) register();
        if (!registered || doc.hidden) return;
        if (doc.hasFocus()) {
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
                if (message === 'check' && !doc.hidden && !doc.hasFocus() && belongsToOpenSdr()) {
                    port.postMessage(macExit ? 'confirm-mac' : 'confirm');
                } else leave();
            });
        } catch { unregister(); }
    }

    if (!popup) doc.addEventListener('opensdr-focus-check',event=>{
        if (!chrome.runtime?.id) return;
        if (!registered) register();
        if (registered) event.preventDefault();
    });
    // Beim Laden kann der Empfaenger noch starten oder das Fenster leer sein.
    if (bridge) register();
    else doc.addEventListener('DOMContentLoaded',()=>{
        register();
        if (registered) return;
        // Beide Ansichten koennen erst nach DOMContentLoaded entstehen.
        const root = popup ? (doc.body?.dataset.opensdrWindow === 'popup' && doc.body) :
            doc.querySelector('.app-shell > header.topbar #connect') && doc.querySelector('.app-shell > main');
        if (root) {
            mounted = new MutationObserver(register);
            mounted.observe(root,{childList:true,subtree:!popup});
        }
    },{once:true});
    host.addEventListener('pageshow',register);
    for (const type of ['pointerover','pointermove','mouseover','mousemove']) host.addEventListener(type,enter,true);
    for (const type of ['pointerout','mouseout']) host.addEventListener(type,outside,true);
    for (const type of ['pointerdown','mousedown','pointercancel','dragstart','pagehide']) {
        host.addEventListener(type,leave,true);
    }
    host.addEventListener('focus',leave);
    doc.addEventListener('visibilitychange',leave);
})();
