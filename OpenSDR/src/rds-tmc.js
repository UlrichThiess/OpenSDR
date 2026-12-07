// ALERT-C / RDS-TMC. Bitbelegung und Zusatzfelder abgeglichen mit redsea
// (Oona Raisanen, MIT/ISC; siehe third_party/tmc/README.md).
import { rdsCharacter } from './rds-text.js';

const applicationGroups = new Set([10, 12, 14, 16, 18, 22, 24, 26]);
const fieldSizes = [3, 3, 5, 5, 5, 8, 8, 8, 8, 11, 16, 16, 16, 16, 0, 0];

export const isInterRoad = code => Number.isInteger(code) && code >= 0xfc00 && code < 0xfffd;

export function tmcFields(bits) {
    const fields = [];
    for (let at = 0; at < bits.length;) {
        if (!bits.slice(at).includes('1')) break; // Auch weniger als 7 Null-Fuellbits sind erlaubt.
        if (at + 4 > bits.length) return null;
        const label = parseInt(bits.slice(at, at += 4), 2), size = fieldSizes[label];
        if (at + size > bits.length) return null;
        const value = size ? parseInt(bits.slice(at, at += size), 2) : 0;
        if (label === 0 && value === 0) break; // Ende/Fuellbits.
        if (label === 15) return null; // Reserviert, nicht als Inhalt auslegen.
        fields.push({ label, value });
    }
    return fields;
}

function message(c, d, duration, diversion, fields = []) {
    if (!(c & 0x7ff) || (c & 0x7ff) === 2047 || !d) return null;
    return { event: c & 0x7ff, location: d, negative: !!(c & 0x4000), extent: (c >>> 11) & 7,
        duration, diversion, fields };
}

export class RdsTmc {
    constructor({ now = Date.now } = {}) { this.now = now; this.reset(); }

    reset() {
        this.pi = null; this.ecc = null; this.group = null; this.table = null;
        this.country = null; this.countryEcc = null; this.service = null; this.encrypted = false;
        this.provider = ''; this.providerParts = ['', '']; this.providerMask = 0;
        this.parts = new Map(); this.sequence = 0; this.messages = [];
    }

    resetService() {
        const { pi, ecc, sequence } = this;
        this.reset(); Object.assign(this, { pi, ecc, sequence });
    }

    receive(a, b, c, d) {
        this.messages = [];
        if (![a, b, c, d].every(n => Number.isInteger(n) && n >= 0 && n <= 0xffff)) return;
        if (this.pi !== a) { this.reset(); this.pi = a; }
        this.sequence++;
        for (const [ci, part] of this.parts) if (this.sequence - part.started > 128 || this.now() - part.time > 15000) this.parts.delete(ci);
        const group = b >>> 11;
        if (group === 2 && ((c >>> 12) & 7) === 0 && (c & 255)) {
            if (this.ecc !== null && this.ecc !== (c & 255)) this.parts.clear();
            this.ecc = c & 255;
        }
        if (group === 6) {
            const assigned = b & 31;
            if (d !== 0xcd46) {
                if (assigned === this.group) this.resetService();
                return;
            }
            if (!applicationGroups.has(assigned)) { this.resetService(); return; }
            if (this.group !== assigned) { this.resetService(); this.group = assigned; }
            const variant = c >>> 14;
            if (variant === 0) {
                const table = (c >>> 6) & 63;
                if (this.table !== null && this.table !== table) {
                    this.resetService(); this.group = assigned;
                }
                this.table = table; this.encrypted = table === 0;
            } else if (variant === 1) {
                const service = (c >>> 6) & 63, country = (c & 15) || null;
                const countryChanged = (this.country || (this.pi >>> 12)) !== (country || (this.pi >>> 12));
                if ((this.service !== null && this.service !== service) || countryChanged) {
                    this.parts.clear(); this.provider = ''; this.providerMask = 0;
                    this.countryEcc = null;
                }
                this.service = service; this.country = country;
            } else if (variant === 2 && (c & 255)) {
                const previousEcc = this.read().ecc;
                if (previousEcc !== null && previousEcc !== (c & 255)) this.parts.clear();
                this.countryEcc = c & 255;
            }
            return;
        }
        if (group !== this.group || this.table === null) return;
        const x = b & 31;
        if (x & 16) {
            const variant = x & 15;
            if (variant === 4 || variant === 5) {
                const index = variant - 4;
                this.providerParts[index] = [c >>> 8, c & 255, d >>> 8, d & 255].map(rdsCharacter).join('');
                this.providerMask |= 1 << index;
                if (this.providerMask === 3) this.provider = this.providerParts.join('').trim();
            }
            return;
        }
        // Verschluesselung und Verwaltungsgruppen niemals als Klartext auslegen.
        if (this.encrypted || x === 0) return;
        if (x & 8) {
            // Ein INTER-ROAD-Verweis braucht den Ortscode aus der Folgegruppe.
            if (isInterRoad(d)) return;
            const decoded = message(c, d, x & 7, !!(c & 0x8000));
            if (decoded) this.messages.push(decoded);
            return;
        }
        const ci = x & 7;
        if (c & 0x8000) {
            this.parts.set(ci, { c, d, started: this.sequence, time: this.now(), next: null, bits: '', last: '' });
            return;
        }
        const part = this.parts.get(ci);
        if (!part) return;
        const second = !!(c & 0x4000), gsi = (c >>> 12) & 3, key = `${c}/${d}`;
        if (part.last === key) return; // Wiederholung derselben Folgegruppe.
        if ((part.next === null) !== second || (part.next !== null && gsi !== part.next)) {
            this.parts.delete(ci); return;
        }
        part.bits += (c & 0xfff).toString(2).padStart(12, '0') + d.toString(2).padStart(16, '0');
        part.last = key; part.next = gsi - 1;
        if (gsi !== 0) return;
        this.parts.delete(ci);
        const interRoad = isInterRoad(part.d);
        const location = interRoad ? parseInt(part.bits.slice(0, 16), 2) : part.d;
        if (interRoad && (!location || location >= 0xfc00 || !((part.d >>> 6) & 15) || !(part.d & 63))) return;
        const fields = tmcFields(part.bits.slice(interRoad ? 16 : 0));
        if (!fields) return;
        const decoded = message(part.c, location, null, false, fields);
        if (decoded && interRoad) decoded.interRoad = part.d;
        if (decoded) this.messages.push(decoded);
    }

    read() {
        return { detected: this.group !== null, initialized: this.table !== null, encrypted: this.encrypted,
            table: this.table, country: this.country || (this.pi === null ? null : this.pi >>> 12),
            ecc: this.countryEcc || (!this.country || this.country === (this.pi >>> 12) ? this.ecc : null), service: this.service, provider: this.provider,
            messages: this.messages };
    }
}
