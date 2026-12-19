import { t } from './i18n.js';
import { programKey, stationMode } from './stations.js';

// Frequenz und Betriebsart muessen exakt passen. Bei gezielter Auswahl auch
// Gleichwellensender sowie zusammengefasste Zeitplanzeilen unterscheiden.
function isTuned(row, tuned, service) {
    if (!tuned || Math.round(row.khz * 1000) !== tuned.hz) return false;
    if (row.dab || row.dvb) return service != null && row.service === service;
    if (service != null || stationMode(row) !== tuned.mode) return false;
    const choice = tuned.station;
    if (!choice) return !row.fm || !tuned.live || programKey(row.station) === programKey(tuned.live);
    if (choice.dialName) return (row.sources || [row]).some(item => item.alias === choice.dialName || item.station === choice.dialName);
    if (choice === row || row.sources?.includes(choice)) return true;
    return row.station === choice.station && row.country === choice.country && row.city === choice.city &&
        row.siteCode === choice.siteCode && row.powerWatts === choice.powerWatts;
}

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
    let rows = [], first = 0, end = 0, tuned, selected;
    function highlight() {
        for (let i = first; i < end; i++) {
            const row = rows[i], element = list.children[i - first];
            const active = String(isTuned(row, tuned, selected));
            if (element.getAttribute('aria-current') !== active) element.setAttribute('aria-current', active);
            if ((row.dab || row.dvb) && element.getAttribute('aria-pressed') !== active) element.setAttribute('aria-pressed', active);
        }
    }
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
    const refresh = () => {
        if (!rows.length) return;
        const oldFirst = first, oldEnd = end;
        paint(scroll.scrollTop);
        if (first !== oldFirst || end !== oldEnd) highlight();
    };
    scroll.addEventListener('scroll', refresh, { passive: true });
    new scroll.ownerDocument.defaultView.ResizeObserver(refresh).observe(scroll);
    return {
        show(next, { hz, direction, reset, selected: service, tuned: current }) {
            tuned = current;
            selected = service;
            const changed = next !== rows;
            rows = next;
            if (changed || hz != null) {
                const space = viewport();
                let index = hz == null ? -1 : nearestStation(rows, hz, direction);
                if (hz != null && hz === tuned?.hz) {
                    for (let i = index; i < rows.length && Math.round(rows[i].khz * 1000) === hz; i++) {
                        if (isTuned(rows[i], tuned, selected)) { index = i; break; }
                    }
                }
                const target = hz == null ? reset ? 0 : scroll.scrollTop : (index + .5) * height - space / 2;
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
            highlight();
        }
    };
}
