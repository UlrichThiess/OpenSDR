import { moveOverlay, workspaceOn } from './workspace.js';
import { bandCenter, bandGroups } from './bands.js';
import { stationBandHelp, stationBandName } from './station-view.js';
import { locale, t } from './i18n.js';

// Eigene Liste, damit jede Zeile einen Hinweis mit ihren Bandgrenzen hat.
// Ausserhalb des Fensters platzieren, damit die Liste nicht abgeschnitten wird.
export function wireBandPicker(button, popup, getBands, choose, muf) {
    const document = button.ownerDocument, window = document.defaultView;
    const search = popup.querySelector('input'), list = popup.querySelector('#band-options');
    const lower = text => text.toLocaleLowerCase(locale).replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)\s+(cm|m|khz|mhz|ghz)\b/g, '$1$2');
    function position() {
        const view = button.ownerDocument.defaultView;
        const rect = button.getBoundingClientRect();
        const width = Math.min(view.innerWidth - 16, Math.max(rect.width, 290));
        const available = view.innerHeight - 16;
        Object.assign(popup.style, {
            left: Math.max(8, Math.min(rect.left, view.innerWidth - width - 8)) + 'px',
            width: width + 'px', maxHeight: available + 'px'
        });
        // Erst unterhalb, dann oberhalb. Falls beides zu knapp ist, das Fenster ausnutzen.
        const height = popup.getBoundingClientRect().height;
        const below = rect.bottom + 4, above = rect.top - 4 - height;
        const top = below + height <= view.innerHeight - 8 ? below
            : above >= 8 ? above : rect.top > view.innerHeight - rect.bottom ? 8 : view.innerHeight - 8 - height;
        popup.style.top = Math.max(8, top) + 'px';
    }
    const entries = [];
    muf?.onRefresh(() => {
        for (const {dot,band} of entries) muf.decorate(dot,band);
    });
    function draw() {
        entries.length = 0;
        const words = lower(search.value.trim()).split(/\s+/).filter(Boolean);
        list.replaceChildren();
        const option = (band, name, help) => {
            const item = document.createElement('button');
            item.type = 'button';
            item.textContent = name;
            item.setAttribute('aria-pressed', String(button.value === band.id));
            item.addEventListener('click', () => { close(); choose(band); button.focus(); });
            let dot, row = item;
            if (muf) {
                row = document.createElement('div');
                row.className = 'band-option';
                dot = document.createElement('button');
                dot.className = 'muf-dot';
                dot.type = 'button';
                dot.setAttribute('aria-haspopup', 'dialog');
                dot.setAttribute('aria-controls', 'muf-dialog');
                dot.addEventListener('click', () => { if (!dot.disabled) { close(); muf.open(); } });
                muf.decorate(dot, band);
                row.append(dot, item);
            }
            // Punkt und Bandname teilen sich einen Hinweis, auch beim Wechsel mit der Maus.
            if (help) row.dataset.help = help;
            list.append(row);
            entries.push({dot,item,band});
        };
        for (const band of getBands()) {
            const name = stationBandName(band), help = stationBandHelp(band);
            // Auch nach der bisherigen kHz-Schreibweise und ohne nachgestellte Nullen suchen.
            const frequencies = (band.ranges || [band]).flatMap(r => [r.low, r.high, bandCenter(r)]).flatMap(hz => [hz / 1e3 + ' kHz', hz / 1e6 + ' MHz', hz / 1e9 + ' GHz']);
            const text = lower([name, help, t(bandGroups[band.group]), band.name, band.note, ...frequencies].join(' '));
            const tokens = text.split(/[^\p{L}\d.]+/u);
            if (words.every(word => /^\d+(?:\.\d+)?(?:cm|m|khz|mhz|ghz)$/.test(word)
                ? tokens.includes(word) : text.includes(word))) option(band, name, help);
        }
        if (!list.childElementCount) list.textContent = t('Kein passendes Band im Empfangsbereich.');
        list.scrollTop = 0;
        position();
    }
    function close() {
        entries.length = 0;
        popup.hidden = true;
        button.setAttribute('aria-expanded', 'false');
    }
    function open(focusSelection = false) {
        moveOverlay(popup,button);
        popup.hidden = false;
        draw();
        button.setAttribute('aria-expanded', 'true');
        const selected = list.querySelector('[aria-pressed="true"]');
        selected?.scrollIntoView({ block: 'nearest' });
        (focusSelection && selected || search).focus({ preventScroll: true });
        if (button.ownerDocument.activeElement === search) search.select();
    }
    button.addEventListener('click', () => popup.hidden ? open(false) : close());
    button.addEventListener('keydown', event => {
        if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); open(true); }
    });
    search.addEventListener('input', draw);
    popup.addEventListener('keydown', event => {
        event.stopPropagation();
        const target = event.target;
        const index = entries.findIndex(entry => target === entry.dot || target === entry.item);
        const entry = entries[index], part = target === entry?.dot ? 'dot' : 'item';
        let next;
        if (event.key === 'Escape') { close(); next = button; }
        else if (event.key === 'ArrowDown') next = entries[index+1]?.[part];
        else if (event.key === 'ArrowUp') next = target === search ? entries.at(-1)?.item : entries[index-1]?.[part] || search;
        else if (target === search && event.key === 'Enter') entries[0]?.item.click();
        else if (entry && event.key === 'ArrowLeft') next = entry.dot;
        else if (entry && event.key === 'ArrowRight') next = entry.item;
        else if (entry && event.key === 'Home') next = entries[0][part];
        else if (entry && event.key === 'End') next = entries.at(-1)[part];
        else if (event.key === 'Tab') { close(); button.focus(); return; }
        else return;
        event.preventDefault();
        if (next?.disabled) next = entries.find(row => row.dot === next)?.item;
        next?.focus();
    });
    const outside = event => {
        if (!popup.hidden && !popup.contains(event.target) && !button.contains(event.target)) close();
    };
    workspaceOn(document,'pointerdown', outside, true);
    workspaceOn(document,'focusin', outside);
    workspaceOn(document,'scroll', outside, true);
    workspaceOn(window,'resize', close);
    workspaceOn(window,'blur', close);
    return open;
}
