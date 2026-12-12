import { consoleDiagnostics } from './console-diagnostics.js';
import { tmcLocationTable } from './tmc-tables.js';

const processingDetails = (ms, budgetMs, details) => ({ ...details, processingMs: Math.round(ms * 100) / 100, blockMs: Math.round(budgetMs * 100) / 100 });

// Nur Zustandswechsel und Stoerungen melden; kein Timer pro Datenblock.
export class ReceptionDiagnostics {
    constructor(log = consoleDiagnostics) { this.log = log; this.reset(); }
    reset() {
        this.slow = 0; this.overloaded = false; this.rdsSeen = false; this.rdsLost = false;
        this.dabLocked = false; this.dabSeen = false; this.counters = {}; this.services = {};
    }
    resetDabService() {
        // Programmwechsel behaelt die Kanaldiagnose und unabhaengige TPEG-Dienste.
        delete this.counters['dls-crc']; delete this.counters['dab-audio'];
    }
    processing(ms, budgetMs, details = {}) {
        if (!(Number.isFinite(ms) && budgetMs > 0)) return;
        if (ms > budgetMs) {
            if (++this.slow >= 3) { this.overloaded = true; this.log.warn('dsp-budget', 'Verarbeitung überschreitet wiederholt die Datenblockdauer.', processingDetails(ms, budgetMs, details)); }
        } else {
            this.slow = 0;
            if (this.overloaded) { this.overloaded = false; this.log.info('dsp-recovered', 'Verarbeitung liegt wieder innerhalb der Datenblockdauer.', processingDetails(ms, budgetMs, details)); }
        }
    }
    rds(snapshot, enabled) {
        if (!enabled || !snapshot) { this.rdsSeen = this.rdsLost = false; return; }
        if (snapshot.groups > 0) this.rdsSeen = true;
        if (this.rdsSeen && snapshot.age > 5 && !this.rdsLost) {
            this.rdsLost = true;
            this.log.warn('rds-lost', 'Seit mehr als fünf Sekunden keine gültige RDS-Gruppe.', { secondsSinceGroup: snapshot.age, validGroups: snapshot.groups });
        } else if (this.rdsLost && snapshot.age !== null && snapshot.age <= 1) {
            this.rdsLost = false; this.log.info('rds-recovered', 'Gültige RDS-Gruppen werden wieder empfangen.', { validGroups: snapshot.groups });
        }
    }
    counter(key, value, message, details = {}) {
        if (!Number.isFinite(value) || value < 0) return;
        const before = this.counters[key] ?? 0, added = value < before ? value : value - before;
        if (added > 0) this.log.warn(key, message, { ...details, added, total: value });
        this.counters[key] = value;
    }
    service(key, value, message, details) {
        if (value && value !== this.services[key]) this.log.warn(key, message, details);
        this.services[key] = value;
    }
    tmc(service, tables = globalThis.OpenSDRTmcData) {
        if (!service) return;
        const identity = `${service.ecc}/${service.country}/${service.table}`;
        this.service('tmc-encrypted', service.encrypted ? identity : '', 'TMC-Dienst ist verschlüsselt.', { ecc: service.ecc, country: service.country, table: service.table });
        // Fehlendes ECC vor der Dienstkennung ist noch kein Tabellenfehler.
        const missing = tables && !service.encrypted && service.ecc != null && service.table != null && !tmcLocationTable(service, tables);
        this.service('tmc-table', missing ? identity : '', 'Keine eindeutige TMC-Ortstabelle für den empfangenen Dienst.', { ecc: service.ecc, country: service.country, table: service.table });
    }
    dab(data, details = {}) {
        const quality = data.quality;
        if (!quality) return;
        if (quality.locked) {
            if (this.dabSeen && !this.dabLocked) this.log.info('dab-recovered', 'DAB-Synchronisation wiederhergestellt.', details);
            this.dabSeen = true;
        } else if (this.dabLocked && !(quality.lost > (this.counters['dab-sync-losses'] || 0))) this.log.warn('dab-lost', 'DAB-Synchronisation verloren.', { ...details, reason: quality.lostWhy });
        this.dabLocked = !!quality.locked;
        this.counter('dab-sync-losses', quality.lost, 'DAB-Synchronisationsverluste erkannt.', { ...details, reason: quality.lostWhy });
        if (data.sel?.unitsBad > 0) this.counter('dab-audio', (this.counters['dab-audio'] || 0) + data.sel.unitsBad, 'Fehlerhafte DAB-Audioeinheiten.', { ...details, serviceId: data.sel.sid });
        this.counter('dls-crc', data.decoderDiagnostics?.dlsCrcErrors, 'DLS-Datengruppen mit ungültiger Prüfsumme.', details);
        this.counter('tpeg-errors', data.tpeg?.errors, 'Fehlerhafte TPEG-Daten verworfen.', details);
        this.service('tpeg-encrypted', !!data.tpeg?.encrypted, 'Verschlüsselter TPEG-Dienst erkannt.', details);
        this.service('tpeg-unsupported', !!data.tpeg?.unsupported, 'Nicht unterstütztes TPEG-Dienstformat erkannt.', details);
        this.processing(data.workMs, data.blockDurationMs, { ...details, decoder: 'DAB' });
    }
}
