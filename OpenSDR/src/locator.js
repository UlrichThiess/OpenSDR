import regions from './kiwi-country-regions.js';
import { contains } from './kiwi-countries.js';
import europeBorders from './locator-europe.js';
import { countries, europe } from './band-plans.js';

export function normalizeLocator(value) {
    const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
    return /^[A-R]{2}\d{2}(?:[A-X]{2}(?:\d{2})?)?$/.test(code) ? code : '';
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
    if (!box) return [];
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
