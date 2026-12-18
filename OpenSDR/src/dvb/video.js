// OpenSDR, GPL-3.0-or-later.
import { graphicsRenderer } from '../graphics-capability.js';

// Ein Dreieck fuellt das Bild. VideoFrame hat seinen Ursprung oben links.
const vertex = `#version 300 es
out vec2 uv;
void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    uv = vec2(p.x, 1.0 - p.y);
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
const fragment = `#version 300 es
precision highp float;
uniform sampler2D picture;
in vec2 uv;
out vec4 color;
void main() { color = texture(picture, uv); }`;

function createOutput(canvas) {
    const gl = canvas.getContext('webgl2', { alpha:false, depth:false, stencil:false,
        antialias:false, failIfMajorPerformanceCaveat:true });
    if (!gl || graphicsRenderer(gl).software) return null;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const message = gl.getProgramInfoLog(program);
        gl.deleteProgram(program);
        throw new Error(message || 'WebGL 2');
    }
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return gl;
}

// Nur die Zeit auf dem Hauptthread vergleichen. Keine GPU-Synchronisation pro Bild.
// Vier Anlaufbilder auslassen, dann das 75. Perzentil von 24 Bildern vergleichen.
const warmup = 4, count = 24;
export class DvbVideo {
    constructor(canvas, surface, now = () => performance.now()) {
        this.canvas = canvas;
        this.surface = surface;
        this.ctx = canvas.getContext('2d', { alpha:false });
        this.now = now;
        this.results = new Map();
        surface.addEventListener('webglcontextlost', () => this.disableGL());
    }
    get renderer() { return this.canvas.hidden ? 'WebGL 2' : 'Canvas 2D'; }
    disableGL() {
        this.disabled = true;
        this.gl = null;
        this.useGL = false;
        this.samples = null;
    }
    clear() {
        this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);
        this.surface.hidden = true;
        this.canvas.hidden = false;
        this.key = null;
    }
    setup(frame, key) {
        this.key = key;
        this.canvas.width = frame.displayWidth;
        this.canvas.height = frame.displayHeight;
        this.useGL = !this.disabled && this.results.get(key) === true;
        this.samples = this.disabled || this.results.has(key) ? null : [];
        this.frames = 0;
        this.verify = true;
    }
    draw(frame) {
        const w = frame.displayWidth, h = frame.displayHeight;
        const key = w + 'x' + h + '/' + frame.format;
        if (this.key !== key) this.setup(frame,key);
        if (this.useGL && this.verify) {
            try {
                this.gl ??= createOutput(this.surface);
                if (!this.gl) this.disableGL();
                else {
                    this.surface.width = w;
                    this.surface.height = h;
                    this.gl.viewport(0,0,w,h);
                }
            } catch (error) { console.warn('DVB WebGL',error); this.disableGL(); }
        }
        const start = this.samples && this.now();
        if (this.useGL) {
            const gl = this.gl;
            try {
                // Keine Zwischenkopie ueber ImageData oder JavaScript-Pixelpuffer.
                gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,frame);
                gl.drawArrays(gl.TRIANGLES,0,3);
                if (this.verify && gl.getError() !== gl.NO_ERROR) this.disableGL();
                this.verify = false;
            } catch (error) { console.warn('DVB WebGL',error); this.disableGL(); }
        }
        if (!this.useGL) this.ctx.drawImage(frame,0,0,w,h);
        if (this.canvas.hidden !== this.useGL) {
            this.canvas.hidden = this.useGL;
            this.surface.hidden = !this.useGL;
        }
        if (!this.samples || ++this.frames <= warmup) return;
        this.samples.push(this.now()-start);
        if (this.samples.length < count) return;
        const time = this.samples.sort((a,b)=>a-b)[count*3/4-1];
        // Bei weniger als 1 ms Aufwand lohnt sich kein zusaetzlicher Kontext.
        if (!this.useGL && time >= 1) {
            this.baseline = time;
            this.samples = [];
            this.frames = 0;
            this.useGL = true;
            return;
        }
        // Kleine Schwankungen reichen nicht fuer einen dauerhaften Wechsel.
        this.useGL = this.useGL && time < 0.85 * this.baseline;
        this.results.set(key, this.useGL);
        this.samples = null;
    }
}
