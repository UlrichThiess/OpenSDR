const contextOptions = { alpha: true, premultipliedAlpha: true, antialias: true,
    depth: false, stencil: false, preserveDrawingBuffer: true };
const softwareRenderer = /swiftshader|llvmpipe|softpipe|software[\s_-]*(?:renderer|rasterizer)|microsoft basic render driver|gdi generic|openswr/i;

// Den tatsaechlich verwendeten Kontext pruefen, ohne zusaetzliche GPU-Kontexte.
export function createSpectrumContext(canvas) {
    let gl = canvas.getContext('webgl', { ...contextOptions, failIfMajorPerformanceCaveat: true });
    const caveat = !gl;
    if (!gl) gl = canvas.getContext('webgl', contextOptions);
    if (!gl) return { gl: null, capability: { status: 'unavailable' } };
    const { renderer, software } = graphicsRenderer(gl);
    return { gl, capability: { status: software ? 'software' : caveat ? 'caveat' : 'webgl', renderer } };
}

export function graphicsRenderer(gl) {
    let renderer = '';
    try {
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    } catch { /* Datenschutz kann Treiberinformationen verbergen. */ }
    return { renderer, software: softwareRenderer.test(renderer) };
}
