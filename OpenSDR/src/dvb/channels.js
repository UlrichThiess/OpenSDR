export const DVB_RATE = 8000000;
export const channels = Array.from({length:28}, (_,i) => ({ number:i+21, hz:(474+i*8)*1e6 }));
export function savedChannels(input) {
    const result = {};
    for (const source of ['sdrplay','demo']) {
        const rows = input?.[source];
        if (Array.isArray(rows)) result[source] = channels.filter(c => rows.includes(c.hz)).map(c => c.hz);
    }
    for (const {hz} of channels) {
        const mode = input?.standards?.[hz], plp = input?.plp?.[hz];
        if (result.sdrplay?.includes(hz) && (mode === 'DVB-T' || mode === 'DVB-T2')) (result.standards ??= {})[hz] = mode;
        if (Number.isInteger(plp) && plp >= 0 && plp <= 255) (result.plp ??= {})[hz] = plp;
    }
    return result;
}
