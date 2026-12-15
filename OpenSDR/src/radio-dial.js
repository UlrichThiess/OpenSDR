import { dialEntries, dialPlan, stationIndex } from './radio-dial-data.js';
import { locale, t } from './i18n.js';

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

// An der Hoehe der oberen Beschriftung darf die laengere Linie
// weder den Text noch die kurze Zuleitung der anderen Station schneiden.
function crosses(longer, shorter) {
    const y = 12 + shorter.lane * 17;
    const atRow = longer.x + longer.dir * (8 + longer.lane * 5) * y / (12 + longer.lane * 17);
    return longer.x < shorter.x ? atRow >= shorter.start - 4 : atRow <= shorter.stop + 4;
}

// Eine Beschriftung belegt einschliesslich Zuleitung genau eine Zeile.
// Kanalmitten und das abgestimmte Signal haben bei Platzmangel Vorrang.
export function dialLabels(entries, bounds, tuned, width, lanes, measure) {
    const rows = Array.from({ length: lanes }, () => []), result = [];
    const scale = width / (bounds.max - bounds.min);
    const order = entries.map(entry => {
        const distance = Math.abs(entry.hz - tuned);
        const active = distance <= entry.width / 2;
        return { ...entry, active, distance, x: (entry.hz - bounds.min) * scale };
    }).sort((a, b) => b.active - a.active || b.rank - a.rank || a.distance - b.distance || a.hz - b.hz);
    for (const entry of order) {
        const { x, details, name } = entry;
        const frameWidth = Math.max(5, entry.width * scale);
        const left = Math.max(1, x - frameWidth / 2), right = Math.min(width - 1, x + frameWidth / 2);
        if (result.some(other => left < other.right + 2 && right > other.left - 2)) continue;
        const extra = details.length > 1 ? ' +' + (details.length - 1) : '';
        const short = abbreviate(name, Math.min(150, width * .44) - measure(extra), measure);
        if (!short) continue;
        const text = short + extra, size = Math.ceil(measure(text));
        let placed = false;
        for (let lane = 0; lane < lanes && !placed; lane++) {
            for (const dir of x > width * .78 ? [-1, 1] : [1, -1]) {
                const end = x + dir * (18 + lane * 5), x1 = dir > 0 ? end : end - size, x2 = x1 + size;
                if (x1 < 3 || x2 > width - 3) continue;
                const start = Math.min(x, x1), stop = Math.max(x, x2);
                if (rows[lane].some(r => start < r.stop + 9 && stop > r.start - 9)) continue;
                const label = { ...entry, left, right, dir, lane, text, x1, x2, end, start, stop };
                if (result.some(r => r.lane < lane ? crosses(label, r) : r.lane > lane && crosses(r, label))) continue;
                rows[lane].push(label);
                result.push(label);
                placed = true;
                break;
            }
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
    ctx.font = mode ? '600 10px system-ui' : '600 11px system-ui';
    ctx.textAlign = 'center';
    const h = mode ? 15 : 18, measure = s => ctx.measureText(s).width;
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
        hits.push({ left, right, top: y, bottom: y + h, text: band.name + '\n' + mhz(band.low) + ' – ' + mhz(band.high) });
    }
}

export function paintDial(ctx, width, height, bounds, plan, entries, tuned, plotHeight = height) {
    const hits = [];
    ctx.clearRect(0, 0, width, height);
    const bands = plan.bands.filter(b => visible(b, bounds));
    const modes = plan.modes.filter(b => visible(b, bounds));
    if (!bands.length && !entries.length) return hits;
    // Bei ueberlappenden Zuweisungen (z.B. 70 cm / LPD) eine zweite Zeile reservieren.
    const primary = [], secondary = [];
    for (const band of bands.sort((a, b) => (a.group === 'air' && a.id === 'air-uhf') - (b.group === 'air' && b.id === 'air-uhf'))) {
        const row = primary.some(b => visible(b, { min: band.low, max: band.high })) ? secondary : primary;
        if (!row.some(b => visible(b, { min: band.low, max: band.high }))) row.push(band);
    }
    let y = height - 3;
    const stripHeight = (primary.length ? 20 : 0) + (modes.length ? 17 : 0) + (secondary.length && height >= 85 ? 20 : 0);
    const lanes = clamp(Math.floor((y - stripHeight - 15) / 17), 0, 3);
    const top = Math.max(1, y - stripHeight - (entries.length && lanes ? 15 + lanes * 17 : 0));
    const glass = ctx.createLinearGradient(0, top - 8, 0, height);
    glass.addColorStop(0, '#05101c00'); glass.addColorStop(.38, '#07131edb'); glass.addColorStop(1, '#06101bee');
    ctx.fillStyle = glass; ctx.fillRect(0, top - 8, width, height - top + 8);
    ctx.textBaseline = 'middle';
    if (primary.length) drawStrip(ctx, primary, bounds, width, y -= 20, false, hits);
    if (secondary.length && height >= 85) drawStrip(ctx, secondary, bounds, width, y -= 20, false, hits);
    if (modes.length) drawStrip(ctx, modes, bounds, width, y -= 17, true, hits);

    ctx.font = '600 11px system-ui'; ctx.textAlign = 'left';
    const labels = dialLabels(entries, bounds, tuned, width, lanes, text => ctx.measureText(text).width);
    const limit = clamp(Math.floor((plotHeight - 20) / 17) - 4, 1, 5);
    for (const label of labels) {
        const { left, right, x, x1, x2, dir, lane, end, active, details, text } = label;
        const lineY = top + 21 + lane * 17, color = active ? tunedColor : gold;
        // Das Signalfenster bleibt transparent, auch bei hoher Wasserfallhelligkeit.
        ctx.shadowBlur = 3; ctx.shadowColor = '#000';
        box(ctx, left, top, right - left, 9, 3, color);
        ctx.beginPath(); ctx.moveTo(x, top + 9); ctx.lineTo(end - 10 * dir, lineY);
        ctx.lineTo(end - 3 * dir, lineY); ctx.stroke();
        ctx.fillStyle = active ? tunedColor : paper;
        ctx.fillText(text, x1, lineY);
        ctx.shadowBlur = 0;
        const tip = [t('Radioskala') + ' · ' + mhz(label.hz), ...details.slice(0, limit)].join('\n') + (details.length > limit ? '  +' + (details.length - limit) : '');
        hits.push({ left, right, top: top - 2, bottom: top + 10, text: tip });
        hits.push({ left: x1, right: x2, top: lineY - 7, bottom: lineY + 7, text: tip });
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
            demo, live?.name, live?.width, search.value, JSON.stringify(favorites)].join('/');
        if (signature === key && source === stations) return;
        if (source !== stations) { source = stations; index = stationIndex(stations); }
        signature = key;
        const w = Math.round(width * ratio), h = Math.round(height * ratio);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
        const entries = dialEntries({ ...state, ...bounds, plan, index, data, query: search.value, now });
        hits = paintDial(ctx, width, height, bounds, plan, entries, hz, plotHeight);
    }
    toggle.addEventListener('change', refresh);
    search.addEventListener('input', refresh);
    new ResizeObserver(refresh).observe(waterfall);
    refresh();
    return {
        refresh,
        detail(x, y) {
            const px = x * width, py = height - (1 - y) * plotHeight;
            return hits.find(h => px >= h.left && px <= h.right && py >= h.top && py <= h.bottom)?.text;
        }
    };
}
