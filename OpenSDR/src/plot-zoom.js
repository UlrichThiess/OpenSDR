import { rfFrequencyBounds, rfFrequencyViewport } from './rf-frequency.js';

// Zwischenstufen auf der logarithmischen Zoomskala zur naechsten Stufe runden.
export function resolutionForZoom(factor) {
    return [1024, 2048, 4096, 4096, 8192, 16384, 32768][Math.max(0, Math.min(6, Math.round(Math.log2(factor))))];
}

export function createRfZoom(state, onChange, maxFactor = () => 32, lowerEdge = () => undefined) {
    const apply = next => {
        if (next.zoom === state.zoom && next.frequencyOffset === (state.frequencyOffset || 0)) return;
        const previous = { zoom: state.zoom, frequencyOffset: state.frequencyOffset || 0 };
        Object.assign(state, next); onChange(previous, manualResolution);
    };
    let target = null, lastFrame = null, manualResolution = false;
    const clamp = level => Math.max(0, Math.min(Math.log2(maxFactor()), level));
    const setLevel = (level, center = false) => {
        const maximum = maxFactor();
        const zoom = level >= Math.log2(maximum) ? maximum : 2 ** Math.max(0, level);
        const limit = lowerEdge() === undefined ? .5 - .5 / zoom : 1 - .5 / zoom;
        apply({ zoom, frequencyOffset: center || zoom === 1 ? 0 : Math.max(-limit, Math.min(limit, state.frequencyOffset || 0)) });
    };
    const stop = () => { target = lastFrame = null; };
    const shared = {
        maxFactor,
        getZoom: () => Math.log2(shared.getFactor()),
        getFactor: () => Math.min(state.zoom, maxFactor()),
        bounds: (center, rate) => rfFrequencyBounds(center, rate, state.zoom, state.frequencyOffset || 0, maxFactor(), lowerEdge()),
        setBounds(bounds, center, rate) { manualResolution = false; stop(); apply(rfFrequencyViewport(bounds, center, rate, maxFactor(), lowerEdge())); },
        setZoom(level, { center = false } = {}) { manualResolution = false; stop(); setLevel(level, center); },
        // Bei einer manuellen Wahl waehrend der Animation die restlichen
        // Zwischenbilder abwarten, ohne die Wahl wieder zu ueberschreiben.
        keepResolution() { manualResolution = true; },
        animateTo(level) {
            manualResolution = false;
            target = clamp(level);
            if (target === shared.getZoom()) stop();
        },
        zoomBy(delta) {
            const current = shared.getZoom();
            // Gleichgerichtete Impulse addieren, beim Richtungswechsel sofort umkehren.
            const base = target !== null && (target - current) * delta > 0 ? target : current;
            shared.animateTo(base + delta);
        },
        get moving() { return target !== null; },
        advance(time) {
            if (target === null) return false;
            const elapsed = lastFrame === null ? 16 : Math.max(0, Math.min(40, time - lastFrame));
            lastFrame = time;
            const current = shared.getZoom(), delta = target - current;
            // Zeitbasierte Glaettung auf der logarithmischen Skala. Auch grosse
            // Spruenge aus dem Menue ueber mehrere Bilder verteilen.
            const amount = Math.min(elapsed / 55, Math.abs(delta) * (1 - Math.exp(-elapsed / 45)));
            if (Math.abs(delta) - amount < .0005) {
                const level = target;
                stop();
                setLevel(level);
            } else setLevel(current + Math.sign(delta) * amount);
            return true;
        }
    };
    return { spectrum: shared, waterfall: shared };
}
