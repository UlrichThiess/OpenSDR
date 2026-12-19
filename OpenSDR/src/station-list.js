import { t } from './i18n.js';

// Auch zwischen zwei Traegern zur naechsten Frequenz springen, bei Gleichstand
// zum ersten Programm der Frequenz. Die Sortierrichtung bleibt erhalten.
export function nearestStation(rows, hz, direction) {
    const target = hz / 1000;
    let left = 0, right = rows.length;
    while (left < right) {
        const mid = (left + right) >>> 1;
        if ((rows[mid].khz - target) * direction < 0) left = mid + 1;
        else right = mid;
    }
    if (left && (left === rows.length || Math.abs(rows[left - 1].khz - target) < Math.abs(rows[left].khz - target))) left--;
    while (left && rows[left - 1].khz === rows[left].khz) left--;
    return left;
}

// Eine durchgehende Scrollleiste fuer das gesamte Verzeichnis. Nur die Zeilen
// um den sichtbaren Ausschnitt erzeugen, damit auch Spruenge ins UKW-Band
// keine tausenden DOM-Knoten und Erklaerungstexte auf einmal erzeugen.
export function createStationList(scroll, header, list, makeRow) {
    const height = 38, buffer = 24;
    let rows = [], first = 0, end = 0;
    list.style.setProperty('--station-height', height + 'px');
    const viewport = () => Math.max(height, scroll.clientHeight - header.offsetHeight);
    function paint(top, reset = false) {
        const start = Math.max(0, Math.floor(top / height));
        const stop = Math.min(rows.length, Math.ceil((top + viewport()) / height));
        if (!reset && (first === 0 || first <= start - 6) && (end === rows.length || end >= stop + 6)) return;
        const from = Math.max(0, start - buffer), to = Math.min(rows.length, stop + buffer);
        if (reset || from >= end || to <= first) {
            list.replaceChildren(...rows.slice(from, to).map(makeRow));
        } else {
            // Sichtbare und fokussierte Zeilen beim Scrollen stehen lassen.
            for (let i = first; i < from; i++) list.firstElementChild.remove();
            for (let i = end; i > to; i--) list.lastElementChild.remove();
            if (from < first) list.prepend(...rows.slice(from, first).map(makeRow));
            if (to > end) list.append(...rows.slice(end, to).map(makeRow));
        }
        first = from;
        end = to;
        list.style.paddingTop = first * height + 'px';
        list.style.paddingBottom = (rows.length - end) * height + 'px';
    }
    const refresh = () => { if (rows.length) paint(scroll.scrollTop); };
    scroll.addEventListener('scroll', refresh, { passive: true });
    new scroll.ownerDocument.defaultView.ResizeObserver(refresh).observe(scroll);
    return {
        show(next, { hz, direction, reset, selected }) {
            const changed = next !== rows;
            rows = next;
            if (changed || hz != null) {
                const space = viewport();
                const target = hz == null ? reset ? 0 : scroll.scrollTop
                    : (nearestStation(rows, hz, direction) + .5) * height - space / 2;
                const top = Math.max(0, Math.min(target, rows.length * height - space));
                paint(top, changed);
                scroll.scrollTop = top;
                if (!rows.length) {
                    const empty = list.ownerDocument.createElement('div');
                    empty.className = 'empty-stations';
                    empty.textContent = t('Keine passenden Sendungen gefunden.');
                    list.append(empty);
                }
            }
            if (selected !== undefined) {
                for (let i = first; i < end; i++) {
                    if (!rows[i].dab && !rows[i].dvb) continue;
                    const button = list.children[i - first];
                    const pressed = String(rows[i].service === selected);
                    if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
                }
            }
        }
    };
}
