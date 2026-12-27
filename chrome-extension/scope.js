// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
// Nur die App, einschliesslich beider Start.command-Varianten und Vite.
// Chrome-Matchmuster schraenken auf Loopback den Port nicht ein.
function isOpenSdrUrl(address) {
    let url;
    try { url = new URL(address); } catch { return false; }
    const app = url.pathname === '/OpenSDR/' || url.pathname === '/OpenSDR/index.html';
    if (url.protocol === 'file:') return !url.host && url.pathname.endsWith('/OpenSDR/index.html');
    if (url.origin === 'https://opensdr.io' || url.origin === 'https://www.opensdr.io') return app;
    return url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname) &&
        ['4173','5173'].includes(url.port) && (app || url.pathname === '/' || url.pathname === '/index.html');
}
