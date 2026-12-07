const capacity = 1024;
const lifetime = 24 * 60 * 60 * 1000;
const valid = value => typeof value === 'string' && value.length > 0 && value.length <= 1024;

export function normalizeTmcSeen(value) {
    if (!Array.isArray(value)) return [];
    const entries = new Map();
    for (const entry of value.slice(-capacity)) {
        if (!entry || !valid(entry.key) || !valid(entry.content) || !Number.isFinite(entry.time) || entry.time < 0) continue;
        entries.set(entry.key, { key: entry.key, content: entry.content, time: entry.time });
    }
    return [...entries.values()];
}

export class TmcUpdates {
    constructor(saved = []) { this.entries = new Map(normalizeTmcSeen(saved).map(entry => [entry.key, entry])); }
    snapshot() { return [...this.entries.values()]; }
    restore(saved) { this.entries = new Map(normalizeTmcSeen([...(saved || []), ...this.snapshot()]).map(entry => [entry.key, entry])); }
    accept(entry, time) {
        for (const [key, seen] of this.entries) if (seen.time - time > lifetime || time - seen.time >= lifetime) this.entries.delete(key);
        const key = entry.updateKey, content = entry.content;
        if (!valid(key) || !valid(content)) return true;
        if (this.entries.get(key)?.content === content) return false;
        this.entries.delete(key);
        this.entries.set(key, { key, content, time });
        while (this.entries.size > capacity) this.entries.delete(this.entries.keys().next().value);
        return true;
    }
}
