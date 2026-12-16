export const DVB_RATE = 8000000;
export const channels = Array.from({length:28}, (_,i) => ({ number:i+21, hz:(474+i*8)*1e6 }));
export function savedChannels(input) {
    const result = {};
    for (const source of ['sdrplay','demo']) {
        const rows = input?.[source];
        if (Array.isArray(rows)) result[source] = channels.filter(c => rows.includes(c.hz)).map(c => c.hz);
    }
    return result;
}
