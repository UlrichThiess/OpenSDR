// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { language, translate } from './i18n.js';
import { tmcLocationTable, tmcCountry } from './tmc-tables.js';

const effects = ['', 'Verkehrsstörung', 'Freier Verkehr', 'Dichter Verkehr', 'Zähfließender Verkehr', 'Stockender Verkehr', 'Stehender Verkehr', 'Straße gesperrt'];
const causes = { 1: 'Stau', 2: 'Unfall', 3: 'Baustelle', 5: 'Straße gesperrt', 6: 'Witterungsbedingte Störung',
    9: 'Gefahrenstelle', 10: 'Hindernis auf der Fahrbahn', 11: 'Tiere auf der Fahrbahn', 12: 'Personen auf der Fahrbahn', 13: 'Pannenfahrzeug', 14: 'Falschfahrer',
    15: 'Rettungs- und Bergungsarbeiten', 29: 'Zeitverlust' }; // tec002; Belege in TPEG.md.

export function formatTpeg(message, data = globalThis.OpenSDRTmcData, selectedLanguage = language) {
    const t = (key, ...args) => translate(key, args, selectedLanguage), loc = message.location;
    let place = t('Ort noch nicht aufgelöst'), road = '', locationKnown = false, geography = { country: '', regions: [] };
    if (loc?.type === 'tmc') {
        // Die ECC des DAB-Senders darf nicht einem auslaendischen Ereignis
        // zugewiesen werden. Nur eindeutige Laender-/Tabellenkombinationen nutzen.
        const service = { country: loc.country, table: loc.table, ecc: loc.ecc }, table = tmcLocationTable(service, data), row = table?.locations?.[loc.code];
        geography.country = tmcCountry(service, data);
        if (row) {
            place = [row[1], row[0]].filter(Boolean).join(' · '); road = row[1] || ''; locationKnown = true;
            const visited = new Set([loc.code]); let code = loc.code, remaining = loc.extent;
            while (remaining > 0) {
                const next = table.locations[code]?.[loc.positive ? 3 : 2];
                if (!next || visited.has(next) || !table.locations[next]) break;
                code = next; visited.add(code); remaining--;
            }
            if (loc.extent && !remaining) place += ` – ${table.locations[code][0] || code}`;
            if (remaining) place += ` · ${t('Ausdehnung: {0} Ortsabschnitte (nicht vollständig aufgelöst)', loc.extent)}`;
            // Unvollstaendig bekannte Abschnitte nicht durch den Filter verstecken.
            geography.regions = remaining ? [] : [...new Set([...visited].flatMap(id => table.locations[id][4] || []))].map(code => `${table.table}:${code}`);
        } else place = t('Ortscode {0} (Tabelle {1}, Land {2}/{3})', loc.code, loc.table, '?', loc.country.toString(16).toUpperCase());
        if (!row && loc.extent) place += ` · ${t('Ausdehnung: {0} Ortsabschnitte', loc.extent)}`;
        if (loc.both) place += ` · ${t('beide Richtungen')}`;
    } else if (loc?.type === 'openlr') {
        place = `OpenLR · ${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}`;
    }
    const event = message.event, descriptions = [];
    if (event) {
        descriptions.push(effects[event.effect] ? t(effects[event.effect]) : t('TPEG-Ereigniscode {0}', event.effect));
        for (const cause of event.causes || []) descriptions.push(causes[cause.code] ? t(causes[cause.code]) : t('TPEG-Ursachencode {0}', cause.code));
        if (event.length > 0) descriptions.push(`${new Intl.NumberFormat(selectedLanguage).format(event.length / 1000)} km`);
    }
    const updateKey = ['tpeg', message.service, message.coid, message.id].join('/');
    const content = JSON.stringify([event, loc]);
    return { text: `${place}: ${[...new Set(descriptions)].join(' · ')}`, source: 'TPEG',
        road, locationKnown, geography, updateKey, content, id: `${updateKey}/${message.version}`,
        info: [message.provider, `TPEG2-TEC · ${message.service} · ${message.id} / ${message.version}`].filter(Boolean).join('\n') };
}

export class TpegTraffic {
    constructor(onChange, { now = Date.now, schedule = setTimeout, cancel = clearTimeout, data } = {}) {
        this.onChange = onChange; this.now = now; this.data = data;
        // Browser-Timer ohne fremden this-Kontext aufrufen. Sonst bricht
        // receive() nach dem Speichern und vor der Anzeige der Meldungen ab.
        this.schedule = (callback, delay) => schedule(callback, delay);
        this.cancel = id => cancel(id);
        this.entries = new Map(); this.timer = null; this.ensemble = null; this.serial = 0; this.service = null;
    }
    reset() {
        if (this.timer !== null) this.cancel(this.timer);
        this.timer = null; this.entries.clear(); this.ensemble = null; this.service = null; this.serial = 0; this.emit();
    }
    receive(data) {
        if (data.ensemble !== null && this.ensemble !== null && data.ensemble !== this.ensemble) this.reset();
        this.ensemble = data.ensemble; this.service = data.service;
        let changed = false, reschedule = false;
        for (const message of data.messages || []) {
            if (!Number.isInteger(message.id) || !Number.isInteger(message.version) || message.version < 0 || message.version > 255
                || !Number.isFinite(message.expires) || !/^[0-9a-f]{6}$/i.test(message.service || '')) continue;
            const row = formatTpeg(message, this.data), previous = this.entries.get(row.updateKey), time = this.now();
            if (previous) {
                const advance = (message.version - previous.version + 256) % 256;
                if (advance >= 128) continue;
                if (advance === 0 && previous.cancelled) continue;
                if (advance === 0 && !message.cancelled) {
                    // Gleiche Version: Inhalt unveraendert, MMC-Ablaufzeit darf wachsen.
                    // Empfangszeit und Reihenfolge bleiben auch nach einer Empfangsluecke erhalten.
                    if (message.expires <= previous.expires || previous.row.content !== row.content) continue;
                    const expired = message.expires <= time;
                    changed ||= previous.expired !== expired;
                    previous.expires = message.expires; previous.expired = expired; previous.touched = time;
                    reschedule = true;
                    continue;
                }
            }
            const cancelled = !!message.cancelled, expired = message.expires <= time;
            const same = previous && !previous.cancelled && !cancelled && previous.row.content === row.content;
            const entry = { row: { ...row, time: same ? previous.row.time : time }, version: message.version,
                expires: message.expires, cancelled, expired, order: same ? previous.order : ++this.serial, touched: time };
            this.entries.set(row.updateKey, entry);
            changed = true; reschedule = true;
        }
        // Aufhebungen bleiben als Versionssperre erhalten. Speicher begrenzen.
        if (this.entries.size > 8192) {
            const old = [...this.entries].sort((a, b) => a[1].touched - b[1].touched);
            for (const [key] of old.slice(0, this.entries.size - 8192)) this.entries.delete(key);
            changed = true;
        }
        if (reschedule) changed = this.expire(false) || changed;
        // Auch die spaeter eintreffende Empfangslandkennung aktualisieren.
        if (changed || JSON.stringify(this.lastService) !== JSON.stringify(this.service)) this.emit();
    }
    expire(notify = true) {
        if (this.timer !== null) this.cancel(this.timer);
        this.timer = null;
        const now = this.now(); let next = Infinity, changed = false;
        for (const entry of this.entries.values()) if (!entry.cancelled && !entry.expired) {
            if (entry.expires <= now) { entry.expired = true; changed = true; }
            else next = Math.min(next, entry.expires);
        }
        if (Number.isFinite(next)) this.timer = this.schedule(() => { this.timer = null; this.expire(); }, Math.min(2147483647, Math.max(1, next - now)));
        if (changed && notify) this.emit();
        return changed;
    }
    emit() {
        this.lastService = this.service;
        const rows = [...this.entries.values()].filter(entry => !entry.cancelled && !entry.expired).sort((a, b) => b.order - a.order).map(entry => entry.row);
        this.onChange(rows, this.service);
    }
}

export function tpegStatus(data) {
    const t = key => translate(key, [], language);
    if (!data?.detected) return t(data && !data.searching ? 'Auf diesem DAB-Kanal wurde kein TPEG-Datendienst gefunden.' : 'Warte auf TPEG-Datendienst …');
    if (data.encrypted) return t('TPEG: Verschlüsselte Inhalte können nicht angezeigt werden.');
    if (data.supported) return '';
    if (data.unsupported) return t('TPEG: Diese Anwendung wird noch nicht unterstützt.');
    return t('Warte auf TPEG-Dienstinformationen …');
}
