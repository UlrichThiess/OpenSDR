import { formatTmcHistory } from './tmc-format.js';

export function removeCancelledTmc(records, cancellations = [], data = globalThis.OpenSDRTmcData) {
    if (!records?.tmc) return false;
    const removed = new Set(cancellations.map(entry => entry.updateKey));
    const before = records.tmc.length;
    // Neueste Eintraege zuerst: Eine alte Aufhebung darf einen danach
    // neu gemeldeten Vorfall nicht loeschen. Alte IDs werden neu zugeordnet.
    records.tmc = records.tmc.filter(entry => {
        const formatted = formatTmcHistory(entry, data);
        if (formatted.cancelled) { removed.add(formatted.updateKey); return false; }
        return !removed.has(formatted.updateKey);
    });
    return records.tmc.length !== before;
}
