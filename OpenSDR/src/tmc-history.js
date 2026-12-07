export function removeCancelledTmc(records, cancellations = []) {
    const removed = new Set(cancellations.map(entry => entry.updateKey));
    const before = records.tmc.length;
    records.tmc = records.tmc.filter(entry => !removed.has(entry.updateKey));
    return records.tmc.length !== before;
}

const roadOrder = { A: 0, B: 1, K: 2 };
const roadCollator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });
export function compareTmcRoads(a, b) {
    const key = entry => {
        const road = entry.road || '', match = road.match(/^([ABK])\s*(\d+)(.*)$/i);
        return match ? [roadOrder[match[1].toUpperCase()], Number(match[2]), match[3]] : [3, 0, road];
    };
    const left = key(a), right = key(b);
    return left[0] - right[0] || left[1] - right[1] || roadCollator.compare(left[2], right[2])
        || b.time - a.time || roadCollator.compare(a.text, b.text);
}
