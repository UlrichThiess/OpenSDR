// Eine eindeutige Kombination aus ECC, Laendercode und Tabelle ist erforderlich.
// Ohne ECC bleibt eine einzige passende Tabelle eine vorlaeufige Zuordnung.
export function tmcLocationTable(service, data = globalThis.OpenSDRTmcData) {
    if (!data || !service || service.encrypted) return null;
    const tables = data.tables || [data];
    const matches = tables.filter(table => table.countryCodes?.includes(service.country)
        && table.table === service.table && (service.ecc == null || service.ecc === table.ecc));
    return matches.length === 1 ? matches[0] : null;
}
