import { RdsRadioText } from './rds-text.js';

// RT+ ODA (AID 0x4BD7): Gruppe 3A weist die Anwendungsgruppe dynamisch zu.
const applicationGroups = new Set([10, 12, 14, 16, 18, 22, 24, 26]);
const fields = new Map([[1, 'title'], [4, 'artist'], [25, 'weather'], [26, 'traffic']]);

export class RdsPlus {
    constructor() { this.reset(); }

    reset() {
        this.group = null;
        this.contexts = new Map();
        this.itemFlags = null;
        this.itemId = (this.itemId || 0) + 1;
        this.running = false;
    }

    receive(b, c, d) {
        const group = b >>> 11;
        if (group === 6) {
            const assigned = b & 31;
            if (d === 0x4bd7) {
                const next = applicationGroups.has(assigned) ? assigned : null;
                if (next !== this.group) { this.reset(); this.group = next; }
            } else if (assigned === this.group) this.reset();
            return;
        }
        if (b >>> 12 === 2) {
            for (const context of this.contexts.values()) {
                const revision = context.text.revision;
                context.text.receive(b, c, d);
                // Neue Texte duerfen keine alten Positionen/Kategorien erben.
                if (revision !== context.text.revision) context.confirmed = false;
            }
            return;
        }
        if (group !== this.group) return;
        const flags = b & 24;
        if (flags !== this.itemFlags) { this.itemId++; this.itemFlags = flags; this.contexts.clear(); }
        this.running = !!(b & 8);
        const signature = `${b & 31}/${c}/${d}`;
        // Neue Tags brauchen frischen Text. Getrennt gesendete Tag-Paare
        // sammeln parallel, damit sie sich nicht gegenseitig zuruecksetzen.
        const context = this.contexts.get(signature) || { text: new RdsRadioText() };
        context.tags = [
            { type: ((b & 7) << 3) | (c >>> 13), start: (c >>> 7) & 63, length: ((c >>> 1) & 63) + 1 },
            { type: ((c & 1) << 5) | (d >>> 11), start: (d >>> 5) & 63, length: (d & 31) + 1 }
        ];
        context.confirmed = true;
        this.contexts.delete(signature);
        this.contexts.set(signature, context);
        while (this.contexts.size > 16) this.contexts.delete(this.contexts.keys().next().value);
    }

    read() {
        const result = { itemId: this.itemId, running: this.running };
        const musicTexts = new Set();
        const classifiedTexts = new Set();
        let complete = false;
        for (const context of this.contexts.values()) {
            if (!context.confirmed || !context.text.read().textComplete) continue;
            complete = true;
            // Nur frischer, vollstaendiger Text mit bestaetigten Tags ist
            // fuer die Anzeige eingeordnet; auch nicht dargestellte Kategorien.
            if (context.tags.every(tag => tag.type === 0 || context.text.slice(tag.start, tag.length))) classifiedTexts.add(context.text.read().text);
            for (const tag of context.tags) {
                const field = fields.get(tag.type);
                if (!field || (tag.type < 12 && !this.running)) continue;
                const text = context.text.slice(tag.start, tag.length);
                if (text) result[field] = text;
                if (text && ['title', 'artist'].includes(field)) musicTexts.add(context.text.read().text);
            }
        }
        if (musicTexts.size) result.musicTexts = [...musicTexts];
        if (classifiedTexts.size) result.classifiedTexts = [...classifiedTexts];
        return complete ? result : null;
    }
}
