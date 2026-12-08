import { language, translate } from './i18n.js';
import { isInterRoad } from './rds-tmc.js';
import { tmcLocationTable, tmcCountry } from './tmc-tables.js';

const clean = value => String(value || '').replace(/\{[^}]*\}/g, '').replace(/\(L\)/g, '').replace(/\s+/g, ' ').trim();
const baseEnglish = text => clean(text).replace(/\([^)]*Q[^)]*\)/g, '').replace(/\(s\)/g, 's').replace(/\s+/g, ' ').trim();
const hex = value => value === null || value === undefined ? '?' : value.toString(16).toUpperCase();
const clock = minutes => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

function explicitTime(value, t) {
    if (value <= 95) return clock(value * 15);
    if (value <= 200) return t('in {0} Tagen um {1}', Math.floor((value - 96) / 24), clock(((value - 96) % 24) * 60));
    if (value <= 231) return t('am {0}. des Monats', value - 200);
    return t('{0} des Monats {1}', t((value - 232) % 2 ? 'Ende' : 'Mitte'), Math.floor((value - 232) / 2) + 1);
}

export function tmcQuantifier(type, value) {
    const q = type <= 5 && value === 0 ? 32 : value;
    switch (type) {
        case 0: return String(q <= 28 ? q : q + q - 28);
        case 1: return String(q <= 4 ? q : q <= 14 ? (q - 4) * 10 : (q - 12) * 50);
        case 2: return `< ${q * 10} m`;
        case 3: return q <= 20 || q === 32 ? `${q === 32 ? 0 : q * 5} %` : null;
        case 4: return `≤ ${q * 5} km/h`;
        case 5: return q <= 10 ? `≤ ${q * 5} min` : `≤ ${q <= 22 ? q - 10 : (q - 20) * 6} h`;
        case 6: return `${q - 51} °C`;
        case 7: return q >= 1 && q <= 144 ? clock((q - 1) * 10) : null;
        case 8: case 9: return `${(q <= 100 ? q : 100 + (q - 100) * 5) / 10} ${type === 8 ? 't' : 'm'}`;
        case 10: return `≤ ${q} mm`;
        case 11: return q >= 1 && q <= 204 ? `${(875 + q) / 10} MHz` : null;
        case 12: return q >= 1 && q <= 135 ? `${q <= 15 ? 144 + q * 9 : 531 + (q - 16) * 9} kHz` : null;
        default: return null;
    }
}

export function hasTmcLocations(service, data = globalThis.OpenSDRTmcData) {
    return !!tmcLocationTable(service, data);
}

export function tmcStatus(service, data = globalThis.OpenSDRTmcData, selectedLanguage = language) {
    const t = (key, ...values) => translate(key, values, selectedLanguage);
    if (!service?.detected) return t('TMC: warte auf Senderkennung.');
    if (!service.initialized) return t('TMC: warte auf Dienstinformationen.');
    if (service.encrypted) return t('TMC: verschlüsselter Dienst wird nicht dekodiert.');
    const table = tmcLocationTable(service, data);
    if (!table) return t('TMC aktiv · keine passende Ortstabelle. Ortscodes werden angezeigt.');
    if (table.country === 'DE' && table.version === '22.0') {
        if (service.ecc == null) return t('TMC aktiv · deutsche Ortstabelle 22.0 (Zuordnung ohne ECC).');
        return t('TMC aktiv · deutsche Ortstabelle 22.0 · ECC {0}.', hex(service.ecc));
    }
    if (service.ecc == null) return t('TMC aktiv · {0}, Ortstabelle {1} (Zuordnung ohne ECC).', table.country, table.version);
    return t('TMC aktiv · {0}, Ortstabelle {1} · ECC {2}.', table.country, table.version, hex(service.ecc));
}

export function formatTmc(message, service, data = globalThis.OpenSDRTmcData, selectedLanguage = language) {
    if (!message || service?.encrypted) return null;
    const t = (key, ...values) => translate(key, values, selectedLanguage);
    const event = data?.events?.[message.event];
    if (message.event === 2047) return null;
    let extent = message.extent, both = event?.both || false, diversion = message.diversion, duration = message.duration;
    let block = { events: [{ code: message.event }], extras: [] };
    const blocks = [block], extras = [], controls = new Set();
    const reference = message.interRoad ?? (isInterRoad(message.location) ? message.location : null);
    const unresolvedReference = reference !== null && message.interRoad == null;
    // INTER-ROAD uebertraegt keine ECC. Niemals die ECC des Senders fuer
    // das Zielland uebernehmen; nur eine eindeutige Ziel-Tabelle verwenden.
    const locationService = reference === null ? service : { country: (reference >>> 6) & 15, table: reference & 63, ecc: null };
    const locations = tmcLocationTable(locationService, data);
    const known = !!locations && !unresolvedReference;
    const placeName = code => {
        const row = known ? locations.locations[code] : null;
        return row ? [row[1], row[0]].filter(Boolean).join(' · ') : t('Ortscode {0} (Tabelle {1}, Land {2}/{3})', code, locationService.table ?? '?', hex(locationService.ecc), hex(locationService.country));
    };
    for (const { label, value } of unresolvedReference ? [] : message.fields) {
        // Separatoren trennen Informationsbloecke desselben Ortes.
        if (label === 14) { block = { events: [], extras: [] }; blocks.push(block); continue; }
        if (label === 0) duration = value;
        if (label === 1 && !controls.has(value)) {
            controls.add(value);
            if (value === 2) both = !both;
            if (value === 5) diversion = true;
            if (value === 6) extent += 8;
            if (value === 7) extent += 16;
        }
        if (label === 2 && value) block.extras.push(t('Betroffener Abschnitt: {0} km', value <= 10 ? value : value <= 15 ? 10 + (value - 10) * 2 : 20 + (value - 15) * 5));
        if (label === 3 && value) block.extras.push(t('Höchstgeschwindigkeit: {0} km/h', value * 5));
        if (label === 4 || label === 5) {
            const last = block.events.at(-1), type = data?.events?.[last?.code]?.q;
            if (type !== null && type !== undefined && (type <= 5 ? label === 4 : label === 5) && last.q === undefined) last.q = value;
        }
        if (label === 6) {
            const text = data?.supplementary?.[value];
            block.extras.push(text ? clean(text[selectedLanguage === 'de' ? 0 : 1]) : t('Zusatzcode {0}', value));
        }
        if (label === 9 && value && value !== 2047) block.events.push({ code: value });
        if (label === 7) extras.push(t('Beginn: {0}', explicitTime(value, t)));
        if (label === 8) extras.push(t('Ende: {0}', explicitTime(value, t)));
        if (label === 10) block.extras.push(t('Umleitung über {0}', placeName(value)));
        if (label === 11) block.extras.push(t('Für Verkehr nach {0}', placeName(value)));
        if (label === 12 || label === 13) extras.push(t('Zusatzfeld {0}: {1}', label, value));
    }
    const describe = ({ code, q }) => {
        const definition = data?.events?.[code];
        if (!definition) return t('Ereigniscode {0}', code);
        const quantifier = q === undefined ? null : tmcQuantifier(definition.q, q);
        if (selectedLanguage !== 'de') {
            if (quantifier === null) return baseEnglish(definition.en);
            const text = clean(definition.en).replace(/\(([^)]*\bQ\b[^)]*)\)/g, (_, phrase) => phrase.replace(/\bQ\b/g, quantifier));
            return text.replace(/\(s\)/g, quantifier === '1' ? '' : 's');
        }
        let text = quantifier === null ? definition.de : (q === 1 && definition.one ? definition.one : definition.many || definition.de);
        if (/\bQ\b/.test(text)) {
            // Einige BASt-Texte enthalten "unter (Q)" oder "(um Q Uhr)".
            const value = quantifier?.startsWith('< ') && /unter\s+\(Q\)/.test(text) ? quantifier.slice(2) : quantifier;
            text = text.replaceAll('(Q)', value || '').replace(/\bQ\b/g, value || '');
        }
        else if (quantifier !== null && !(q === 1 && definition.one)) text += ` (${quantifier})`;
        return clean(text);
    };
    const descriptions = blocks.map(part => [...part.events.map(describe), ...part.extras].filter(Boolean).join(' · ')).filter(Boolean);
    const location = known ? locations.locations[message.location] : null;
    let place = unresolvedReference ? t('Tabellenverweis {0} (Land {1}, Tabelle {2}; Ortscode fehlt)', reference, hex(locationService.country), locationService.table) : placeName(message.location);
    if (unresolvedReference) extras.push(t('Erneuten Empfang abwarten'));
    let code = message.location, remaining = extent;
    const visited = new Set([code]);
    while (location && remaining > 0) {
        const next = locations.locations[code]?.[message.negative ? 2 : 3];
        if (!next || visited.has(next) || !locations.locations[next]) break;
        visited.add(next); code = next; remaining--;
    }
    if (location && extent && !remaining) place += ` – ${locations.locations[code][0] || code}`;
    if (extent && (!location || remaining)) extras.push(t('Ausdehnung: {0} Ortsabschnitte (nicht vollständig aufgelöst)', extent));
    if (both) extras.push(t('beide Richtungen'));
    if (diversion) extras.push(t('Umleitung empfohlen'));
    const info = [service.provider, t('Land {0}/{1} · Ortstabelle {2} · Dienst {3}', hex(service.ecc), hex(service.country), service.table ?? '?', service.service ?? '?'),
        t('Ereignis {0} · Ort {1} · Richtung {2} · Ausdehnung {3}', message.event, message.location, message.negative ? '−' : '+', extent),
        duration === null ? '' : t('Dauercode {0}', duration), known ? locations.attribution : '',
        reference !== null ? t('INTER-ROAD {0} · Zielland {1} · Zieltabelle {2}', reference, hex(locationService.country), locationService.table) : '',
        known && locationService.ecc == null ? t(locations.country === 'DE'
            ? 'Deutsche Ortstabelle anhand Länder- und Tabellencode gewählt. Erweiterte Länderkennung fehlt; Zuordnung vorläufig.'
            : 'Ortstabelle anhand Länder- und Tabellencode gewählt. Erweiterte Länderkennung fehlt; Zuordnung vorläufig.') : ''].filter(Boolean).join('\n');
    const id = (message.interRoad == null ? '' : `ir/${message.interRoad}/`) + [service.ecc ?? '', service.country ?? '', service.table ?? '', service.service ?? '', message.event, message.location,
        +message.negative, message.extent, message.duration ?? '', +message.diversion, ...message.fields.map(f => `${f.label}:${f.value}`)].join('/');
    const origin = tmcLocationTable(service, data);
    const scope = [origin?.country || `${hex(service.ecc)}:${hex(service.country)}`, service.table ?? '', service.service ?? '', reference ?? ''];
    const updateKey = [...scope, message.location, +message.negative, event?.update || `e${message.event}`].join('/');
    // Laenderkennungen koennen spaeter eintreffen; Nutzinhalt getrennt vergleichen.
    const content = id.split('/').slice(message.interRoad == null ? 4 : 6).join('/');
    const regions = [...new Set([...visited].flatMap(code => known ? locations.locations[code]?.[4] || [] : []))];
    const geography = { country: tmcCountry(locationService, data), regions: regions.map(code => `${locations.table}:${code}`) };
    // In der ECL haben stille Aufhebungen keine Dauer. Andere stille
    // Ereignisse (Alarmhinweise, keine Meldungen) sind keine Aufhebungen.
    const cancelled = !!event?.silent && event.duration === '';
    return { text: `${place}: ${[descriptions.join('; '), ...extras].filter(Boolean).join(' · ')}`, road: location?.[1] || '', locationKnown: !!location, source: 'TMC', id, info, updateKey, content, geography, cancelled };
}

// Die gespeicherte TMC-ID enthaelt bereits alle Meldungsfelder. Dadurch
// lassen sich auch alte Verlaeufe neu anzeigen, ohne ihre Empfangszeit,
// Reihenfolge oder die urspruenglichen Empfangsdaten zu veraendern.
export function formatTmcHistory(entry, data = globalThis.OpenSDRTmcData, selectedLanguage = language) {
    if (entry?.source !== 'TMC' || typeof entry.id !== 'string' || entry.id.length > 1024) return entry;
    const parts = entry.id.split('/');
    let interRoad;
    if (parts[0] === 'ir') {
        if (!/^\d+$/.test(parts[1]) || !isInterRoad(Number(parts[1]))) return entry;
        interRoad = Number(parts[1]); parts.splice(0, 2);
    }
    if (parts.length < 10 || parts.length > 38) return entry;
    const maximums = [255, 15, 63, 63, 2046, 65535, 1, 7, 7, 1];
    const optional = new Set([0, 1, 2, 3, 8]);
    const values = [];
    for (let i = 0; i < 10; i++) {
        if (parts[i] === '' && optional.has(i)) { values.push(null); continue; }
        if (!/^\d+$/.test(parts[i]) || Number(parts[i]) > maximums[i]) return entry;
        values.push(Number(parts[i]));
    }
    const [ecc, country, table, service, event, location, negative, extent, duration, diversion] = values;
    if (!event || !location) return entry;
    const fields = [], sizes = [3, 3, 5, 5, 5, 8, 8, 8, 8, 11, 16, 16, 16, 16, 0];
    for (const part of parts.slice(10)) {
        const match = /^(\d+):(\d+)$/.exec(part);
        if (!match) return entry;
        const label = Number(match[1]), value = Number(match[2]);
        if (label >= sizes.length || value >= 2 ** sizes[label]) return entry;
        fields.push({ label, value });
    }
    const formatted = formatTmc({ event, location, negative: !!negative, extent, duration, diversion: !!diversion, fields, interRoad },
        { ecc, country, table, service }, data, selectedLanguage);
    if (!formatted) return entry;
    // Insbesondere den urspruenglichen Anbieternamen im Hinweis behalten.
    const oldInfo = interRoad === undefined && isInterRoad(location) ? '' : entry.info || '';
    const info = [...new Set([oldInfo, formatted.info].join('\n').split('\n').filter(Boolean))].join('\n');
    return { ...entry, text: formatted.text, info, geography: formatted.geography, updateKey: formatted.updateKey, cancelled: formatted.cancelled };
}
