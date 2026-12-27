import { moveOverlay, workspaceOn } from './workspace.js';
import { locale } from './i18n.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Die Originalpegel neben den Farbpixeln halten, ohne den GPU-Canvas auszulesen.
// Eine Datenzeile kann mehrere gleichfarbige Bildzeilen repraesentieren.
export class WaterfallSamples {
    constructor() { this.reset(); }
    reset() { this.bands = []; this.pool = []; }
    push(rows, width, height, utc, levelAt) {
        for (const band of this.bands) band.y += rows;
        while (this.bands.length && this.bands.at(-1).y >= height) {
            const retired = this.bands.pop(); if (this.pool.length < 4) this.pool.push(retired.values);
        }
        let values = this.pool.pop();
        if (!values || values.length !== width) values = new Float32Array(width);
        for (let x = 0; x < width; x++) values[x] = levelAt(x);
        this.bands.unshift({ y: 0, height: rows, left: 0, width, clipLeft: 0, clipRight: width, values, utc });
        // Auch nach wiederholtem Zusammenschieben bleibt die Historie begrenzt.
        this.bands.length = Math.min(this.bands.length, 4096);
        return values;
    }
    read(x, y) {
        const band = this.bands.find(row => y >= row.y && y < row.y + row.height);
        if (!band) return { db: null, utc: null };
        const valid = x >= band.clipLeft && x < band.clipRight && band.width > 0;
        const index = clamp(Math.floor((x - band.left) / band.width * band.values.length), 0, band.values.length - 1);
        return { db: valid ? band.values[index] : null, utc: band.utc };
    }
    resize(oldWidth, oldHeight, width, height) {
        if (!(oldWidth > 0 && oldHeight > 0)) { this.reset(); return; }
        for (const band of this.bands) {
            band.y *= height / oldHeight; band.height *= height / oldHeight;
            band.left *= width / oldWidth; band.width *= width / oldWidth;
            band.clipLeft *= width / oldWidth; band.clipRight *= width / oldWidth;
        }
    }
    remap(crop) {
        for (const band of this.bands) {
            if (!crop) { band.clipLeft = band.clipRight = 0; continue; }
            const factor = crop.targetWidth / crop.sourceWidth;
            const map = x => crop.targetX + (x - crop.sourceX) * factor;
            band.left = map(band.left); band.width *= factor;
            band.clipLeft = Math.max(crop.targetX, map(band.clipLeft));
            band.clipRight = Math.min(crop.targetX + crop.targetWidth, map(band.clipRight));
        }
    }
    shift(pixels, width) {
        for (const band of this.bands) {
            band.left += pixels;
            band.clipLeft = Math.max(0, band.clipLeft + pixels); band.clipRight = Math.min(width, band.clipRight + pixels);
        }
    }
}

const formats = new Map();
export function cursorText({ frequency, db, utc, detail }, { waterfall = false, rf = false, language = locale } = {}) {
    if (detail) return detail;
    const key = `${language}/${rf}`;
    if (!formats.has(key)) formats.set(key, {
        format: new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
        frequencyFormat: new Intl.NumberFormat(language, { minimumFractionDigits: rf ? 6 : 1, maximumFractionDigits: rf ? 6 : 1 })
    });
    const { format, frequencyFormat } = formats.get(key);
    const lines = [`${frequencyFormat.format(rf ? frequency / 1e6 : frequency)} ${rf ? 'MHz' : 'Hz'}`,
        `${Number.isFinite(db) ? format.format(db) : '—'} dBFS`];
    if (waterfall) lines.push(Number.isFinite(utc) ? new Date(utc).toISOString().slice(11, 23) + ' UTC' : '— UTC');
    return lines.join('\n');
}

export function initPlotCursor(canvas, { read, onLeave, waterfall = false, rf = false }) {
    let point = null, dragging = false, overlay = null, tip, names, previousText;
    const hide = () => {
        if (!overlay || overlay.hidden) return;
        overlay.hidden = true;
        onLeave?.();
    };
    function refresh() {
        if (!point || dragging) { hide(); return; }
        const rect = canvas.getBoundingClientRect(), x = point.x - rect.left, y = point.y - rect.top;
        if (!(rect.width > 0 && rect.height > 0) || x < 0 || y < 0 || x >= rect.width || y >= rect.height) { hide(); return; }
        if (!overlay) {
            overlay = document.createElement('div'); overlay.className = 'plot-cursor'; overlay.setAttribute('aria-hidden', 'true');
            tip = document.createElement('div'); tip.className = 'plot-cursor-info';
            overlay.append(tip); document.body.append(overlay);
        }
        moveOverlay(overlay,canvas);
        const data = read(x / rect.width, y / rect.height);
        const text = cursorText(data, { waterfall, rf });
        if (previousText !== text) {
            previousText = text;
            const split = data.detail ? text.lastIndexOf('\n\n') : -1;
            names = null;
            if (split > 0) {
                names = document.createElement('div');
                names.className = 'dial-names';
                names.textContent = text.slice(0, split);
                tip.replaceChildren(names, text.slice(split + 2));
            } else tip.textContent = text;
        }
        overlay.hidden = false;
        Object.assign(overlay.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
        // Lange Senderlisten duerfen ueber den oberen Rand des Wasserfalls hinausreichen.
        overlay.style.overflow = data.detail ? 'visible' : 'hidden';
        const width = tip.offsetWidth, height = tip.offsetHeight;
        const minTop = data.detail ? 2 - rect.top : 2;
        tip.style.left = `${clamp(x + 14 + width <= rect.width ? x + 14 : x - width - 14, 2, Math.max(2, rect.width - width - 2))}px`;
        tip.style.top = `${clamp(y + 14 + height <= rect.height ? y + 14 : y - height - 14, minTop, Math.max(minTop, rect.height - height - 2))}px`;
    }
    const move = event => {
        if (event.pointerType === 'touch') return;
        point = { x: event.clientX, y: event.clientY };
        dragging = rf && !!(event.buttons & 1); refresh();
    };
    canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerenter', move);
    if (rf && waterfall) canvas.addEventListener('wheel', event => {
        if (!point || overlay?.hidden || !names || names.scrollHeight <= names.clientHeight || event.ctrlKey) return;
        event.preventDefault(); event.stopImmediatePropagation();
        names.scrollTop += event.deltaY * (event.deltaMode === 1 ? 17 : event.deltaMode === 2 ? names.clientHeight : 1);
    }, { capture: true, passive: false });
    canvas.addEventListener('pointerdown', move);
    canvas.addEventListener('pointerleave', () => { point = null; hide(); });
    canvas.addEventListener('contextmenu', () => { point = null; hide(); });
    workspaceOn(window,'pointerup', event => { if (point) { dragging = false; point = { x: event.clientX, y: event.clientY }; refresh(); } });
    for (const event of ['blur', 'scroll', 'pointercancel']) workspaceOn(window,event, e => {
        if (names && e?.target === names) return;
        point = null; dragging = false; hide();
    }, true);
    return { refresh };
}
