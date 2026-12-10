import { readLocal, writeLocal } from './preferences.js';

export const rdsHistoryKey = 'opensdr-rds-history-v1';
export const rdsFields = ['current', 'music', 'weather', 'traffic', 'tmc'];
export const emptyRdsRecords = () => Object.fromEntries(rdsFields.map(field => [field, []]));
export const musicText = song => `${song.title || '—'} / ${song.artist || '—'}`;
const text = (value, limit = 64) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const trafficText = value => typeof value === 'string' ? value.trim().slice(0, 2048) : '';
function metadata(entry) {
    if (['RT+', 'DL+'].includes(entry?.source)) return { source: entry.source };
    if (entry?.source !== 'TMC' || typeof entry.id !== 'string' || !entry.id || entry.id.length > 1024) return {};
    const updateKey = typeof entry.updateKey === 'string' && entry.updateKey.length <= 1024 ? entry.updateKey : '';
    return { source: 'TMC', id: entry.id, info: typeof entry.info === 'string' ? entry.info.slice(0, 1024) : '', ...(updateKey ? { updateKey } : {}) };
}
const validTime = value => Number.isFinite(value) && value >= 0 && value <= 8640000000000000;
const dabKey = value => typeof value === 'string' && /^(usb|sdrplay|demo):dab:\d{6,10}:\d{1,10}$/.test(value);
const stationName = (value, dab = false) => typeof value === 'string' && value.trim().length <= (dab ? 16 : 8) ? value.trim() : '';
export const historyStationName = station => stationName(station?.name, dabKey(station?.id));
const frequencyKey = value => typeof value === 'string' && (/^(usb|sdrplay|demo):\d{6,10}$/.test(value) || dabKey(value));

function normalizeMusic(value, limit = 64) {
    const music = [];
    for (const entry of Array.isArray(value) ? value : []) {
        if (!entry || !validTime(entry.time)) continue;
        const item = { title: text(entry.title, limit), artist: text(entry.artist, limit), time: entry.time };
        if (!item.title && !item.artist) continue;
        if (music.some(previous => previous.title === item.title && previous.artist === item.artist)) continue;
        music.push(item);
        if (music.length === 10) break;
    }
    return music;
}

export function normalizeRdsHistory(value) {
    const stations = new Map();
    if (value?.version === 1 && Array.isArray(value.stations)) for (const station of value.stations) {
        const id = dabKey(station?.id) ? station.id : null;
        const name = historyStationName(station);
        if (!name) continue;
        stations.set(id || name, { name, ...(id ? { id } : {}), pi: typeof station.pi === 'string' ? station.pi : '',
            frequencies: Array.isArray(station.frequencies) ? [...new Set(station.frequencies.filter(frequencyKey))] : [],
            frequencyPis: Object.fromEntries(Object.entries(station.frequencyPis || {}).filter(([key, pi]) => frequencyKey(key) && typeof pi === 'string' && (dabKey(key) ? /^[0-9A-F]{4,8}$/ : /^[0-9A-F]{4}$/).test(pi))),
            records: { music: normalizeMusic(station.records?.music, id ? 128 : 64) } });
    }
    return { version: 1, stations: [...stations.values()] };
}

export function addRadioText(records, field, value, time, limit = 10, extra = {}) {
    const meta = ['weather', 'traffic', 'tmc'].includes(field) ? metadata(extra) : {};
    const content = ['traffic', 'tmc'].includes(field) && meta.source === 'TMC' ? trafficText(value) : text(value, meta.source === 'DL+' ? 128 : 64);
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
    records[field] = records[field].filter(entry => meta.source === 'TMC'
        ? !(entry.source === 'TMC' && (meta.updateKey ? entry.updateKey === meta.updateKey : entry.id === meta.id))
        : entry.text !== content);
    records[field].unshift({ ...(field === 'tmc' ? extra : {}), text: content, time, ...meta });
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
    for (let i = entries.length - 1; i > 0; i--) {
        if (entries[i].title === entries[0].title && entries[i].artist === entries[0].artist) entries.splice(i, 1);
    }
    entries.splice(limit);
    return true;
}

export function mergeRdsRecords(saved, pending, limit = 10, textLimit = 64) {
    const merged = { ...pending, music: normalizeMusic(saved?.music, textLimit) };
    for (const entry of [...pending.music].reverse()) addMusic(merged, entry, limit);
    return merged;
}

export class RdsHistoryStore {
    constructor(storage) {
        this.storage = storage;
        const previous = readLocal(rdsHistoryKey, null, storage);
        const saved = normalizeRdsHistory(previous);
        this.needsCleanup = previous?.version === 1 && Array.isArray(previous.stations)
            && previous.stations.some(station => station && (Object.hasOwn(station, 'tmcSeen')
                || ['current', 'weather', 'traffic', 'tmc'].some(field => Object.hasOwn(station.records || {}, field))));
        this.stations = new Map(saved.stations.map(station => [station.id || station.name, station]));
    }

    cleanup() {
        if (!this.needsCleanup) return true;
        const saved = writeLocal(rdsHistoryKey, this.snapshot(), this.storage);
        if (saved) this.needsCleanup = false;
        return saved;
    }

    snapshot() {
        return normalizeRdsHistory({ version: 1, stations: [...this.stations.values()] });
    }

    get(name, id = null) {
        const station = this.stations.get(id || name);
        return station ? { ...station, frequencies: [...station.frequencies], frequencyPis: { ...station.frequencyPis }, records: { music: normalizeMusic(station.records.music, station.id ? 128 : 64) } } : null;
    }

    atFrequency(key) {
        for (const station of this.stations.values()) if (station.frequencies.includes(key)) return { ...this.get(station.name, station.id), pi: station.frequencyPis[key] || station.pi };
        return null;
    }

    save(name, pi, frequency, records, id = null) {
        id = dabKey(id) ? id : null;
        name = stationName(name, !!id);
        if (!name) return true;
        const station = this.get(name, id) || { name, frequencies: [], frequencyPis: {} };
        if (frequencyKey(frequency)) {
            // Wenn auf einer bekannten Frequenz ein anderer Sender erscheint,
            // darf der alte Verlauf beim naechsten Abstimmen nicht gewinnen.
            for (const other of this.stations.values()) if ((other.id || other.name) !== (id || name)) {
                other.frequencies = other.frequencies.filter(key => key !== frequency);
                delete other.frequencyPis[frequency];
            }
            if (!station.frequencies.includes(frequency)) station.frequencies.push(frequency);
            station.frequencyPis[frequency] = pi;
        }
        this.stations.set(id || name, { ...station, name, ...(id ? { id } : {}), pi, records: { music: normalizeMusic(records.music, id ? 128 : 64) } });
        return writeLocal(rdsHistoryKey, { version: 1, stations: [...this.stations.values()] }, this.storage);
    }
}
