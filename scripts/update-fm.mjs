import { writeFile } from 'node:fs/promises';
import { parseFm } from '../src/stations.js';

const url = 'https://raw.githubusercontent.com/adswill/OnAir-channels/main/fm/DE.csv';
const response = await fetch(url);
if (!response.ok) throw new Error(`OnAir-channels antwortet mit HTTP ${response.status}`);
const csv = await response.text();
const rows = parseFm(csv);
if (!csv.startsWith('city,freq_mhz,') || rows.length < 100) throw new Error('Unerwartetes UKW-Datenformat.');
await writeFile(new URL('../public/fm-de.csv', import.meta.url), csv, 'utf8');
console.log(`${rows.length} deutsche UKW-Beobachtungen aktualisiert.`);
