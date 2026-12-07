export function createRfZoom(state, onChange) {
    const shared = {
        getZoom: () => Math.log2(state.zoom),
        getFactor: () => state.zoom,
        setZoom: level => {
            const zoom = 2 ** Math.max(0, Math.min(5, Math.round(level * 2) / 2));
            if (zoom === state.zoom) return;
            state.zoom = zoom;
            onChange();
        }
    };
    return { spectrum: shared, waterfall: shared };
}
