export function removeCancelledTmc(records, cancellations = []) {
    const removed = new Set(cancellations.map(entry => entry.updateKey));
    const before = records.tmc.length;
    records.tmc = records.tmc.filter(entry => !removed.has(entry.updateKey));
    return records.tmc.length !== before;
}
