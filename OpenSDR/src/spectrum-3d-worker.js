import { Spectrum3DGpu } from './spectrum-3d-gpu.js';

const renderer = new Spectrum3DGpu();
self.onmessage = ({ data }) => {
    try {
        const canvas = renderer.render(data.options);
        if (!canvas) { self.postMessage({ id: data.id, unavailable: true, error: renderer.error || 'WebGL nicht verfuegbar' }); return; }
        const bitmap = canvas.transferToImageBitmap();
        // transferToImageBitmap ersetzt den Zeichenpuffer durch einen leeren.
        renderer.lastKey = null;
        self.postMessage({ id: data.id, bitmap }, [bitmap]);
    } catch (error) { self.postMessage({ id: data.id, unavailable: true, error: error.message || String(error) }); }
};
