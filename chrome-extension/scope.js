// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
// Nur die App, einschliesslich beider Start.command-Varianten und Vite.
// Chrome-Matchmuster schraenken auf Loopback den Port nicht ein.
function isOpenSdrUrl(address, desktop = false) {
    let url;
    try { url = new URL(address); } catch { return false; }
    const page = desktop ? '/desktop.html' : '/index.html';
    const app = url.pathname === '/OpenSDR'+page || (!desktop && url.pathname === '/OpenSDR/');
    if (url.protocol === 'file:') return !desktop && !url.host && url.pathname.endsWith('/OpenSDR/index.html');
    if (url.origin === 'https://opensdr.io' || url.origin === 'https://www.opensdr.io') return app;
    return url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname) &&
        ['4173','5173'].includes(url.port) && (app || url.pathname === page || (!desktop && url.pathname === '/'));
}

// Nur die eigene leere Hilfsseite im selben Verzeichnis wie die Anwendung.
function isOpenSdrFocusFrame(address) {
    let url;
    try { url = new URL(address); } catch { return false; }
    return url.protocol !== 'file:' && url.pathname.endsWith('/focus.html') &&
        isOpenSdrUrl(new URL('index.html',url).href);
}
