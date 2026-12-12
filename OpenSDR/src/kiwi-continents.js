import regions from './kiwi-continent-regions.js';

export const kiwiContinents = ['EU', 'AF', 'AS', 'NA', 'SA', 'OC', 'AN', 'unknown'];

export function kiwiGps(value) {
    const pair = typeof value === 'string' ? value.replace(/[()]/g, '').split(',').map(Number) : value;
    return Array.isArray(pair) && pair.length === 2 && pair.every(Number.isFinite)
        && Math.abs(pair[0]) <= 90 && Math.abs(pair[1]) <= 180 && pair.some(number => number !== 0) ? pair.slice() : null;
}

function contains(x, y, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[i], [bx, by] = ring[j];
        if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
    }
    return inside;
}

export function kiwiContinent(value) {
    const gps = kiwiGps(value);
    if (!gps) return 'unknown';
    const [y, x] = gps;
    // Kontinente nach Empfaengerkoordinaten, niemals nach Proxy-IP oder TLD.
    for (const [code, [west, south, east, north], ring] of regions) {
        if (x >= west && x <= east && y >= south && y <= north && (!ring || contains(x, y, ring))) return code;
    }
    // Grobe Kuestenlinien koennen einen Landstandort knapp ausserhalb zeigen.
    // Hoechstens ca. 55 km zur naechsten Kontinentgrenze; sonst unbekannt.
    let nearest = 'unknown', distance = .5 ** 2;
    const scale = Math.cos(y * Math.PI / 180);
    for (const [code, [west, south, east, north], outline] of regions) {
        if (x < west - 1 || x > east + 1 || y < south - .5 || y > north + .5) continue;
        const ring = outline || [[west, south], [west, north], [east, north], [east, south], [west, south]];
        for (let i = 1; i < ring.length; i++) {
            const ax = (ring[i - 1][0] - x) * scale, ay = ring[i - 1][1] - y;
            const dx = (ring[i][0] - ring[i - 1][0]) * scale, dy = ring[i][1] - ring[i - 1][1];
            const t = dx || dy ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy))) : 0;
            const d = (ax + t * dx) ** 2 + (ay + t * dy) ** 2;
            if (d < distance) { distance = d; nearest = code; }
        }
    }
    return nearest;
}
