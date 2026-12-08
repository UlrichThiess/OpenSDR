export function removeCancelledTmc(records, cancellations = []) {
    const removed = new Set(cancellations.map(entry => entry.updateKey));
    const before = records.tmc.length;
    records.tmc = records.tmc.filter(entry => !removed.has(entry.updateKey));
    return records.tmc.length !== before;
}

export function foreignTmcCountry(entry, receivedCountry) {
    const country = entry.geography?.country;
    return country && receivedCountry && country !== receivedCountry ? country : '';
}

const roadOrder = { A: 0, B: 1, K: 2, L: 3 };
const roadCollator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });
export function compareTmcRoads(a, b, receivedCountry = '') {
    // Unaufgeloeste Orte folgen nach allen bekannten Inlands- und Auslandsorten.
    const group = entry => entry.locationKnown === false ? 2 : foreignTmcCountry(entry, receivedCountry) ? 1 : 0;
    const groupOrder = group(a) - group(b);
    if (groupOrder) return groupOrder;
    const key = entry => {
        const road = entry.road || '', match = road.match(/^([ABKL])\s*(\d+)(.*)$/i);
        return match ? [roadOrder[match[1].toUpperCase()], Number(match[2]), match[3]] : [4, 0, road];
    };
    const left = key(a), right = key(b);
    return left[0] - right[0] || left[1] - right[1] || roadCollator.compare(left[2], right[2])
        || b.time - a.time || roadCollator.compare(a.text, b.text);
}
