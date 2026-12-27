// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
importScripts('scope.js');

async function focusSender(sender,ticket) {
    const {tab,documentId,url} = sender;
    if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !documentId ||
        !tab?.active || !Number.isInteger(tab.id) || !Number.isInteger(tab.windowId) ||
        tab.id < 0 || tab.windowId < 0 || (url !== 'about:blank' && !isOpenSdrUrl(url))) return false;

    // Die Fenster-ID kommt ausschliesslich von Chrome. Vor dem Fokussieren
    // dasselbe Dokument und den noch aktiven Tab im Zielfenster pruefen.
    const confirmed = await chrome.tabs.sendMessage(tab.id,{type:'opensdr-check',ticket},{documentId});
    if (confirmed !== true) return false;
    const target = await chrome.windows.get(tab.windowId,{populate:true});
    if (target.focused || target.state === 'minimized' || !['normal','popup'].includes(target.type) ||
        !target.tabs?.some(current => current.active && current.id === tab.id)) return false;
    await chrome.windows.update(tab.windowId,{focused:true});
    return true;
}

chrome.runtime.onMessage.addListener((message,sender,reply) => {
    if (message?.type !== 'opensdr-hover' || !Number.isSafeInteger(message.ticket)) return;
    // Ein geschlossenes Fenster oder ein neuer Tab beendet den Versuch.
    focusSender(sender,message.ticket).then(reply,() => reply(false));
    return true;
});
