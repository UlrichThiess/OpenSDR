import { byId, moveOverlay, workspaceOn } from './workspace.js';
import { t, locale } from './i18n.js';

export const plotMenuFields = {
    spectrum: ['spectrum-view', 'spectrum-angle', 'averaging', 'peak-hold', 'spectrum-palette', 'spectrum-resolution', 'plot-hardware-bandwidth', 'bandwidth'],
    waterfall: ['waterfall-speed', 'waterfall-palette', 'spectrum-resolution', 'plot-hardware-bandwidth', 'bandwidth'],
    'audio-spectrum': ['audio-spectrum-view', 'audio-spectrum-angle', 'audio-averaging', 'audio-peak-hold', 'audio-spectrum-palette', 'audio-spectrum-resolution'], 'audio-waterfall': ['audio-waterfall-speed', 'audio-waterfall-palette']
};

// Chrome kann bei der Sitzungswiederherstellung nach dem Programmstart
// Formularwerte setzen. Nur die tatsaechliche Auswahl und programmatische
// FFT-Aenderungen duerfen die gespeicherten Diagrammwerte ersetzen.
export function initPlotPreferences(saved, get = byId) {
    const values = {};
    const fields = new Map();
    for (const id of new Set(Object.values(plotMenuFields).flat())) {
        if (id === 'bandwidth' || id === 'plot-hardware-bandwidth') continue;
        const field = get(id);
        const numeric = typeof saved[id] === 'number';
        values[id] = saved[id];
        fields.set(id,field);
        const remember = () => {
            if (field.value !== '') values[id] = numeric ? Number(field.value) : field.value;
        };
        field.addEventListener('input',remember);
        field.addEventListener('change',remember);
    }
    function restore() {
        const changed = [];
        for (const [id,field] of fields) {
            if (field.value === String(values[id])) continue;
            field.value = String(values[id]);
            changed.push(field);
        }
        // Zuerst alle Werte setzen, dann beide Renderer und ihre Fluchtpunkte
        // synchronisieren. Keine neue Aenderung an das Dokument melden.
        for (const field of changed) field.dispatchEvent(new Event('change'));
    }
    window.addEventListener('pageshow',restore);
    return values;
}

export function initPlotMenu(plots) {
    const menu = byId('plot-menu');
    const zoom = byId('plot-zoom');
    const title = byId('plot-menu-title');
    const names = { spectrum: t('Spektrum'), waterfall: t('Wasserfall'), 'audio-spectrum': t('Spektrum'), 'audio-waterfall': t('Wasserfall') };
    const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
    let choices = [];
    const current = byId('plot-zoom-current');
    let active = null, origin = null;
    const refresh = () => {
        if (zoom.parentElement.hidden) return;
        const maximum = Math.log2(active.maxFactor?.() ?? 32);
        if (choices.at(-1) !== maximum) {
            choices = Array.from({length:1 + Math.ceil(maximum)}, (_, index) => Math.min(index, maximum));
            zoom.replaceChildren(...choices.map(value => new Option(format.format(2 ** value) + '×', String(value))));
        }
        const level = active.getZoom();
        const preset = choices.includes(level);
        zoom.value = preset ? String(level) : '';
        current.hidden = preset;
        if (!preset) current.textContent = format.format(active.getFactor()) + '×';
    };
    const close = (restoreFocus = false) => {
        if (menu.hidden) return;
        menu.hidden = true;
        if (restoreFocus) origin?.focus({ preventScroll: true });
    };
    const open = (event, id, canvas, keyboard = false) => {
        event.preventDefault(); event.stopPropagation();
        moveOverlay(menu,canvas);
        const view = canvas.ownerDocument?.defaultView || window;
        active = plots[id];
        origin = event.target.tabIndex >= 0 ? event.target : canvas;
        title.textContent = names[id];
        zoom.parentElement.hidden = id.startsWith('audio-');
        for (const field of new Set(Object.values(plotMenuFields).flat())) byId(field).parentElement.hidden = !plotMenuFields[id].includes(field);
        refresh();
        menu.hidden = false;
        const rect = canvas.getBoundingClientRect();
        const x = keyboard || (!event.clientX && !event.clientY) ? rect.left + 12 : event.clientX;
        const y = keyboard || (!event.clientX && !event.clientY) ? rect.top + 12 : event.clientY;
        menu.style.left = `${Math.max(8, Math.min(x, view.innerWidth - menu.offsetWidth - 8))}px`;
        menu.style.top = `${Math.max(8, Math.min(y, view.innerHeight - menu.offsetHeight - 8))}px`;
        (zoom.parentElement.hidden || id === 'spectrum' ? byId(plotMenuFields[id][0]) : zoom).focus({ preventScroll: true });
    };
    for (const id of Object.keys(plotMenuFields)) {
        const canvas = byId(id);
        const area = canvas.parentElement;
        canvas.tabIndex = 0;
        canvas.setAttribute('aria-haspopup', 'dialog');
        canvas.setAttribute('aria-controls', 'plot-menu');
        area.addEventListener('contextmenu', event => open(event, id, canvas));
        area.addEventListener('keydown', event => {
            if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) open(event, id, canvas, true);
        });
    }
    zoom.addEventListener('change', () => {
        if (zoom.parentElement.hidden || !choices.some(value => String(value) === zoom.value)) return;
        active.animateTo(Number(zoom.value));
    });
    menu.addEventListener('keydown', event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); }
    });
    byId('plot-menu-close').addEventListener('click', () => close(true));
    workspaceOn(document,'pointerdown', event => { if (!menu.contains(event.target)) close(); });
    workspaceOn(document,'focusin', event => { if (!menu.contains(event.target)) close(); });
    workspaceOn(document,'scroll', event => { if (!menu.contains(event.target)) close(); }, true);
    workspaceOn(document,'visibilitychange', () => { if ((menu.ownerDocument || document).hidden) close(); });
    workspaceOn(window,'resize', () => close());
    return { close, refresh() { if (!menu.hidden) refresh(); } };
}
