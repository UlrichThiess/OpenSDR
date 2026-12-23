import { modelField } from './muf-ipe.js';

// MUF(3000) aus Ionosonden. Keine Koordinaten oder Empfangsdaten an den Dienst senden.
export const mufSource = 'https://prop.kc2g.com/api/stations.json';
const hour = 3600000, rad = Math.PI / 180;
export const wrapLongitude = lon => ((lon + 180) % 360 + 360) % 360 - 180;

function number(value) {
    return typeof value === 'number' || typeof value === 'string' && value.trim() ? Number(value) : NaN;
}

export function mufObservations(rows, now = Date.now(), mode = 'muf') {
    const sites = new Map();
    for (const row of Array.isArray(rows) ? rows : []) {
        const lat = number(row?.station?.latitude), lon = number(row?.station?.longitude);
        const fof2 = number(row?.fof2), cs = number(row?.cs);
        const mhz = mode === 'fof2' ? fof2 : number(row?.mufd);
        const stamp = row?.time;
        if (!(Math.abs(lat) <= 90 && lon >= -180 && lon <= 360 && mhz > 0 && mhz <= 120)
            || cs === 0 || typeof stamp !== 'string') continue;
        // KC2G liefert UTC ohne Zeitzonensuffix und oestliche Laengen bis 360 Grad.
        const time = Date.parse(/Z$|[+-]\d\d:?\d\d$/i.test(stamp) ? stamp : stamp + 'Z');
        if (!Number.isFinite(time) || time > now + 120000) continue;
        const point = { lat, lon:wrapLongitude(lon), mhz, time, fof2:mode === 'muf' && fof2 > 0 && fof2 <= mhz ? fof2 : null,
            code:String(row.station.code || '').slice(0, 12), confidence:cs > 0 ? Math.min(cs / 100, 1) : .6 };
        const key = lat + '/' + point.lon, old = sites.get(key);
        if (!old || time > old.time || time === old.time && point.confidence > old.confidence) sites.set(key, point);
    }
    const points = [...sites.values()].sort((a, b) => b.time - a.time);
    const fresh = points.filter(p => p.time >= now - hour);
    if (fresh.length >= 3) return fresh;
    // Bei Ausfall die letzte Gruppe aus mindestens drei Sonden innerhalb einer Stunde suchen.
    // Einzelne frische Sonden duerfen alten Daten keinen aktuellen Zeitstempel geben.
    for (let i = fresh.length; i + 2 < points.length; i++) {
        const since = points[i].time - hour;
        if (points[i+2].time >= since) return points.slice(i).filter(p => p.time >= since);
    }
    return fresh;
}

// Die quadratische Sehnenlaenge auf der Einheitskugel ist an Polen und Datumsgrenze stetig.
// Nahe, aktuelle und gut bewertete Messungen erhalten das groesste Gewicht.
function xyz(lat, lon) {
    const cos = Math.cos(lat * rad);
    return [cos * Math.cos(lon * rad), cos * Math.sin(lon * rad), Math.sin(lat * rad)];
}

export function mufInterpolator(points) {
    const stations = points.map(p => {
        const [x,y,z] = xyz(p.lat, p.lon);
        return { ...p, x,y,z, quality:p.confidence * Math.exp((p.time - points[0].time) / hour) };
    });
    return (lat, lon) => {
        if (!stations.length) return null;
        const [x,y,z] = xyz(lat, wrapLongitude(lon));
        let sum = 0, weight = 0, critical = 0, fWeight = 0, min = Infinity;
        for (const p of stations) {
            const d = (x-p.x)**2 + (y-p.y)**2 + (z-p.z)**2;
            if (d < 1e-14) return { mhz:p.mhz, fof2:p.fof2, km:0 };
            min = Math.min(d, min);
            const w = p.quality / (d * Math.sqrt(d));
            sum += p.mhz * w;
            weight += w;
            if (p.fof2) { critical += p.fof2 * w; fWeight += w; }
        }
        const km = 12742 * Math.asin(Math.min(1, Math.sqrt(min) / 2));
        return { mhz:sum / weight, fof2:fWeight ? critical / fWeight : null, km };
    };
}

// Frequenzstufen der KC2G-Weltkarte (MUF fuer einen 3000-km-Sprung).
export const mufLevels = [5.3, 7, 10.1, 14, 18, 21, 24.8, 28];
export const fof2Levels = [2, 3, 4, 5, 6, 7, 9, 12];
export const fof2Source = 'https://prop.kc2g.com/renders/current/fof2-normal-now.geojson';
export const contourSource = 'https://prop.kc2g.com/renders/current/mufd-normal-now.geojson';

export function mufBandState(band, value) {
    // Lang-/Mittelwelle und lokale VHF-/UHF-Dienste nicht als offen oder geschlossen einstufen.
    if (!band || band.allBands || band.low < 1800000 || band.high > 54000000) return 'neutral';
    if (!value) return 'unknown';
    if (band.high <= value.low * 1e6) return 'below';
    if (band.low > value.high * 1e6 || value.low !== value.high && band.low === value.high * 1e6) return 'above';
    return 'partial';
}

function frequencyRange(index, levels) {
    return { index, low:levels[index - 1] ?? 0, high:levels[index] ?? Infinity };
}

export function contourField(data, time, downloaded = false, mode = 'muf') {
    if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features)) return null;
    // foF2 hat eigene Isolinien. Hoechstens acht Grenzen in der Legende anzeigen.
    let levels = mufLevels;
    if (mode === 'fof2') {
        const all = [...new Set(data.features.filter(f => f?.geometry?.type === 'LineString')
            .map(f => number(f.properties?.['level-value'])).filter(v => v > 0 && v < 50))].sort((a,b) => a-b);
        levels = all.length <= 8 ? all : Array.from({length:8}, (_,i) => all[Math.round(i * (all.length-1) / 7)]);
    }
    const lines = [];
    // Die hoehere Seite liegt in Laufrichtung links. Am noerdlichsten
    // Abschnitt jeder Stufe bestimmt die Laufrichtung den Wert am Nordpol.
    const north = new Map();
    for (const feature of data.features) {
        const path = feature?.geometry?.coordinates, level = number(feature?.properties?.['level-value']);
        if (!levels.includes(level) || feature?.geometry?.type !== 'LineString'
            || !Array.isArray(path) || path.length < 2 || !path.every(p => Array.isArray(p)
                && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90)) continue;
        const index = levels.indexOf(level) + 1;
        lines.push({ level, path });
        for (let i = 1; i < path.length; i++) {
            const [x,y] = path[i-1], [u,v] = path[i];
            if (x !== u && y + v > (north.get(index)?.height ?? -Infinity)) {
                north.set(index, { height:y + v, high:u > x });
            }
        }
    }
    if (!north.size) return null;
    // Fehlende untere Konturen liegen komplett unterhalb des Kartenminimums.
    let pole = Math.min(...north.keys()) - 1;
    for (const [index, entry] of north) if (entry.high) pole = Math.max(pole, index);

    // Je Laengengrad nur die geschnittenen Segmente pruefen, auch bei erneutem Zeichnen.
    const buckets = Array.from({length:360}, () => []);
    for (const {level, path} of lines) {
        const index = levels.indexOf(level) + 1;
        for (let i = 1; i < path.length; i++) {
            const [x,y] = path[i-1], [u,v] = path[i];
            const west = Math.min(x,u), east = Math.max(x,u);
            if (x === u) continue;
            const edge = {west, east, x, y, slope:(v-y)/(u-x), south:u > x ? index-1 : index};
            for (let j = Math.floor(west); j < east; j++) buckets[j + 180].push(edge);
        }
    }
    function column(longitude) {
        const lon = wrapLongitude(longitude);
        const crossings = [];
        for (const edge of buckets[Math.floor(lon)+180]) {
            if (lon >= edge.west && lon < edge.east) crossings.push({
                lat:edge.y + (lon - edge.x) * edge.slope, south:edge.south
            });
        }
        crossings.sort((a,b) => b.lat-a.lat);
        return lat => {
            let index = pole;
            for (const cross of crossings) {
                if (cross.lat < lat) break;
                index = cross.south;
            }
            return index;
        };
    }
    return { time, downloaded, lines, levels, column, sample:(lat, lon) => frequencyRange(column(lon)(lat), levels) };
}

// Ersatz bei fehlender GeoJSON-Freigabe. Die Weltkarte wird erst beim Oeffnen berechnet.
export function stationField(rows, now = Date.now(), mode = 'muf') {
    return fromPoints(mufObservations(rows, now, mode), mode === 'fof2' ? fof2Levels : mufLevels);
}

function fromPoints(points, levels) {
    if (points.length < 3) return null;
    const interpolate = mufInterpolator(points);
    function sample(lat, lon) {
        const value = interpolate(lat, lon);
        const index = levels.filter(level => level <= value.mhz).length;
        return { ...value, index, low:value.mhz, high:value.mhz };
    }
    return { points, levels, time:points[0].time, sample };
}

async function requestJson(url, request) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
        const response = await request(url, {
            signal:controller.signal, credentials:'omit', referrerPolicy:'no-referrer', cache:'no-cache'
        });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return { data:await response.json(), modified:Date.parse(response.headers.get('Last-Modified')) };
    } finally { clearTimeout(timeout); }
}

function snapshotField(snapshot, now, mode) {
    const { data, time, downloaded, stations } = snapshot;
    if (!Number.isFinite(time) || time > now + 120000) return null;
    if (snapshot.model) return mode === 'muf' ? modelField(snapshot,mufLevels) : null;
    return stations ? stationField(data, time, mode) : contourField(data, time, downloaded, mode);
}

export async function fetchMuf(request = fetch, clock = Date.now, mode = 'muf', onData) {
    let best = null;
    function offer(snapshot) {
        const field = snapshotField(snapshot, clock(), mode);
        if (!field || best && field.time <= best.time) return;
        best = field;
        onData?.(field, snapshot);
    }
    try {
        const { data, modified } = await requestJson(mode === 'fof2' ? fof2Source : contourSource, request);
        const downloaded = !Number.isFinite(modified);
        offer({ data, time:downloaded ? clock() : modified, downloaded });
        if (best && best.time >= clock() - hour) return best;
    } catch { /* Die JSON-Schnittstelle kann getrennt vom Kartenserver erreichbar sein. */ }
    try {
        const { data } = await requestJson(mufSource, request);
        offer({ data, time:clock(), stations:true });
    } catch { /* Auch ohne Sondendaten bleibt die letzte Karte nutzbar. */ }
    return best;
}

function prefer(result, previous, now) {
    if (!result || result === previous) return false;
    if (!previous) return true;
    // Bei zwei aktuellen Staenden haben Messdaten Vorrang vor Modellen.
    if (result.time >= now-hour && previous.time >= now-hour && !!result.model !== !!previous.model) return !result.model;
    return result.time > previous.time;
}

// Je Ebene nur den letzten nutzbaren Stand speichern, ohne Standort oder Empfangsdaten.
export function cachedMuf(mode, clock = Date.now, request = fetch, storage = () => globalThis.localStorage, loadModel) {
    const key = 'opensdr-map-' + mode + '-v1';
    let latest;
    return async show => {
        if (latest === undefined) {
            latest = null;
            try {
                const saved = JSON.parse(storage()?.getItem(key) || 'null');
                if (saved) latest = snapshotField(saved, clock(), mode);
            } catch { /* Ein fehlender oder unlesbarer Speicher verhindert keinen Abruf. */ }
            if (latest) show(latest);
        }
        function remember(field, snapshot) {
            if (!prefer(field,latest,clock())) return;
            latest = field;
            if (field.time < clock() - hour) show(field);
            try { storage()?.setItem(key, JSON.stringify(snapshot)); } catch { /* Speicher gesperrt oder voll. */ }
        }
        const field = await fetchMuf(request, clock, mode, remember);
        if (mode === 'muf' && loadModel && (!field || field.time < clock()-hour)) {
            try {
                const snapshot = await loadModel();
                const model = snapshot && snapshotField(snapshot,clock(),mode);
                if (model && model.time >= clock()-hour) {
                    remember(model,snapshot);
                    return model;
                }
            } catch { /* Auch ohne NOAA bleibt der letzte Stand erhalten. */ }
        }
        return field;
    };
}

export function mufFeed(onChange, load, clock = Date.now) {
    load ??= cachedMuf('muf', clock);
    const interval = 15 * 60000, retry = 2 * 60000;
    let field = null, pending = false, next = 0, failed = false, active = false, timer;
    function keepNewest(result) {
        if (!prefer(result,field,clock())) return false;
        field = result;
        return true;
    }
    // Bei Einzelmessungen und fehlendem Kartenzeitstempel gilt das Abrufintervall.
    function manualAt() {
        if (!field || failed || field.time < clock() - hour) return 0;
        return field.points || field.downloaded ? next : field.time + interval;
    }
    function publish() {
        clearTimeout(timer);
        const now = clock();
        const stale = Boolean(field && field.time < now - hour);
        if (stale || field?.model) next = Math.min(next, now + retry);
        const ready = manualAt();
        onChange({ field, stale, pending, failed, canRefresh: !pending && now >= ready });
        if (!active) return;
        // Auch ohne neuen Abruf genau nach der ersten Stunde auf Rot wechseln.
        const change = field && !stale ? field.time + hour + 1 : Infinity;
        const due = Math.min(change, pending ? Infinity : next, !pending && ready > now ? ready : Infinity);
        if (Number.isFinite(due)) timer = setTimeout(refresh, Math.max(1, due - now));
    }
    async function refresh(force = false) {
        if (!active || pending || clock() < (force ? manualAt() : next)) return publish();
        pending = true;
        publish();
        try {
            const result = await load(preview => { if (keepNewest(preview)) publish(); });
            keepNewest(result);
            failed = !result;
        } catch { failed = true; }
        pending = false;
        next = clock() + (failed ? retry : interval);
        publish();
    }
    return {
        refresh,
        setActive(visible) {
            if (visible === active) return;
            active = visible;
            if (visible) return refresh();
            clearTimeout(timer);
        }
    };
}
