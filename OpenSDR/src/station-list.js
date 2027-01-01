import { hasChannelSpan, channelSpan } from './channel-span.js';
import { wfaxSpan } from './wfax/channels.js';
import { t } from './i18n.js';
import { isOnAir, programKey, stationCovers, stationMode, stationWidth } from './stations.js';

// Gleiche Station bei Wechsel zwischen Einzelzeiten und Sammelzeile erkennen.
function sameStation(row, choice) {
    if (choice.khz != null && choice.khz !== row.khz) return false;
    if (row === choice || row.sources?.includes(choice) || choice.sources?.includes(row)) return true;
    if (choice.dialName) return (row.sources || [row]).some(item => item.alias === choice.dialName || item.station === choice.dialName);
    return row.station === choice.station && row.country === choice.country && row.city === choice.city &&
        row.siteCode === choice.siteCode && row.powerWatts === choice.powerWatts && row.service === choice.service;
}

function isFavoriteCandidate(row, tuned) {
    // Fuer den Favoritennamen die einzelne Station bzw. RDS-Kennung bevorzugen.
    const choice = tuned.station;
    if (choice && !choice.intervals && !choice.dialName) {
        return Math.round(row.khz * 1000) === Math.round(choice.khz * 1000);
    }
    if (row.dab || row.dvb) return false;
    if (!stationWidth(row) && stationMode(row) !== tuned.mode) return false;
    return !row.fm || !tuned.live || programKey(row.station) === programKey(tuned.live);
}

// Die Zeilen sind bereits auf den Empfangsbereich und die Listenfilter begrenzt.
// Bei gleichem Abstand laufende Sendungen bevorzugen, dann die Listenreihenfolge.
export function favoriteStationName(rows, tuned, date) {
    if (tuned.station?.dialName) return rows.find(row => sameStation(row, tuned.station))?.station;
    const candidates = rows.filter(row => !row.intervals && !row.unknown && !row.favorite && isFavoriteCandidate(row, tuned));
    const distance = row => Math.abs(Math.round(row.khz * 1000) - tuned.hz);
    const active = row => row.fm || row.local || (row.sources || [row]).some(source => isOnAir(source, date));
    candidates.sort((a, b) => distance(a) - distance(b) || Number(active(b)) - Number(active(a)));
    return candidates[0]?.station;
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
    let activeCenter = -1, lastSpace = 0, lastAnchor;
    const marked = new Set();
    // Pro Block die aeusseren Grenzen merken. Beim Drehen auch ueberlappende
    // Sender finden, ohne bei jedem Schritt das gesamte Verzeichnis zu pruefen.
    const blocks = [], blockSize = 128;
    function indexRows() {
        blocks.length = 0;
        for (let start = 0; start < rows.length; start += blockSize) {
            const stop = Math.min(rows.length, start + blockSize);
            let low = Infinity, high = -Infinity;
            for (let i = start; i < stop; i++) {
                const row = rows[i];
                if (row.intervals) {
                    for (const part of row.intervals) {
                        low = Math.min(low, part.low);
                        high = Math.max(high, part.high);
                    }
                } else if (row.mode === 'WFAX') {
                    const hz = Math.round(row.khz*1000);
                    low = Math.min(low,hz);
                    high = Math.max(high,wfaxSpan(hz).high);
                } else if (hasChannelSpan(row.mode)) {
                    const span = channelSpan(row.mode,Math.round(row.khz*1000),stationWidth(row));
                    low = Math.min(low,span.low);
                    high = Math.max(high,span.high);
                } else {
                    const hz = Math.round(row.khz * 1000), half = stationWidth(row) / 2;
                    low = Math.min(low, hz - half);
                    high = Math.max(high, hz + half);
                }
            }
            blocks.push({ start, stop, low, high });
        }
    }
    function findActiveCenter() {
        marked.clear();
        if (!tuned || !rows.length) return -1;
        // Die Auswahl aus Liste und Karte grenzt ueberlappende Traeger ein.
        // RDS-Name und Programmauswahl im Multiplex aendern die Frequenzmarkierung nicht.
        const choice = tuned.station;
        const carrier = choice && !choice.intervals && !choice.dialName ? Math.round(choice.khz * 1000) : null;
        let firstMatch = -1, lastMatch = -1;
        // Bei AIS liegt die Empfaengermitte genau zwischen beiden
        // Nutzkanaelen. Einen Sprechfunkkanal in der Mitte nicht markieren.
        const dual = tuned.mode === 'AIS' && tuned.hz === 162000000;
        const span = dual ? 25000 : 0;
        for (const block of blocks) {
            if (tuned.hz + span < block.low || tuned.hz - span > block.high) continue;
            for (let i = block.start; i < block.stop; i++) {
                const row = rows[i];
                if (dual) {
                    if (row.mode !== 'AIS' || Math.abs(row.khz-162000) !== 25) continue;
                } else if (!stationCovers(row, tuned.hz)) continue;
                if (!row.intervals) {
                    if (!dual && carrier !== null && Math.round(row.khz * 1000) !== carrier) continue;
                    if (firstMatch < 0) firstMatch = i;
                    lastMatch = i;
                }
                marked.add(i);
            }
        }
        // Bei gleicher Frequenz auch nach Namenssortierung genau den
        // Kartenfund zeigen. Die anderen passenden Zeilen bleiben markiert.
        if (tuned.pick && !tuned.pick.fromList) {
            for (const i of marked) if (sameStation(rows[i], tuned.pick.row)) return i;
        }
        // Der Abschnitt bleibt markiert, auch wenn sein Anfang weit vom Sender entfernt liegt.
        if (firstMatch >= 0) return (firstMatch + lastMatch) / 2;
        return marked.values().next().value ?? -1;
    }
    function highlight() {
        for (let i = first; i < end; i++) {
            const row = rows[i], element = list.children[i - first];
            const active = String(marked.has(i));
            if (element.getAttribute('aria-current') !== active) element.setAttribute('aria-current', active);
            if (row.dab || row.dvb) {
                const pressed = String(selected != null && row.service === selected);
                if (element.getAttribute('aria-pressed') !== pressed) element.setAttribute('aria-pressed', pressed);
            }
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
        list.style.paddingTop = first * height + 'px';
        list.style.paddingBottom = (rows.length - end) * height + 'px';
    }
    // Vor dem Ein-/Ausblenden der UTC-Zeile die Bildschirmposition sichern.
    // Bei manuellem Scrollen bleibt die gerade betrachtete Stelle massgeblich.
    function anchor() {
        if (!scroll.clientHeight) return null;
        const top = scroll.scrollTop, space = viewport(), bottom = header.getBoundingClientRect().bottom;
        // Auch beim Zurueckschalten dieselbe Zeile verwenden, solange der
        // Benutzer nicht gescrollt hat. Sie kann inzwischen ausgefiltert sein.
        if (lastAnchor?.top === top && lastAnchor.bottom === bottom) return lastAnchor.saved;
        if (!rows.length) return null;
        const active = Math.round(activeCenter);
        const visible = active >= 0 && active * height >= top && (active + 1) * height <= top + space;
        const index = visible ? active : Math.max(0, Math.min(rows.length - 1, Math.floor((top + space / 2) / height)));
        return { row: rows[index], y: bottom + index * height - top };
    }
    function anchoredTop(saved, direction, space) {
        const { row, y } = saved;
        let index = rows.findIndex(item => item.khz === row.khz && sameStation(item, row));
        if (index < 0) {
            // Der Zeitplan kann den Sender ausblenden. Bei anderer Sortierung
            // ist die Frequenzsuche per Binaersuche nicht moeglich.
            const hz = Math.round(row.khz * 1000);
            index = direction ? nearestStation(rows, hz, direction) : 0;
            if (!direction) for (let i = 1; i < rows.length; i++) {
                if (Math.abs(rows[i].khz - row.khz) < Math.abs(rows[index].khz - row.khz)) index = i;
            }
        }
        const offset = Math.max(0, Math.min(space - height, y - header.getBoundingClientRect().bottom));
        return index * height - offset;
    }
    // Bei geaendertem Band oder Spektrumausschnitt kann dieselbe Zeile
    // einen anderen Listenindex bekommen. Den Abstand zum oberen Rand halten.
    function clickedTop(next, row) {
        const top = scroll.scrollTop;
        if (next === rows) return top;
        const stop = Math.min(end, Math.ceil((top + viewport()) / height));
        for (let i = Math.max(first, Math.floor(top / height)); i < stop; i++) {
            if (rows[i] !== row && !sameStation(rows[i], row)) continue;
            if (next[i] && sameStation(next[i], row)) return top;
            const index = next.findIndex(item => sameStation(item, row));
            if (index >= 0) return top + (index - i) * height;
            break;
        }
        return top;
    }
    function position(index, changed, reset, saved, direction, restoreTop) {
        const space = viewport();
        if (space !== lastSpace && activeCenter >= 0 && !tuned?.pick?.fromList) index = activeCenter;
        lastSpace = space;
        // Keine Leerzeilen fuer die Zentrierung einfuegen. Auch nach
        // Filterwechseln reicht die Liste hoechstens bis zur letzten Zeile.
        const limit = Math.max(0, rows.length * height - space);
        const center = (space - height) / 2;
        const target = restoreTop ?? (saved && limit ? anchoredTop(saved, direction, space)
            : index >= 0 ? index * height - center : reset ? 0 : scroll.scrollTop);
        const top = Math.max(0, Math.min(target, limit));
        paint(top, changed, true);
        scroll.scrollTop = top;
        lastAnchor = saved ? { saved, top: scroll.scrollTop, bottom: header.getBoundingClientRect().bottom } : null;
    }
    const refresh = () => {
        if (!rows.length) return;
        const oldFirst = first, oldEnd = end;
        paint(scroll.scrollTop);
        if (first !== oldFirst || end !== oldEnd) highlight();
    };
    scroll.addEventListener('scroll', refresh, { passive: true });
    const resize = new scroll.ownerDocument.defaultView.ResizeObserver(() => {
        if (!rows.length || !scroll.clientHeight || viewport() === lastSpace) return;
        position(-1, false, false);
        highlight();
    });
    resize.observe(scroll);
    resize.observe(header);
    return {
        anchor,
        forVisible(visit) {
            for (let i=first;i<end;i++) visit(list.children[i-first],rows[i]);
        },
        rowFor(element) {
            const offset = Array.prototype.indexOf.call(list.children, element);
            return offset < 0 ? undefined : rows[first + offset];
        },
        show(next, { hz, direction, reset, focus, saved, restoreTop, selected: service, tuned: current }) {
            const changed = next !== rows;
            const retuned = current?.hz !== tuned?.hz || current?.mode !== tuned?.mode || current?.pick !== tuned?.pick ||
                current?.station !== tuned?.station || current?.live !== tuned?.live || selected !== service;
            if (current?.pick?.fromList && (retuned || (changed && !reset)) && !saved && restoreTop == null) {
                restoreTop = clickedTop(next, current.pick.row);
            }
            tuned = current;
            selected = service;
            rows = next;
            if (changed) indexRows();
            if (changed || retuned || reset || focus || hz != null || restoreTop != null) {
                const previous = activeCenter;
                activeCenter = findActiveCenter();
                // Reine Aktualisierungen der Sendezeiten sollen freies Scrollen nicht unterbrechen.
                let index = retuned || reset || focus || activeCenter !== previous ? activeCenter : -1;
                if (activeCenter < 0 && hz != null && direction && rows.length) index = nearestStation(rows, hz, direction);
                position(index, changed, reset, saved, direction, restoreTop);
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
