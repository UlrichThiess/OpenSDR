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
    else if (message?.type === 'opensdr-focused' && Number.isInteger(message.ms) && message.ms >= 0) {
        status(sender.tab.id,'Fenster aktiviert · '+message.ms+' ms');
    } else return;
    reply(true);
});

chrome.runtime.onConnect.addListener(async port=>{
    if (port.name !== 'opensdr-hover' || !validSender(port.sender) || !port.sender.tab.active) {
        port.disconnect();
        return;
    }
    // Der Port ist bereits die Anforderung. Kein Timer und keine erneute
    // Rueckfrage beim Tab, dessen Hauptthread gerade den Empfang bearbeitet.
    const {id,windowId} = port.sender.tab;
    let active = true;
    function clear() {
        active = false;
        if (cancelPending === cancel) cancelPending = null;
    }
    function cancel() {
        clear();
        port.disconnect();
    }
    cancelPending?.();
    cancelPending = cancel;
    port.onDisconnect.addListener(clear);
    try {
        // Nur den sendenden Tab pruefen, nicht alle Tabs des Fensters laden.
        // Bei einem Wechsel in eine andere Anwendung dort den Fokus belassen.
        const [target,tab,foreground] = await Promise.all([
            chrome.windows.get(windowId),chrome.tabs.get(id),chrome.windows.getLastFocused()
        ]);
        if (!active || !foreground?.focused || target.focused || target.state === 'minimized' ||
            !['normal','popup'].includes(target.type) || !tab.active || tab.windowId !== windowId) return;
        await chrome.windows.update(windowId,{focused:true});
    } catch {
        if (active) status(id,'Fensterwechsel abgelehnt');
    } finally {
        if (active) cancel();
    }
});
