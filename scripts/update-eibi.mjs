import { writeFile } from 'node:fs/promises';

const today = new Date();
const lastSunday = (year, month) => {
    const date = new Date(Date.UTC(year, month + 1, 0));
    date.setUTCDate(date.getUTCDate() - date.getUTCDay());
    return date;
};
const year = today.getUTCFullYear();
const summer = today >= lastSunday(year, 2) && today < lastSunday(year, 9);
const season = `${summer ? 'a' : 'b'}${String(summer || today >= lastSunday(year, 9) ? year : year - 1).slice(-2)}`;
const url = `https://www.eibispace.de/dx/sked-${season}.csv`;
const response = await fetch(url);
if (!response.ok) throw new Error(`EiBi antwortet mit HTTP ${response.status}: ${url}`);
const bytes = await response.arrayBuffer();
let csv;
try { csv = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
catch { csv = new TextDecoder('windows-1252').decode(bytes); }
if (!csv.startsWith('kHz:') || csv.split('\n').length < 1000) throw new Error('EiBi-Datei hat ein unerwartetes Format.');
await writeFile(new URL('../public/eibi.csv', import.meta.url), csv, 'utf8');
await writeFile(new URL('../public/eibi-meta.json', import.meta.url), JSON.stringify({ season: season.toUpperCase(), source: url, updated: today.toISOString().slice(0, 10) }) + '\n');
console.log(`EiBi ${season.toUpperCase()} aktualisiert: ${csv.split('\n').length - 1} Zeilen.`);
