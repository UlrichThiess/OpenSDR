import { hasChannelSpan, channelSpan, inChannelSpan } from './channel-span.js';
import { sstvWidth } from './sstv/channels.js';
import { aprsWidth } from './aprs/channels.js';
import { navtexOnAir } from './navtex/stations.js';
import { navtexWidth } from './navtex/decoder.js';
import { faxProgram } from './wfax/plans.js';
import { t } from './i18n.js';
import { frequencyBands, inBroadcastBand } from './bands.js';
import { faxSignalWidth, inWfaxSpan } from './wfax/channels.js';
import { dwdSignal } from './rtty.js';
import { eibiLanguage, eibiTarget } from './eibi-codes.js';
import sites from './eibi-sites.json' with { type: 'json' };

// Korrigierte Anlagenstandorte statt auf Minuten gerundeter Ortsangaben.
// Einzelnachweise in BANDPLAN.md. Die importierte EiBi-Tabelle bleibt unveraendert.
const preciseSites = new Map([
    ['D-dt', { ...sites['D-dt'], lat: 51.643333, lon: 7.330278 }],
    ['G-w', { ...sites['G-w'], lat: 52.3098, lon: -2.7204 }],
    ['J-y', { ...sites['J-y'], lat: 36.17222, lon: 139.825 }]
]);

// EiBi-CSV: kHz;UTC;Tage;ITU;Sender;Sprache;Ziel;Standort;Persistenz;Start;Stop[MMJJ].
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function csvRows(csv, separator) {
    const rows = [];
    let row = [], field = '', quoted = false;
    for (let i = 0; i < csv.length; i++) {
        const c = csv[i];
        if (c === '"') {
            if (quoted && csv[i + 1] === '"') { field += '"'; i++; }
            else quoted = !quoted;
        } else if (c === separator && !quoted) { row.push(field); field = ''; }
        else if ((c === '\n' || c === '\r') && !quoted) {
            if (c === '\r' && csv[i + 1] === '\n') i++;
            row.push(field);
            if (row.some(Boolean)) rows.push(row);
            row = []; field = '';
        } else field += c;
    }
    row.push(field);
    if (row.some(Boolean)) rows.push(row);
    return rows;
}

// Nur explizite Leistungen aus dem Sendereintrag oder dem eindeutig zugeordneten Standort.
// Mehrere Senderleistungen, Summen und Alternativen am Standort nicht als Sendeleistung ausgeben.
function transmitterInfo(station, site = '') {
    const direct = /\s*\((\d+(?:[.,]\d+)?)\s*(k?W)\)$/i.exec(station);
    const simple = /^([^()]*?)(?:\s+|\s*\()(\d+(?:[.,]\d+)?)\s*(k?W)\)?$/i.exec(site);
    const watts = (value, unit) => Number(value.replace(',', '.')) * (unit.length === 2 ? 1000 : 1);
    if (direct) return { displayName: station.slice(0, direct.index), powerWatts: watts(direct[1], direct[2]) };
    if (simple) return { siteLabel: simple[1].trim(), powerWatts: watts(simple[2], simple[3]) };
    // Bei gemeinsam genutzten Standorten ist die Angabe an ein Programm gebunden.
    if (!site.includes('kW')) return;
    const siteLabel = site.replace(/\s*\([^)]*kW[^)]*\)/g, '');
    const services = [];
    if (station === 'China Radio Int.') services.push('CRI');
    const cnr = /^China National Radio(?: (\d+))?$/.exec(station);
    if (cnr) {
        if (cnr[1]) services.push('CNR' + cnr[1]);
        services.push('CNR');
    }
    for (const code of services) {
        const before = site.match(new RegExp('\\b' + code + ' (\\d+) kW\\b'));
        const after = site.match(new RegExp('\\((\\d+) kW ' + code + '\\)'));
        if (before || after) return { siteLabel, powerWatts: Number((before || after)[1]) * 1000 };
    }
    return { siteLabel };
}

// Zeitzeichensender mit bekannten Betriebsarten. Nur belegte Leistungen je Frequenz (BANDPLAN.md).
function timeSignal(khz, station) {
    const call = station.split(' ')[0];
    if (khz === 77.5 && call === 'DCF77') return { mode:'DCF77', width:100, format:'DCF77 (100 / 200 ms)',
        aliases:'DCF 77 PTB Mainflingen Zeitzeichen Funkuhr' };
    if (khz === 4996 && call === 'RWM') return { band:'time', powerWatts:5000, siteLabel:'Taldom, Severny', station:'RWM Taldom', signalInfo:'CW · 1 Hz / 10 Hz' };
    if (khz !== 5000) return;
    if (call === 'WWV') return { band:'time', powerWatts:10000, siteLabel:'Fort Collins, Colorado', station:'WWV Colorado', signalInfo:t('Zeitansage mit Männerstimme'), aliases:'NIST' };
    if (call === 'WWVH') return { band:'time', powerWatts:10000, siteLabel:'Kekaha, Kauai, Hawaii', station:'WWVH Hawaii', signalInfo:t('Zeitansage mit Frauenstimme'), aliases:'NIST' };
    if (call === 'BPM') return { band:'time', station:'BPM Pucheng', signalInfo:'UTC (NTSC) · UT1', aliases:'NTSC Xian' };
    if (call === 'HLA') return { band:'time', station:'HLA Daejeon', powerWatts:2000, signalInfo:'UTC (KRISS)', aliases:'KRISS Taedok' };
    return { band:'time' };
}

export function parseEibi(csv) {
    return csvRows(csv, ';').slice(1).map((fields) => {
        const [frequency, time, days, country, station, languageCode, targetCode, siteCode, persistence, startDate, stop, ...extra] = fields;
        const match = /^(\d{4})-(\d{4})$/.exec(time || '');
        const khz = Number(frequency);
        if (!match || !Number.isFinite(khz) || !station) return null;
        const start = Number(match[1].slice(0, 2)) * 60 + Number(match[1].slice(2));
        const end = Number(match[2].slice(0, 2)) * 60 + Number(match[2].slice(2));
        if (start >= 1440 || end > 1440 || end === start) return null;
        // Ein Relais (/D-n, /UZB) hat ein eigenes ITU-Land. Unbekannte Codes bleiben ohne Position.
        // Bei NMC ist der vierte EiBi-Zeitraum mit "-pr" statt "pr" gekennzeichnet.
        const code = station==='NMC Fax Pt Reyes CA' && siteCode==='-pr' ? 'pr' : siteCode?.trim() || '';
        const key = code.startsWith('/') ? code.slice(1) : code ? country + '-' + code : country;
        const site = preciseSites.get(key) || (Object.hasOwn(sites, key) ? sites[key] : undefined);
        // Ein Hoerbericht kann alleine oder direkt hinter dem Enddatum stehen.
        const dates = /^(\d{4})?(?:\[(0[1-9]|1[0-2])(\d{2})\])?$/.exec(stop || '');
        const language = eibiLanguage(languageCode), target = eibiTarget(targetCode);
        const countryName = eibiTarget(country).label;
        const rtty = /^DWD 2 Pinneberg\b/i.test(station) && dwdSignal(Math.round(khz*1000));
        // EiBi kennzeichnet DRM-Rundfunk auch mit dem Zusatz DIGITAL.
        // Der Sendername bleibt als Schluessel fuer den HFCC-Abgleich erhalten.
        const drm = khz<=30000 && (languageCode==='-DRM' || /\b(?:DIGITAL\s*$|DRM\b)/i.test(station));
        const signal = drm ? { mode:'DRM', format:'DRM', width:10000 } : rtty
            ? { mode:'RTTY', width:rtty.bandwidthHz, powerWatts:rtty.powerWatts, rtty,
                format:rtty.format+' ('+[rtty.call, rtty.emission, rtty.baud+' Bd', rtty.shiftHz+' Hz Shift'].join(', ')+')',
                aliases:rtty.call+' '+rtty.call.replace('DDH','DDH ')+' RTTY F1B' }
            : languageCode === '-TS' && timeSignal(khz, station);
        const pirate = /\bpirates?\b/i.test(station);
        const genericPirate = /^Various pirates$/i.test(station.trim());
        return { khz, start, end, sites: site ? [site] : undefined, days: days || '', country: country || '',
            station: genericPirate ? t('Pirat') : station,
            countryName, ...transmitterInfo(station, site?.name), language: language.label, target: target.label, languageCode, targetCode,
            ...(pirate && { band: 'pirate' }), ...signal,
            ...(/^OK0(EU Beacon|EPB Pendulum)/.test(station) && { band:'beacons', source:'EiBi' }),
            aliases: [countryName, language.aliases, target.aliases, genericPirate && station, signal && station, signal?.aliases,
                pirate && 'Piratensender', pirate && t('Piratensender')].filter(Boolean).join(' '),
            siteCode: code, persistence: persistence ? Number(persistence) : null,
            startDate, endDate: dates?.[1], extra: extra.filter(Boolean).join(' · ') };
    }).filter(Boolean);
}

// Europaeische Hoerberichte ohne festen Sender oder bestaetigten Zeitplan (BANDPLAN.md).
export function pirateObservations() {
    return [1611, 1620, 1635, 6205, 6270, 6290].map(khz => ({
        khz, band: 'pirate', station: t('Pirat'), target: t('Piratensender'),
        aliases: 'Piratensender pirate radio Beobachtungsfrequenz', observation: true
    }));
}

// Öffentliche CC0-Beobachtungen aus OnAir-channels (fm/DE.csv).
export function parseFm(csv) {
    return csvRows(csv, ',').slice(1).map((fields) => {
        const [city, frequency, bandwidth, standard, network, services, snr, reports, firstSeen, lastSeen] = fields;
        const khz = Math.round(Number(frequency) * 1e6) / 1000;
        if (standard !== 'FM' || !Number.isFinite(khz) || khz < 87500 || khz > 108000 || !city) return null;
        const unknown = !/[\p{L}\d]/u.test(network || '');
        return { khz, city, station: unknown ? t('Programm unbekannt') : network, unknown, country: 'DE',
            language: '', target: city, fm: true, firstSeen, lastSeen, bandwidth, services,
            reports: reports ? Number(reports) : null, snr: snr ? Number(snr) : null };
    }).filter(Boolean);
}

// Ausschliesslich wirklich dekodierte Audio-Programme des aktuellen Ensembles.
export function dabStationRows(stations, hz, ensemble = '', channel = '') {
    if (!Array.isArray(stations) || !Number.isFinite(hz)) return [];
    const seen = new Set();
    return stations.filter(row => {
        if (!row || !Number.isInteger(row.sid) || row.sid < 0 || row.sid > 65535 || seen.has(row.sid) || !['DAB', 'DAB+'].includes(row.format) || !Number.isFinite(row.start)) return false;
        seen.add(row.sid); return true;
    }).map(row => ({ dab: true, service: row.sid, khz: hz / 1000, station: typeof row.label === 'string' && row.label.trim() ? row.label.trim().slice(0, 128) : `0x${row.sid.toString(16).toUpperCase()}`,
        format: row.format, parameters: row, channel, target: ensemble, country: '', language: '' }));
}

const fold = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ß', 'ss');
const searchText = new WeakMap();

// Ohne Einheit entspricht 7,074 MHz derselben Eingabe wie 7074 kHz.
// Eine ausdrueckliche Einheit hat Vorrang, auch bei Mittelwelle und UHF.
export function searchFrequency(text) {
    const match = /^(\d+(?:[.,]\d+)?)\s*(mhz|khz|hz)?$/i.exec(text.trim());
    if (!match) return null;
    const value = Number(match[1].replace(',', '.')), unit = match[2]?.toLowerCase();
    const scale = unit ? { mhz: 1e6, khz: 1e3, hz: 1 }[unit] : value < 1000 ? 1e6 : 1e3;
    return { hz: Math.round(value * scale), value, unit };
}

function frequencyMatch(term) {
    const frequency = searchFrequency(term);
    if (!frequency) return null;
    const { hz, value, unit } = frequency;
    // Unterhalb des kHz-Rasters die eng benachbarten CW-Baken getrennt halten.
    const tolerance = hz % 1000 ? 1 : 600;
    return row => Math.abs(row.khz * 1000 - hz) < tolerance || (!unit && (
        Math.abs(row.khz - value) < .001 || Math.abs(row.khz - value * 1000) < .001 ||
        (row.channel && Number(row.channel) === value)));
}

// Dezimalzahlen in Sendernamen wie NDR 90,3 auf beiden Seiten gleich behandeln.
const searchKey = value => fold(value).replace(/(\d),(\d)/g, '$1.$2');

export function stationMatcher(query) {
    const text = searchKey(query.trim()).replace(/(\d)\s+(mhz|khz|hz)\b/g, '$1$2');
    if (!text) return () => true;
    const frequency = frequencyMatch(text);
    if (frequency) return frequency;
    // Erst jede einzelne Sendung pruefen, dann ihre Zeiten zusammenfassen.
    const terms = text.split(/\s+/).map(term => {
        const band = frequencyBands.get(term);
        if (band) return row => inBroadcastBand(band, Math.round(row.khz * 1000));
        const check = frequencyMatch(term);
        const whole = term.length === 1 || /^(cb|dab|bos|\d+)$/.test(term);
        return (row, haystack) => (whole ? haystack.includes(' ' + term + ' ') : haystack.includes(term)) || !!check?.(row);
    });
    return row => {
        if (!searchText.has(row)) {
            const values = [row.station, row.country, row.language, row.target, row.operator, row.aliases,
                row.channel, row.format, row.alias, stationMode(row), row.fm || row.mode==='WBFM' ? 'WFM' : row.mode==='NBFM' ? 'NFM' : '', row.mode === 'DVB' && 'DVB-T2',
                ...(row.sites || []).flatMap(site => [site.name, site.place]),
                ...(row.sources || []).map(source => source.station)];
            searchText.set(row, ' ' + searchKey(values.filter(Boolean).join(' ')) + ' ');
        }
        const haystack = searchText.get(row);
        return terms.every(matches => matches(row, haystack));
    };
}

export function stationMatches(row, query) {
    return !!stationMatcher(query)(row);
}

// RDS-Programmnamen haben oft andere Leerzeichen oder nur eine Kurzform.
// Keine allgemeinen Praefixtreffer: z.B. Deutschlandfunk Kultur bleibt separat.
export function programKey(value) {
    const name = fold(value).trim().replace(/\s+/g, ' ');
    if (/^(deutschlandfunk( \(dlf\))?|dlf)$/.test(name)) return 'dlf';
    const regional = /^(swr ?[1-4]|bayern 1|sr 3)(?:\s|$)/.exec(name);
    return (regional?.[1] || name).replace(/[\s._-]/g, '');
}

export function fmKey(hz, country, name, place) {
    return [hz, country || 'DE', programKey(name), fold(place).replace(/[\s().-]/g, '')].join('/');
}

const stationNameKey = name => fold(name).trim().replace(/\s+/g, ' ');
const stationHz = row => Math.round(row.khz * 1000);

// Die Senderliste vergleicht den Favoritennamen nur mit Sendernamen,
// unabhaengig von Betriebsart, Sendezeit und Programm-ID.
function coversFavorite(row, favorite) {
    return !row.favorite && !row.unknown && row.station && stationHz(row) === stationHz(favorite) &&
        stationNameKey(row.station).includes(stationNameKey(favorite.station));
}

// Ein gespeicherter Sender ist keine zweite, staendig aktive Sendung.
export function scheduledName(row) {
    const hz = row.hz ?? stationHz(row);
    const name = stationNameKey(row.station ?? row.name);
    return [hz, row.mode || stationMode(row), name].join('|');
}

export function mergeStations(sources, local) {
    const entries = sources.concat(local);
    const frequencies = new Set(local.filter(row => row.favorite).map(stationHz));
    const candidates = frequencies.size ? entries.filter(row => frequencies.has(stationHz(row))) : [];
    const rows = [], known = new Map(), programs = new Set(), received = new Map();
    for (const row of entries) {
        if (row.favorite) {
            if (!candidates.some(station => coversFavorite(station, row))) rows.push(row);
            continue;
        }
        if (!row.fm) { rows.push(row); continue; }
        const hz = Math.round(row.khz * 1000);
        const key = fmKey(hz, row.country, row.station, row.city);
        const program = hz + '/' + programKey(row.station);
        if (row.city) programs.add(program);
        else if (row.live) received.set(program, row);
        const i = known.get(key);
        if (i === undefined) {
            known.set(key, rows.length);
            rows.push(row);
        } else {
            // Der kuerzere Anzeigetext darf keine Felder einer anderen Quelle verdraengen.
            const previous = rows[i], display = row.station.length < previous.station.length ? row : previous;
            rows[i] = { ...display, sources: [...(previous.sources || [previous]), row] };
        }
    }
    // Laufende RDS-Kennung auch bei einem alleinigen OnAir-Ort erhalten.
    return rows.filter(row => {
        return row.favorite || !row.fm || row.city || !programs.has(Math.round(row.khz * 1000) + '/' + programKey(row.station));
    }).map(row => {
        if (!received.size || !row.fm || !row.city) return row;
        const live = received.get(Math.round(row.khz * 1000) + '/' + programKey(row.station));
        return live ? { ...row, sources: [...(row.sources || [row]), live] } : row;
    });
}

// Gleichnamige Multiplexdienste mit ihrem lokalen Verzeichniseintrag verbinden.
// Andere Dienste auf demselben Kanal gehoeren nicht in dieses Erklaerungsfenster.
export function digitalSources(services, visible) {
    if (!services.length) return services;
    const directory = visible.filter(row => !row.favorite && (row.mode === 'DAB' || row.mode === 'DVB'));
    return services.map(service => {
        const name = programKey(service.station);
        const matches = directory.filter(row => row.khz === service.khz && row.mode === (service.dab ? 'DAB' : 'DVB')
            && (row.service == null || row.service === service.service) && name && name === programKey(row.station));
        return matches.length ? { ...service, sources: [service, ...matches] } : service;
    });
}

// Sortierte Ergebnislisten werden bei einer neuen Suche ersetzt. Pro Liste
// nur einmal die wenigen Bandplanzeilen zwischen den Einzelsendern suchen.
const sectionCache = new WeakMap();
export function sectionIndices(rows) {
    let indices = sectionCache.get(rows);
    if (!indices) {
        indices = [];
        for (let i = 0; i < rows.length; i++) if (rows[i].intervals || hasChannelSpan(rows[i].mode) || rows[i].mode==='WFAX') indices.push(i);
        sectionCache.set(rows, indices);
    }
    return indices;
}

export function inStationRange(row, bounds) {
    if (!bounds) return true;
    if (row.intervals) return row.intervals.some(({ low, high }) => low <= bounds.max && high > bounds.min);
    const hz = Math.round(row.khz * 1000);
    if (row.mode==='WFAX') return inWfaxSpan(hz,bounds.min,bounds.max);
    if (hasChannelSpan(row.mode)) return inChannelSpan(channelSpan(row.mode,hz,stationWidth(row)),bounds.min,bounds.max);
    return hz >= bounds.min && hz <= bounds.max;
}

// Nur Zeitplanzeilen desselben Senders verbinden. Verschiedene Standorte,
// Abstimmarten und digitale Dienste bleiben einzeln auswaehlbar.
export function groupSchedules(rows) {
    const result = [], groups = new Map();
    for (const row of rows) {
        if (!Number.isFinite(row.start)) { result.push(row); continue; }
        const key = [Math.round(row.khz * 1000), row.country, stationMode(row), row.format === 'DRM', row.station.trim(), row.sites?.[0]?.lat ?? row.siteCode, row.sites?.[0]?.lon, row.service].join('|');
        const group = groups.get(key);
        if (group) group.sources.push(row);
        else {
            groups.set(key, { index: result.length, sources: [row] });
            result.push(row);
        }
    }
    for (const { index, sources } of groups.values()) {
        if (sources.length === 1) continue;
        const joined = key => [...new Set(sources.flatMap(source => source[key]?.split(', ') || []).filter(Boolean))].join(', ');
        // Ein Einzelwert gilt nur bei durchgaengig gleicher Leistung. Die Anzeige liest alle Werte aus sources.
        const powerWatts = sources.every(item => item.powerWatts === sources[0].powerWatts) ? sources[0].powerWatts : undefined;
        result[index] = { ...result[index], sources, powerWatts, language: joined('language'), target: joined('target') };
    }
    return result;
}

export function matchingStations(rows, { band = 'all', query = '', currentOnly = true, date = new Date(), bounds, services = [] }) {
    const matches = stationMatcher(query);
    const result = rows.filter(row => {
        if (!inStationRange(row, bounds)) return false;
        if (row.favorite && services.some(service => coversFavorite(service, row))) return false;
        const kind = row.band || (row.fm ? 'fm' : 'sw');
        if (band !== 'all' && kind !== band) return false;
        return matches(row);
    });
    // Der Zeitplan entscheidet ueber den Sender. Seine Sendetermine bleiben erhalten.
    const stations = groupSchedules(result);
    const visible = currentOnly ? stations.filter(row => row.local || row.fm || isOnAir(row, date)) : stations;
    return visible.sort((a, b) => a.khz - b.khz);
}

export function scheduledDay(days, utcDay) {
    if (!days) return true;
    if (/^(irr|alt|tent|test|spur|harm|imod)$/i.test(days)) return false;
    const isoDay = utcDay === 0 ? 7 : utcDay;
    if (/^[1-7]+$/.test(days)) return days.includes(String(isoDay));
    const parts = days.match(/Mo|Tu|We|Th|Fr|Sa|Su|[-,]/g);
    if (!parts || parts.join('') !== days) return false;
    const active = new Set();
    for (let i = 0; i < parts.length; i++) {
        if (WEEKDAYS.includes(parts[i])) {
            if (parts[i + 1] === '-' && WEEKDAYS.includes(parts[i + 2])) {
                const first = WEEKDAYS.indexOf(parts[i]);
                const last = WEEKDAYS.indexOf(parts[i + 2]);
                let day = first;
                for (let n = 0; n < 7; n++) {
                    active.add(day);
                    if (day === last) break;
                    day = (day + 1) % 7;
                }
                i += 2;
            } else active.add(WEEKDAYS.indexOf(parts[i]));
        }
    }
    return active.has(utcDay);
}

export function stationMode(row) {
    if (row.format === 'DRM' || row.band === 'drm') return 'DRM';
    if (row.dab) return 'DAB';
    if (row.dvb) return 'DVB';
    if (row.mode) return row.mode;
    if (row.fm) return 'WBFM';
    if (row.local || row.world) return row.mode;
    // Empfang der getasteten Zeitzeichen und der Prager Pendelbake.
    if (row.languageCode === '-TS' && (row.station === 'OK0EPB Pendulum' || row.station === 'RWM Taldom')) return 'CW';
    const code = row.languageCode || row.language;
    return ['-CW', '-USB', '-LSB'].includes(code) ? code.slice(1) : 'AM';
}

// Bandbreiten der Signalrahmen in Hz. Kanalplaene liefern die Breite
// direkt. Fuer Sendeplaene und Beobachtungen gelten die Werte der Skala.
export const channelWidths = Object.freeze({ DRM: 10000, DMR: 12500, CW: 50, RTTY: 500, SSTV: 3000, HFDL: 3000, STANAG: 3300, WFAX: faxSignalWidth, NAVTEX: navtexWidth, 'FT4/FT8': 3000, FT4: 3000, FT8: 3000, AM: 9000, WBFM: 150000, DAB: 1536000, DVB: 8000000 });
export function stationWidth(row) {
    if (row.width > 0) return row.width;
    if (row.format==='DRM' || row.band==='drm') return channelWidths.DRM;
    if (row.mode==='APRS') return aprsWidth(row.hz ?? Math.round(row.khz*1000));
    if (row.mode==='SSTV') return sstvWidth(row.hz ?? Math.round(row.khz*1000));
    if (row.dab) return channelWidths.DAB;
    if (row.dvb) return channelWidths.DVB;
    if (row.fm) return channelWidths.WBFM;
    if (row.mode || row.observation || Number.isFinite(row.start)) {
        return channelWidths[row.mode || stationMode(row)] ?? channelWidths.AM;
    }
    return 0;
}

export function stationCovers(row, hz) {
    if (row.intervals) return row.intervals.some(({ low, high }) => hz >= low && hz < high);
    if (row.mode === 'WFAX') return inWfaxSpan(Math.round(row.khz*1000),hz);
    if (hasChannelSpan(row.mode)) return inChannelSpan(channelSpan(row.mode,Math.round(row.khz*1000),stationWidth(row)),hz);
    const delta = hz - Math.round(row.khz * 1000);
    if (delta === 0) return true;
    const half = stationWidth(row) / 2;
    return delta >= -half && delta < half;
}

export function isOnAir(row, date) {
    if (row.navtex) return navtexOnAir(row.navtex,date);
    if (row.observation) return false;
    if (row.faxPlan) return !!faxProgram(row.faxPlan,date,true).current;
    if (row.sources && Number.isFinite(row.start)) return row.sources.some(slot => isOnAir(slot, date));
    const minute = date.getUTCHours() * 60 + date.getUTCMinutes();
    const day = date.getUTCDay();
    if (row.from && row.until) {
        // Die Nachthaelfte gehoert zum UTC-Tag des Sendebeginns.
        const startDay = row.end < row.start && minute < row.end ? new Date(date.getTime() - 86400000) : date;
        const key = startDay.getUTCFullYear()*10000 + (startDay.getUTCMonth()+1)*100 + startDay.getUTCDate();
        if (key < row.from || key > row.until) return false;
    }
    if (row.end > row.start) return minute >= row.start && minute < row.end && scheduledDay(row.days, day);
    if (minute >= row.start) return scheduledDay(row.days, day);
    if (minute < row.end) return scheduledDay(row.days, (day + 6) % 7);
    return false;
}

export function formatTime(minute) {
    return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}
