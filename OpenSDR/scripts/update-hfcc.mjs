// Aufruf mit dem offiziellen HFCC-Archiv der lokalen EiBi-Saison.
// Nur die Ergaenzungen und die fuer den Abgleich verwendeten Fakten speichern.
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseEibi, scheduledDay } from '../src/stations.js';
import { scheduleKey } from '../src/hfcc.js';
import { distanceKm } from '../src/locator.js';

const root = new URL('../public/', import.meta.url);
const clean = value => value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const lines = text => text.split(/\r?\n/).filter(line => line.trim() && !line.startsWith(';'));
const table = text => Object.fromEntries(lines(text).map(row => [row.slice(0,3).trim(), row.slice(4).trim()]));
function point(code) {
    const m = /^(\d{1,3})([NSEW])([0-5]\d)$/.exec(code);
    if (!m) throw Error('HFCC-Koordinate ' + code);
    return Number(((Number(m[1]) + Number(m[3])/60) * ('SW'.includes(m[2]) ? -1 : 1)).toFixed(5));
}
export function readSites(text) {
    const sites = {};
    for (const row of lines(text)) {
        const pair = row.slice(39).trim().split(/\s+/);
        if (!/^\d{2}[NS]\d\d$/.test(pair[0]) || !/^\d{1,3}[WE]\d\d$/.test(pair[1])) continue;
        const lat = point(pair[0]), lon = point(pair[1]);
        if (Math.abs(lat) > 90 || Math.abs(lon) > 180 || (!lat && !lon)) continue;
        sites[row.slice(0,3).trim()] = { name:row.slice(4,34).trim(), lat, lon, country:row.slice(35,38).trim() };
    }
    return sites;
}
function dateKey(raw) {
    const value = '20' + raw.slice(4) + raw.slice(2,4) + raw.slice(0,2);
    const date = new Date(Date.UTC(+value.slice(0,4), +value.slice(4,6)-1, +value.slice(6)));
    if (date.toISOString().slice(0,10).replaceAll('-','') !== value) throw Error('HFCC-Datum ' + raw);
    return Number(value);
}
function minute(raw) {
    if (!/^(?:[01]\d|2[0-3])[0-5]\d$|^2400$/.test(raw)) throw Error('HFCC-Uhrzeit ' + raw);
    return +raw.slice(0,2)*60 + +raw.slice(2);
}
export function transmission(row) {
    const field = (a,b) => row.slice(a,b).trim();
    const khz = +field(0,5), start = minute(field(6,10)), end = minute(field(11,15));
    const loc = field(47,50), kw = +field(51,55), azimuth = +field(56,63);
    const from = dateKey(field(80,86)), until = dateKey(field(87,93));
    const days = field(72,79), mod = field(94,95), brc = field(117,120);
    if (!khz || start >= 1440 || start === end || !loc || !(kw > 0) || !brc || from > until ||
        !/^[1-7]+$/.test(days) || !['D','N'].includes(mod) || !(azimuth >= 0 && azimuth <= 360)) {
        throw Error('Unerwarteter HFCC-Datensatz ' + row);
    }
    // ITU-Zaehler Sonntag=1, OpenSDR Montag=1. Null Grad steht hier fuer ND.
    const iso = [...days].map(d => +d === 1 ? 7 : +d-1).sort().join('');
    return { khz, start, end, days:iso === '1234567' ? '' : iso, from, until, loc, kw, azimuth,
        brc, lang:field(101,112).replace(/^PolIsh$/, 'Pol'), country:field(113,116), ciraf:field(16,46), digital:mod === 'N' };
}

// Ein Betreiber kann mehrere Programme oder Relais bedienen. Die Kuerzel
// stehen daher nur fuer einen Namensabgleich und ersetzen keinen Standort.
const programs = {
    CRI:/^China Radio Int/, CNR:/^(China National Radio|CNR\s*\d|PBS |Xizang RTV)/,
    BBC:/^BBC\b/, RRO:/^Radio Romania/, RRI:/^Voice of Indonesia/, RFI:/^Radio France/,
    IRB:/^IRIB /, NHK:/^NHK /, RNZ:/^RNZ /, REE:/^Radio Exterior/, KBS:/^#?KBS /,
    TRT:/^Voice of Turkey/, VAT:/^Radio Vaticana/, AGM:/^(Voice of America|VoA |Radio Farda|Radio Marti)/,
    TWR:/^Trans World Radio/, AIR:/^AIR /, FEC:/^FEBC /, AWR:/^Adventist World Radio/,
    SDA:/^Adventist World Radio/, HCA:/^Reach Beyond Australia/, WCR:/^WWCR /, RMI:/^WRMI /,
    NLS:/^KNLS /, BCQ:/^WBCQ /, MWV:/^MWV /, TDA:/^Ifrikya FM/, ERU:/^Radio Cairo/,
    IBR:/^IBRA /, MRT:/^Voice of Mongolia/, VBT:/^Radio Vanuatu/, JIC:/^Shiokaze/,
    RKW:/^(Radio Kuwait|SuperStation 99)/, NSB:/^Radio Nikkei/, SIB:/^SIBC/, HCJ:/^HCJB /,
    HOR:/^Radio Horizon$/, DWD:/^DWD Pinneberg$/, OMR:/^SunDance Radio/, E24:/^Europa24/,
    EUR:/^Radio Europa$/, RAC:/^Radio Casanova/, PIE:/^Radio Piepzender/, BIX:/^funklust /, MLK:/^WMLK /,
    WMR:/^World Music Radio/, PBS:/^Radyo Pilipinas/, C29:/^Channel 292$/, TWW:/^WTWW /,
    SWR:/^Shortwave Radio Gold/, RDI:/^Radio Delta Int/, ST2:/^Radio SE-TA2/, JHR:/^WJHR /
};
const isoLanguage = { E:'Eng', D:'Deu', F:'Fra', I:'Ita', S:'Spa', P:'Por', R:'Rus', J:'Jpn', K:'Kor',
    C:'Zho Chn Cmn', M:'Cmn Chn Zho', A:'Ara Arb', NL:'Nld', DR:'Prs', PS:'Pst Pbt Pus', TR:'Tur', HI:'Hin' };

function sameSite(row, tx, site, named) {
    const key = row.siteCode?.startsWith('/') ? row.siteCode.slice(1).split('-')[0] : row.country;
    const country = ['GUM','ALS','HWA','PTR'].includes(key) ? 'USA' : key;
    if (country !== (site?.country || tx.country)) return false;
    const known = row.sites?.[0];
    if (!known || !site) return named && !!site && row.start === tx.start && row.end === tx.end;
    const km = distanceKm(known, site.lat, site.lon);
    // HFCC nennt teils die Stadtmitte, EiBi dagegen die eigentliche Antenne.
    return km <= 12 || (named && (km < 55 || (km < 130 && clean(known.name).includes(clean(site.name)))));
}

function related(row, tx, site) {
    if (/jammer|firedrake/i.test(row.station) || !!tx.digital !== /DIGITAL|\bDRM\b/i.test(row.station) || row.languageCode?.startsWith('-')) return false;
    const named = !!programs[tx.brc]?.test(row.station);
    if (programs[tx.brc] && !named) return false;
    if (!sameSite(row, tx, site, named)) return false;
    const expected = isoLanguage[row.languageCode];
    if (expected && tx.lang && !['Mul','Und','Var'].includes(tx.lang) && !expected.split(' ').some(code => tx.lang.includes(code))) return false;
    // Bei nicht identifizierten Programmnamen muss der Sendeplatz genau passen.
    return named || (['MBR','TDF','ENC'].includes(tx.brc) && row.start === tx.start && row.end === tx.end && !!expected);
}

const endMinute = row => row.end + (row.end < row.start ? 1440 : 0);
function airingDays(row, tx) {
    const dayMonth = d => Number(d.slice(2) + d.slice(0,2));
    const first = dayMonth(row.startDate || '') || 101, last = dayMonth(row.endDate || '') || 1231;
    const days = new Set();
    const start = String(tx.from);
    const date = new Date(Date.UTC(+start.slice(0,4), +start.slice(4,6)-1, +start.slice(6)));
    for (let i=0; i<190 && days.size<7; i++, date.setUTCDate(date.getUTCDate()+1)) {
        const md = (date.getUTCMonth()+1)*100 + date.getUTCDate();
        if (date.getUTCFullYear()*10000 + md > tx.until) break;
        if (first <= last ? md >= first && md <= last : md >= first || md <= last) days.add(date.getUTCDay());
    }
    return [...days].filter(day => scheduledDay(row.days, day) && scheduledDay(tx.days, day));
}

const technical = tx => [tx.loc, tx.kw, tx.azimuth, tx.brc, tx.lang, tx.ciraf, +tx.digital];
export function reconcile(rows, transmissions, sites) {
    const byFrequency = new Map(), candidates = new Map(), additions = new Map(), patches = [];
    const stats = { records:transmissions.length, matched:0, addedPower:0, equalPower:0, differentPower:0,
        addedSites:0, ambiguous:0, additions:0, newFrequencies:0 };
    for (const row of rows) {
        if (!byFrequency.has(row.khz)) byFrequency.set(row.khz, []);
        byFrequency.get(row.khz).push(row);
    }
    const newFrequencies = new Set();
    for (const tx of transmissions) {
        const existing = byFrequency.get(tx.khz) || [];
        if (!existing.length) newFrequencies.add(tx.khz);
        const site = sites[tx.loc];
        let covered = false;
        for (const row of existing) {
            if (tx.start >= endMinute(row) || endMinute(tx) <= row.start || !related(row, tx, site)) continue;
            const days = airingDays(row, tx);
            if (!days.length) continue;
            const exact = row.start === tx.start && row.end === tx.end;
            if (tx.start <= row.start + 2 && endMinute(tx) >= endMinute(row) - 2) {
                if (!candidates.has(row)) candidates.set(row, []);
                candidates.get(row).push({ tx, exact, days });
            }
            // Ein gemeinsamer HFCC-Sendeblock kann mehrere Programme oder Sprachen umfassen.
            // Keine zweite Zeile fuer denselben parallel angemeldeten Traeger erzeugen.
            if (exact || tx.start <= row.start + 2 && endMinute(tx) >= endMinute(row) - 2 ||
                tx.start >= row.start - 2 && endMinute(tx) <= endMinute(row) + 2) covered = true;
        }
        if (!covered) {
            const extra = [tx.khz, tx.start, tx.end, tx.days, tx.from, tx.until, tx.country, ...technical(tx)];
            additions.set(JSON.stringify(extra), extra);
        }
    }
    for (const [row, options] of candidates) {
        const matches = options.some(item => item.exact) ? options.filter(item => item.exact) : options;
        const { tx } = matches[0];
        const days = new Set(matches.flatMap(m => m.days));
        const unresolved = [0,1,2,3,4,5,6].some(day => scheduledDay(row.days, day) && !days.has(day));
        if (unresolved || matches.some(m => m.tx.loc !== tx.loc || m.tx.kw !== tx.kw || m.tx.brc !== tx.brc)) {
            stats.ambiguous++;
            continue;
        }
        const value = technical(tx);
        for (const [key,index] of [['azimuth',2],['lang',4],['ciraf',5]]) {
            if (matches.some(m => m.tx[key] !== tx[key])) value[index] = key === 'azimuth' ? null : '';
        }
        patches.push([scheduleKey(row), value]);
        stats.matched++;
        if (!row.powerWatts) stats.addedPower++;
        else if (row.powerWatts === tx.kw*1000) stats.equalPower++;
        else stats.differentPower++;
        if (!row.sites && sites[tx.loc]) stats.addedSites++;
    }
    stats.additions = additions.size;
    stats.newFrequencies = newFrequencies.size;
    return { stats, patches, additions:[...additions.values()] };
}

async function update(file) {
    const meta = JSON.parse(await readFile(new URL('eibi-meta.json', root)));
    if (!file || !/^[AB]\d\d$/.test(meta.season)) throw Error('Aufruf: npm run update:hfcc -- /Pfad/b26allx2.zip');
    const archive = resolve(file);
    const extract = (name, encoding='windows-1252') => new TextDecoder(encoding).decode(
        execFileSync('unzip',['-Cp',archive,name],{maxBuffer:4*1024*1024}));
    const text = extract(meta.season+'all00.txt');
    const stamp = text.match(/Timestamp:\s*(\d{10})/);
    if (!stamp || !text.startsWith('; '+meta.season+' ')) throw Error('Unbekannter HFCC-Stand');
    const updated = new Date(Number(stamp[1])*1000).toISOString().slice(0,10);
    const records = lines(text).map(transmission);
    const sites = readSites(extract('site.txt'));
    const broadcasters = table(extract('broadcas.txt')), languages = table(extract('language.txt','utf-8'));
    const rows = parseEibi(await readFile(new URL('eibi.csv', root),'utf8'));
    if (records.length < 1000 || rows.length < 1000 || records.some(tx=>!broadcasters[tx.brc])) throw Error('Unvollstaendige HFCC- oder EiBi-Daten');
    const output = reconcile(rows, records, sites);
    const pick = (items, keys) => Object.fromEntries([...new Set(keys)].sort().filter(key=>items[key]).map(key=>[key,items[key]]));
    const data = { season:meta.season, updated, eibi:meta.updated, ...output,
        sites:pick(sites, records.map(tx=>tx.loc)), broadcasters:pick(broadcasters, records.map(tx=>tx.brc)),
        languages:pick(languages, records.flatMap(tx=>tx.lang.match(/[a-z]{3}/gi) || [])) };
    await writeFile(new URL('shortwave/hfcc.json', root), JSON.stringify(data)+'\n');
    console.log(meta.season, updated, data.stats);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await update(process.argv[2]);
