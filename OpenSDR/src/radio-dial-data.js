import { channelSpan, inChannelSpan } from './channel-span.js';
import { sstvChannels } from './sstv/channels.js';
import { aprsChannels } from './aprs/channels.js';
import { inWfaxSpan } from './wfax/channels.js';
import { ftWindows, ftWindowEnd, isFtMode } from './ft8/modes.js';
import { ibpSlot, ftCatalogBands } from './amateur.js';
import { stationHelp, stationBandName } from './station-view.js';
import { adsbChannels, matchingBands, bandForStation } from './bands.js';
import { normalizeBandPlan, europe } from './band-plans.js';
import { distanceKm } from './locator.js';
import { channelWidths, fmKey, groupSchedules, inStationRange, isOnAir, programKey, scheduledName, sectionIndices, stationMode, stationMatcher, stationWidth } from './stations.js';
import { t } from './i18n.js';

// Empfangsorientierung in kHz, keine exklusiven Zuweisungen. Quellen in BANDPLAN.md.
// Jede Grenze eroeffnet einen Abschnitt bis zur naechsten Grenze.
const modesR1 = {
    'ham-160': [1810, 'CW', 1838, 'DIG', 1843, 'SSB', 2000],
    'ham-80': [3500, 'CW', 3570, 'DIG', 3600, 'SSB', 3800],
    'ham-60': [5351.5, 'CW', 5354, 'USB', 5366, 'DIG', 5366.5],
    'ham-40': [7000, 'CW', 7040, 'DIG', 7060, 'SSB', 7200],
    'ham-30': [10100, 'CW', 10130, 'DIG', 10150],
    'ham-20': [14000, 'CW', 14070, 'DIG', 14099, 'IBP', 14101, 'DIG', 14112, 'SSB', 14350],
    'ham-17': [18068, 'CW', 18095, 'DIG', 18109, 'IBP', 18111, 'DIG', 18120, 'SSB', 18168],
    'ham-15': [21000, 'CW', 21070, 'DIG', 21149, 'IBP', 21151, 'SSB', 21450],
    'ham-12': [24890, 'CW', 24915, 'DIG', 24929, 'IBP', 24931, 'DIG', 24940, 'SSB', 24990],
    'ham-10': [28000, 'CW', 28070, 'DIG', 28190, 'IBP', 28300, 'DIG', 28320, 'SSB', 29000,
        'AM', 29100, 'FM', 29200, 'DIG', 29300, 'SAT', 29510, '', 29520, 'FM', 29700],
    'ham-6': [50000, 'CW', 50100, 'SSB', 50300, 'DIG', 50500, '', 50700, 'FM / DV', 50900, '', 51200, 'FM / DV', 51600],
    'ham-2': [144035, 'CW', 144150, 'SSB / CW', 144400, 'BCN', 144490, '', 145000, 'FM', 145800, 'SAT', 146000],
    'ham-70cm': [432000, 'CW', 432100, 'SSB / CW', 432400, 'BCN', 432490, '', 433394, 'FM', 433581,
        '', 433625, 'DIG', 433775, '', 435000, 'SAT / ATV', 438000, '', 438650, 'FM', 439425]
};

function sectionMode(label, hz, fallback) {
    if (label.startsWith('FM')) return 'NBFM';
    if (label.startsWith('SSB')) return hz < 10000000 ? 'LSB' : 'USB';
    if (['CW', 'IBP', 'BCN'].includes(label)) return 'CW';
    if (isFtMode(label)) return label;
    if (['DIG', 'USB'].includes(label)) return 'USB';
    return label === 'AM' ? 'AM' : fallback;
}

export function dialPlan(region, country) {
    ({ region, country } = normalizeBandPlan(region, country));
    const bands = [], modes = [], markers = [], starts = [];
    for (const band of matchingBands('all', '', region, country).concat(ftCatalogBands)) {
        const { id, group, low, high } = band;
        const name = stationBandName(band);
        const shortName = t(band.name).split(' · ')[0];
        // Bandgrenzen aus der Bandwahl, einzelne Kanalrahmen nur innerhalb der Kanalbloecke.
        if (band.ranges) {
            const { ranges, ...base } = band;
            for (const range of ranges) bands.push({ ...base, ...range, name, shortName });
        } else if (band.timeSignals) {
            const gap = band.timeSignals;
            bands.push({ ...band, high: gap.low, name, shortName },
                { ...gap, id: 'time-5', group: 'utility', name: t('Normalfrequenzen und Zeitzeichen'), mode: 'AM' },
                { ...band, low: gap.high, name, shortName });
        } else bands.push({ ...band, name, shortName });
        if (group !== 'ham') continue;
        const sections = region === '1' ? modesR1[band.segment ? id.replace(/-\d+$/, '') : id] || [] : [];
        const edges = new Set([low, high]), intervals = new Map();
        const windows = ftWindows.filter(({hz}) => hz >= low && hz + 3000 <= high);
        for (const {hz,mode} of windows) {
            edges.add(hz); edges.add(ftWindowEnd(hz));
            markers.push({ hz: hz + 1500, width: 3000, name: mode, detail: mode, rank: 6 });
        }
        for (let i = 0; i < sections.length; i += 2) {
            const hz = sections[i] * 1000;
            if (hz > low && hz < high) edges.add(hz);
            // Nur echte Abschnittsanfaenge, keine zusaetzlichen Kanten hinter FT8.
            const label = sections[i + 1];
            if (label && hz < high && sections[i + 2] * 1000 > low) {
                const mode = sectionMode(label, hz, band.mode);
                intervals.set(i, []);
                starts.push({ local: true, intervals: intervals.get(i), band: 'ham', station: label === 'DIG' ? t('Digital') : label,
                    alias: label, target: name, khz: Math.max(low, hz) / 1000, mode, country: '', language: '' });
            }
        }
        const sorted = [...edges].sort((a, b) => a - b);
        for (let i = 1; i < sorted.length; i++) {
            const start = sorted[i - 1], end = sorted[i];
            let label = '', section;
            for (let j = 0; j + 2 < sections.length; j += 2) {
                if (start >= sections[j] * 1000 && start < sections[j + 2] * 1000) {
                    label = sections[j + 1];
                    section = intervals.get(j);
                    break;
                }
            }
            // Bei ueberlappenden Fenstern gilt der naechste untere Bandrand.
            // Beide Abstimmziele bleiben in der Liste, auch auf 60 m.
            const ft = windows.find(w => start >= w.hz && start < ftWindowEnd(w.hz));
            if (ft) label = ft.mode;
            if (!label) continue;
            const interval = { low: start, high: end, name: label, mode: sectionMode(label, start, band.mode) };
            modes.push(interval);
            // Vor und hinter einem FT4- oder FT8-Fenster gilt wieder dieselbe Listenzeile.
            if (!ft) section.push(interval);
        }
    }
    return { bands, modes, markers, starts };
}

// Ein 8,33-kHz-Kanal ist keine Traegerfrequenz. Kanalnummer in kHz, Ergebnis in Hz.
export function airCarrier(channel) {
    const offset = channel % 25;
    if (offset === 0) return channel * 1000;
    if (![5, 10, 15].includes(offset)) return null;
    return (channel - offset) * 1000 + Math.round((offset / 5 - 1) * 25000 / 3);
}

// Analoge BOS-Kanalmitten. Regionale Angaben gelten nur auf der jeweiligen Bandseite.
const bos = [
    // erster Kanal, letzter Kanal, erste Mittenfrequenz und Raster in Hz
    [801, 809, 34360000, 20000], [801, 809, 38460000, 20000], [821, 827, 38860000, 20000],
    [831, 832, 34960000, 20000], [831, 870, 39060000, 20000],
    [844, 866, 35220000, 20000], [871, 873, 35760000, 20000],
    [347, 375, 74215000, 20000], [397, 510, 75215000, 20000], [347, 509, 84015000, 20000],
    [101, 125, 165210000, 20000], [101, 125, 169810000, 20000],
    [1, 92, 167560000, 20000], [1, 92, 172160000, 20000],
    [690, 799, 443600000, 12500], [690, 799, 448600000, 12500]
];

// CB-Kanalmitten in kHz. Luecken und die Reihenfolge 24, 25, 23 sind beabsichtigt.
const cb40 = [
    26965, 26975, 26985, 27005, 27015, 27025, 27035, 27055, 27065, 27075,
    27085, 27105, 27115, 27125, 27135, 27155, 27165, 27175, 27185, 27205,
    27215, 27225, 27255, 27235, 27245, 27265, 27275, 27285, 27295, 27305,
    27315, 27325, 27335, 27345, 27355, 27365, 27375, 27385, 27395, 27405
];

const channelName = (type, number) => [type, t('Kanal'), number].filter(Boolean).join(' ');

// Historische Planungsangaben aus Baden-Wuerttemberg, keine Live-Belegung.
function bosUse(hz) {
    switch (hz) {
        case 168460000: case 173060000:
            return [t('Gebäudefunk') + ' (2017)', 'Feuerwehr Freiburg'];
        case 168380000: case 172980000:
            return [t('Gebäudefunk') + ' · ' + t('Zusatzkanal') + ' (2017)', 'Feuerwehr Freiburg'];
        case 168540000: case 168600000: case 168640000: case 168660000:
            return [t('Analogfunk'), t('Feuerwehr') + ' · Baden-Württemberg'];
        case 168520000: case 168560000:
            return [t('Analogfunk'), t('Rettungsdienst') + ' · Baden-Württemberg'];
        case 169260000:
            return [t('Analogfunk'), 'THW · Baden-Württemberg'];
        case 172880000: case 168160000:
            return [t('Führungskanal'), 'Baden-Württemberg'];
        case 168040000: case 168080000: case 168220000: case 168320000:
            return [t('Großschadenslage'), 'Baden-Württemberg'];
        default: return [];
    }
}

export function marineChannels(add, { locks = {}, lockSites = {}, coast = [] } = {}, range, min = 0, max = Infinity) {
    function channelEntry(hz, width, alias, rank, station, format, mode = 'NBFM') {
        const row = { local:true, band:'marine', khz:hz / 1000, width, alias, station, mode, format };
        add(hz, width, alias, rank, station, row.mode, hz, undefined, row);
    }
    // Bei Duplex bezeichnet der Ort auf beiden Seiten die zugehoerige
    // ortsfeste Anlage. Eine Schiffsposition ist daraus nicht ableitbar.
    for (let i = 1; i <= 57; i++) {
        const ch = i % 2 ? 60 + (i - 1) / 2 : i / 2;
        const hz = 156000000 + i * 25000;
        const duplex = ch <= 5 || ch === 7 || (ch >= 18 && ch <= 28) || (ch >= 60 && ch <= 66) || (ch >= 78 && ch <= 86);
        const number = String(ch).padStart(2, '0'), tag = 'K' + number;
        const description = channelName('', number);
        const suffix = ch === 70 ? ' · DSC' : '';
        for (const f of duplex ? [hz, hz + 4600000] : [hz]) {
            if (f < min || f > max) continue;
            const channel = description + (duplex ? ' · ' + (f > hz ? t('Landfunkstelle') : t('Schiff')) : '');
            let found = false;
            function facility(name, label, place, lat, lon, country = 'DE') {
                const km = range && distanceKm(range, lat, lon);
                if (Number.isFinite(km) && km > range.km) return;
                const alias = tag + ' · ' + name;
                const station = channel + ' · ' + label;
                const row = { local:true, band:'marine', station, alias, country,
                    sites:[{ place, lat, lon, approx:true }], khz:f / 1000, width:14000, mode:'NBFM' };
                add(f, row.width, alias, 4, station, row.mode, f, undefined, row);
                found = true;
            }
            for (const name of locks[ch] || []) {
                const [water, lat, lon, country] = lockSites[name] || [];
                const label = /schleuse|hebewerk/i.test(name) ? name : t('Schleuse') + ' ' + name;
                facility(name, label, [name, water].filter(Boolean).join(' · '), lat, lon, country);
            }
            for (const [channelId, name, place, lat, lon] of coast) {
                if (ch === channelId) facility(name, name, place, lat, lon);
            }
            // Das internationale Raster bleibt auch ohne bekannte Station empfangbar.
            if (!found) channelEntry(f, 14000, tag + suffix, ch === 16 || ch === 70 ? 4 : 1,
                channel + suffix, ch === 70 ? 'G2B' : undefined);
        }
    }
    channelEntry(161975000, 20000, 'AIS 1', 5, 'AIS 1', 'GMSK', 'AIS');
    channelEntry(162025000, 20000, 'AIS 2', 5, 'AIS 2', 'GMSK', 'AIS');
}

export function stationIndex(rows) {
    // Nur beim Laden gruppieren, nicht beim Verschieben des Wasserfalls.
    return groupSchedules(rows).sort((a, b) => a.khz - b.khz);
}

function lowerBound(entries, khz) {
    let a = 0, b = entries.length;
    while (a < b) {
        const mid = (a + b) >>> 1;
        if (entries[mid].khz < khz) a = mid + 1; else b = mid;
    }
    return a;
}

// Das Verzeichnis bleibt beim Zoomen sortiert. Nur den sichtbaren Teil
// nach Band, Uhrzeit und Suchtext durchsuchen, einschliesslich beider Raender.
export function stationWindow(sorted, bounds, includeSections = true) {
    const { min, max } = bounds;
    const first = lowerBound(sorted, Math.ceil(min) / 1000);
    const end = lowerBound(sorted, (Math.floor(max) + 1) / 1000);
    if (!includeSections) return sorted.slice(first, end);
    const rows = [];
    for (let i = first; i < end; i++) {
        const row = sorted[i];
        if (!row.intervals || inStationRange(row, bounds)) rows.push(row);
    }
    // Abschnitte und Seitenbaender koennen von links oder rechts
    // in den Ausschnitt ragen, obwohl die Abstimmfrequenz ausserhalb liegt.
    const earlier = [];
    for (const index of sectionIndices(sorted)) {
        if (index >= first && index < end) continue;
        if (inStationRange(sorted[index], bounds)) (index < first ? earlier : rows).push(sorted[index]);
    }
    return earlier.length ? earlier.concat(rows) : rows;
}

// Die eingegebene Frequenz bleibt unveraendert. Ein Nachbarkanal oder ein
// anderer Treffer der unscharfen Textsuche darf die Betriebsart nicht bestimmen.
export function modeAtFrequency(hz, directory, plan, date = new Date()) {
    const rows = stationWindow(directory, { min: hz, max: hz }, false);
    // Auf LF koennen z.B. eine DGPS-Bake und ein AM-Flugfunkfeuer zusammenfallen.
    const lf = rows.find(row => row.lfUtility && !row.observation && (row.local || isOnAir(row,date)));
    if (lf) return stationMode(lf);
    const channel = rows.find(row => row.local && !row.favorite && !row.demo && !row.live);
    if (channel) return channel.mode;
    // AM ist bei internationalen Sendeplaenen meist nur der Standardwert.
    // Eine solche Annahme darf z.B. das US-Amateurfunkband bis 7300 kHz nicht verdraengen.
    const stations = rows.filter(row => !row.local);
    const explicit = stations.filter(row => stationMode(row) !== 'AM');
    const station = explicit.find(row => row.fm || isOnAir(row, date)) || explicit[0];
    if (station) return stationMode(station);
    const section = plan.modes.find(item => hz >= item.low && hz < item.high);
    if (section) return section.mode;
    const fallback = stations.length ? 'AM' : rows[0]?.mode ?? null;
    const band = bandForStation(plan.bands, hz, fallback);
    if (band?.group === 'frequency' && !band.mode) return fallback;
    return band ? band.mode : fallback;
}

const fold = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ß', 'ss');
// Auf einer einzigen CTAF-Frequenz liegen teils ueber 1.500 Flugplaetze.
// Nur die gleichzeitige Beschriftung begrenzen. Eine Textsuche durchsucht immer alle.
const airLabels = new WeakMap();
const limitedLabel = row => row.world && (row.nav || row.band === 'air' || row.band === 'nwr');
function crowdedChannel(index, first, center, country) {
    const khz = index[first].khz;
    if (index[first+12]?.khz !== khz) return;
    let cache = airLabels.get(index);
    const key = [center?.lat,center?.lon,country].join('/');
    if (cache?.key !== key) {
        cache = { key, byKHz:new Map() };
        airLabels.set(index,cache);
    }
    if (cache.byKHz.has(khz)) return cache.byKHz.get(khz);
    const candidates = [];
    for (let i=first; index[i]?.khz===khz; i++) {
        const row = index[i];
        if (!limitedLabel(row)) continue;
        const site = row.sites[0];
        const distance = center ? distanceKm(center,site.lat,site.lon) : Number(row.country !== country);
        candidates.push({row,distance});
    }
    if (candidates.length <= 12) return;
    candidates.sort((a,b) => a.distance-b.distance);
    const visible = new Set(candidates.slice(0,12).map(c => c.row));
    cache.byKHz.set(khz,visible);
    return visible;
}

export function dialEntries({ min, max, hz: tuned, country, areas = [country], coverage = areas, range = null, plan, index = [], spots = [], data, hfdlActivity, query = '', now = new Date(),
    currentOnly = true, center = null, favorites = [], live = '', demo = false, dab = [], worldAir = false, directory = false }) {
    const groups = new Map(), matches = query.trim() ? stationMatcher(query) : null;
    const fmRows = new Map(), groupIndex = new Map();
    function collectFm(hz, name, place, station, km, lat, lon) {
        const key = fmKey(hz, origin, name, place);
        const prior = fmRows.get(key);
        const sites = prior?.sites || [];
        if (!station) sites.push({ name, place, lat, lon });
        if (!prior || name.length < prior.name.length) fmRows.set(key, { hz, name, place, origin, station, km, sites });
    }
    const distanceText = km => !Number.isFinite(km) ? '' : ' · ' + Math.round(km) + ' km';
    let origin = country;
    function add(hz, width, name, rank = 1, detail = name, mode = 'NBFM', tuneHz = hz, service, station, sites, favorite) {
        // Auch einen schmalen Ausschnitt innerhalb eines breiten TV-Kanals anzeigen.
        if (mode === 'WFAX') {
            if (!inWfaxSpan(tuneHz,min,max)) return;
        } else if (mode === 'SSTV' || mode === 'APRS' || mode === 'HFDL') {
            const span = channelSpan(mode,tuneHz,width);
            if (!inChannelSpan(span,min,max)) return;
        } else if (mode === null || mode === 'DVB' ? hz + width / 2 <= min || hz - width / 2 >= max : hz < min || hz > max) return;
        if (matches && !Number.isFinite(station?.start) && !matches({ ...station, station: name, alias: detail, mode, country: station?.country || origin,
            local: station?.local ?? !station, khz: tuneHz / 1000 })) return;
        // Gleichwellen behalten ihren eigenen Namen, Modus und ggf. DAB-Dienst.
        const group = groups.get(hz) || [];
        const report = station?.hfdl && hfdlActivity?.label(station);
        if (report) rank = 6;
        const target = { hz: tuneHz, mode, service, station, dialName: name, width, ...(report && {hfdlActive:true}), ...(favorite?.rttySettings && {rttySettings:favorite.rttySettings}),
            ...(favorite?.hardwareBandwidth != null && {hardwareBandwidth:favorite.hardwareBandwidth}),
            ...(favorite?.rxBandwidth && {rxBandwidth:favorite.rxBandwidth}) };
        // Listenfavoriten erst in mergeStations mit den Sendern aller Quellen
        // abgleichen. Auch bei gleichem Namen darf der Favorit den Sender nicht ersetzen.
        // Weltweit teilen sich teils Tausende Flugplaetze denselben Kanal.
        // Gleichnamige NDB im selben Land koennen verschiedene Standorte haben.
        const key = [hz, tuneHz, origin, mode, service, name, station?.nav === 'NDB' ? detail : ''].join('\0');
        let item = directory && rank === 7 ? null : groupIndex.get(key);
        if (!item) {
            item = { hz, width, name, rank, target, origin, details: [detail] };
            group.push(item);
            if (!directory || rank !== 7) groupIndex.set(key,item);
            groups.set(hz, group);
        } else {
            if (!item.details.includes(detail)) item.details.push(detail);
            if (rank > item.rank) Object.assign(item, { rank, width, target });
        }
        if (!directory && (station || sites || mode === 'DAB' || mode === 'DVB') && rank !== 7) {
            const row = station && !sites?.length ? station :
                { local:true, station:name, mode, khz:tuneHz / 1000, country:origin, sites };
            const text = stationHelp(row, center, now) + (report ? '\n'+report : '');
            const prior = item.target.help;
            if (!prior) item.target.help = text;
            else if (!prior.split('\n\n').includes(text)) item.target.help += '\n\n' + text;
        }
        if (directory && sites) (item.sites ??= new Map()).set(detail, sites);
    }
    function multiplex(rows, width, mode) {
        for (const [khz, network, services = []] of rows || []) {
            const hz = khz * 1000;
            if (hz + width / 2 <= min || hz - width / 2 >= max) continue;
            add(hz, width, network, 1, network, mode);
            // Beobachtete Namen sind keine DAB-Service-IDs des aktuellen Empfangs.
            for (const name of services) add(hz, width, name, 0, name + ' · ' + network, mode);
        }
    }
    // Live-Spots haben einen eigenen sortierten Index. Die statische Liste
    // bleibt beim Aktualisieren unveraendert. Ein Spot ist kein Empfangsnachweis.
    for (const row of stationWindow(spots,{min,max})) {
        const hz = Math.round(row.khz * 1000);
        const label = 'DX · ' + row.station;
        add(hz, row.width, label, 6, label, row.mode, hz, undefined, row);
    }
    for (const row of adsbChannels) {
        const hz = row.khz*1000;
        add(hz,row.width,row.station,5,row.station,row.mode,hz,undefined,row);
    }
    for (const row of [...aprsChannels,...sstvChannels]) {
        const hz = row.khz*1000;
        add(hz,row.width,row.alias,6,row.alias,row.mode,hz,undefined,row);
    }
    // FT4 und FT8 werden am unteren Rand des USB-Fensters abgestimmt.
    for (const row of plan.markers) add(row.hz, row.width, row.name, row.rank, row.detail, row.name, row.hz - row.width / 2);
    let nearest;
    // Auch den Rand eines SSTV-Satellitenkanals (FM bis +/-7,5 kHz) erfassen.
    for (let i = lowerBound(index, min / 1000 - 7.5); i < index.length && index[i].khz <= max / 1000 + 7.5; i++) {
        let row = index[i];
        if (row.mode!=='SSTV' && row.mode!=='APRS' && row.mode!=='HFDL' && row.mode!=='WFAX' && (row.khz < min/1000 || row.khz > max/1000)) continue;
        if (!matches && row.khz !== index[i-1]?.khz) nearest = crowdedChannel(index,i,center,country);
        if (nearest && limitedLabel(row) && !nearest.has(row)) continue;
        const hz = Math.round(row.khz * 1000);
        if (matches && Number.isFinite(row.start)) {
            const sources = row.sources || [row];
            const slots = sources.filter(matches);
            if (!slots.length) continue;
            if (slots.length !== sources.length) row = groupSchedules(slots)[0];
        }
        if (row.band === 'beacons') {
            if (Number.isFinite(row.slot) && row.slot !== ibpSlot(now) && !matches) continue;
            const label = (Number.isFinite(row.slot) ? 'IBP · ' : '') + row.station + (row.off ? ' · OFF' : '');
            add(hz, stationWidth(row), label, 4, label, stationMode(row), hz, undefined, row);
        } else if (row.world && !row.fm) {
            if (!row.local && currentOnly && !isOnAir(row, now)) continue;
            origin = row.country || country;
            const label = row.band === 'drm' && !/\bDRM\b/i.test(row.station) ? 'DRM · '+row.station : row.station;
            const rank = row.band === 'air' && row.station.endsWith(' TWR') ? 5 :
                row.lfUtility || row.band === 'lw' ? 4 : 3;
            add(hz, stationWidth(row), label, rank,
                row.navtex ? [label, row.navtex.schedule].join(' · ') :
                    [label, row.sites?.[0]?.place, row.channel].filter(Boolean).join(' · '), row.mode, hz, undefined, row);
            origin = country;
        } else if (row.repeater) {
            add(hz, row.width, row.station, 4, row.station, row.mode, hz, undefined, row);
        } else if (row.fm) {
            if (row.world || areas.includes(row.country || 'DE')) {
                origin = row.country || 'DE';
                collectFm(hz, row.station, row.city, row);
                origin = country;
            }
        } else if (!currentOnly || isOnAir(row, now)) {
            // Schmale CW-Markierungen getrennt zeichnen, auch im 100-Hz-Raster der Einbuchstabenbaken.
            const mode = stationMode(row);
            add(hz, stationWidth(row) || channelWidths.AM, row.station, 3, row.station, mode, hz, undefined, row);
        }
    }
    if (min <= 27405000 && max >= 26565000) {
        const count = country === 'DE' ? 80 : 40;
        for (let ch = 1; ch <= count; ch++) {
            const hz = (ch <= 40 ? cb40[ch - 1] : 26565 + (ch - 41) * 10) * 1000;
            const am = country === 'DE' && ch <= 40;
            const modes = country !== 'DE' ? '' : am ? 'AM · FM · SSB (USB/LSB)' : 'FM';
            const alias = 'CB ' + ch, station = channelName('CB', ch);
            const row = { local:true, band:'local', khz:hz / 1000, width:10000, alias, station, mode:am ? 'AM' : 'NBFM',
                country:europe.includes(country) ? country : '', target:modes, format:modes.replaceAll(' · ', ' / ') };
            add(hz, row.width, alias, 4, [station, modes].filter(Boolean).join(' · '), row.mode, hz, undefined, row);
        }
    }
    if (europe.includes(country)) {
        // Ortsdaten muessen zum aktiven Land gehoeren, auch waehrend eines Wechsels.
        const profiles = (Array.isArray(data) ? data : data ? [data] : []).filter(row => (range ? coverage : areas).includes(row.country || 'DE'));
        data = profiles.find(row => (row.country || 'DE') === 'DE');
        // Gemeinsames UHF-Raster. Automatische Erkennung von DVB-T und DVB-T2.
        if (min < 694000000 && max > 470000000) {
            for (let ch = 21; ch <= 48; ch++) {
                const hz = (474 + (ch - 21) * 8) * 1000000;
                add(hz, channelWidths.DVB, 'DVB-T / T2 ' + ch, 4, channelName('DVB-T / T2', ch), 'DVB');
            }
        }
        for (const profile of profiles) {
            origin = profile.country || 'DE';
            if (min <= 108000000 && max >= 87500000) {
                for (const [freq, label, lat, lon] of profile.fm || []) {
                    const hz = freq * 100000;
                    if (hz < min || hz > max) continue;
                    const km = range ? distanceKm(range, lat, lon) : undefined;
                    if (range && (Number.isFinite(km) ? km > range.km : !areas.includes(origin))) continue;
                    const [name, ...place] = label.split(' · ');
                    collectFm(hz, name, place.join(' · '), undefined, km, lat, lon);
                }
            }
            if (!worldAir && min < 137000000 && max >= 118000000) {
                for (const [channel, code, place, type, lat, lon] of profile.air || []) {
                    const f = airCarrier(channel);
                    if (f === null || f < min || f > max) continue;
                    const km = range ? distanceKm(range, lat, lon) : undefined;
                    if (range && (Number.isFinite(km) ? km > range.km : !areas.includes(origin))) continue;
                    const name = code + ' ' + type;
                    add(f, channel % 25 ? 7000 : 12000, name, type === 'TWR' ? 5 : 3,
                        name + ' · ' + place + distanceText(km) + ' · ' + channelName('', (channel / 1000).toFixed(3)), 'AM',
                        f, undefined, undefined, [{ name, place, lat, lon }]);
                }
            }
            if (!areas.includes(origin)) continue;
            if (min <= 240000000 && max >= 174000000) multiplex(profile.dab, channelWidths.DAB, 'DAB');
            if (min < 694000000 && max > 470000000) multiplex(profile.tv, channelWidths.DVB, 'DVB');
        }
        origin = country;
        for (const channel of dab) add(channel.hz, channelWidths.DAB, 'DAB ' + channel.name, 2, channelName('DAB', channel.name), 'DAB');
    }
    if (country === 'DE') {
        for (const [first, last, start, step] of bos) {
            const from = Math.max(0, Math.ceil((min - start) / step));
            for (let i = from; i <= last - first && start + i * step <= max; i++) {
                const number = String(first + i).padStart(2, '0');
                const hz = start + i * step, alias = 'BOS ' + number;
                const [usage, operator] = bosUse(hz);
                const station = [channelName('BOS', number), usage].filter(Boolean).join(' · ');
                const row = { local:true, band:'local', khz:hz / 1000, width:step * .7, mode:'NBFM',
                    station, alias, operator, country:'DE' };
                add(hz, row.width, alias, 1, station, row.mode, hz, undefined, row);
            }
        }
    }
    if (max >= 156000000 && min <= 162050000) marineChannels(add, europe.includes(country) ? data : undefined, range, min, max);
    for (const row of fmRows.values()) {
        origin = row.origin;
        const unknown = row.station?.unknown;
        add(row.hz, channelWidths.WBFM, unknown ? t('UKW') : row.name, unknown ? 0 : row.station ? 2 : 3, row.name + ' · ' + row.place + distanceText(row.km),
            'WBFM', row.hz, undefined, row.station, row.sites);
    }
    origin = country;
    if (demo) add(99500000, channelWidths.WBFM, 'TESTFM', 8, undefined, 'WBFM');
    if (live) {
        const mode = live.mode || 'WBFM', key = programKey(live.name);
        const matches = groups.get(tuned)?.filter(row => row.target.mode === mode && programKey(row.name) === key);
        if (matches?.length) {
            // Der Decoder kennt das Programm, aber nicht zwingend den Sendestandort.
            for (const row of matches) row.rank = 9;
        } else add(tuned, live.width, live.name, 9, undefined, mode);
    }
    // Nur an derselben Frequenz und nur vollstaendige Sendernamen vergleichen.
    const nameKey = value => fold(value).trim().replace(/\s+/g, ' ');
    for (const row of favorites) {
        const name = nameKey(row.name);
        // Ein gleichnamiger Favorit darf einen ausgeblendeten Sender nicht zurueckholen.
        if (index.length) {
            const sameFrequency = stationWindow(index, { min:row.hz, max:row.hz }, false);
            if (sameFrequency.some(item => Number.isFinite(item.start) && scheduledName(item) === scheduledName(row))) continue;
        }
        if (!directory && groups.get(row.hz)?.some(c => c.rank !== 7 && (nameKey(c.name) === name ||
            (c.target.mode === 'WBFM' && programKey(c.name) === programKey(row.name)) ||
            c.details.some(d => nameKey(d) === name || nameKey(d.split(' · ')[0]) === name)))) continue;
        const width = stationWidth(row) || channelWidths.AM;
        add(row.hz, width, row.name, 7, undefined, row.mode || 'AM', row.hz, row.service, undefined, undefined, row);
    }
    return [...groups.values()].map(choices => {
        choices.sort((a, b) => b.rank - a.rank);
        const stations = choices.filter(c => c.rank !== 7);
        const shown = stations.length ? stations : choices;
        const help = directory ? '' : shown.map(c => c.target.help).filter(Boolean).join('\n\n');
        return { ...choices[0], choices, help, width: Math.max(...choices.map(c => c.width)),
            details: [...new Set(shown.flatMap(c => c.details))] };
    });
}

// Die Senderliste nutzt dieselben Traeger, Betriebsarten und Ortsnamen wie die Skala.
// Der sichtbare Ausschnitt wird erst beim Anzeigen aus dem Verzeichnis gefiltert.
export function localStationRows({ worldAir, region, country, areas, coverage, range, data, dab, favorites, demo, live, hz }) {
    const plan = dialPlan(region, country);
    const groups = dialEntries({ min: 0, max: Infinity, directory: true, worldAir, country, areas, coverage, range, plan, data, dab, favorites, demo, live, hz });
    const rows = [...plan.starts];
    for (const group of groups) {
        for (const { name, details, target, origin, sites, width, rank } of group.choices) {
            if (target.station?.local) {
                rows.push(target.station);
                continue;
            }
            for (const detail of details) {
                const air = target.mode === 'AM' && target.hz >= 118000000 && target.hz < 137000000;
                const marine = target.hz >= 156000000 && target.hz <= 162050000;
                const fm = target.mode === 'WBFM';
                const band = air ? 'air' : marine ? 'marine' : fm ? 'fm' : target.mode === 'DAB' ? 'dab' : 'local';
                const multiplex = ['DAB', 'DVB', null].includes(target.mode) && detail.startsWith(name + ' · ');
                const station = fm || air || multiplex ? name : detail;
                const place = detail.startsWith(station + ' · ') ? detail.slice(station.length + 3) : '';
                const channel = air ? detail.match(/(\d{3}\.\d{3})$/)?.[1] : '';
                rows.push({ local: true, band, fm, station, target: place, city: place,
                    ...(rank === 6 && isFtMode(name) ? { intervals: [{ low: target.hz, high: ftWindowEnd(target.hz) }] } : {}),
                    width, sites: sites?.get(detail), live: rank === 9 ? live.name : '', pi: rank === 9 ? live.pi : '', favorite: rank === 7, demo: rank === 8,
                    khz: target.hz / 1000, mode: target.mode, service: target.service,
                    ...(target.rttySettings && {rttySettings:target.rttySettings}),
                    ...(target.hardwareBandwidth != null && {hardwareBandwidth:target.hardwareBandwidth}),
                    ...(target.rxBandwidth && {rxBandwidth:target.rxBandwidth}),
                    country: europe.includes(country) && (air || marine || fm || target.mode === 'DAB' || target.mode === 'DVB' || target.mode === null) ? origin : '',
                    language: '', alias: name, channel });
            }
        }
    }
    return rows;
}
