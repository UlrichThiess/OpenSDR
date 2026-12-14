import kiwiSnapshot from './kiwi-directory-snapshot.js';
import { kiwiGps, kiwiContinent } from './kiwi-continents.js';

// Oeffentliche Metadaten; niemals HTML oder JavaScript aus Verzeichnissen ausfuehren.
export function kiwiUrl(value) {
    if (typeof value !== 'string' || value.length > 1000) throw new Error('URL');
    const url = new URL(value.includes('://') ? value.trim() : 'http://' + value.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || !url.hostname) throw new Error('URL');
    if (/[%\\\s]/.test(url.pathname) || url.pathname.includes('..')) throw new Error('URL');
    url.search = ''; url.hash = ''; url.pathname = url.pathname.replace(/\/+$/, '') + '/';
    return url.href;
}

export function kiwiEndpoint(value) {
    const url = new URL(kiwiUrl(value));
    return url.hostname + ':' + (url.port || (url.protocol === 'https:' ? '443' : '80'))
        + (url.pathname === '/' ? '' : url.pathname);
}

export function logKiwiFailure(url, reason, details = {}) {
    const address = new URL(kiwiUrl(url));
    const port = Number(address.port || (address.protocol === 'https:' ? 443 : 80));
    const ips = kiwiDiagnostics(details).resolvedIps || [];
    console.warn('[OpenSDR:KiwiSDR] ' + address.protocol + '//' + kiwiEndpoint(url) + ' — ' + reason + (ips.length ? ' · IP: ' + ips.join(', ') : ''),
        { url: address.href, host: address.hostname, port, ...details });
}

export function kiwiDiagnostics(data = {}) {
    const details = {};
    if (!data || typeof data !== 'object') return details;
    for (const key of ['resolvedIps', 'blockedIps']) {
        if (Array.isArray(data[key])) details[key] = [...new Set(data[key].filter(ip => typeof ip === 'string').map(ip => ip.slice(0, 100)))];
    }
    if (typeof data.resolvedHost === 'string') details.resolvedHost = data.resolvedHost.slice(0, 255);
    if (Number.isInteger(data.resolvedPort) && data.resolvedPort > 0 && data.resolvedPort <= 65535) details.resolvedPort = data.resolvedPort;
    return details;
}

export function normalizeKiwiReceivers(rows, limit = 100) {
    const seen = new Set(), result = [];
    for (const row of Array.isArray(rows) ? rows : []) {
        try {
            const url = kiwiUrl(row?.url);
            if (seen.has(url)) continue;
            seen.add(url);
            const text = value => String(value || '').replace(/[\x00-\x1f<>]/g, '').slice(0, 180);
            const bands = typeof row.bands === 'string' ? row.bands.split(/[-,\s]+/).map(Number) : row.bands;
            const gps = kiwiGps(row.gps);
            result.push({ url, name: text(row.name) || new URL(url).host, loc: text(row.loc),
                ...(gps ? { gps, continent: kiwiContinent(gps) } : {}),
                bands: Array.isArray(bands) && bands.length >= 2 && bands.every(Number.isFinite) && bands[0] >= 0 && bands[1] > bands[0]
                    ? bands.slice(0, 2) : [0, 30000000] });
            if (result.length >= limit) break;
        } catch { /* Einzelne ungueltige Eintraege aus fremden Listen verwerfen. */ }
    }
    return result;
}

export function kiwiStatus(data) {
    const number = key => data[key] !== undefined && data[key] !== '' && Number.isFinite(Number(data[key])) ? Number(data[key]) : null;
    const users = number('users'), max = number('users_max'), api = number('ext_api');
    const free = users !== null && max !== null ? Math.max(0, max - users) : null;
    let status = 'unknown';
    if (String(data.status).toLowerCase() === 'offline' || [true, 'yes', 'true', '1', 1].includes(data.offline)) status = 'offline';
    else if (api === 0) status = 'forbidden';
    else if (data.auth === 'password' || String(data.password) === '1') status = 'password';
    else if (String(data.status).toLowerCase() === 'private') status = 'private';
    else if (free === 0) status = 'busy';
    else if (String(data.status).toLowerCase() === 'active' && api > 0 && free > 0) status = 'available';
    const latency = data.latencyMs == null || typeof data.latencyMs === 'boolean' ? null : number('latencyMs');
    return { status, free, max, api, latencyMs: latency !== null && latency >= 0 ? latency : null, checkedAt: Date.now(), ...kiwiDiagnostics(data) };
}

export const kiwiApi = (route, params = {}) => {
    const url = new URL('/api/kiwi/' + route, globalThis.document?.baseURI || globalThis.location?.href || 'http://localhost/');
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    return url;
};

export async function fetchKiwi(route, params, signal) {
    let response;
    try { response = await fetch(kiwiApi(route, params), { signal, credentials: 'same-origin' }); }
    catch (error) { if (signal?.aborted) throw error; throw new Error('relay'); }
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
        // 502 meldet einen Fehler der entfernten Gegenstelle. Ein fehlender oder
        // ueberlasteter Vermittlungsdienst darf keine Empfaenger ausblenden.
        const error = new Error(response.status === 502 ? 'unreachable' : 'relay');
        if (response.status === 502) {
            try {
                const data = await response.json();
                error.detail = data.error; error.diagnostics = kiwiDiagnostics(data);
            } catch { /* Alter Relay ohne JSON-Fehler. */ }
        }
        throw error;
    }
    const data = await response.json();
    // Eine erfolgreiche Statusabfrage kann einen nicht erreichbaren Empfaenger
    // melden. Die Warnung mit Diagnose ersetzt dann den roten HTTP-Netzwerkfehler.
    if (route === 'status' && data?.error) {
        const error = new Error('unreachable');
        error.detail = data.error; error.diagnostics = kiwiDiagnostics(data); throw error;
    }
    return data;
}

export const kiwiDirectories = [
    { name: 'AetherSDR / KiwiSDR', url: 'https://cdn.aethersdr.com/kiwi.json' },
    { name: 'Linkfanel', url: 'http://rx.linkfanel.net/kiwisdr_com.js' }
];

export function parseKiwiDirectory(data) {
    if (data?.schema !== undefined && data.schema !== 1) throw new Error('directory');
    const receivers = normalizeKiwiReceivers((Array.isArray(data) ? data : data?.receivers)?.filter(row => !row?.flagged), 4000);
    if (!receivers.length) throw new Error('directory');
    const date = Date.parse(data?.fetched_at);
    return { receivers, stale: Boolean(data?.stale) || (Number.isFinite(date) && Date.now() - date > 21600000) };
}

// Bei jedem Oeffnen abrufen; der normale HTTP-Cache respektiert das Abruflimit
// des Mirrors (max-age=1800). Kein Cache-Buster und keine fremden Proxy-Dienste.
export async function loadKiwiDirectory({ signal, onUpdate = () => {}, request = fetch, storage, fallback = kiwiSnapshot } = {}) {
    try { storage ??= globalThis.localStorage; } catch { /* Speicherung kann gesperrt sein. */ }
    const key = 'opensdr-kiwi-directory-v2';
    let cached, current, results = [];
    try { cached = parseKiwiDirectory(JSON.parse(storage?.getItem(key) || 'null')); } catch { /* Erster Aufruf. */ }
    let previous = cached ? { ...cached, stale: true, cached: true } : null;
    if (!previous && fallback) {
        try { previous = { ...parseKiwiDirectory(fallback), stale: true, bundled: true, date: fallback.fetched_at }; } catch { /* Keine gueltige Startliste. */ }
    }
    if (previous && !signal?.aborted) onUpdate(previous);
    const tasks = [
        [kiwiDirectories[0].url, { credentials: 'omit', mode: 'cors' }],
        [kiwiApi('directory'), { credentials: 'same-origin' }]
    ];
    await Promise.allSettled(tasks.map(async ([url, options]) => {
        try {
            const response = await request(url, { ...options, signal: AbortSignal.any([signal || new AbortController().signal, AbortSignal.timeout(20000)]) });
            if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('directory');
            const data = await response.text();
            if (data.length > 4 * 1024 * 1024) throw new Error('directory');
            const parsed = parseKiwiDirectory(JSON.parse(data));
            if (signal?.aborted) return;
            results.push(parsed);
            // Frische Antworten zuerst; eine spaete alte Relay-Liste ersetzt sie nicht.
            results.sort((a, b) => Number(a.stale) - Number(b.stale));
            current = { receivers: normalizeKiwiReceivers(results.flatMap(result => result.receivers), 4000), stale: results.every(result => result.stale) };
            if (!current.stale) {
                try { storage?.setItem(key, JSON.stringify(current)); } catch { /* Die aktuelle Liste bleibt im Speicher. */ }
            }
            onUpdate(current);
        } catch (error) {
            if (!signal?.aborted) console.warn('[OpenSDR:KiwiSDR] Verzeichnis nicht erreichbar:', String(url), error.message);
        }
    }));
    signal?.throwIfAborted();
    return current || { ...(previous || { receivers: [] }), unavailable: true };
}
