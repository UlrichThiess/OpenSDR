import regions from './kiwi-country-regions.js';
import { contains } from './kiwi-countries.js';
import europeBorders from './locator-europe.js';
import { countries, europe } from './band-plans.js';

export function normalizeLocator(value) {
    const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
    return /^[A-R]{2}\d{2}(?:[A-X]{2}(?:\d{2})?)?$/.test(code) ? code : '';
}

// Ganzzahlige Schritte wie bei locatorBounds, von Suedwesten aus gezaehlt.
const locatorPairs = [[2400,18,65],[240,10,48],[10,24,65],[1,10,48]];
export function locatorAt({lat,lon}, length = 6) {
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180) || ![2,4,6,8].includes(length)) return '';
    // Rundungsfehler an der Sued- und Westkante ausgleichen.
    const x = lon === 180 ? 0 : Math.min(43199, Math.floor((lon+180)*120 + 1e-10));
    const y = Math.min(43199, Math.floor((lat+90)*240 + 1e-10));
    let code = '';
    for (const [step,base,start] of locatorPairs) {
        code += String.fromCharCode(start + Math.floor(x/step)%base, start + Math.floor(y/step)%base);
        if (code.length === length) break;
    }
    return code;
}

export function locatorBounds(value) {
    const code = normalizeLocator(value);
    if (!code) return null;
    // Ganzzahlige Schritte bis zur letzten Unterteilung verhindern Rundungsfehler.
    let x = code.charCodeAt(0) - 74, y = code.charCodeAt(1) - 74, scale = 1;
    for (let i = 2; i < code.length; i += 2) {
        const base = i === 4 ? 24 : 10, start = i === 4 ? 65 : 48;
        x = x * base + code.charCodeAt(i) - start;
        y = y * base + code.charCodeAt(i + 1) - start;
        scale *= base;
    }
    return [20 * x / scale, 10 * y / scale, 20 * (x + 1) / scale, 10 * (y + 1) / scale];
}

// Schneidet ein Grenzsegment das Innere der Zelle? Auch schmale Streifen,
// Enklaven und vollstaendig eingeschlossene Inseln ohne Ecktreffer erfassen.
function crosses(ring, [west, south, east, north]) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [x, y] = ring[j], [u, v] = ring[i];
        if (Math.max(x, u) <= west || Math.min(x, u) >= east || Math.max(y, v) <= south || Math.min(y, v) >= north) continue;
        if (x === u || y === v) return true;
        const a = (west - x) / (u - x), b = (east - x) / (u - x);
        const c = (south - y) / (v - y), d = (north - y) / (v - y);
        if (Math.max(0, Math.min(a, b), Math.min(c, d)) < Math.min(1, Math.max(a, b), Math.max(c, d))) return true;
    }
    return false;
}

// Nur die Polygone entpacken, deren Begrenzung das Feld beruehrt.
const borders = [...europeBorders, ...regions.filter(([code]) => !europe.includes(code) || code === 'RU')];
function decode(ring) {
    if (typeof ring !== 'string') return ring;
    let i = 0, x = 0, y = 0;
    function delta() {
        let n = 0, shift = 0, digit;
        do {
            digit = ring.charCodeAt(i++) - 63;
            n |= (digit & 31) << shift;
            shift += 5;
        } while (digit >= 32);
        return (n >>> 1) ^ -(n & 1);
    }
    const points = [];
    while (i < ring.length) {
        x += delta(); y += delta();
        points.push([x / 10000, y / 10000]);
    }
    return points;
}

export function locatorCountries(value, polygons = borders) {
    const box = locatorBounds(value);
    return box ? countriesInBox(box, polygons) : [];
}

const rad = Math.PI / 180, earthKm = 6371.0088;

export function locatorCenter(value) {
    const bounds = locatorBounds(value);
    if (!bounds) return null;
    const [west, south, east, north] = bounds;
    return { lat: (south + north) / 2, lon: (west + east) / 2 };
}

export function bearingDegrees(center, latitude, longitude) {
    const from = center.lat * rad, to = latitude * rad, delta = (longitude - center.lon) * rad;
    const x = Math.cos(from) * Math.sin(to) - Math.sin(from) * Math.cos(to) * Math.cos(delta);
    const y = Math.sin(delta) * Math.cos(to);
    if (Math.hypot(x, y) < 1e-12) return null;
    return (Math.atan2(y, x) / rad + 360) % 360;
}

export function locatorRange(value, radius) {
    const center = locatorCenter(value);
    const km = Number(radius);
    if (!center || !Number.isFinite(km) || km <= 0) return null;
    return { ...center, km, nearby: countriesNear(center, km) };
}

export function countriesNear({lat,lon}, km) {
    // Das umschliessende Rechteck waehlt nur die Datenpakete aus. Die genaue
    // Entfernung wird fuer jeden Standort auf der Kugel berechnet.
    const dy = km / earthKm / rad;
    const dx = Math.abs(lat) + dy >= 90 ? 180 : Math.asin(Math.sin(dy * rad) / Math.cos(lat * rad)) / rad;
    return countriesInBox([lon - dx, lat - dy, lon + dx, lat + dy], borders);
}

export function distanceKm(center, latitude, longitude) {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return Infinity;
    const a = Math.sin((latitude - center.lat) * rad / 2) ** 2 + Math.cos(center.lat * rad) * Math.cos(latitude * rad)
        * Math.sin((longitude - center.lon) * rad / 2) ** 2;
    return 2 * earthKm * Math.asin(Math.sqrt(Math.min(1, a)));
}

// Der lange Weg verlaeuft mit entgegengesetzter Anfangspeilung auf demselben
// Grosskreis. Am eigenen Standort und am Gegenpunkt fehlt eine eindeutige Peilung.
export function greatCircleRoute(home, target, { longPath = false } = {}) {
    let km = distanceKm(home, target.lat, target.lon);
    let bearing = bearingDegrees(home, target.lat, target.lon);
    if (!Number.isFinite(km)) return { km, bearing:null, points:[] };
    if (longPath) {
        km = 2 * Math.PI * earthKm - km;
        if (bearing != null) bearing = (bearing + 180) % 360;
    }
    if (bearing == null) return { km, bearing, points:[] };
    const lat = home.lat * rad, course = bearing * rad;
    const sinLat = Math.sin(lat), cosLat = Math.cos(lat);
    const sinCourse = Math.sin(course), cosCourse = Math.cos(course);
    const steps = Math.max(1, Math.ceil(km / 65));
    const points = [home];
    for (let i = 1; i < steps; i++) {
        const angle = km / earthKm * i / steps;
        const sin = Math.sin(angle), cos = Math.cos(angle);
        const north = cosCourse * sin, east = sinCourse * sin;
        const z = sinLat * cos + cosLat * north;
        const x = cosLat * cos - sinLat * north;
        points.push({
            lat:Math.atan2(z, Math.hypot(x,east)) / rad,
            lon:(home.lon + Math.atan2(east,x) / rad + 540) % 360 - 180
        });
    }
    points.push(target);
    return { km, bearing, points };
}

function countriesInBox(box, polygons) {
    const [west, south, east, north] = box;
    const x = (west + east) / 2, y = (south + north) / 2;
    const matches = new Set();
    for (const [code, [w, s, e, n], outlines] of polygons) {
        if (!Object.hasOwn(countries, code) || matches.has(code) || e <= west || w >= east || n <= south || s >= north) continue;
        if (code === 'RU' && west < 60 && typeof outlines[0] !== 'string') continue;
        const rings = outlines.map(decode);
        if (rings.some(ring => crosses(ring, box)) ||
            (contains(x, y, rings[0]) && !rings.slice(1).some(ring => contains(x, y, ring)))) matches.add(code);
    }
    return [...matches].sort();
}
