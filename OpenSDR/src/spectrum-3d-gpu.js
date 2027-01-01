import { signalRainbowTexture, spectrum3DPalette } from './spectrum-style.js';
import { levelFraction } from './level-scale.js';
import { createSpectrumContext } from './graphics-capability.js';

const vertexSource = `
attribute vec2 point;
uniform vec4 plane;
uniform vec2 colorAxis;
varying float level;
void main() {
    level = colorAxis.x + point.y * colorAxis.y;
    gl_Position = vec4((plane.x + point.x * plane.y) * 2.0 - 1.0,
        1.0 - (plane.z - point.y * plane.w) * 2.0, 0.0, 1.0);
}`;
const fragmentSource = `
precision mediump float;
uniform sampler2D colors;
uniform float row;
uniform float dark;
uniform float alpha;
varying float level;
void main() {
    vec3 color = texture2D(colors, vec2(level, row)).rgb;
    color = mix(color, vec3(6.0, 15.0, 27.0) / 255.0, dark);
    gl_FragColor = vec4(color * alpha, alpha);
}`;

// Pegel auf die Texelmitten abbilden. CLAMP_TO_EDGE haelt die Randfarben.
export function spectrum3DColorAxis(palette, bounds, colorBounds, columns) {
    const span = (columns - 1) / columns, first = .5 / columns;
    if (palette !== 'classic' || !Number.isFinite(colorBounds.noiseFloor)) return [first, span];
    const scale = span / (colorBounds.max - colorBounds.noiseFloor);
    return [first + (bounds.min - colorBounds.noiseFloor) * scale, (bounds.max - bounds.min) * scale];
}

// Dieselben Farbstuetzstellen wie der Canvas-Verlauf, Flaeche und Kontur getrennt.
export function spectrum3DTexture(palette, bounds, colorBounds = bounds, contrast = 100) {
    if (palette === 'classic' && Number.isFinite(colorBounds.noiseFloor)) return signalRainbowTexture(colorBounds);
    const pixels = new Uint8Array(32 * 2 * 3);
    for (let row = 0; row < 2; row++) {
        const colors = spectrum3DPalette(palette, !!row);
        for (let i = 0; i < 32; i++) {
            const db = bounds.min + i / 31 * (bounds.max - bounds.min);
            pixels.set(colors[Math.round(levelFraction(db, colorBounds, contrast) * 255)], (row * 32 + i) * 3);
        }
    }
    return pixels;
}

// Ein Canvas pro Spektrum, ein wiederverwendeter Vertexpuffer. Keine GPU-Pixelauslese.
export class Spectrum3DGpu {
    constructor(makeCanvas = () => new OffscreenCanvas(1, 1)) {
        this.makeCanvas = makeCanvas; this.vertices = new Float32Array(0); this.lastProfiles = [];
    }
    initialize() {
        if (this.failed || this.lost) return false;
        if (this.gl) return true;
        this.canvas ??= this.makeCanvas();
        if (!this.canvas) { this.capability = { status: 'unavailable' }; this.failed = true; return false; }
        if (!this.listening) {
            this.canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); this.lost = true; this.lastKey = null; });
            this.canvas.addEventListener('webglcontextrestored', () => { this.gl = null; this.lost = false; this.failed = false; this.lastKey = null; });
            this.listening = true;
        }
        const { gl, capability } = createSpectrumContext(this.canvas);
        this.capability = capability;
        if (!gl) { this.error = 'WebGL-Kontext nicht verfuegbar'; this.failed = true; return false; }
        const compile = (type, source) => {
            const shader = gl.createShader(type); gl.shaderSource(shader, source); gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { const error = gl.getShaderInfoLog(shader); gl.deleteShader(shader); throw new Error(error); }
            return shader;
        };
        const vertex = compile(gl.VERTEX_SHADER, vertexSource), fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
        const program = gl.createProgram(); gl.attachShader(program, vertex); gl.attachShader(program, fragment); gl.linkProgram(program);
        gl.deleteShader(vertex); gl.deleteShader(fragment);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { const error = gl.getProgramInfoLog(program); gl.deleteProgram(program); throw new Error(error); }
        gl.useProgram(program);
        this.uniforms = Object.fromEntries(['plane', 'colors', 'colorAxis', 'row', 'dark', 'alpha'].map(name => [name, gl.getUniformLocation(program, name)]));
        this.buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
        const point = gl.getAttribLocation(program, 'point'); gl.enableVertexAttribArray(point); gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 0, 0);
        this.texture = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texture);
        for (const parameter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, parameter, gl.LINEAR);
        for (const parameter of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, parameter, gl.CLAMP_TO_EDGE);
        gl.uniform1i(this.uniforms.colors, 0);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
        this.gl = gl; this.program = program; this.textureKey = null;
        return true;
    }
    render({ width, height, profiles, planes, bounds, colorBounds = bounds, palette, contrast = 100, lineWidth = .6 }) {
        try {
            if (!this.initialize() || this.gl.isContextLost()) return false;
            const gl = this.gl, u = this.uniforms;
            const pixelWidth = Math.max(1, Math.round(width)), pixelHeight = Math.max(1, Math.round(height));
            const colorKey = JSON.stringify([palette, bounds.min, bounds.max, colorBounds.min, colorBounds.max, colorBounds.noiseFloor, contrast]);
            const key = JSON.stringify([pixelWidth, pixelHeight, colorKey, lineWidth, planes]);
            const changed = key !== this.lastKey || profiles.length !== this.lastProfiles.length || profiles.some((profile, i) => profile !== this.lastProfiles[i]);
            if (changed) {
                if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
                if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
                gl.viewport(0, 0, pixelWidth, pixelHeight); gl.clear(gl.COLOR_BUFFER_BIT);
                if (this.textureKey !== colorKey) {
                    const pixels = spectrum3DTexture(palette, bounds, colorBounds, contrast);
                    const columns = pixels.length / (2 * 3);
                    gl.uniform2f(u.colorAxis, ...spectrum3DColorAxis(palette, bounds, colorBounds, columns));
                    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, columns, 2, 0, gl.RGB, gl.UNSIGNED_BYTE, pixels);
                    this.textureKey = colorKey;
                }
                const needed = profiles.reduce((sum, values) => sum + values.length * 8, 0);
                if (this.vertices.length < needed) this.vertices = new Float32Array(needed);
                let offset = 0;
                const draws = [], put = (x, y) => { this.vertices[offset++] = x; this.vertices[offset++] = y; };
                for (let age = profiles.length - 1; age >= 0; age--) {
                    const values = profiles[age], start = offset / 2;
                    for (let x = 0; x < values.length; x++) {
                        put(x / (values.length - 1), levelFraction(values[x], bounds)); put(x / (values.length - 1), 0);
                    }
                    const lineStart = offset / 2;
                    for (let x = 1; x < values.length; x++) {
                        const left = levelFraction(values[x - 1], bounds), right = levelFraction(values[x], bounds);
                        if (!left && !right) continue;
                        put((x - 1) / (values.length - 1), left); put(x / (values.length - 1), right);
                    }
                    draws.push({ age, start, count: lineStart - start, lineStart, lineCount: offset / 2 - lineStart });
                }
                gl.bufferData(gl.ARRAY_BUFFER, this.vertices.subarray(0, offset), gl.DYNAMIC_DRAW);
                // WebGL garantiert ein Pixel Linienbreite; die Deckkraft erhaelt duenne Konturen.
                gl.lineWidth(1);
                for (const draw of draws) {
                    const plane = planes[draw.age];
                    gl.uniform4f(u.plane, plane.left, plane.width, plane.bottom, plane.height);
                    gl.uniform1f(u.row, .25); gl.uniform1f(u.dark, plane.depth * .12); gl.uniform1f(u.alpha, 1);
                    gl.drawArrays(gl.TRIANGLE_STRIP, draw.start, draw.count);
                    if (draw.lineCount) {
                        gl.uniform1f(u.row, .75); gl.uniform1f(u.dark, 0); gl.uniform1f(u.alpha, Math.min(1, lineWidth));
                        gl.drawArrays(gl.LINES, draw.lineStart, draw.lineCount);
                    }
                }
                this.lastKey = key; this.lastProfiles = profiles.slice();
            }
            return this.canvas;
        } catch (error) {
            this.error = error.message || String(error); this.failed = true;
            return false;
        }
    }
}
