import { t, locale } from './i18n.js';

export const plotMenuFields = {
    spectrum: ['spectrum-view', 'spectrum-angle', 'averaging', 'peak-hold', 'spectrum-palette', 'spectrum-resolution'], waterfall: ['waterfall-speed', 'waterfall-palette'],
    'audio-spectrum': ['audio-spectrum-view', 'audio-spectrum-angle', 'audio-averaging', 'audio-peak-hold', 'audio-spectrum-palette', 'audio-spectrum-resolution'], 'audio-waterfall': ['audio-waterfall-speed', 'audio-waterfall-palette']
};

export function initPlotMenu(plots) {
    const menu = document.getElementById('plot-menu');
    const zoom = document.getElementById('plot-zoom');
    const title = document.getElementById('plot-menu-title');
    const names = { spectrum: t('Spektrum'), waterfall: t('Wasserfall'), 'audio-spectrum': t('Spektrum'), 'audio-waterfall': t('Wasserfall') };
    const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
    const choices = Array.from({ length: 11 }, (_, i) => i / 2);
    let active = null, origin = null;
    const refresh = () => {
        if (zoom.parentElement.hidden) return;
        const level = active.getZoom();
        const selected = choices.find(value => Math.abs(value - level) < .02);
        zoom.replaceChildren(...choices.map(value => new Option(`${format.format(2 ** value)}×`, String(value))));
        if (selected === undefined) zoom.append(new Option(t('Eigener Ausschnitt'), 'custom'));
        zoom.value = selected === undefined ? 'custom' : String(selected);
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
        for (const field of Object.values(plotMenuFields).flat()) document.getElementById(field).parentElement.hidden = !plotMenuFields[id].includes(field);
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
        canvas.title = t('Rechtsklick oder Umschalt+F10: Diagrammeinstellungen');
        area.addEventListener('contextmenu', event => open(event, id, canvas));
        area.addEventListener('keydown', event => {
            if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) open(event, id, canvas, true);
        });
    }
    zoom.addEventListener('change', () => {
        if (zoom.parentElement.hidden || zoom.value === 'custom') return;
        active.setZoom(Number(zoom.value)); refresh();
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
    return { close };
}
