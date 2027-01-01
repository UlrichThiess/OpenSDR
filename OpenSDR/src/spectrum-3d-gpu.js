import { signalInk, spectrum3DScale } from './spectrum-style.js';
import { waterfallScheme } from './waterfall-colors.js';
import { rfColorIndex } from './rf-waterfall.js';
import { levelFraction } from './level-scale.js';
import { createSpectrumContext } from './graphics-capability.js';

const vertexSource = `
attribute vec2 point;
attribute vec4 ink;
uniform vec4 plane;
uniform vec2 colorAxis;
varying float level;
varying lowp vec4 lineColor;
void main() {
    lineColor = ink;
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
varying lowp vec4 lineColor;
void main() {
    vec3 color = mix(texture2D(colors, vec2(level, row)).rgb, lineColor.rgb, lineColor.a);
    color = mix(color, vec3(6.0, 15.0, 27.0) / 255.0, dark);
    gl_FragColor = vec4(color * alpha, alpha);
}`;

const rainbow = Uint8Array.from(waterfallScheme('classic').rgb.flat());

// Pegel auf die Texelmitten abbilden. CLAMP_TO_EDGE haelt die Randfarben.
export function spectrum3DColorAxis(bounds, colorBounds, columns) {
    const span = (columns - 1) / columns, first = .5 / columns;
    const scale = span / (colorBounds.max - colorBounds.min);
    return [first + (bounds.min - colorBounds.min) * scale, (bounds.max - bounds.min) * scale];
}

// Dieselben Farbstuetzstellen wie der Canvas-Verlauf, Flaeche und Kontur getrennt.
export function spectrum3DTexture(palette, bounds, colorBounds = bounds, contrast = 100) {
    const pixels = new Uint8Array(32 * 2 * 3);
    for (let row = 0; row < 2; row++) {
        const scale = spectrum3DScale(palette, bounds, colorBounds, contrast, !!row);
        const colors = scale.colors.rgb;
        for (let i = 0; i < 32; i++) {
            const db = bounds.min + i / 31 * (bounds.max - bounds.min);
            const level = levelFraction(db, scale.range, scale.contrast);
            pixels.set(colors[Math.round(level * (colors.length - 1))], (row * 32 + i) * 3);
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
        const point = gl.getAttribLocation(program, 'point'), ink = gl.getAttribLocation(program, 'ink');
        gl.enableVertexAttribArray(point); gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 12, 0);
        gl.enableVertexAttribArray(ink); gl.vertexAttribPointer(ink, 4, gl.UNSIGNED_BYTE, true, 12, 8);
        this.texture = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texture);
        for (const parameter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, parameter, gl.LINEAR);
        for (const parameter of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, parameter, gl.CLAMP_TO_EDGE);
        gl.uniform1i(this.uniforms.colors, 0);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
        this.gl = gl; this.program = program; this.textureKey = null;
        return true;
    }
    render({ width, height, profiles, colorProfiles, planes, bounds, colorBounds = bounds, palette, contrast = 100, lineWidth = .6 }) {
        try {
            if (!this.initialize() || this.gl.isContextLost()) return false;
            const gl = this.gl, u = this.uniforms;
            const pixelWidth = Math.max(1, Math.round(width)), pixelHeight = Math.max(1, Math.round(height));
            const colorKey = JSON.stringify([palette, bounds.min, bounds.max, colorBounds.min, colorBounds.max, !!colorProfiles, contrast]);
            const key = JSON.stringify([pixelWidth, pixelHeight, colorKey, lineWidth, planes]);
            const changed = key !== this.lastKey || profiles.length !== this.lastProfiles.length ||
                profiles.some((profile, i) => profile !== this.lastProfiles[i] || colorProfiles?.[i] !== this.lastColors?.[i]);
            if (changed) {
                if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
                if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
                gl.viewport(0, 0, pixelWidth, pixelHeight); gl.clear(gl.COLOR_BUFFER_BIT);
                if (this.textureKey !== colorKey) {
                    const pixels = colorProfiles ? rainbow : spectrum3DTexture(palette, bounds, colorBounds, contrast);
                    const rows = colorProfiles ? 1 : 2, columns = pixels.length / (rows * 3);
                    gl.uniform2f(u.colorAxis, ...spectrum3DColorAxis(bounds, colorProfiles ? colorBounds : bounds, columns));
                    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, columns, rows, 0, gl.RGB, gl.UNSIGNED_BYTE, pixels);
                    this.textureKey = colorKey;
                }
                // Pro Punkt zwei Koordinaten und vier Farbbytes. Alpha 0 nutzt
                // den vertikalen Verlauf, Alpha 255 die gemessene Konturfarbe.
                const needed = profiles.reduce((sum, values) => sum + values.length * 12, 0);
                if (this.vertices.length < needed) {
                    this.vertices = new Float32Array(needed);
                    this.rgba = new Uint32Array(this.vertices.buffer);
                }
                let offset = 0;
                const draws = [], put = (x, y, ink = 0) => {
                    this.vertices[offset++] = x; this.vertices[offset++] = y; this.rgba[offset++] = ink;
                };
                const { min, max } = colorBounds;
                for (let age = profiles.length - 1; age >= 0; age--) {
                    const values = profiles[age], colors = colorProfiles?.[age], start = offset / 3;
                    for (let x = 0; x < values.length; x++) {
                        put(x / (values.length - 1), levelFraction(values[x], bounds)); put(x / (values.length - 1), 0);
                    }
                    const lineStart = offset / 3;
                    const inkAt = x => colors ? signalInk[rfColorIndex(colors[x], min, max - min)] : 0;
                    for (let x = 1; x < values.length; x++) {
                        const left = levelFraction(values[x - 1], bounds), right = levelFraction(values[x], bounds);
                        if (!left && !right) continue;
                        put((x - 1) / (values.length - 1), left, inkAt(x - 1));
                        put(x / (values.length - 1), right, inkAt(x));
                    }
                    draws.push({ age, start, count: lineStart - start, lineStart, lineCount: offset / 3 - lineStart });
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
                this.lastKey = key; this.lastProfiles = profiles.slice(); this.lastColors = colorProfiles?.slice();
            }
            return this.canvas;
        } catch (error) {
            this.error = error.message || String(error); this.failed = true;
            return false;
        }
    }
}
