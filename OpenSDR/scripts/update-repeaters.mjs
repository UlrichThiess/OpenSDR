// HearHam und afu.tools fuer den Offlinebetrieb. Der API-Schluessel bleibt im Importprozess.
import { afuSnapshot, inBand, inputFrequencies, jsonRows, mergeRepeaters, snapshotText } from './repeater-import.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { countriesNear } from '../src/locator.js';
import { kiwiCountry } from '../src/kiwi-countries.js';
import { countries } from '../src/band-plans.js';

const [path, afuPath] = process.argv.slice(2);
const cache = new URL('./afu-repeaters.json',import.meta.url);
const readJson = async path => JSON.parse(await readFile(path,'utf8'));
async function download(url, headers) {
    const response = await fetch(url,{ headers, redirect:headers ? 'error' : 'follow', signal:AbortSignal.timeout(60000) });
    if (!response.ok) throw Error(new URL(url).hostname + ' HTTP ' + response.status);
    return response.json();
}
const input = path ? await readJson(path) : await download('https://hearham.com/api/repeaters/v1');
const names = new Intl.DisplayNames('en', { type:'region' });
const labels = Object.keys(countries).map(code => [code, names.of(code)]);
labels.push(['US','USA'], ['GB','UK'], ['CZ','Czech Republic']);
// Plausibilitaetspruefung fuer haeufige Rufzeichenreihen in Mitteleuropa.
// https://www.itu.int/gladapp/Allocation/CallSigns
const prefixes = [[/^D[A-R]\d/,'DE'], [/^OE\d/,'AT'], [/^HB[39]/,'CH'], [/^F\d/,'FR'], [/^I[A-Z]?\d/,'IT']];
const stations = new Map();
for (const row of input) {
    // frequency ist die Ausgabe des Relais. offset betrifft ausschliesslich den Uplink.
    const hz = row.frequency, call = row.callsign.trim().toUpperCase();
    if (!row.operational || !row.offset || !inBand(hz)) continue;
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
    const inputs = inputFrequencies(hz, prior?.[7]?.inputs, hz + Number(row.offset));
    const station = prior && prior[4] != null ? prior.slice(0,6) : [hz,call,country,place,lat,lon];
    station.push(format);
    if (inputs.length) station.push({ inputs });
    stations.set(key, station);
}
if (!stations.size) throw Error('Keine Relais im HearHam-Export');
const token = process.env.AFU_TOOLS_API_KEY?.trim();
const afu = afuPath ? afuSnapshot(await readJson(afuPath))
    : token ? afuSnapshot(await download('https://afu.tools/api/v1/repeaters?land=DE&limit=10000', { 'X-API-Key':token }))
    : await readJson(cache);
const rows = mergeRepeaters([...stations.values()],afu,input);
if (afuPath || token) await writeFile(cache,snapshotText(afu));
await writeFile(new URL('../public/repeaters.json',import.meta.url),jsonRows(rows));
console.log(stations.size, 'HearHam,', afu.rows.length, 'afu.tools' + (afuPath || token ? '' : ' (lokaler Stand)'));
console.log(rows.length, 'Relais, davon', rows.filter(row=>row[2]==='DE').length, 'in Deutschland');
