import { t, locale } from './i18n.js';

export const plotMenuFields = {
    spectrum: ['spectrum-view', 'spectrum-angle', 'averaging', 'peak-hold', 'spectrum-palette', 'spectrum-resolution', 'plot-hardware-bandwidth', 'bandwidth'],
    waterfall: ['waterfall-speed', 'waterfall-palette', 'spectrum-resolution', 'plot-hardware-bandwidth', 'bandwidth'],
    'audio-spectrum': ['audio-spectrum-view', 'audio-spectrum-angle', 'audio-averaging', 'audio-peak-hold', 'audio-spectrum-palette', 'audio-spectrum-resolution'], 'audio-waterfall': ['audio-waterfall-speed', 'audio-waterfall-palette']
};

export function initPlotMenu(plots) {
    const menu = document.getElementById('plot-menu');
    const zoom = document.getElementById('plot-zoom');
    const title = document.getElementById('plot-menu-title');
    const names = { spectrum: t('Spektrum'), waterfall: t('Wasserfall'), 'audio-spectrum': t('Spektrum'), 'audio-waterfall': t('Wasserfall') };
    const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
    let choices = [];
    const current = document.getElementById('plot-zoom-current');
    let active = null, origin = null;
    const refresh = () => {
        if (zoom.parentElement.hidden) return;
        const count = 1 + Math.floor(Math.log2(active.maxFactor?.() ?? 32));
        if (count !== choices.length) {
            choices = Array.from({length:count}, (_, index) => index);
            zoom.replaceChildren(...choices.map(value => new Option(String(2 ** value) + '×', String(value))));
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
        active = plots[id];
        origin = event.target.tabIndex >= 0 ? event.target : canvas;
        title.textContent = names[id];
        zoom.parentElement.hidden = id.startsWith('audio-');
        for (const field of new Set(Object.values(plotMenuFields).flat())) document.getElementById(field).parentElement.hidden = !plotMenuFields[id].includes(field);
        refresh();
        menu.hidden = false;
        const rect = canvas.getBoundingClientRect();
        const x = keyboard || (!event.clientX && !event.clientY) ? rect.left + 12 : event.clientX;
        const y = keyboard || (!event.clientX && !event.clientY) ? rect.top + 12 : event.clientY;
        menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - menu.offsetWidth - 8))}px`;
        menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - menu.offsetHeight - 8))}px`;
        (zoom.parentElement.hidden || id === 'spectrum' ? document.getElementById(plotMenuFields[id][0]) : zoom).focus({ preventScroll: true });
    };
    for (const id of Object.keys(plotMenuFields)) {
        const canvas = document.getElementById(id);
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
    document.getElementById('plot-menu-close').addEventListener('click', () => close(true));
    document.addEventListener('pointerdown', event => { if (!menu.contains(event.target)) close(); });
    document.addEventListener('focusin', event => { if (!menu.contains(event.target)) close(); });
    document.addEventListener('scroll', event => { if (!menu.contains(event.target)) close(); }, true);
    document.addEventListener('visibilitychange', () => { if (document.hidden) close(); });
    window.addEventListener('resize', () => close());
    return { close, refresh() { if (!menu.hidden) refresh(); } };
}
