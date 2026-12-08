const capacity = 1024;
const lifetime = 24 * 60 * 60 * 1000;
const valid = value => typeof value === 'string' && value.length > 0 && value.length <= 1024;
const seenKey = (key, content) => JSON.stringify([key, content]);

export function normalizeTmcSeen(value) {
    if (!Array.isArray(value)) return [];
    const entries = new Map();
    for (const entry of value.slice(-capacity)) {
        if (!entry || !valid(entry.key) || !valid(entry.content) || !Number.isFinite(entry.time) || entry.time < 0) continue;
        entries.set(seenKey(entry.key, entry.content), { key: entry.key, content: entry.content, time: entry.time });
    }
    return [...entries.values()];
}

export class TmcUpdates {
    constructor(saved = [], { maxEntries = capacity, maxAge = lifetime } = {}) {
        this.entries = new Map(normalizeTmcSeen(saved).map(entry => [seenKey(entry.key, entry.content), entry]));
        this.maxEntries = maxEntries; this.maxAge = maxAge;
    }
    snapshot() { return [...this.entries.values()]; }
    restore(saved) { this.entries = new Map(normalizeTmcSeen([...(saved || []), ...this.snapshot()]).map(entry => [seenKey(entry.key, entry.content), entry])); }
    accept(entry, time) {
        if (Number.isFinite(this.maxAge)) for (const [key, seen] of this.entries) if (seen.time - time > this.maxAge || time - seen.time >= this.maxAge) this.entries.delete(key);
        const key = entry.updateKey, content = entry.content;
        if (!valid(key) || !valid(content)) return true;
        // Auch aeltere Fassungen bleiben erkannt, nachdem ein Vorfall
        // aktualisiert oder aus der sichtbaren Liste entfernt wurde.
        const identity = seenKey(key, content);
        if (this.entries.has(identity)) return false;
        this.entries.set(identity, { key, content, time });
        while (this.entries.size > this.maxEntries) this.entries.delete(this.entries.keys().next().value);
        return true;
    }
}
