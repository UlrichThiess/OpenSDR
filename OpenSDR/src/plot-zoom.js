import { rfFrequencyBounds, rfFrequencyViewport } from './rf-frequency.js';

// Zwischenstufen auf der logarithmischen Zoomskala zur naechsten Stufe runden.
export function resolutionForZoom(factor) {
    return [1024, 2048, 4096, 4096, 8192, 16384][Math.max(0, Math.min(5, Math.round(Math.log2(factor))))];
}

export function createRfZoom(state, onChange) {
    const apply = next => {
        if (next.zoom === state.zoom && next.frequencyOffset === (state.frequencyOffset || 0)) return;
        const previous = { zoom: state.zoom, frequencyOffset: state.frequencyOffset || 0 };
        Object.assign(state, next); onChange(previous);
    };
    const shared = {
        getZoom: () => Math.log2(state.zoom),
        getFactor: () => state.zoom,
        bounds: (center, rate) => rfFrequencyBounds(center, rate, state.zoom, state.frequencyOffset || 0),
        setBounds: (bounds, center, rate) => apply(rfFrequencyViewport(bounds, center, rate)),
        setZoom: level => {
            const zoom = 2 ** Math.max(0, Math.min(5, Math.round(level * 2) / 2));
            const limit = .5 - .5 / zoom;
            apply({ zoom, frequencyOffset: Math.max(-limit, Math.min(limit, state.frequencyOffset || 0)) });
        }
    };
    return { spectrum: shared, waterfall: shared };
}
