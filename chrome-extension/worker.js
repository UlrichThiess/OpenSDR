// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
importScripts('scope.js');

function validSender({id,frameId,tab,url}) {
    if (id !== chrome.runtime.id || !Number.isInteger(tab?.id) || tab.id < 0 ||
        !Number.isInteger(tab.windowId) || tab.windowId < 0) return false;
    if (frameId === 0) return url === 'about:blank' || isOpenSdrUrl(url) || isOpenSdrUrl(url,true);
    return Number.isInteger(frameId) && frameId > 0 && isOpenSdrFocusFrame(url);
}

function status(tabId,text) {
    chrome.action.setTitle({tabId,title:'OpenSDR Fensterfokus '+chrome.runtime.getManifest().version+' · '+text}).catch(()=>{});
}

let cancelPending;
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
    if (!validSender(sender)) return;
    if (message === 'opensdr-ready') status(sender.tab.id,'Verbunden');
    else if (message === 'opensdr-return') cancelPending?.();
    else return;
    reply(true);
});

chrome.runtime.onConnect.addListener(port=>{
    if (port.name !== 'opensdr-hover' || !validSender(port.sender)) {
        port.disconnect();
        return;
    }
    // Nur Chrome liefert das Ziel. Das Dokument kann weder Tab noch Fenster waehlen.
    const {id,windowId} = port.sender.tab;
    let active = true, checking = false;
    // Im Worker laeuft die Wartezeit unabhaengig von Timern in verdeckten Fenstern.
    const timer = setTimeout(()=>{
        if (!active) return;
        checking = true;
        port.postMessage('check');
    },50);
    function clear() {
        active = false;
        clearTimeout(timer);
        if (cancelPending === cancel) cancelPending = null;
    }
    function cancel() {
        clear();
        port.disconnect();
    }
    // Nur der zuletzt betretene OpenSDR-Inhalt kann den Fokus bekommen.
    cancelPending?.();
    cancelPending = cancel;
    port.onDisconnect.addListener(clear);
    port.onMessage.addListener(async message=>{
        if (!active || !checking || !['confirm','confirm-mac'].includes(message)) return;
        checking = false;
        try {
            // Beim Wechsel zu einer anderen Mac-App kann Chrome dasselbe
            // Ereignispaar senden. Dann den Fokus dort belassen.
            const [target,foreground] = await Promise.all([
                chrome.windows.get(windowId,{populate:true}),
                message === 'confirm-mac' ? chrome.windows.getLastFocused() : null
            ]);
            if (!active || (foreground && !foreground.focused) || target.focused || target.state === 'minimized' || !['normal','popup'].includes(target.type) ||
                !target.tabs?.some(tab => tab.active && tab.id === id)) return;
            const updated = await chrome.windows.update(windowId,{focused:true});
            status(id,updated?.focused ? 'Fenster aktiviert' : 'Fokus angefordert');
        } catch {
            if (active) status(id,'Fensterwechsel abgelehnt');
        } finally {
            if (active) cancel();
        }
    });
});
