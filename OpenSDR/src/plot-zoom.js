export function createRfZoom(state, onChange) {
    return Object.fromEntries([['spectrum', 'zoom'], ['waterfall', 'waterfallZoom']].map(([id, key]) => [id, {
        getZoom: () => Math.log2(state[key]),
        getFactor: () => state[key],
        setZoom: level => {
            const zoom = 2 ** Math.max(0, Math.min(5, Math.round(level * 2) / 2));
            if (zoom === state[key]) return;
            state[key] = zoom;
            onChange(id);
        }
    }]));
}
