import { Spectrum3DGpu } from './spectrum-3d-gpu.js';
import { SpectrumProfileStore } from './spectrum-profile-transfer.js';

const renderer = new Spectrum3DGpu();
const profiles = new SpectrumProfileStore();
self.onmessage = ({ data }) => {
    try {
        const started = data.measure ? performance.now() : 0;
        const rows = profiles.decode(data.options.profileData);
        const count = data.options.planes.length;
        const colorProfiles = rows.length > count ? rows.splice(count) : null;
        const options = { ...data.options, profiles: rows, colorProfiles };
        const canvas = renderer.render(options);
        if (!canvas) {
            const capability = renderer.capability?.status === 'unavailable' ? renderer.capability : { ...renderer.capability, status: 'failed' };
            self.postMessage({ id: data.id, unavailable: true, capability, error: renderer.error || 'WebGL nicht verfuegbar' }); return;
        }
        const bitmap = canvas.transferToImageBitmap();
        // transferToImageBitmap ersetzt den Zeichenpuffer durch einen leeren.
        renderer.lastKey = null;
        self.postMessage({ id: data.id, bitmap, capability: renderer.capability, renderMs: data.measure ? performance.now() - started : undefined }, [bitmap]);
    } catch (error) { self.postMessage({ id: data.id, unavailable: true, capability: { ...renderer.capability, status: 'failed' }, error: error.message || String(error) }); }
};
