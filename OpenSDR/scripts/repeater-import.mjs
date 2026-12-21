// Nur Empfangsdaten. Die API-Zugangsdaten und Freitexte der Betreiber bleiben lokal.
import { distanceKm, locatorCenter, normalizeLocator } from '../src/locator.js';
import { countries } from '../src/band-plans.js';

const bands = [[28,29.7],[50,54],[70,70.5],[144,148],[220,225],[420,450],[902,928],[1240,1325]];
export const inBand = hz => Number.isSafeInteger(hz) && bands.some(([lo,hi]) => hz >= lo*1e6 && hz <= hi*1e6);
const key = (hz,call,country) => [hz,call,country].join('/');
const byFrequency = (a,b) => a[0]-b[0] || a[1].localeCompare(b[1],'en');
const clean = value => String(value ?? '').replace(/[<>\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim();
const position = (lat,lon) => Number.isFinite(lat) && Number.isFinite(lon) &&
    Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat !== 0 || lon !== 0);
const formats = new Map([
    ['FM','FM'],['FM-FUNKNETZ','FM'],['NFM','FM'],['C4FM','C4FM'],['YSF','C4FM'],
    ['DSTAR','D-STAR'],['D-STAR','D-STAR'],['DMR','DMR'],['TETRA','TETRA'],
    ['M17','M17'],['NXDN','NXDN'],['P25','P25']
]);

// Abgleich mit den Ortsverbaenden (Quellen in BANDPLAN.md). Ein altes
// Rufzeichen gilt nur auf der angegebenen Ausgabe, nie fuer den ganzen Standort.
const local = [
    { hz:439175000, call:'DB0DB', place:'Hochblauen, Aussichtsturm', format:'FM/C4FM', alias:'DB0YE', club:'DARC A47' },
    { hz:438700000, call:'DB0FRG', place:'Freiburg/Schauinsland', format:'FM', club:'DARC A05' },
    { hz:145750000, call:'DB0ZF', place:'Kaiserstuhl, Totenkopf', format:'FM', club:'VFDB Z06' },
    { hz:1298550000, call:'DB0ZF', place:'Kaiserstuhl, Totenkopf', format:'FM', club:'VFDB Z06' },
    { hz:438850000, call:'DB0ZF', place:'Kaiserstuhl, Totenkopf', format:'FM', club:'VFDB Z06' },
    { hz:438900000, call:'DB0FB', place:'Feldberg, Schwarzwald', format:'FM', club:'DARC A34' },
    { hz:438475000, call:'DB0WBD', place:'Bonndorf', format:'D-STAR', club:'DARC A34' },
    { hz:438375000, call:'DB0WBD', place:'Bonndorf', format:'C4FM', club:'DARC A34' },
    { hz:439487500, call:'DB0TIT', place:'Titisee-Neustadt', format:'D-STAR/C4FM', club:'DARC A34' },
    { hz:439000000, call:'DB0TN', place:'Brandenkopf', format:'FM/C4FM', club:'DARC A28' },
    { hz:439400000, call:'DB0LHR', place:'Lahr', format:'FM', club:'VFDB Z06' }
];

// Standortdaten aus afu.tools / HamnetDB, genauer als die Mitte eines Locatorfeldes.
const sites = new Map([
    ['DB0FRG',[47.95039,7.87548]], ['DB0DB',[47.77838,7.70124]], ['DB0ZF',[48.08089,7.66908]], ['DB0FB',[47.87263,8.00565]],
    ['DB0TN',[48.33866,8.15399]], ['DB0LHR',[48.34845,7.8638]], ['DB0WBD',[47.82467,8.342]],
    ['DB0TIT',[47.9475,8.23333]]
]);

// JSON-Schnittstelle von afu.tools. RX/TX aus Sicht des Empfangsgeraets.
// Nur die Relaisausgabe uebernehmen, keine Simplexkanaele oder virtuellen Bridges.
export function afuSnapshot(data) {
    const credit = clean(data.quellenangabe?.nennung);
    if (!credit.includes('afu.tools') || !Array.isArray(data.repeaters) ||
        (data.count != null && data.count !== data.repeaters.length)) throw Error('Unvollstaendiger afu.tools-Export');
    const rows = [];
    for (const row of data.repeaters) {
        const hz = Math.round(row.rx_mhz * 1e6), input = Math.round(row.tx_mhz * 1e6);
        if (!inBand(hz) || !Number.isSafeInteger(input) || input <= 0 || hz === input) continue;
        const call = clean(row.callsign).toUpperCase(), country = clean(row.land).toUpperCase() || (/^D[A-R]\d/.test(call) ? 'DE' : '');
        const mode = formats.get(clean(row.mode).toUpperCase());
        if (!mode || !countries[country] || !/^[A-Z0-9][A-Z0-9/-]{2,19}$/.test(call) ||
            !/\d/.test(call) || !/[A-Z]/.test(call) || call.endsWith('-XLX')) continue;
        const grid = normalizeLocator(row.locator);
        const item = [hz,call,country,clean(row.qth).slice(0,90),grid,mode];
        if (position(row.lat,row.lon)) item.push(row.lat,row.lon);
        rows.push(item);
    }
    if (!rows.length) throw Error('Keine Relais im afu.tools-Export');
    return { credit, rows:rows.sort(byFrequency) };
}

export const jsonRows = rows => '[\n' + rows.map(row=>JSON.stringify(row)).join(',\n') + '\n]\n';
export const snapshotText = ({ credit,rows }) => '{"credit":' + JSON.stringify(credit) + ',"rows":' + jsonRows(rows).trimEnd() + '}\n';

export function mergeRepeaters(hearham, afu) {
    const stations = new Map();
    for (const row of hearham) {
        // Rochlitzer Berg: in HearHam um 100 Hz versetzt. Kein allgemeines
        // Runden, benachbarte Ausgaben muessen eigenstaendig bleiben.
        const [hz,call,country] = row;
        const corrected = hz === 438762600 && call === 'DM0RLB' && country === 'DE'
            ? [438762500,...row.slice(1)] : row;
        stations.set(key(corrected[0],call,country),corrected);
    }
    for (const [hz,name,country,place,grid,mode,lat,lon] of afu.rows) {
        // Modul-/Bandkennung nur zusammenfassen, wenn das Grundrufzeichen
        // auf exakt derselben Frequenz vorhanden ist.
        const base = name.replace(/-(?:[ABCUV]|10|23|70)$/,'');
        const call = stations.has(key(hz,base,country)) ? base : name;
        const id = key(hz,call,country), old = stations.get(id);
        const modes = new Set([...(old?.[6].split('/') || []),mode]);
        if (modes.has('C4FM')) modes.delete('YSF');
        const meta = { ...old?.[7], credit:afu.credit };
        if (call !== name) meta.alias = name;
        // Bestehende Koordinaten vor einem ungenauen Locatorzentrum bevorzugen.
        // Bei groben Abweichungen sind haeufig gleichnamige Orte verwechselt.
        const center = locatorCenter(grid);
        let latitude = old?.[4], longitude = old?.[5], city = old?.[3] || place;
        const conflict = center && grid.length >= 6 && position(latitude,longitude) &&
            distanceKm(center,latitude,longitude) > 10;
        if (position(lat,lon)) {
            latitude = lat; longitude = lon;
            delete meta.approx;
        } else if (center && (!position(latitude,longitude) || conflict)) {
            latitude = +center.lat.toFixed(5); longitude = +center.lon.toFixed(5);
            meta.approx = true;
        }
        if (conflict && place) city = place;
        if (grid) meta.grid = grid;
        stations.set(id,[hz,call,country,city,latitude ?? null,longitude ?? null,[...modes].sort().join('/'),meta]);
    }
    // Die bestaetigten Ortsverbandsdaten haben Vorrang, auch bei spaeteren Updates.
    for (const {hz,call,place,format,alias,club} of local) {
        const id = key(hz,call,'DE'), meta = { ...stations.get(id)?.[7] };
        const [lat,lon] = sites.get(call);
        delete meta.approx;
        if (alias) {
            stations.delete(key(hz,alias,'DE'));
            meta.alias = alias;
        }
        meta.operator = club;
        meta.credit = [meta.credit || 'afu.tools', !meta.credit?.includes('HamnetDB') && 'HamnetDB'].filter(Boolean).join(' · ');
        stations.set(id,[hz,call,'DE',place,lat,lon,format,meta]);
    }
    return [...stations.values()].sort(byFrequency);
}
