import { dialEntries, dialPlan, stationIndex } from './radio-dial-data.js';
import { locale } from './i18n.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const visible = (band, bounds) => band.low < bounds.max && band.high > bounds.min;
const frequency = new Intl.NumberFormat(locale, { minimumFractionDigits: 3, maximumFractionDigits: 6 });
const mhz = hz => frequency.format(hz / 1e6) + ' MHz';
const gold = '#ffdb91', paper = '#fff1cb', tunedColor = '#78ffe1';

export function needsGermanData(country, bounds) {
    return country === 'DE' && [[87500000, 108000000], [118000000, 137000000], [156000000, 162050000]]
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
    let shortened = text;
    while (shortened && measure(shortened + '…') > room) shortened = shortened.slice(0, -1);
    return shortened.trimEnd() + '…';
}

const frameHeight = 18, rowHeight = 41;

// Gleichwellen bekommen einen Rahmen. Bei unterschiedlichen Zielen kann auch
// direkt auf den betreffenden Namen geklickt werden.
function captions(entry) {
    const choices = entry.choices || [entry];
    const names = new Set();
    const parts = [];
    for (const choice of choices) {
        if (names.has(choice.name)) continue;
        names.add(choice.name);
        const name = parts.length && /^K\d\d · /.test(choice.name) ? choice.name.slice(6) : choice.name;
        parts.push({ name, target: choice.target });
    }
    return parts;
}

// Nur die Grenzen in Hz bestimmen die Rahmenzeile. Ein eigener Durchlauf
// platziert die Texte, ohne dabei Rahmen zu verschieben oder zu entfernen.
export function dialLabels(entries, bounds, tuned, width, lanes, measure) {
    if (!lanes) return [];
    const rows = Array.from({ length: lanes }, () => []);
    const order = entries.map(entry => {
        const distance = Math.abs(entry.hz - tuned);
        const low = entry.hz - entry.width / 2, high = entry.hz + entry.width / 2;
        const { left, right } = dialSpan(low, high, bounds, width);
        return { ...entry, low, high, left, right, x: (left + right) / 2, distance,
            active: tuned >= low && tuned < high, parts: captions(entry), text: '' };
    }).filter(e => e.right > e.left);
    const priority = (a, b) => b.active - a.active || b.rank - a.rank || a.distance - b.distance || a.hz - b.hz;
    const ends = rows.map(() => -Infinity);
    const result = [];
    for (const entry of order.sort((a, b) => a.low - b.low || priority(a, b))) {
        const lane = ends.findIndex(end => end <= entry.low);
        if (lane < 0) continue;
        ends[lane] = entry.high;
        entry.lane = lane;
        result.push(entry);
    }
    for (const entry of result.sort(priority)) {
        const { x, lane, parts } = entry;
        const row = rows[lane];
        const full = parts.map(p => p.name).join(', ');
        const number = /^(?:BOS |CB |K)(\d+)$/.exec(full)?.[1];
        const room = Math.min(340, Math.max(x, width - x) - 22);
        const texts = [abbreviate(full, room, measure)];
        if (number) texts.push(number);
        if (parts.length > 1) texts.push(abbreviate(full, Math.min(130, room), measure));
        for (const text of texts) {
            if (!text) continue;
            const size = Math.ceil(measure(text));
            const offset = text === number ? 9 : 18;
            for (const dir of x > width * .78 ? [-1, 1] : [1, -1]) {
                const end = x + dir * offset, x1 = dir > 0 ? end : end - size, x2 = x1 + size;
                if (x1 < 2 || x2 > width - 2) continue;
                const start = Math.min(x, x1), stop = Math.max(x, x2);
                if (row.some(r => start < r.stop + 4 && stop > r.start - 4)) continue;
                Object.assign(entry, { dir, text, x1, x2, end, start, stop, offset });
                row.push(entry);
                break;
            }
            if (entry.text) break;
        }
    }
    return result;
}

function box(ctx, x, y, w, h, radius, color, fill) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, Math.min(radius, w / 2, h / 2));
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    ctx.lineWidth = 1; ctx.strokeStyle = color; ctx.stroke();
}

function drawStrip(ctx, bands, bounds, width, y, mode, hits) {
    ctx.textAlign = 'center';
    const h = mode ? 15 : frameHeight, measure = s => ctx.measureText(s).width;
    for (const band of bands) {
        const { left, right, before, after } = dialSpan(band.low, band.high, bounds, width);
        const w = right - left, middle = (left + right) / 2;
        const ft8 = band.name === 'FT8';
        const color = ft8 ? tunedColor : mode ? '#a4e7e0' : gold;
        if (w < 3) {
            ctx.fillStyle = color; ctx.fillRect(left, y, Math.max(1, w), h);
        } else {
            box(ctx, left + .5, y + .5, w - 1, h - 1, 3, mode ? '#498989' : '#b69962', ft8 ? '#12534e' : mode ? '#102e39ef' : '#302a20e8');
            const short = band.name.split(' · ')[0];
            const alternatives = [band.name];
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
        const active = bands.filter(b => b.low <= low && b.high >= high);
        if (active.length) result.push({ low, high, group: active[0].group, name: active.map(b => b.name).join(', '),
            info: active.map(b => b.name + '\n' + mhz(b.low) + ' – ' + mhz(b.high)).join('\n') });
    }
    return result;
}

export function paintDial(ctx, width, height, bounds, plan, entries, tuned, font = '500 11px system-ui, sans-serif') {
    const hits = [];
    ctx.clearRect(0, 0, width, height);
    const bands = bandSegments(plan.bands.filter(b => visible(b, bounds)));
    const modes = plan.modes.filter(b => visible(b, bounds));
    if (!bands.length && !entries.length) return hits;
    // Von unten immer Band, Betriebsart, Leerzeile und dann die Belegungen.
    const bandY = height - 23, modeY = bandY - 17, bottom = modeY - frameHeight;
    const lanes = clamp(Math.floor((bottom + 4) / rowHeight), 0, 3);
    ctx.font = font;
    const measure = text => ctx.measureText(text).width;
    const labels = dialLabels(entries, bounds, tuned, width, lanes, measure);
    const used = labels.reduce((count, label) => Math.max(count, label.lane + 1), 0);
    const top = used ? bottom - used * rowHeight : modes.length ? modeY : bandY;
    const glass = ctx.createLinearGradient(0, top - 8, 0, height);
    glass.addColorStop(0, '#05101c00'); glass.addColorStop(.15, '#07131e94'); glass.addColorStop(1, '#06101ba8');
    ctx.fillStyle = glass; ctx.fillRect(0, top - 8, width, height - top + 8);
    ctx.textBaseline = 'middle';
    drawStrip(ctx, bands, bounds, width, bandY, false, hits);
    drawStrip(ctx, modes, bounds, width, modeY, true, hits);

    ctx.textAlign = 'left';
    for (const label of labels) {
        const { left, right, x, x1, x2, dir, lane, end, active, details, text, target, parts } = label;
        const frameTop = bottom - lane * rowHeight - frameHeight - 2;
        const lineY = frameTop - 12, color = active ? tunedColor : gold;
        const tip = details.join('\n');
        const w = right - left;
        // Auch schmale Kanaele behalten ihre reale Breite, ohne kuenstliche Ueberlappung.
        if (w >= 2) box(ctx, left + .5, frameTop + .5, w - 1, frameHeight - 1, 3, color);
        else { ctx.fillStyle = color; ctx.fillRect(left, frameTop, w * .7, frameHeight); }
        hits.push({ left, right, top: frameTop, bottom: frameTop + frameHeight, text: tip, target });
        if (!text) continue;
        ctx.shadowBlur = 3; ctx.shadowColor = '#000';
        ctx.strokeStyle = color; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, frameTop); ctx.lineTo(x + dir * label.offset * .45, lineY);
        ctx.lineTo(end - 2 * dir, lineY); ctx.stroke();
        ctx.fillStyle = active ? tunedColor : paper;
        ctx.fillText(text, x1, lineY);
        ctx.shadowBlur = 0;
        let start = x1, prefix = '';
        for (let i = 0; i < parts.length && start < x2; i++) {
            prefix += parts[i].name + ', ';
            const stop = i === parts.length - 1 || !text.startsWith(prefix) ? x2 : x1 + measure(prefix);
            hits.push({ left: start, right: stop, top: lineY - 7, bottom: lineY + 7, text: tip, target: parts[i].target });
            start = stop;
        }
    }
    return hits;
}

// Auch eine lokal entpackte index.html kann das Datenpaket ohne fetch(file:) laden.
function loadGermanData() {
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const version = document.getElementById('app-version').textContent;
        script.src = './assets/radio-dial-de.js?v=' + encodeURIComponent(version);
        script.onload = () => {
            const data = window.OpenSDRDialDE;
            delete window.OpenSDRDialDE; script.remove();
            if (data) resolve(data); else reject(new Error('radio-dial-de.js'));
        };
        script.onerror = () => { script.remove(); reject(new Error(script.src)); };
        document.head.append(script);
    });
}

export function initRadioDial({ canvas, waterfall, toggle, search, read, load = loadGermanData }) {
    let source, index, profile, plan, data, loading = false, failed = false;
    let hits = [], frame = 0, signature, width, height, plotHeight;
    function refresh() {
        if (search.hidden === toggle.checked) search.hidden = !toggle.checked;
        if (!toggle.checked) {
            if (frame) cancelAnimationFrame(frame);
            if (canvas.hidden && !frame && !signature) return;
            waterfall.classList?.remove('dial-target');
            frame = 0; canvas.hidden = true; hits = []; canvas.width = 0;
            data = source = index = plan = profile = signature = null;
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
        if (profile !== region + country) {
            profile = region + country; plan = dialPlan(region, country);
            if (country !== 'DE') data = null;
        }
        if (needsGermanData(country, bounds) && !data && !failed && !loading) {
            loading = true;
            load().then(result => {
                if (toggle.checked && read().country === 'DE') { data = result; signature = null; refresh(); }
            }).catch(error => {
                failed = true; console.warn('[OpenSDR] Radioskala DE', error);
            }).finally(() => { loading = false; });
        }
        const now = new Date(), ratio = Math.min(window.devicePixelRatio || 1, 3);
        const key = [bounds.min, bounds.max, hz, width, height, plotHeight, ratio, profile, Math.floor(now.getTime() / 60000),
            demo, live?.name, live?.mode, live?.width, search.value, JSON.stringify(favorites)].join('/');
        if (signature === key && source === stations) return;
        if (source !== stations) { source = stations; index = stationIndex(stations); }
        signature = key;
        const w = Math.round(width * ratio), h = Math.round(height * ratio);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
        const entries = dialEntries({ ...state, ...bounds, plan, index, data, query: search.value, now });
        const font = typeof getComputedStyle === 'function' ? getComputedStyle(canvas).font : undefined;
        hits = paintDial(ctx, width, height, bounds, plan, entries, hz, font);
    }
    toggle.addEventListener('change', refresh);
    search.addEventListener('input', refresh);
    new ResizeObserver(refresh).observe(waterfall);
    refresh();
    function hit(x, y) {
        const px = x * width, py = height - (1 - y) * plotHeight;
        return hits.find(h => px >= h.left && px <= h.right && py >= h.top && py <= h.bottom);
    }
    return {
        refresh,
        target: (x, y) => hit(x, y)?.target,
        detail(x, y) {
            const item = hit(x, y);
            waterfall.classList?.toggle('dial-target', !!item?.target);
            return item?.text;
        }
    };
}
