import { MIN_HZ } from './frequency.js';
import { sstvWidth } from './sstv/channels.js';
import { isFtMode } from './ft8/modes.js';
import areas, { dxAreaKey } from './dx-areas.js';
import { language, locale } from './i18n.js';
import { normalizeLocator } from './locator.js';

const countries = new Intl.DisplayNames(locale, { type:'region', fallback:'none' });

// Eingangsbezeichnung fuer die Suche und die Kartenposition behalten.
// Eigene DXCC-Gebiete wie Schottland nicht dem Gesamtstaat zuschlagen.
function countryLabel(qth) {
    const grid = normalizeLocator(qth);
    if (grid) return grid;
    const key = dxAreaKey(qth);
    if (!Object.hasOwn(areas,key)) return qth;
    const name = areas[key][2];
    if (/^[A-Z]{2}$/.test(name)) {
        const label = countries.of(name);
        if (label) return label;
    } else if (language === 'de' && name) return name;
    return key.toLowerCase().replace(/\b\w+/g, word => ['and','of','de','da'].includes(word) ?
        word : word[0].toUpperCase()+word.slice(1));
}

// SpottedHam: anonyme Browser-API, maximal 5 Abfragen/min je IP.
// https://www.spottedham.com/ham-radio-spot-feed-api.php
const endpoint = 'https://www.spottedham.com/api/v1/spots?source=cluster&limit=200';
const interval = 30000, lifetime = 15 * 60000, storageKey = 'OpenSDR.dx.v1';
const clean = value => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 180) : '';

function spotMode(format, hz) {
    if (format === 'FM' || format === 'NFM') return 'NBFM';
    if (['CW', 'RTTY', 'SSTV', 'FT4', 'FT8', 'USB', 'LSB', 'AM'].includes(format)) return format;
    if (format === 'SSB' || !format) return hz < 10e6 && !(hz >= 5e6 && hz < 6e6) ? 'LSB' : 'USB';
    return 'USB';
}

export function dxRows(spots, now) {
    const byId = new Map(), latest = new Map();
    for (const spot of spots) {
        if (spot?.source !== 'cluster' || !Number.isSafeInteger(spot.id)) continue;
        const station = clean(spot.callsign).toUpperCase(), hz = Math.round(Number(spot.frequency_mhz) * 1e6);
        const at = Date.parse(spot.spotted_utc);
        if (!/^[A-Z0-9/.-]{2,24}$/.test(station) || !/\d/.test(station) || !(hz >= MIN_HZ && hz <= 250e9) ||
            !(at > now - lifetime && at <= now + 60000)) continue;
        const format = clean(spot.mode).toUpperCase().slice(0, 16), mode = spotMode(format, hz);
        const spotter = clean(spot.spotter), comment = clean(spot.comment), operator = clean(spot.qth);
        const countryName = countryLabel(operator);
        byId.set(spot.id, {
            local:true, band:'dx', station, khz:hz / 1000, at, mode, format, language:format, operator, countryName,
            dxGrid:clean(spot.dx_grid), utc:new Date(at).toISOString().slice(11, 16), spotter, comment,
            aliases:['DX-Cluster', spotter, comment, countryName].join(' '),
            width:mode === 'SSTV' ? sstvWidth(hz) : mode === 'CW' ? 50 : mode === 'NBFM' ? 12500 : mode === 'AM' ? 9000 : format === 'RTTY' ? 500 : isFtMode(mode) ? 3000 : 2700
        });
    }
    for (const row of byId.values()) {
        const key = row.station + '/' + row.khz + '/' + row.format;
        if (!(latest.get(key)?.at > row.at)) latest.set(key, row);
    }
    return [...latest.values()].sort((a,b) => a.khz - b.khz || b.at - a.at);
}

function retryDelay(value, now) {
    if (!value) return 0;
    return /^\d+$/.test(value) ? Number(value) * 1000 : Math.max(0, (Date.parse(value) || 0) - now);
}

// Ein Taktgeber fuer Skala und Liste. Tabs derselben Website koennen den
// letzten Abruf unter einem Web Lock wiederverwenden, auch nach einem Reload.
export function createDxFeed(publish, { request = globalThis.fetch, clock = Date.now, locks = globalThis.navigator?.locks,
    storage = () => globalThis.localStorage } = {}) {
    let rows = [], spots = [], busy = false, next = 0, last = 0, delay = interval, error = false;
    function saved() {
        try { return JSON.parse(storage()?.getItem(storageKey) || 'null'); } catch { return null; }
    }
    function save() {
        try { storage()?.setItem(storageKey, JSON.stringify({ spots, next, last, error, delay })); } catch { /* privates Fenster */ }
    }
    async function refresh() {
        const now = clock();
        const cached = saved();
        if (cached?.next > next && Array.isArray(cached.spots) && Number.isFinite(cached.last) && Number.isFinite(cached.delay)) {
            ({ next, last, error, delay, spots } = cached);
            if (next > now) {
                rows = dxRows(spots, now);
                publish(rows, error, last);
                return;
            }
        }
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        let retry = 0;
        try {
            // Zwei Minuten Ueberlappung erfassen spaet gemeldete und korrigierte Spots.
            const since = last > now - lifetime ? '&since=' + Math.floor((last - 120000) / 1000) : '';
            const response = await request(endpoint + since, {
                signal: controller.signal, credentials:'omit', referrerPolicy:'no-referrer', cache:'no-store'
            });
            if (!response.ok) {
                retry = retryDelay(response.headers?.get('Retry-After'), clock());
                throw Error('HTTP ' + response.status);
            }
            const data = await response.json();
            if (data?.ok !== true || !Array.isArray(data.spots)) throw Error('DX-Cluster');
            const merged = new Map();
            for (const spot of [...spots, ...data.spots]) {
                const at = Date.parse(spot?.spotted_utc);
                if (spot?.source === 'cluster' && at > now - lifetime && at <= now + 60000) merged.set(spot.id, spot);
            }
            spots = [...merged.values()].sort((a,b) => b.spotted_utc.localeCompare(a.spotted_utc)).slice(0, 2000);
            last = now;
            delay = interval;
            error = false;
        } catch (reason) {
            delay = Math.min(300000, delay * 2);
            error = true;
            console.warn('[OpenSDR] DX-Cluster', reason);
        } finally {
            clearTimeout(timeout);
        }
        next = now + Math.max(delay, retry);
        rows = dxRows(spots, clock());
        save();
        publish(rows, error, last);
    }
    return async function tick(active) {
        const now = clock();
        if (rows.some(row => row.at <= now - lifetime)) {
            rows = rows.filter(row => row.at > now - lifetime);
            publish(rows, error, last);
        }
        if (!active || busy || now < next) return;
        busy = true;
        try {
            if (locks?.request) {
                try { await locks.request(storageKey, refresh); }
                catch (reason) {
                    if (reason.name !== 'SecurityError') throw reason;
                    await refresh();
                }
            } else await refresh();
        } finally { busy = false; }
    };
}
