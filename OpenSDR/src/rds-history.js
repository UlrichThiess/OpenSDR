import { readLocal, writeLocal } from './preferences.js';
import { normalizeTmcSeen } from './tmc-updates.js';

export const rdsHistoryKey = 'opensdr-rds-history-v1';
export const rdsFields = ['current', 'music', 'weather', 'traffic', 'tmc'];
export const emptyRdsRecords = () => Object.fromEntries(rdsFields.map(field => [field, []]));
export const musicText = song => `${song.title || '—'} / ${song.artist || '—'}`;
const text = value => typeof value === 'string' ? value.trim().slice(0, 64) : '';
const trafficText = value => typeof value === 'string' ? value.trim().slice(0, 2048) : '';
function metadata(entry) {
    if (entry?.source === 'RT+') return { source: 'RT+' };
    if (entry?.source !== 'TMC' || typeof entry.id !== 'string' || !entry.id || entry.id.length > 1024) return {};
    const updateKey = typeof entry.updateKey === 'string' && entry.updateKey.length <= 1024 ? entry.updateKey : '';
    return { source: 'TMC', id: entry.id, info: typeof entry.info === 'string' ? entry.info.slice(0, 1024) : '', ...(updateKey ? { updateKey } : {}) };
}
const validTime = value => Number.isFinite(value) && value >= 0 && value <= 8640000000000000;
const stationName = value => typeof value === 'string' && value.trim().length <= 8 ? value.trim() : '';
const frequencyKey = value => typeof value === 'string' && /^(usb|demo):\d{6,10}$/.test(value);

function normalizeRecords(value) {
    const records = emptyRdsRecords();
    for (const field of rdsFields) {
        let entries = Array.isArray(value?.[field]) ? value[field] : [];
        // Alte gemeinsame Verkehrsverlaeufe nach Quelle aufteilen.
        if (field === 'traffic') entries = entries.filter(entry => entry?.source !== 'TMC');
        if (field === 'tmc' && Array.isArray(value?.traffic)) {
            const legacy = value.traffic.filter(entry => entry?.source === 'TMC');
            if (legacy.length) entries = [...entries, ...legacy].sort((a, b) => b?.time - a?.time);
        }
        for (const entry of entries) {
            if (!entry || !validTime(entry.time)) continue;
            const item = field === 'music'
                ? { title: text(entry.title), artist: text(entry.artist), time: entry.time }
                : { text: ['traffic', 'tmc'].includes(field) && entry.source === 'TMC' ? trafficText(entry.text) : text(entry.text), time: entry.time,
                    ...(['weather', 'traffic', 'tmc'].includes(field) ? metadata(entry) : {}) };
            if (field === 'music' ? !item.title && !item.artist : !item.text) continue;
            records[field].push(item);
            if (records[field].length === 10) break;
        }
    }
    return records;
}

export function normalizeRdsHistory(value) {
    const stations = new Map();
    if (value?.version === 1 && Array.isArray(value.stations)) for (const station of value.stations) {
        const name = stationName(station?.name);
        if (!name) continue;
        stations.set(name, { name, pi: typeof station.pi === 'string' ? station.pi : '',
            frequencies: Array.isArray(station.frequencies) ? [...new Set(station.frequencies.filter(frequencyKey))] : [],
            frequencyPis: Object.fromEntries(Object.entries(station.frequencyPis || {}).filter(([key, pi]) => frequencyKey(key) && typeof pi === 'string' && /^[0-9A-F]{4}$/.test(pi))),
            records: normalizeRecords(station.records), ...(station.tmcSeen ? { tmcSeen: normalizeTmcSeen(station.tmcSeen) } : {}) });
    }
    return { version: 1, stations: [...stations.values()] };
}

export function addRadioText(records, field, value, time, limit = 10, extra = {}) {
    const meta = ['weather', 'traffic', 'tmc'].includes(field) ? metadata(extra) : {};
    const content = ['traffic', 'tmc'].includes(field) && meta.source === 'TMC' ? trafficText(value) : text(value);
    if (!content) return false;
    // TMC wird zyklisch ausgestrahlt. Wiederholungen nicht nach oben schieben;
    // auch dauernd anliegendes RT+ darf zwischen TMC-Gruppen nicht duplizieren.
    if (meta.source === 'TMC') {
        const existing = records[field].find(entry => entry.source === 'TMC' && (meta.updateKey && entry.updateKey
            ? entry.updateKey === meta.updateKey : entry.id === meta.id));
        if (existing?.id === meta.id) return false;
    } else {
        const latest = records[field].find(entry => entry.source !== 'TMC');
        if (latest?.text === content) return false;
    }
    records[field].unshift({ text: content, time, ...meta });
    records[field].splice(limit);
    return true;
}

export function addMusic(records, song, limit = 10) {
    const entries = records.music, latest = entries[0];
    if (!song.title && !song.artist) return false;
    // Nach Rueckkehr kann zunaechst nur Titel ODER Interpret bekannt sein.
    // Einen passenden gespeicherten Eintrag erst mit neuen Angaben ersetzen.
    if (latest && !latest.token && (!song.title || song.title === latest.title) && (!song.artist || song.artist === latest.artist)) {
        if (song.title && song.artist) latest.token = song.token;
        return false;
    }
    if (latest?.token === song.token) {
        if (latest.title === song.title && latest.artist === song.artist) return false;
        latest.title = song.title; latest.artist = song.artist;
    } else entries.unshift({ ...song });
    entries.splice(limit);
    return true;
}

export function mergeRdsRecords(saved, pending, limit = 10) {
    const merged = normalizeRecords(saved);
    for (const field of rdsFields) for (const entry of [...pending[field]].reverse()) {
        if (field === 'music') addMusic(merged, entry, limit);
        else addRadioText(merged, field, entry.text, entry.time, limit, entry);
    }
    return merged;
}

export class RdsHistoryStore {
    constructor(storage) {
        this.storage = storage;
        const saved = normalizeRdsHistory(readLocal(rdsHistoryKey, null, storage));
        this.stations = new Map(saved.stations.map(station => [station.name, station]));
    }

    snapshot() {
        return normalizeRdsHistory({ version: 1, stations: [...this.stations.values()] });
    }

    get(name) {
        const station = this.stations.get(name);
        return station ? { ...station, frequencies: [...station.frequencies], frequencyPis: { ...station.frequencyPis }, records: normalizeRecords(station.records) } : null;
    }

    atFrequency(key) {
        for (const station of this.stations.values()) if (station.frequencies.includes(key)) return { ...this.get(station.name), pi: station.frequencyPis[key] || station.pi };
        return null;
    }

    save(name, pi, frequency, records, tmcSeen = null) {
        name = stationName(name);
        if (!name) return true;
        const station = this.get(name) || { name, frequencies: [], frequencyPis: {} };
        if (frequencyKey(frequency)) {
            // Wenn auf einer bekannten Frequenz ein anderer Sender erscheint,
            // darf der alte Verlauf beim naechsten Abstimmen nicht gewinnen.
            for (const other of this.stations.values()) if (other.name !== name) {
                other.frequencies = other.frequencies.filter(key => key !== frequency);
                delete other.frequencyPis[frequency];
            }
            if (!station.frequencies.includes(frequency)) station.frequencies.push(frequency);
            station.frequencyPis[frequency] = pi;
        }
        this.stations.set(name, { ...station, pi, records: normalizeRecords(records), ...(tmcSeen ? { tmcSeen: normalizeTmcSeen(tmcSeen) } : {}) });
        return writeLocal(rdsHistoryKey, { version: 1, stations: [...this.stations.values()] }, this.storage);
    }
}
