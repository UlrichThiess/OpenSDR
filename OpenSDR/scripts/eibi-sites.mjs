import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// EiBi README.TXT, Abschnitt D.IV. Gross-/Kleinschreibung ist Teil der Kennung.
function degrees(d, direction, m, s = 0) {
    if (+m >= 60 || +s >= 60) return NaN;
    const value = (+d + m / 60 + s / 3600) * ('SW'.includes(direction) ? -1 : 1);
    return Number(value.toFixed(5));
}

export function parseSites(text) {
    const sites = new Map();
    const lines = text.split(/IV\)\s+Transmitter site codes\./i).at(-1).split(/\r?\n/);
    let country;
    for (const line of lines) {
        const heading = /^\s*([A-Z]{1,3}):\s+(.*)$/.exec(line);
        if (heading) country = heading[1];
        if (!country) continue;
        const entry = heading ? heading[2] : line.trim();
        const code = /^([a-zA-Z0-9]{1,3})-/.exec(entry);
        if (!heading && !code) continue;
        const key = country + (code ? '-' + code[1] : '');
        // Mehrere Orte unter derselben Kennung nicht auf einen einzelnen Punkt reduzieren.
        if (sites.has(key)) { sites.set(key, null); continue; }
        sites.set(key, null);
        const description = entry.slice(code?.[0].length || 0).trim();
        const position = /^(.+?)\s+(\d{1,2})([NS])(\d{2})(?:'(\d{2})")?-(\d{1,3})([EW])(\d{2})(?:'(\d{2})")?(?:\s+except:)?\s*$/.exec(description);
        if (!position || /\d[NS]\d|\bsites\b|\?|�/.test(position[1])) continue;
        const name = position[1].replace(/,$/, '');
        const lat = degrees(...position.slice(2, 6)), lon = degrees(...position.slice(6));
        if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) sites.set(key, { name, lat, lon });
    }
    return Object.fromEntries([...sites].filter(([, site]) => site));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const bytes = process.argv[2] ? await readFile(process.argv[2]) :
        await fetch('https://www.eibispace.de/dx/README.TXT').then(response => {
            if (!response.ok) throw new Error('EiBi HTTP ' + response.status);
            return response.arrayBuffer();
        });
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { text = new TextDecoder('windows-1252').decode(bytes); }
    const sites = Object.entries(parseSites(text));
    if (sites.length < 1000) throw new Error('Zu wenige EiBi-Standorte. Format der Quelle pruefen.');
    const rows = sites.map(([key, site]) => '    ' + JSON.stringify(key) + ': ' + JSON.stringify(site));
    await writeFile(new URL('../src/eibi-sites.json', import.meta.url), '{\n' + rows.join(',\n') + '\n}\n');
    console.log(sites.length + ' EiBi-Standorte');
}
