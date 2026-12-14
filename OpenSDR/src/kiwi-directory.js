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
    console.warn('[OpenSDR:KiwiSDR] ' + address.protocol + '//' + kiwiEndpoint(url) + ' — ' + reason,
        { url: address.href, host: address.hostname, port, ...details });
}

// Ausschliesslich oeffentliche Empfaenger aus der Liste ansprechen. DNS und
// Zugriffsbeschraenkungen bleiben beim Browser, keine separate DNS-Abfrage.
function publicReceiver(url) {
    const host = url.hostname.replace(/\.$/, '').toLowerCase();
    if (host === 'opensdr.io' || host.endsWith('.opensdr.io') || host === globalThis.location?.hostname) return false;
    if (host.startsWith('[')) return /^\[[23][0-9a-f]{3}:/.test(host);
    if (!host.includes('.') || /\.(localhost|local|internal|home|lan|home\.arpa)$/.test(host)) return false;
    if (!/^[0-9.]+$/.test(host)) return true;
    const [a, b] = host.split('.').map(Number);
    return !([0, 10, 127].includes(a) || a >= 224 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31
        || a === 192 && b === 168 || a === 100 && b >= 64 && b < 128 || a === 198 && [18, 19].includes(b));
}

export function secureKiwiPage() {
    return (globalThis.location?.protocol || new URL(globalThis.document?.baseURI || 'http://localhost/').protocol) === 'https:';
}

export function kiwiTarget(value) {
    const target = new URL(kiwiUrl(value));
    if (!publicReceiver(target)) throw new Error('invalid');
    return target;
}

export function normalizeKiwiReceivers(rows, limit = 100) {
    const seen = new Set(), result = [];
    for (const row of Array.isArray(rows) ? rows : []) {
        try {
            const url = kiwiUrl(row?.url);
            if (seen.has(url) || !publicReceiver(new URL(url))) continue;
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
    const free = Number.isInteger(users) && users >= 0 && Number.isInteger(max) && max > 0 ? Math.max(0, max - users) : null;
    let status = 'unknown';
    if (String(data.status).toLowerCase() === 'offline' || [true, 'yes', 'true', '1', 1].includes(data.offline)) status = 'offline';
    else if (api === 0) status = 'forbidden';
    else if (data.auth === 'password' || String(data.password) === '1') status = 'password';
    else if (String(data.status).toLowerCase() === 'private') status = 'private';
    else if (free === 0) status = 'busy';
    else if (String(data.status).toLowerCase() === 'active' && Number.isInteger(api) && api > 0 && free > 0) status = 'available';
    const latency = data.latencyMs == null || typeof data.latencyMs === 'boolean' ? null : number('latencyMs');
    return { status, free, max, api, latencyMs: latency !== null && latency >= 0 ? latency : null, checkedAt: Date.now() };
}

// /status ist eine kurze Textdatei. Nur bekannte Felder uebernehmen, keine
// fremden Diagnoseangaben, Zeitmessungen, Adressen oder HTML aus dem Inhalt.
export async function fetchKiwiStatus(value, signal, request = fetch) {
    const endpoint = new URL('status', kiwiTarget(value));
    const start = performance.now();
    let response;
    try {
        signal?.throwIfAborted();
        // Browserfreigaben gelten pro Website. Auch bei HTTPS entscheidet
        // der Browser ueber den HTTP-Zugriff auf den Empfaenger.
        response = await request(endpoint, { mode: 'cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal });
        // WebSockets folgen keinen HTTP-Weiterleitungen. Die vom Browser
        // bestaetigte Zieladresse der Statusabfrage liefert den Basis-Pfad.
        const final = new URL(response.url || endpoint);
        if (!response.ok || !final.pathname.endsWith('/status') || final.search || final.hash ||
            (endpoint.protocol === 'https:' && final.protocol !== 'https:')) throw new Error('unreachable');
        const connectionUrl = kiwiTarget(new URL('.', final).href).href;
        const reader = response.body?.getReader();
        if (!reader) throw new Error('unreachable');
        const decoder = new TextDecoder();
        let body = '', bytes = 0;
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            bytes += value.byteLength;
            if (bytes > 32768) { await reader.cancel(); throw new Error('unreachable'); }
            body += decoder.decode(value, { stream: true });
        }
        signal?.throwIfAborted();
        const data = { connectionUrl, latencyMs: performance.now() - start };
        for (const line of (body + decoder.decode()).split(/\r?\n/)) {
            const field = /^(status|offline|auth|password|users|users_max|ext_api)=(.*)$/.exec(line.trim());
            if (field) data[field[1]] = field[2].trim();
        }
        if (!data.status || !data.users_max) throw new Error('unreachable');
        return data;
    } catch (error) {
        if (signal?.aborted) throw error;
        // Fetch unterscheidet hier nicht zwischen Mixed Content, CORS und
        // Netzfehlern. Ohne Antwort bleibt der Link zur Originalseite erhalten.
        if (!response && secureKiwiPage() && endpoint.protocol === 'http:') {
            throw new Error('httpCheck', { cause: error });
        }
        throw new Error('unreachable', { cause: error });
    }
}

export const kiwiDirectories = [{ name: 'AetherSDR / KiwiSDR', url: 'https://cdn.aethersdr.com/kiwi.json' }];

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
    let cached;
    try { cached = parseKiwiDirectory(JSON.parse(storage?.getItem(key) || 'null')); } catch { /* Erster Aufruf. */ }
    let previous = cached ? { ...cached, stale: true, cached: true } : null;
    if (!previous && fallback) {
        try { previous = { ...parseKiwiDirectory(fallback), stale: true, bundled: true, date: fallback.fetched_at }; } catch { /* Keine gueltige Startliste. */ }
    }
    if (previous && !signal?.aborted) onUpdate(previous);
    const url = kiwiDirectories[0].url;
    try {
        const response = await request(url, { credentials: 'omit', mode: 'cors', referrerPolicy: 'no-referrer',
            signal: AbortSignal.any([signal || new AbortController().signal, AbortSignal.timeout(20000)]) });
        if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('directory');
        const data = await response.text();
        if (data.length > 4 * 1024 * 1024) throw new Error('directory');
        const current = parseKiwiDirectory(JSON.parse(data));
        signal?.throwIfAborted();
        if (!current.stale) {
            try { storage?.setItem(key, JSON.stringify(current)); } catch { /* Speicherung kann gesperrt sein. */ }
        }
        onUpdate(current);
        return current;
    } catch (error) {
        signal?.throwIfAborted();
        console.warn('[OpenSDR:KiwiSDR] Verzeichnis nicht erreichbar:', url, error.message);
        return { ...(previous || { receivers: [] }), unavailable: true };
    }
}
