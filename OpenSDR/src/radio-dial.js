import { dialEntries, dialPlan, stationIndex } from './radio-dial-data.js';
import { europe } from './band-plans.js';
import { locale, t } from './i18n.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const visible = (band, bounds) => band.low < bounds.max && band.high > bounds.min;
const frequency = new Intl.NumberFormat(locale, { minimumFractionDigits: 3, maximumFractionDigits: 6 });
const mhz = hz => frequency.format(hz / 1e6) + ' MHz';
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

export function dialMode(mode) {
    return mode === 'NBFM' ? 'NFM' : mode === 'WBFM' ? 'WFM' : mode || t('Betriebsart unverändert');
}

function targetInfo(details, target) {
    return [...details, '', mhz(target.hz) + ' · ' + dialMode(target.mode)].join('\n');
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
        parts.push({ name, target: choice.target });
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
export function dialLabels(entries, bounds, tuned, width, lanes, measure, available = lanes * rowHeight) {
    if (!lanes) return [];

    const order = entries.map(entry => {
        const distance = Math.abs(entry.hz - tuned);
        const low = entry.hz - entry.width / 2, high = entry.hz + entry.width / 2;
        const { left, right } = dialSpan(low, high, bounds, width);
        return { ...entry, low, high, left, right, x: (left + right) / 2, distance,
            active: tuned >= low && tuned < high, parts: captions(entry), text: '' };
    }).filter(e => e.right > e.left);
    const priority = (a, b) => b.active - a.active || b.rank - a.rank || a.distance - b.distance || a.hz - b.hz;
    const ends = Array(lanes).fill(-Infinity);
    const result = [], previous = [];
    for (const entry of order.sort((a, b) => a.low - b.low || priority(a, b))) {
        const lane = ends.findIndex(end => end <= entry.low);
        if (lane < 0) continue;
        ends[lane] = entry.high;
        entry.lane = lane;
        const neighbor = previous[lane];
        entry.spacing = neighbor ? entry.x - neighbor.x : Infinity;
        if (neighbor) neighbor.spacing = Math.min(neighbor.spacing, entry.spacing);
        previous[lane] = entry;
        result.push(entry);
    }
    // Nur wirklich benoetigte Rahmenzeilen reservieren. Den Rest fuer Namen verwenden.
    const used = ends.filter(end => end > -Infinity).length;
    if (!used) return [];
    const extra = Math.max(0, Math.floor((available - used * rowHeight) / textStep));
    const rows = Array.from({ length: used }, (_, lane) =>
        Array.from({ length: 1 + Math.floor(extra / used) + Number(lane < extra % used) }, () => []));
    for (const entry of result.sort(priority)) {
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
                for (const dir of x + offset + size > width - 2 ? [-1, 1] : [1, -1]) {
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
    for (const lane of rows) routeLabels(lane, width);
    for (const item of result) wrapNames(item, rows[item.lane], measure);
    let offset = 0;
    const offsets = rows.map(row => {
        const start = offset;
        offset += rowHeight + Math.max(0, row.findLastIndex(r => r.length)) * textStep;
        return start;
    });
    for (const entry of result) entry.frameOffset = offsets[entry.lane];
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

function drawStrip(ctx, bands, bounds, width, y, mode, hits) {
    ctx.textAlign = 'center';
    const h = mode ? 15 : frameHeight, measure = s => ctx.measureText(s).width;
    for (const band of bands) {
        const { left, right, before, after } = dialSpan(band.low, band.high, bounds, width);
        const w = right - left, middle = (left + right) / 2;
        const ft8 = band.name === 'FT8';
        const color = ft8 ? tunedColor : mode ? '#a4e7e0' : gold;
        const fill = ft8 ? '#12534e' : mode ? '#102e39' : '#302a20';
        drawFrame(ctx, left, right, y, ft8 ? tunedColor : mode ? '#498989' : '#b69962', fill, h);
        if (w >= 3) {
            const short = band.name.split(' · ')[0];
            const alternatives = [band.name];
            if (band.compact && band.name.includes(', ')) alternatives.push(band.compact);
            if (band.group === 'ham') alternatives.push(short + ' · HAM');
            if (band.group === 'sw') alternatives.push(short + ' · AM');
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
        hits.push({ left, right, top: y, bottom: y + h, text: band.info || band.name + '\n' + mhz(band.low) + ' – ' + mhz(band.high) });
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
        if (active.length) result.push({ low, high, group: active[0].group, name: active.map(b => b.name).join(', '),
            compact: active.map(b => b.name.split(' · ')[0]).join(', '),
            info: active.map(b => b.name + (b.group === 'bos' && b.note ? ' · ' + t(b.note) : '') + '\n' + mhz(b.low) + ' – ' + mhz(b.high)).join('\n') });
    }
    return result;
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
    if (!bands.length && !entries.length) { markFrequency(); return hits; }
    // Von unten immer Band, Betriebsart, Leerzeile und dann die Belegungen.
    const bandY = height - 23, modeY = bandY - 17, bottom = modeY - frameHeight;
    const lanes = clamp(Math.floor((bottom + 4) / rowHeight), 0, 3);
    ctx.font = font;
    const measure = text => ctx.measureText(text).width;
    const labels = cache.labels ??= dialLabels(entries, bounds, tuned, width, lanes, measure, bottom);
    const top = labels.reduce((y, item) => Math.min(y, bottom - item.frameOffset - rowHeight -
        ((item.level || 0) + (item.lines?.length || 1) - 1) * textStep), modes.length ? modeY : bandY);
    const glass = ctx.createLinearGradient(0, top - 8, 0, height);
    glass.addColorStop(0, '#05101c00'); glass.addColorStop(.15, '#07131e94'); glass.addColorStop(1, '#06101ba8');
    ctx.fillStyle = glass; ctx.fillRect(0, top - 8, width, height - top + 8);
    ctx.textBaseline = 'middle';
    drawStrip(ctx, bands, bounds, width, bandY, false, hits);
    drawStrip(ctx, modes, bounds, width, modeY, true, hits);

    ctx.textAlign = 'left';
    for (const label of labels) {
        const { left, right, x, dir, end, active, text, target } = label;
        const frameTop = bottom - label.frameOffset - frameHeight - 2;
        const highlight = !active && hovered === label.hz;
        const color = active ? tunedColor : highlight ? '#4ed9c9' : gold;
        drawFrame(ctx, left, right, frameTop, color);
        hits.push({ left, right, hover: active ? null : label.hz, top: frameTop, bottom: frameTop + frameHeight, text: targetInfo(label.details, target), target });
        if (!text) continue;
        const lineY = label.lineY = frameTop - 12 - label.level * textStep;
        ctx.strokeStyle = active || highlight ? color : label.level ? '#ffdb9199' : gold; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, frameTop);
        if (label.level) ctx.lineTo(x, lineY + 12);
        ctx.lineTo(x + dir * label.offset * .45, lineY);
        ctx.lineTo(end - 2 * dir, lineY); ctx.stroke();
    }
    // Namen zum Schluss zeichnen, damit keine Verbindungslinie die Schrift verdeckt.
    for (const item of labels) {
        if (!item.text) continue;
        const { active, x1, details } = item;
        const highlight = !active && hovered === item.hz;
        const lines = item.lines || [item];
        for (const [index, { text, parts }] of lines.entries()) {
            const lineY = item.lineY - (lines.length - 1 - index) * textStep;
            const x2 = item.lines ? x1 + measure(text) : item.x2;
            ctx.fillStyle = highlight ? '#153b42' : '#07131ee6';
            ctx.fillRect(x1 - 1, lineY - 7, x2 - x1 + 2, 14);
            ctx.fillStyle = active ? tunedColor : highlight ? '#50e0cb' : paper;
            ctx.fillText(text, x1, lineY);
            let start = x1, prefix = '';
            for (let i = 0; i < parts.length && start < x2; i++) {
                prefix += parts[i].name + ', ';
                const stop = i === parts.length - 1 || !text.startsWith(prefix) ? x2 : x1 + measure(prefix);
                hits.push({ left: start, right: stop, hover: active ? null : item.hz, top: lineY - 7, bottom: lineY + 7, text: targetInfo(details, parts[i].target), target: parts[i].target });
                start = stop;
            }
        }
    }
    markFrequency();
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
    let source, index, profile, plan, data, loading, failed = false;
    let hovered = null, paintedHover = null, cache = {};
    let hits = [], frame = 0, signature, width, height, plotHeight;
    function refresh() {
        if (search.hidden === toggle.checked) search.hidden = !toggle.checked;
        if (!toggle.checked) {
            if (frame) cancelAnimationFrame(frame);
            if (canvas.hidden && !frame && !signature) return;
            waterfall.classList?.remove('dial-target');
            hovered = paintedHover = null; cache = {};
            frame = 0; canvas.hidden = true; hits = []; canvas.width = 0;
            loading = data = source = index = plan = profile = signature = null;
            failed = false;
            return;
        }
        if (!frame) frame = requestAnimationFrame(paint);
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
        const now = state.now ?? new Date(), ratio = Math.min(window.devicePixelRatio || 1, 3);
        const key = [bounds.min, bounds.max, hz, width, height, plotHeight, ratio, profile, state.range?.lat, state.range?.lon, state.range?.km,
            state.center?.lat, state.center?.lon, state.currentOnly === false ? 'all' : Math.floor(now.getTime() / 60000),
            demo, live?.name, live?.mode, live?.width, search.value, JSON.stringify(favorites)].join('/');
        if (signature !== key || source !== stations) cache = {};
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
    search.addEventListener('input', refresh);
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
