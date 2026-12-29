import { channelSpan, inChannelSpan } from './channel-span.js';
import { cancelWorkspaceFrame, workspaceFrame } from './workspace.js';
import { wfaxSpan, inWfaxSpan } from './wfax/channels.js';
import { isFtMode, ftWindowEnd } from './ft8/modes.js';
import { ibpFrequencies, ibpSlot } from './amateur.js';
import { dialEntries, dialPlan, stationIndex, stationWindow } from './radio-dial-data.js';
import { europe } from './band-plans.js';
import { dialMode, wavelengthRange } from './station-view.js';
import { t } from './i18n.js';
import { radioFrequency } from './frequency.js';

export { dialMode };

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const visible = (band, bounds) => band.low < bounds.max && band.high > bounds.min;
const gold = '#ffdb91', paper = '#fff1cb', tunedColor = '#78ffe1';

export function needsCountryData(country, bounds) {
    return europe.includes(country) && [[87500000, 108000000], [118000000, 137000000], [156000000, 162050000], [174000000, 240000000], [470000000, 694000000]]
        .some(([low, high]) => bounds.min <= high && bounds.max >= low);
}

// Nur den sichtbaren Ausschnitt zeichnen. Die Enden bleiben an der HF-Achse verankert.
export function dialSpan(low, high, { min, max }, width) {
    const scale = width / (max - min);
    return { left: clamp((low - min) * scale, 0, width), right: clamp((high - min) * scale, 0, width),
        before: low < min, after: high > max };
}

function abbreviate(text, room, measure) {
    if (measure(text) <= room) return text;
    if (room < measure('AA…')) return '';
    let low = 0, high = text.length;
    while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        if (measure(text.slice(0, mid) + '…') <= room) low = mid;
        else high = mid - 1;
    }
    return text.slice(0, low).trimEnd() + '…';
}

const frameHeight = 18, rowHeight = 41, textStep = 16;

function targetInfo(details, target) {
    return [...details, '', radioFrequency(target.hz) + ' · ' + dialMode(target.mode)].join('\n');
}

// Gleichwellen bekommen einen Rahmen. Bei unterschiedlichen Zielen kann auch
// direkt auf den betreffenden Namen geklickt werden.
function captions(entry) {
    const choices = entry.choices || [entry];
    const names = new Set();
    const parts = [];
    for (const choice of choices) {
        // Beobachtungen ohne Programmnamen stehen bei benannten Gleichwellen nur in der Erklaerung.
        if (choice.target?.station?.unknown && choices.some(c => !c.target?.station?.unknown)) continue;
        if (names.has(choice.name)) continue;
        names.add(choice.name);
        const name = parts.length && /^K\d\d · /.test(choice.name) ? choice.name.slice(6) : choice.name;
        parts.push({ name: choice.target?.hfdlActive ? '● '+name : name, target: choice.target });
    }
    return parts;
}

// Lange Namenslisten nach dem Verteilen der Nachbarkanaele an Kommas umbrechen.
// Fuer jede Zeile bleiben die Einzelziele der enthaltenen Namen erhalten.
function wrapNames(item, rows, measure) {
    if (!item.text.endsWith('…') || item.parts.length < 2) return;
    const room = item.x2 - item.x1;
    const lines = [];
    for (const part of item.parts) {
        const last = lines.at(-1);
        if (!last || measure(last.text + ', ' + part.name + ',') > room) {
            if (measure(part.name + ',') > room) return;
            lines.push({ text: part.name, parts: [part] });
        } else {
            last.text += ', ' + part.name;
            last.parts.push(part);
        }
    }
    let count = 1;
    while (count < lines.length && item.level + count < rows.length) {
        const row = rows[item.level + count];
        if (row.some(r => item.start < r.stop + 4 && item.stop > r.start - 4)) break;
        if (rows.slice(item.level + count + 1).some(higher => higher.some(r => r.x >= item.x1 - 1 && r.x <= item.x2 + 1))) break;
        row.push(item);
        count++;
    }
    if (count < 2) return;
    item.lines = lines.slice(0, count);
    for (let i = 0; i < count; i++) {
        const line = item.lines[i];
        if (i < count - 1) line.text += ',';
        else if (count < lines.length) line.text = abbreviate(line.text + ', …', room, measure);
    }
}

// Dicht liegende Sender nach Frequenz staffeln, unabhaengig von der Abstimmrichtung.
// Bei zu wenig Hoehe die Gruppe einmal teilen und beide Haelften nach aussen fuehren.
function alignClusters(labels, levels, width) {
    const ordered = labels.slice().sort((a, b) => a.x - b.x);
    for (let first = 0, end; first < ordered.length; first = end) {
        end = first + 1;
        while (end < ordered.length && ordered[end].x - ordered[end - 1].x <= 2 * ordered[end].offset) end++;
        const count = end - first;
        if (count < 3 || count > 2 * levels) continue;
        const group = ordered.slice(first, end);
        // Keine Nachbargruppe verdraengen, auch wenn ihre Texte weit hereinragen.
        let left = 2, right = width - 2;
        for (let i = 0; i < first; i++) left = Math.max(left, ordered[i].stop + 4);
        for (let i = end; i < ordered.length; i++) right = Math.min(right, ordered[i].start - 4);
        const splits = Array.from({ length: count - 1 }, (_, i) => i + 1)
            .filter(i => Math.max(i, count - i) <= levels)
            .sort((a, b) => Math.abs(a - count / 2) - Math.abs(b - count / 2));
        if (count <= levels) splits.unshift(0, count);
        for (const split of splits) {
            const positions = group.map((item, i) => {
                const dir = i < split ? -1 : 1, level = dir < 0 ? i : count - i - 1;
                return labelPosition(item.x, item.offset, item.x2 - item.x1, level, dir);
            });
            if (positions.some(p => p.x1 < left || p.x2 > right)) continue;
            group.forEach((item, i) => Object.assign(item, positions[i]));
            break;
        }
    }
}

function labelPosition(x, offset, size, level, dir) {
    const end = x + dir * offset, x1 = dir > 0 ? end : end - size, x2 = x1 + size;
    return { x, level, dir, end, x1, x2, start: Math.min(x, x1), stop: Math.max(x, x2) };
}

// Bei sehr schmalen CW-Gruppen auch die bisher namenlosen Rahmen einbeziehen.
// Nur fuer die Zeichnung kuerzen. Vollstaendige Namen und einzelne Klickziele bleiben erhalten.
function cwCaptions(item, measure) {
    const variants = [];
    const add = parts => {
        const text = parts.map(p => p.name).join(', ');
        if (variants.at(-1)?.text !== text) variants.push({ text, parts, size: Math.ceil(measure(text)) });
    };
    add(item.parts);
    const prefix = /^(.+ Beacon) [A-Z]$/.exec(item.parts[0].name)?.[1];
    if (prefix && item.parts.every(p => p.name.startsWith(prefix + ' '))) {
        add(item.parts.map((p, i) => i ? { ...p, name: p.name.slice(prefix.length + 1) } : p));
    }
    const short = variants.at(-1).parts.map(p => ({ ...p, name: p.name
        .replace(/^Channel Marker ([A-Z])$/, 'Marker $1').replace(/ Beacon ([A-Z])$/, ' $1').replace(/ Pendulum$/, '') }));
    add(short);
    add(short.map(p => ({ ...p, name:p.name.replace(/^Marker ([A-Z])$/, '$1') })));
    return variants;
}

// Von aussen nach innen muss jeder ueberlappende Name hoeher stehen
// als sein Vorgaenger. So bleibt der senkrechte Weg zum Rahmen frei.
function arrangeCwGroup(group, levels, left, right, measure) {
    const choices = group.map(item => cwCaptions(item, measure));
    const count = group.length, active = group.findIndex(item => item.active);
    let best;
    function plan(split, edge = -1) {
        const placed = [];
        let cost = 0;
        function place(i, dir, limit) {
            const item = group[i];
            const room = dir * (limit - item.x);
            for (const caption of choices[i]) {
                const offset = Math.min(18, Math.floor(room - caption.size));
                if (offset < 6) continue;
                const p = labelPosition(item.x, offset, caption.size, 0, dir);
                for (const other of placed) {
                    const b = other.position;
                    if (p.start < b.stop + 2 && p.stop > b.start - 2) p.level = Math.max(p.level, b.level + 1);
                }
                if (p.level >= levels) continue;
                // Bei sehr geringer Hoehe eine Zeile fuer die abgestimmte Bake freihalten.
                if (p.level === levels - 1 && active >= 0 && (dir < 0 ? i < active && active < split : split <= active && active < i)) continue;
                placed.push({ item, position: { ...p, ...caption, offset } });
                cost += choices[i][0].size - caption.size + 18 - offset;
                return;
            }
        }
        const low = edge === 0 ? group[0].x + 2 : left;
        const high = edge === count - 1 ? group[edge].x - 2 : right;
        for (let i = 0; i < split; i++) if (i !== edge) place(i, -1, low);
        for (let i = count - 1; i >= split; i--) if (i !== edge) place(i, 1, high);
        if (edge >= 0) place(edge, edge === 0 ? 1 : -1, edge === 0 ? right : left);
        if (active >= 0 && !placed.some(p => p.item.active)) return;
        // Bei gleicher Anzahl vollstaendige Texte und eine einheitliche Leserichtung bevorzugen.
        const splitCost = split && split < count ? 1 + Math.abs(count / 2 - split) : 0;
        if (!best || placed.length > best.placed.length || (placed.length === best.placed.length &&
            (cost < best.cost || (cost === best.cost && splitCost < best.splitCost)))) best = { placed, cost, splitCost };
    }
    for (let split = 0; split <= count; split++) plan(split);
    // Am Fensterrand kann die aeusserste Bake nur nach innen beschriftet werden.
    // Ihre Linie darf dabei keine der bereits verteilten Beschriftungen schneiden.
    if (best?.placed.length !== count) {
        plan(count, 0);
        plan(0, count - 1);
    }
    if (!best?.placed.length) return;
    for (const item of group) item.text = '';
    for (const { item, position } of best.placed) Object.assign(item, position);
}

function arrangeCw(entries, levels, width, measure) {
    const ordered = entries.slice().sort((a, b) => a.x - b.x);
    for (let start = 0, end; start < ordered.length; start = end) {
        end = start + 1;
        if (ordered[start].target?.mode !== 'CW') continue;
        while (end < ordered.length && ordered[end].target?.mode === 'CW' && ordered[end].x - ordered[end - 1].x < 112) end++;
        if (end - start < 3 || end - start > 24) continue;
        let left = 2, right = width - 2;
        for (let i = 0; i < start; i++) if (ordered[i].text) left = Math.max(left, ordered[i].stop + 4);
        for (let i = end; i < ordered.length; i++) if (ordered[i].text) right = Math.min(right, ordered[i].start - 4);
        arrangeCwGroup(ordered.slice(start, end), levels, left, right, measure);
    }
}

// Ein hoeherer Verbinder darf moeglichst keinen tieferen Schriftzug schneiden.
// Beide Leserichtungen testen. Nur vollstaendige Anordnungen vergleichen,
// damit kein bereits sichtbarer Name zugunsten einer kuerzeren Linie entfaellt.
function routeLabels(rows, width) {
    if (!rows[1]?.length) return;
    // Unabhaengige Gruppen koennen gleichzeitig nach links und rechts zeigen.
    const labels = rows.flat();
    alignClusters(labels, rows.length, width);
    labels.sort((a, b) => a.start - b.start);
    let first = 0, right = -Infinity;
    for (let i = 0; i < labels.length; i++) {
        if (labels[i].start > right + 4) {
            if (i - first > 1) routeGroup(labels.slice(first, i), rows.length, labels[first].start, right);
            first = i;
        }
        right = Math.max(right, labels[i].stop);
    }
    if (labels.length - first > 1) routeGroup(labels.slice(first), rows.length, labels[first].start, right);
    for (const row of rows) row.length = 0;
    for (const item of labels) rows[item.level].push(item);
}

function routeGroup(labels, levels, left, right) {
    const crosses = (a, b) => a.level > b.level && a.x >= b.start - 1 && a.x <= b.stop + 1;
    let best = 0, layout;
    for (const a of labels) for (const b of labels) if (crosses(a, b)) best++;
    if (!best) return;
    labels.sort((a, b) => a.x - b.x);
    for (const direction of [1, -1]) {
        const placed = [];
        let total = 0;
        for (const item of direction > 0 ? labels.slice().reverse() : labels) {
            const { x, offset } = item, size = item.x2 - item.x1;
            const gap = offset === 5 ? 2 : 4;
            const neighbors = placed.filter(b => b.stop + gap >= x - size - offset && b.start - gap <= x + size + offset);
            let choice, cost = Infinity;
            for (let level = 0; level < levels && cost; level++) {
                for (const dir of [direction, -direction]) {
                    const candidate = labelPosition(x, offset, size, level, dir);
                    const { x1, x2, start, stop } = candidate;
                    if (x1 < left || x2 > right) continue;
                    let count = 0;
                    for (const b of neighbors) {
                        if (level === b.level && start < b.stop + gap && stop > b.start - gap) { count = Infinity; break; }
                        if (crosses(candidate, b) || crosses(b, candidate)) count++;
                    }
                    if (count < cost) { choice = candidate; cost = count; }
                    if (!cost) break;
                }
            }
            total += cost;
            if (total >= best) break;
            placed.push({ ...choice, item });
        }
        if (total < best) { best = total; layout = placed; }
        if (!best) break;
    }
    if (!layout) return;
    for (const { item, ...position } of layout) Object.assign(item, position);
}

// Nur die Grenzen in Hz bestimmen die Rahmenzeile. Ein eigener Durchlauf
// platziert die Texte, ohne dabei Rahmen zu verschieben oder zu entfernen.
export function dialLabels(entries, bounds, tuned, width, lanes, measure, available = lanes * rowHeight, prior = []) {
    if (!lanes) return [];

    const order = entries.map(entry => {
        const distance = Math.abs(entry.hz - tuned);
        const channel = (entry.target?.mode === 'SSTV' || entry.target?.mode === 'APRS' || entry.target?.mode === 'HFDL') &&
            channelSpan(entry.target.mode,entry.target.hz,entry.target.width);
        const fax = entry.target?.mode === 'WFAX' && wfaxSpan(entry.target.hz);
        const span = fax || channel;
        const low = span ? span.low : entry.hz - entry.width / 2;
        const high = span ? span.high : entry.rank === 6 && isFtMode(entry.name) ? ftWindowEnd(low) : entry.hz + entry.width / 2;
        const { left, right } = dialSpan(low, high, bounds, width);
        return { ...entry, low, high, left, right, x: (left + right) / 2, distance,
            active: fax ? inWfaxSpan(entry.target.hz,tuned) : channel ? inChannelSpan(channel,tuned) : tuned >= low && tuned < high, parts: captions(entry), text: '' };
    }).filter(e => e.right > e.left);
    const priority = (a, b) => b.active - a.active || b.rank - a.rank || a.distance - b.distance || a.hz - b.hz;
    order.sort((a, b) => a.low - b.low || priority(a, b));
    // Zuerst weiterhin sichtbare Traeger reservieren. Ein neuer Sender am
    // linken Rand darf die folgenden Rahmen nicht um eine Zeile verschieben.
    const saved = new Map(prior.map(item => [item.hz, item]));
    const reserved = Array.from({ length: lanes }, () => []);
    for (const entry of order) {
        const old = saved.get(entry.hz);
        const row = reserved[old?.lane];
        if (!row || row.at(-1)?.high > entry.low) continue;
        entry.lane = old.lane;
        row.push(entry);
    }
    const ends = Array(lanes).fill(-Infinity), next = Array(lanes).fill(0);
    const result = [], previous = [];
    let used = 0;
    for (const entry of order) {
        const lane = entry.lane ?? ends.findIndex((end, i) => end <= entry.low &&
            entry.high <= (reserved[i][next[i]]?.low ?? Infinity));
        if (lane < 0) continue;
        if (entry.lane != null) next[lane]++;
        ends[lane] = entry.high;
        used = Math.max(used, lane + 1);
        entry.lane = lane;
        const neighbor = previous[lane];
        entry.spacing = neighbor ? entry.x - neighbor.x : Infinity;
        if (neighbor) neighbor.spacing = Math.min(neighbor.spacing, entry.spacing);
        previous[lane] = entry;
        result.push(entry);
    }
    // Nur wirklich benoetigte Rahmenzeilen reservieren. Den Rest fuer Namen verwenden.
    if (!used) return [];
    let lineHeight = textStep;
    const cw = result.filter(item => item.target?.mode === 'CW');
    // Ein einzelner ueberlappender Kanal (z.B. SSTV neben APRS) benoetigt
    // keine zusaetzlichen Textzeilen. Den Platz der Bakenreihe ueberlassen.
    const dense = cw.length >= 3 && result.filter(item => item.lane !== cw[0].lane).length === used-1
        ? cw[0].lane : null;
    if (dense != null) {
        // Die Schrift ist 11 px hoch. Der vollstaendige Klickbereich benoetigt mindestens 14 px.
        const space = available - used * rowHeight;
        const steps = Math.min(result.length - used, Math.floor(space / 14));
        if (steps > 0) lineHeight = Math.min(textStep, Math.floor(space / steps));
    }
    const extra = Math.max(0, Math.floor((available - used * rowHeight) / lineHeight));
    const rows = Array.from({ length: used }, (_, lane) => {
        const additional = dense == null ? Math.floor(extra / used) + Number(lane < extra % used) : lane === dense ? extra : 0;
        return Array.from({ length: 1 + additional }, () => []);
    });
    // Beschriftungen koennen innerhalb einer Rahmenzeile ebenfalls zweizeilig sein.
    // Die gespeicherte Zeile gilt nur solange der Traeger im Ausschnitt bleibt.
    const pinned = new Set();
    for (const entry of result) {
        const old = saved.get(entry.hz), levels = rows[entry.lane];
        if (old?.lane !== entry.lane || !(old.level < levels.length)) continue;
        if (entry.target?.mode === 'CW' && levels.length > 2) continue;
        entry.level = old.level;
        pinned.add(entry.lane);
    }
    const retained = (a, b) => Number(b.level != null) - Number(a.level != null) || priority(a, b);
    for (const entry of result.sort(retained)) {
        const { x, lane, parts } = entry;
        const full = parts.map(p => p.name).join(', ');
        const number = /^(?:BOS |CB |K)(\d+)$/.exec(full)?.[1];
        const room = Math.min(340, Math.max(x, width - x) - 22);
        const texts = [abbreviate(full, room, measure)];
        if (number) {
            if (entry.spacing * rows[lane].length < measure(full) + 22) texts.unshift(number);
            else texts.push(number);
        }
        if (parts.length > 1) texts.push(abbreviate(full, Math.min(130, room), measure));
        for (const text of texts) {
            if (!text) continue;
            const size = Math.ceil(measure(text));
            const offset = text === number ? 5 : 18;
            const gap = text === number ? 2 : 4;
            for (const [level, row] of rows[lane].entries()) {
                if (entry.level != null && level !== entry.level) continue;
                const preferred = saved.get(entry.hz)?.dir ?? (x + offset + size > width - 2 ? -1 : 1);
                for (const dir of [preferred, -preferred]) {
                    const position = labelPosition(x, offset, size, level, dir);
                    if (position.x1 < 2 || position.x2 > width - 2) continue;
                    if (row.some(r => position.start < r.stop + gap && position.stop > r.start - gap)) continue;
                    Object.assign(entry, position, { text, offset });
                    row.push(entry);
                    break;
                }
                if (entry.text) break;
            }
            if (entry.text) break;
        }
    }
    for (const [lane, levels] of rows.entries()) {
        if (!pinned.has(lane)) routeLabels(levels, width);
        else if (levels.length <= 2) continue;
        const entries = result.filter(item => item.lane === lane);
        if (!entries.some(item => item.target?.mode === 'CW')) continue;
        arrangeCw(entries, levels.length, width, measure);
        for (const row of levels) row.length = 0;
        for (const item of entries) if (item.text) levels[item.level].push(item);
    }
    for (const item of result) wrapNames(item, rows[item.lane], measure);
    let offset = 0;
    const offsets = rows.map(row => {
        const start = offset;
        // Die zweite Rahmenzeile bleibt auch beim Ein- und Ausblenden langer Namen auf gleicher Hoehe.
        offset += rowHeight + (row.length - 1) * lineHeight;
        return start;
    });
    for (const entry of result) {
        entry.frameOffset = offsets[entry.lane];
        entry.lineHeight = lineHeight;
    }
    return result;
}

function box(ctx, x, y, w, h, radius, color, fill) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, Math.min(radius, w / 2, h / 2));
    // Nur Signalrahmen geben den Blick auf den ungedimmten Wasserfall frei.
    if (!fill) ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = fill || '#000'; ctx.fill();
    if (!fill) ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = 1; ctx.strokeStyle = color; ctx.stroke();
}

// Beide Rahmenarten verwenden dieselbe Kontur und dieselben Pixelgrenzen.
function drawFrame(ctx, left, right, y, color, fill = null, h = frameHeight) {
    const w = right - left;
    if (w < 2) {
        ctx.fillStyle = color; ctx.fillRect(left, y, w, h);
    } else {
        box(ctx, left + .5, y + .5, w - 1, h - 1, 3, color, fill);
    }
}

function drawStrip(ctx, bands, bounds, width, y, mode, hits, measure) {
    ctx.textAlign = 'center';
    const h = mode ? 15 : frameHeight;
    for (const band of bands) {
        const { left, right, before, after } = dialSpan(band.low, band.high, bounds, width);
        const w = right - left, middle = (left + right) / 2;
        const ft = isFtMode(band.name);
        const color = ft ? tunedColor : mode ? '#a4e7e0' : gold;
        const fill = ft ? '#12534e' : mode ? '#102e39' : '#302a20';
        drawFrame(ctx, left, right, y, ft ? tunedColor : mode ? '#498989' : '#b69962', fill, h);
        if (w >= 3) {
            const short = band.shortName || band.name;
            const alternatives = [band.name];
            if (band.compact) alternatives.push(band.compact);
            if (mode && band.name.includes(' / ')) alternatives.push(band.name.split(' / ')[0]);
            alternatives.push(short);
            const label = alternatives.find(s => measure(s) <= w - 5) || (mode ? '' : abbreviate(short, w - 5, measure));
            ctx.fillStyle = color;
            if (label) ctx.fillText(label, middle, y + h / 2);
            if (!mode && w > measure(label) + 52) {
                if (before) ctx.fillText('‹', left + 9, y + 8);
                if (after) ctx.fillText('›', right - 9, y + 8);
            }
        }
        hits.push({ left, right, top: y, bottom: y + h, text: band.info || band.name + '\n' + radioFrequency(band.low) + ' – ' + radioFrequency(band.high) });
    }
}

// Bei parallelen Bandzuweisungen bleibt die Betriebsartenzeile frei.
function bandSegments(bands) {
    const edges = [...new Set(bands.flatMap(b => [b.low, b.high]))].sort((a, b) => a - b);
    const result = [];
    for (let i = 1; i < edges.length; i++) {
        const low = edges[i - 1], high = edges[i];
        const active = bands.filter(b => b.low <= low && b.high >= high)
            .sort((a, b) => (a.high - a.low) - (b.high - b.low));
        if (!active.length) continue;
        // Bei konkreten Belegungen bleibt das uebergeordnete Frequenzband im Hinweis.
        const services = active.filter(b => b.group !== 'frequency');
        const labels = services.length ? services : active;
        const short = b => b.shortName || b.name;
        result.push({ low, high, name: labels.map(b => b.name).join(' . '),
            compact: labels.map(short).join(' . '), shortName: short(labels[0]),
            info: active.map(b => [
                b.name + (b.group === 'bos' && b.note ? ' · ' + t(b.note) : ''),
                radioFrequency(b.low) + ' – ' + radioFrequency(b.high), wavelengthRange(b.low, b.high)
            ].join('\n')).join('\n') });
    }
    return result;
}

// Beim Ausweichen und Kuerzen dichter Beschriftungen kommen dieselben
// Namen und Ausschnitte oft vor. Der Speicher bleibt je Zeichenflaeche begrenzt.
const measurements = new WeakMap();
function textMeasure(ctx, font) {
    const saved = measurements.get(ctx);
    if (saved?.font === font) return saved.measure;
    const widths = new Map();
    const measure = text => {
        let width = widths.get(text);
        if (width === undefined) {
            if (widths.size >= 8192) widths.clear();
            width = ctx.measureText(text).width;
            widths.set(text, width);
        }
        return width;
    };
    measurements.set(ctx,{font,measure});
    return measure;
}

export function paintDial(ctx, width, height, bounds, plan, entries, tuned, font = '500 11px system-ui, sans-serif', hovered = null, cache = {}) {
    const hits = [];
    ctx.clearRect(0, 0, width, height);
    const bands = bandSegments(plan.bands.filter(b => visible(b, bounds)));
    const modes = plan.modes.filter(b => visible(b, bounds));
    const markFrequency = () => {
        if (!(tuned >= bounds.min && tuned <= bounds.max && bounds.max > bounds.min)) return;
        const x = (tuned - bounds.min) / (bounds.max - bounds.min) * width;
        ctx.fillStyle = tunedColor + 'bf';
        ctx.fillRect(clamp(Math.floor(x), 0, width - 1), 0, 1, height);
    };
    if (!bands.length && !entries.length) { cache.labels = []; markFrequency(); return hits; }
    // Von unten immer Band, Betriebsart, Leerzeile und dann die Belegungen.
    const bandY = height - 23, modeY = bandY - 17, bottom = modeY - frameHeight;
    const lanes = clamp(Math.floor((bottom + 4) / rowHeight), 0, 3);
    ctx.font = font;
    const measure = textMeasure(ctx, font);
    const labels = cache.labels ??= dialLabels(entries, bounds, tuned, width, lanes, measure, bottom, cache.prior);
    const top = labels.reduce((y, item) => Math.min(y, bottom - item.frameOffset - rowHeight -
        ((item.level || 0) + (item.lines?.length || 1) - 1) * item.lineHeight), modes.length ? modeY : bandY);
    const glass = ctx.createLinearGradient(0, top - 8, 0, height);
    glass.addColorStop(0, '#05101c00'); glass.addColorStop(.15, '#07131e94'); glass.addColorStop(1, '#06101ba8');
    ctx.fillStyle = glass; ctx.fillRect(0, top - 8, width, height - top + 8);
    ctx.textBaseline = 'middle';
    drawStrip(ctx, bands, bounds, width, bandY, false, hits, measure);
    drawStrip(ctx, modes, bounds, width, modeY, true, hits, measure);

    ctx.textAlign = 'left';
    for (const label of labels) {
        const { left, right, x, dir, end, active, text, target } = label;
        const frameTop = bottom - label.frameOffset - frameHeight - 2;
        const highlight = !active && hovered === label.hz;
        const reported = label.parts.some(part => part.target?.hfdlActive);
        const color = active ? tunedColor : highlight ? '#4ed9c9' : reported ? '#87f79c' : gold;
        drawFrame(ctx, left, right, frameTop, color, reported ? '#21492e' : null);
        hits.push({ left, right, hover: active ? null : label.hz, top: frameTop, bottom: frameTop + frameHeight, text: label.help || targetInfo(label.details, target), target });
        if (!text) continue;
        const lineY = label.lineY = frameTop - 12 - label.level * label.lineHeight;
        ctx.strokeStyle = active || highlight ? color : label.level ? '#ffdb9199' : gold; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, frameTop);
        if (label.level) ctx.lineTo(x, lineY + 12);
        ctx.lineTo(x + dir * label.offset * .45, lineY);
        ctx.lineTo(end - 2 * dir, lineY); ctx.stroke();
    }
    markFrequency();
    // Namen zum Schluss zeichnen, damit keine Verbindungslinie die Schrift verdeckt.
    for (const item of labels) {
        if (!item.text) continue;
        const { active, x1, details } = item;
        const highlight = !active && hovered === item.hz;
        const lines = item.lines || [item];
        for (const [index, { text, parts }] of lines.entries()) {
            const lineY = item.lineY - (lines.length - 1 - index) * item.lineHeight;
            const x2 = item.lines ? x1 + measure(text) : item.x2;
            ctx.fillStyle = highlight ? '#153b42' : '#07131ee6';
            ctx.fillRect(x1 - 1, lineY - 7, x2 - x1 + 2, 14);
            ctx.fillStyle = active ? tunedColor : highlight ? '#50e0cb' : paper;
            ctx.fillText(text, x1, lineY);
            let start = x1, prefix = '';
            for (let i = 0; i < parts.length && start < x2; i++) {
                if (parts[i].target?.hfdlActive && parts[i].name.startsWith('●') && text.startsWith(prefix+'●')) {
                    ctx.fillStyle = '#87f79c';
                    ctx.fillText('●', start, lineY);
                }
                prefix += parts[i].name + ', ';
                const stop = i === parts.length - 1 || !text.startsWith(prefix) ? x2 : x1 + measure(prefix);
                hits.push({ left: start, right: stop, hover: active ? null : item.hz, top: lineY - 7, bottom: lineY + 7, text: parts[i].target.help || item.help || targetInfo(details, parts[i].target), target: parts[i].target });
                start = stop;
            }
        }
    }
    return hits;
}

// Auch eine lokal entpackte index.html kann das Datenpaket ohne fetch(file:) laden.
// Nur die fuer die aktuelle Locatorflaeche benoetigten Profile entpacken.
const packages = new Map();
let currentCountry, currentData;
export function loadCountryData(key) {
    if (key === currentCountry) return currentData;
    currentCountry = key;
    const codes = key.split(',').filter(code => europe.includes(code));
    currentData = Promise.all(codes.map(loadProfile))
        .then(rows => rows.length > 1 ? rows : rows[0] || null)
        .catch(error => { if (key === currentCountry) currentCountry = null; throw error; });
    return currentData;
}

function loadProfile(country) {
    const id = country === 'DE' ? 'DE' : 'EU';
    const name = 'radio-dial-' + id.toLowerCase() + '.js';
    if (!packages.has(id)) packages.set(id, new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const version = document.getElementById('app-version').textContent;
        const embedded = document.getElementById(name);
        script.src = embedded ? 'data:text/javascript;charset=utf-8;base64,' + embedded.textContent
            : './assets/' + name + '?v=' + encodeURIComponent(version);
        script.onload = () => {
            const data = window['OpenSDRDial' + id];
            delete window['OpenSDRDial' + id]; script.remove();
            if (data) resolve(data); else reject(new Error(name));
        };
        script.onerror = () => { script.remove(); reject(new Error(name)); };
        document.head.append(script);
    }).catch(error => { packages.delete(id); throw error; }));
    return packages.get(id).then(data => id === 'DE' ? data : { country, ...JSON.parse(data[country]) });
}

export function initRadioDial({ canvas, waterfall, toggle, search, read, load = loadCountryData }) {
    let source, spots, index, profile, plan, data, loading, failed = false;
    let hovered = null, paintedHover = null, cache = {};
    let hits = [], frame = 0, signature, width, height, plotHeight;
    function refresh(immediate = false) {
        if (!toggle.checked) {
            if (frame) cancelWorkspaceFrame(frame);
            if (canvas.hidden && !frame && !signature) return;
            waterfall.classList?.remove('dial-target');
            hovered = paintedHover = null; cache = {};
            frame = 0; canvas.hidden = true; hits = []; canvas.width = 0;
            loading = data = source = spots = index = plan = profile = signature = null;
            failed = false;
            return;
        }
        // In der laufenden Abstimm-Animation bereits im selben Bild zeichnen.
        if (immediate === true) {
            if (frame) cancelWorkspaceFrame(frame);
            paint();
        } else if (!frame) frame = workspaceFrame(paint);
    }
    function paint() {
        frame = 0;
        const state = read();
        const { bounds, hz, region, country, stations, favorites, live, demo } = state;
        canvas.hidden = false;
        width = waterfall.clientWidth; plotHeight = waterfall.clientHeight; height = canvas.clientHeight;
        if (!width || !height || !(bounds.max > bounds.min)) { signature = null; hits = []; return; }
        const areaKey = (state.coverage || state.areas)?.join(',') || country;
        const planKey = [region, country, state.areas, areaKey].join('/');
        if (profile !== planKey) {
            profile = planKey; plan = dialPlan(region, country);
            data = loading = null; failed = false;
        }
        if (needsCountryData(country, bounds) && !data && !failed && !loading) {
            const request = loading = load(areaKey);
            request.then(result => {
                const current = read();
                if (loading === request && toggle.checked && ((current.coverage || current.areas)?.join(',') || current.country) === areaKey) {
                    data = result; signature = null; refresh();
                }
            }).catch(error => {
                if (loading === request) failed = true;
                console.warn('[OpenSDR] Radioskala', country, error);
            }).finally(() => { if (loading === request) loading = null; });
        }
        const now = state.now ?? new Date(), ratio = Math.min(canvas.ownerDocument?.defaultView?.devicePixelRatio || window.devicePixelRatio || 1, 3);
        const key = [bounds.min, bounds.max, hz, width, height, plotHeight, ratio, profile, state.range?.lat, state.range?.lon, state.range?.km,
            state.center?.lat, state.center?.lon, state.currentOnly !== false, Math.floor(now.getTime() / 60000),
            ibpFrequencies.some(f => bounds.min <= f && f <= bounds.max) ? ibpSlot(now) : '',
            state.hfdlActivity?.revision, demo, live?.name, live?.mode, live?.width, search.value, JSON.stringify(favorites)].join('/');
        let changed = signature !== key || source !== stations;
        if (!changed && spots !== state.spots) {
            // Der gemeinsame Feed liefert auch beim Ablauf eines einzigen Spots
            // eine neue Liste. Nur Aenderungen im sichtbaren Fenster neu zeichnen.
            const visibleSpots = rows => JSON.stringify(stationWindow(rows || [], bounds));
            changed = visibleSpots(spots) !== visibleSpots(state.spots);
        }
        spots = state.spots;
        if (changed) cache = { prior: cache.labels };
        else if (hovered === paintedHover) return;
        paintedHover = hovered;
        if (source !== stations) { source = stations; index = stationIndex(stations); }
        signature = key;
        const w = Math.round(width * ratio), h = Math.round(height * ratio);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
        const entries = cache.entries ??= dialEntries({ ...state, ...bounds, plan, index, data, query: search.value, now });
        const font = typeof getComputedStyle === 'function' ? getComputedStyle(canvas).font : undefined;
        hits = paintDial(ctx, width, height, bounds, plan, entries, hz, font, hovered, cache);
    }
    waterfall.addEventListener?.('contextmenu', event => {
        if (!hits.length) return;
        const rect = waterfall.getBoundingClientRect();
        if (!hit((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height)?.target) return;
        event.preventDefault();
        event.stopImmediatePropagation();
    });
    toggle.addEventListener('change', refresh);
    new ResizeObserver(refresh).observe(waterfall);
    refresh();
    function hit(x, y) {
        const px = x * width, py = height - (1 - y) * plotHeight;
        return hits.find(h => px >= h.left && px <= h.right && py >= h.top && py <= h.bottom);
    }
    function hover(item) {
        const next = item?.hover ?? null;
        waterfall.classList?.toggle('dial-target', !!item?.target);
        if (hovered === next) return;
        hovered = next;
        refresh();
    }
    return {
        refresh,
        leave: () => hover(null),
        target: (x, y) => hit(x, y)?.target,
        detail(x, y) {
            const item = hit(x, y);
            hover(item);
            return item?.text;
        }
    };
}
