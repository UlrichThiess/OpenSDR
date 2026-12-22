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
        if (!(time > now - hour && time <= now + 120000)) continue;
        const point = { lat, lon:wrapLongitude(lon), mhz, time, fof2:mode === 'muf' && fof2 > 0 && fof2 <= mhz ? fof2 : null,
            code:String(row.station.code || '').slice(0, 12), confidence:cs > 0 ? Math.min(cs / 100, 1) : .6 };
        const key = lat + '/' + point.lon, old = sites.get(key);
        if (!old || time > old.time || time === old.time && point.confidence > old.confidence) sites.set(key, point);
    }
    return [...sites.values()].sort((a, b) => b.time - a.time);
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

export async function fetchMuf(request = fetch, clock = Date.now, mode = 'muf') {
    try {
        const { data, modified } = await requestJson(mode === 'fof2' ? fof2Source : contourSource, request);
        const now = clock();
        const field = contourField(data, Number.isFinite(modified) ? modified : now, !Number.isFinite(modified), mode);
        if (field && field.time > now - hour && field.time <= now + 120000) return field;
    } catch { /* Die JSON-Schnittstelle kann getrennt vom Kartenserver erreichbar sein. */ }
    const { data } = await requestJson(mufSource, request);
    return stationField(data, clock(), mode);
}

export function mufFeed(onChange, load = fetchMuf, clock = Date.now) {
    const interval = 15 * 60000, retry = 2 * 60000;
    let field = null, pending = false, next = 0, failed = false, active = false, timer;
    // Bei Einzelmessungen und fehlendem Kartenzeitstempel gilt das Abrufintervall.
    function manualAt() {
        if (!field || failed) return 0;
        return field.points || field.downloaded ? next : field.time + interval;
    }
    function publish() {
        clearTimeout(timer);
        const now = clock();
        if (field?.points && field.points.at(-1).time <= now - hour) {
            field = fromPoints(field.points.filter(p => p.time > now - hour), field.levels);
        }
        if (field && field.time <= now - hour) field = null;
        const ready = manualAt();
        onChange({ field, pending, failed, canRefresh: !pending && now >= ready });
        if (!active) return;
        const expiry = field ? (field.points?.at(-1).time ?? field.time) + hour : Infinity;
        // Vor dem naechsten automatischen Abruf ggf. nur den Knopf freigeben.
        const due = Math.min(expiry, pending ? Infinity : next, !pending && ready > now ? ready : Infinity);
        if (Number.isFinite(due)) timer = setTimeout(refresh, Math.max(50, due - now));
    }
    async function refresh(force = false) {
        if (!active || pending || clock() < (force ? manualAt() : next)) return publish();
        pending = true;
        publish();
        try {
            const result = await load();
            if (result) field = result;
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
