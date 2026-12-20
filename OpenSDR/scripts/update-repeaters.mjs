// HearHam-Export fuer den Offlinebetrieb. Nur Empfangsdaten, keine Freitexte der Betreiber.
import { readFile, writeFile } from 'node:fs/promises';
import { countriesNear } from '../src/locator.js';
import { kiwiCountry } from '../src/kiwi-countries.js';
import { countries } from '../src/band-plans.js';

const url = 'https://hearham.com/api/repeaters/v1';
const path = process.argv[2];
async function download() {
    const response = await fetch(url);
    if (!response.ok) throw Error('HearHam HTTP ' + response.status);
    return response.json();
}
const input = path ? JSON.parse(await readFile(path, 'utf8')) : await download();
const names = new Intl.DisplayNames('en', { type:'region' });
const labels = Object.keys(countries).map(code => [code, names.of(code)]);
labels.push(['US','USA'], ['GB','UK'], ['CZ','Czech Republic']);
const bands = [[28,29.7],[50,54],[70,70.5],[144,148],[220,225],[420,450],[902,928],[1240,1325]];
// Plausibilitaetspruefung fuer haeufige Rufzeichenreihen in Mitteleuropa.
// https://www.itu.int/gladapp/Allocation/CallSigns
const prefixes = [[/^D[A-R]\d/,'DE'], [/^OE\d/,'AT'], [/^HB[39]/,'CH'], [/^F\d/,'FR'], [/^I[A-Z]?\d/,'IT']];
const stations = new Map();
for (const row of input) {
    // frequency ist die Ausgabe des Relais. offset betrifft ausschliesslich den Uplink.
    const hz = row.frequency, call = row.callsign.trim().toUpperCase();
    if (!row.operational || !row.offset || !Number.isSafeInteger(hz) || !bands.some(([lo,hi]) => hz >= lo*1e6 && hz <= hi*1e6)) continue;
    if (!/^[A-Z0-9][A-Z0-9/-]{2,19}$/.test(call) || !/\d/.test(call) || !/[A-Z]/.test(call)) continue;
    const modes = row.mode.toUpperCase().replaceAll('DSTAR','D-STAR').match(/N?FM|DMR|D-STAR|YSF|M17|P25|NXDN|AX25/g);
    if (!modes) continue;
    let { latitude:lat, longitude:lon } = row;
    const city = row.city.replace(/[<>\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim();
    const parts = city.split(',');
    const geo = kiwiCountry([lat,lon]);
    // US-Bundesstaaten wie New Jersey und Georgia sind keine Laenderangaben.
    const stated = labels.find(([,label]) => parts.slice(1).some(part => part.trim() === label));
    const prefix = prefixes.find(([pattern]) => pattern.test(call));
    const country = geo === 'US' || geo === 'CA' ? geo : stated?.[0] || prefix?.[1] || geo;
    if (!countries[country]) continue;
    // Grenzlagen und kleine Inseln tolerieren. Widerspruechliche Koordinaten
    // bleiben leer und erzeugen weder eine falsche Peilung noch einen Kartenlink.
    if (geo !== country && (!Number.isFinite(lat) || !Number.isFinite(lon) || !countriesNear({lat,lon}, 10).includes(country))) {
        lat = lon = null;
    }
    const place = parts[0].trim().slice(0,90);
    const key = [hz,call,country].join('/');
    const prior = stations.get(key);
    const format = [...new Set([...(prior?.[6].split('/') || []), ...modes])].sort().join('/');
    stations.set(key, prior && prior[4] != null ? [...prior.slice(0,6),format] : [hz,call,country,place,lat,lon,format]);
}
const rows = [...stations.values()].sort((a,b) => a[0]-b[0] || a[1].localeCompare(b[1],'en'));
if (!rows.length) throw Error('Keine Relais im HearHam-Export');
await writeFile(new URL('../public/repeaters.json',import.meta.url), '[\n' + rows.map(row=>JSON.stringify(row)).join(',\n') + '\n]\n');
console.log(rows.length, 'Relais, davon', rows.filter(row=>row[2]==='DE').length, 'in Deutschland');
