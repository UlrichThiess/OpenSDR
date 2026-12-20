import { t } from './i18n.js';
import { programKey, sectionIndices, stationMode } from './stations.js';

// Frequenz und Betriebsart muessen exakt passen. Bei gezielter Auswahl auch
// Gleichwellensender sowie zusammengefasste Zeitplanzeilen unterscheiden.
function isTuned(row, tuned, service) {
    if (!tuned) return false;
    // Bandabschnitte beschreiben die Lage im Band, unabhaengig vom Demodulator.
    if (row.intervals) return row.intervals.some(({ low, high }) => tuned.hz >= low && tuned.hz < high);
    if (Math.round(row.khz * 1000) !== tuned.hz) return false;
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
    let activeCenter = -1, before = 0, after = 0, lastSpace = 0;
    function findActiveCenter(direction) {
        if (!tuned || !rows.length) return -1;
        const start = direction ? nearestStation(rows, tuned.hz, direction) : 0;
        let firstMatch = -1, lastMatch = -1;
        for (let i = start; i < rows.length; i++) {
            const row = rows[i];
            if (direction && Math.round(row.khz * 1000) !== tuned.hz) break;
            if (!isTuned(row, tuned, selected)) continue;
            if (firstMatch < 0) firstMatch = i;
            lastMatch = i;
        }
        // Die Binaersuche findet nur Traeger auf der eingestellten Frequenz.
        if (direction) for (const i of sectionIndices(rows)) {
            if (!isTuned(rows[i], tuned, selected)) continue;
            if (firstMatch < 0 || i < firstMatch) firstMatch = i;
            if (i > lastMatch) lastMatch = i;
        }
        // Bei gerader Anzahl liegt die Mitte zwischen zwei Zeilen.
        return (firstMatch + lastMatch) / 2;
    }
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
    function paint(top, reset = false, reposition = false) {
        const start = Math.max(0, Math.floor(top / height));
        const stop = Math.min(rows.length, Math.ceil((top + viewport()) / height));
        if (!reset && !reposition && (first === 0 || first <= start - 6) && (end === rows.length || end >= stop + 6)) return;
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
        list.style.paddingTop = before + first * height + 'px';
        list.style.paddingBottom = after + (rows.length - end) * height + 'px';
    }
    function position(index, changed, reset) {
        const space = viewport();
        if (space !== lastSpace && activeCenter >= 0) index = activeCenter;
        lastSpace = space;
        const oldTop = scroll.scrollTop - before;
        // Auch am Listenanfang und -ende nur so viel Platz wie zur Zentrierung noetig lassen.
        const center = (space - height) / 2;
        const fits = rows.length * height <= space;
        before = fits || activeCenter < 0 ? 0 : Math.max(0, center - activeCenter * height);
        after = fits || activeCenter < 0 ? 0 : Math.max(0, center - (rows.length - 1 - activeCenter) * height);
        const target = index >= 0 ? index * height - center : reset ? 0 : oldTop;
        const top = Math.max(0, Math.min(before + target, before + rows.length * height + after - space));
        paint(top - before, changed, true);
        scroll.scrollTop = top;
    }
    const refresh = () => {
        if (!rows.length) return;
        const oldFirst = first, oldEnd = end;
        paint(scroll.scrollTop - before);
        if (first !== oldFirst || end !== oldEnd) highlight();
    };
    scroll.addEventListener('scroll', refresh, { passive: true });
    const resize = new scroll.ownerDocument.defaultView.ResizeObserver(() => {
        if (!rows.length || !scroll.clientHeight || viewport() === lastSpace) return;
        position(activeCenter, false, false);
        highlight();
    });
    resize.observe(scroll);
    resize.observe(header);
    return {
        show(next, { hz, direction, reset, focus, selected: service, tuned: current }) {
            const changed = next !== rows;
            const retuned = current?.hz !== tuned?.hz || current?.mode !== tuned?.mode ||
                current?.station !== tuned?.station || current?.live !== tuned?.live || selected !== service;
            tuned = current;
            selected = service;
            rows = next;
            if (changed || retuned || reset || focus || hz != null) {
                const previous = activeCenter;
                activeCenter = findActiveCenter(direction);
                // Reine Aktualisierungen der Sendezeiten sollen freies Scrollen nicht unterbrechen.
                let index = retuned || reset || focus || activeCenter !== previous ? activeCenter : -1;
                if (activeCenter < 0 && hz != null && direction && rows.length) index = nearestStation(rows, hz, direction);
                position(index, changed, reset);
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
