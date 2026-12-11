import { Spectrum3DGpu } from './spectrum-3d-gpu.js';
import { SpectrumProfileStore } from './spectrum-profile-transfer.js';

const renderer = new Spectrum3DGpu();
const profiles = new SpectrumProfileStore();
self.onmessage = ({ data }) => {
    try {
        const started = data.measure ? performance.now() : 0;
        const options = { ...data.options, profiles: profiles.decode(data.options.profileData) };
        const canvas = renderer.render(options);
        if (!canvas) { self.postMessage({ id: data.id, unavailable: true, error: renderer.error || 'WebGL nicht verfuegbar' }); return; }
        const bitmap = canvas.transferToImageBitmap();
        // transferToImageBitmap ersetzt den Zeichenpuffer durch einen leeren.
        renderer.lastKey = null;
        self.postMessage({ id: data.id, bitmap, renderMs: data.measure ? performance.now() - started : undefined }, [bitmap]);
    } catch (error) { self.postMessage({ id: data.id, unavailable: true, error: error.message || String(error) }); }
};
