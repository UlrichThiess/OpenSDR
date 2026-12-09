import { t, locale } from './i18n.js';
import { normalizeAudioFilter, audioFilterSections, filterResponseDb, filterBandEdges, filterBandwidthAt, clampFilter as clamp, maxAudioFilters } from './audio-filter.js';
import { audioFrequencyPosition, audioFrequencyTicks } from './audio-frequency.js';
import { wirePointerDrag } from './pointer-drag.js';

const dbBottom = -108;

export function initAudioFilterView({ initial, getBounds, onChange }) {
    const $ = id => document.getElementById(`audio-filter-${id}`);
    const graph = $('graph'), canvas = $('canvas'), handles = $('handles'), menu = $('menu'), button = $('button'), toggle = $('toggle');
    const gainAxis = $('output'), gainValue = $('output-value'), gainField = $('output-gain'), scaleTicks = $('ticks');
    const fields = Object.fromEntries(['selection', 'frequency', 'bandwidth', 'gain', 'slope', 'attenuation', 'enabled'].map(key => [key, $(key)]));
    const nodes = new Map(), format = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
    let config = normalizeAudioFilter(initial), selected = 'highpass', drag = null, signature = '', menuPoint, menuAnchor;
    const band = key => key === 'highpass' || key === 'lowpass' ? config[key] : config.bands.find(row => String(row.id) === key);
    const rows = () => [{ key: 'highpass', label: 'HP', name: t('Hochpass'), type: 'highpass', value: config.highpass },
        { key: 'lowpass', label: t('TP'), name: t('Tiefpass'), type: 'lowpass', value: config.lowpass },
        ...config.bands.map(row => {
            const label = `${row.type === 'notch' ? 'N' : 'P'}${config.bands.filter(other => other.type === row.type).indexOf(row) + 1}`;
            return { key: String(row.id), label, name: `${row.type === 'notch' ? 'Notch' : 'Peak'} ${label.slice(1)}`, type: row.type, value: row };
        })];
    const metrics = () => {
        const rect = graph.getBoundingClientRect(), sections = audioFilterSections({ ...config, bypass: false });
        const peak = Math.max(config.gain, ...config.bands.filter(row => row.type === 'peak').map(row =>
            Math.max(config.gain + row.gain, filterResponseDb(sections, row.frequency))));
        // Den Massstab waehrend eines Zugs halten, damit die Griffe der Maus folgen.
        const dbTop = drag?.dbTop ?? (peak <= 18 ? 18 : Math.ceil(peak / 24) * 24);
        return { rect, width: rect.width, height: rect.height, plotHeight: rect.height - 20, dbTop, dbRange: dbTop - dbBottom };
    };
    const hzAt = (x, rect, bounds = getBounds()) => clamp(bounds.min * (bounds.max / bounds.min) ** clamp((x - rect.left) / Math.max(1, rect.width), 0, 1), 20, 20000);
    const setFrequency = (key, value) => {
        band(key).frequency = Math.round(clamp(value, key === 'lowpass' ? config.highpass.frequency + 1 : 20, key === 'highpass' ? config.lowpass.frequency - 1 : 20000));
    };
    const publish = () => { config = normalizeAudioFilter(config); onChange(config); paint(); };
    const activate = key => { const value = band(key); if (value.slope > 0) { config.bypass = false; value.enabled = true; } };
    const locateMenu = () => {
        if (menu.hidden || !menuAnchor) return;
        menu.style.left = `${clamp(menuAnchor.x, 8, Math.max(8, window.innerWidth - menu.offsetWidth - 8))}px`;
        menu.style.top = `${clamp(menuAnchor.y, 8, Math.max(8, window.innerHeight - menu.offsetHeight - 8))}px`;
    };
    const refreshMenu = () => {
        gainField.value = String(config.gain);
        const options = rows();
        if (!band(selected)) selected = 'highpass';
        fields.selection.replaceChildren(...options.map(row => { const option = document.createElement('option'); option.value = row.key; option.textContent = row.name; return option; }));
        fields.selection.value = selected;
        const value = band(selected), isBand = !!value.type;
        fields.frequency.value = Math.round(value.frequency);
        fields.frequency.min = selected === 'lowpass' ? config.highpass.frequency + 1 : 20;
        fields.frequency.max = selected === 'highpass' ? config.lowpass.frequency - 1 : 20000;
        for (const key of ['bandwidth', 'gain', 'slope', 'attenuation']) {
            fields[key].closest('label').hidden = key === 'slope' ? false : key === 'attenuation' ? isBand : key === 'gain' ? value.type !== 'peak' : !isBand;
            fields[key].value = value[key] ?? '';
        }
        fields.enabled.checked = value.enabled;
        $('remove').disabled = !isBand;
        for (const type of ['notch', 'peak']) $(type).disabled = config.bands.length >= maxAudioFilters;
        $('limit').hidden = config.bands.length < maxAudioFilters;
        locateMenu();
    };
    const close = (focus = false) => {
        menu.hidden = true; button.setAttribute('aria-expanded', 'false');
        if (focus) (nodes.get(`${selected}:center`) || button).focus({ preventScroll: true });
    };
    const open = (x, y, key) => {
        if (key) selected = key;
        menuPoint = hzAt(x, graph.getBoundingClientRect()); menuAnchor = { x, y };
        menu.hidden = false; button.setAttribute('aria-expanded', 'true'); refreshMenu(); paint();
        (key ? fields.frequency : $('notch')).focus({ preventScroll: true });
    };
    function paint() {
        toggle.checked = !config.bypass;
        const { width, height, plotHeight, dbTop, dbRange } = metrics(), bounds = getBounds();
        if (width <= 0 || plotHeight <= 0) return;
        const ratio = window.devicePixelRatio || 1, next = JSON.stringify([config, selected, bounds, width, height, ratio, dbTop]);
        if (signature === next) return;
        signature = next; canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
        const ctx = canvas.getContext('2d'); ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        const yAt = db => clamp((dbTop - db) / dbRange * plotHeight, 0, plotHeight), xAt = hz => clamp(audioFrequencyPosition(hz, bounds) * width, 0, width);
        // Nur so viele Rasterlinien zeichnen, dass jede Beschriftung lesbar bleibt.
        const tickStep = Math.max(24, Math.ceil(dbRange * 10 / plotHeight / 24) * 24), ticks = [];
        for (let db = 0; db > dbBottom; db -= tickStep) ticks.push(db);
        for (let db = tickStep; db < dbTop; db += tickStep) ticks.unshift(db);
        if (dbTop > 18 && yAt(ticks[0]) >= 15) ticks.unshift(dbTop);
        const labels = dbTop === 18 && yAt(0) >= 14 ? [dbTop, ...ticks] : ticks;
        scaleTicks.replaceChildren(...labels.map(db => {
            const tick = document.createElement('span'); tick.dataset.db = String(db);
            tick.textContent = db > 0 ? `+${db}` : String(db).replace('-', '−');
            tick.style.top = `${Math.max(5, yAt(db))}px`; return tick;
        }));
        const gainLabel = `${config.gain > 0 ? '+' : ''}${format.format(config.gain)} dB`;
        gainValue.textContent = `${config.gain > 0 ? '+' : ''}${format.format(config.gain)}`;
        gainValue.style.top = `${clamp(yAt(config.gain), 10, plotHeight - 10)}px`;
        gainAxis.setAttribute('aria-valuenow', String(config.gain)); gainAxis.setAttribute('aria-valuetext', gainLabel);
        gainAxis.dataset.bypass = String(config.bypass);
        gainAxis.title = `${t('Gesamtpegel')}: ${gainLabel} · ${t('Ziehen: Gesamtpegel · ↑/↓: ändern · Doppelklick: 0 dB')}`;
        ctx.fillStyle = '#091521'; ctx.fillRect(0, 0, width, height); ctx.lineWidth = 1;
        for (const db of ticks) { ctx.strokeStyle = db === 0 ? '#46616e' : '#203341'; ctx.beginPath(); ctx.moveTo(0, yAt(db)); ctx.lineTo(width, yAt(db)); ctx.stroke(); }
        ctx.font = '9px sans-serif'; ctx.textBaseline = 'bottom';
        for (const tick of audioFrequencyTicks(bounds, width)) {
            const x = tick.position * width; ctx.strokeStyle = '#203341'; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, plotHeight); ctx.stroke();
            ctx.fillStyle = '#91aebe'; if (tick.label) ctx.fillText(tick.label, tick.labelX, height - 2);
        }
        const sections = audioFilterSections(config);
        ctx.strokeStyle = config.bypass ? '#647886' : '#68e6cf'; ctx.lineWidth = 1.6; ctx.beginPath();
        // Auch schmale Kerben zwischen zwei Pixeln mit ihrem exakten Zentrum zeichnen.
        const samples = new Set([0, width]);
        for (let x = 1; x < width; x++) samples.add(x);
        for (const row of config.bands) {
            const edges = filterBandEdges(row.frequency, row.bandwidth);
            for (const hz of [row.frequency, edges.min, edges.max]) if (hz >= bounds.min && hz <= bounds.max) samples.add(xAt(hz));
        }
        for (const x of [...samples].sort((a, b) => a - b)) {
            const frequency = bounds.min * (bounds.max / bounds.min) ** (x / width), y = yAt(filterResponseDb(sections, frequency));
            if (!x) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        const wanted = new Set();
        const handle = (row, part, frequency, db) => {
            const id = `${row.key}:${part}`; wanted.add(id);
            let node = nodes.get(id);
            if (!node) { node = document.createElement('button'); node.type = 'button'; node.dataset.filterKey = row.key; node.dataset.filterPart = part; nodes.set(id, node); handles.append(node); }
            node.className = `audio-filter-handle ${row.type}${part === 'center' ? '' : ' width-handle'}${config.bypass || !row.value.enabled || !row.value.slope ? ' inactive' : ''}${selected === row.key ? ' selected' : ''}`;
            node.textContent = part === 'center' ? row.label : part === 'lower' ? '‹' : '›';
            node.style.left = `${clamp(xAt(frequency), part === 'center' ? 13 : 7, Math.max(13, width - (part === 'center' ? 13 : 7)))}px`;
            node.style.top = `${row.value.type && part === 'center' ? clamp(yAt(db), 11, plotHeight - 10)
                : yAt(-row.value.slope)}px`;
            const details = row.value.type ? ` · ${t('Bandbreite')}: ${format.format(row.value.bandwidth)} Hz${row.type === 'peak' ? ` · +${format.format(row.value.gain)} dB` : ''} · ${format.format(row.value.slope)} dB/${t('Oktave')}` : ` · ${format.format(row.value.slope)} dB/${t('Oktave')} · ${t('Dämpfung')}: ${format.format(row.value.attenuation)} dB`;
            node.title = `${row.name}: ${format.format(row.value.frequency)} Hz${details}${part !== 'center' ? ` · ${t('Ziehen: Bandbreite · hoch/runter: Flanke')}` : ''}`;
            node.setAttribute('aria-label', node.title); node.setAttribute('aria-pressed', String(selected === row.key));
        };
        for (const row of rows()) {
            const db = row.type === 'notch' ? -84 : row.type === 'peak' ? row.value.gain : 0;
            handle(row, 'center', row.value.frequency, db + config.gain);
            if (selected === row.key && row.value.type) {
                const edges = filterBandEdges(row.value.frequency, row.value.bandwidth);
                handle(row, 'lower', edges.min, config.gain + (row.type === 'notch' ? -3 : row.value.gain / 2));
                handle(row, 'upper', edges.max, config.gain + (row.type === 'notch' ? -3 : row.value.gain / 2));
            }
        }
        for (const [id, node] of nodes) if (!wanted.has(id)) { node.remove(); nodes.delete(id); }
    }
    const move = (event, current = drag) => {
        if (current?.id !== event.pointerId || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
        const dx = event.clientX - current.x, dy = event.clientY - current.y;
        if (!dx && !dy && !current.moved) return;
        current.moved = true;
        if (current.part === 'output') {
            config.bypass = false;
            config.gain = Math.round(clamp(current.gain - dy * current.dbRange / Math.max(1, current.plotHeight), -60, 18) * 10) / 10;
            publish(); return;
        }
        const value = band(current.key);
        if (current.part !== 'center') {
            if (dx) {
                const edge = current.edge * (current.bounds.max / current.bounds.min) ** (dx / Math.max(1, current.rect.width));
                value.bandwidth = Math.round(filterBandwidthAt(value.frequency, current.part === 'lower' ? Math.min(value.frequency - .001, edge) : Math.max(value.frequency + .001, edge)));
            } else value.bandwidth = current.bandwidth;
            value.slope = clamp(current.slope + dy * current.dbRange / Math.max(1, current.plotHeight), 0, 96);
        } else {
            setFrequency(current.key, current.frequency * (current.bounds.max / current.bounds.min) ** (dx / Math.max(1, current.rect.width)));
            if (value.type === 'peak') value.gain = Math.round(Math.max(0, current.gain - dy * current.dbRange / Math.max(1, current.plotHeight)) * 10) / 10;
            else if (!value.type) value.slope = clamp(current.slope + dy * current.dbRange / Math.max(1, current.plotHeight), 0, 96);
        }
        activate(current.key); publish();
    };
    const finish = (event, cancel = false) => {
        if (drag?.id !== event.pointerId) return;
        const current = drag; drag = null;
        if (cancel) { if (current.moved) { config = current.initial; publish(); } } else move(event, current);
        const capture = current.part === 'output' ? gainAxis : graph;
        if (capture.hasPointerCapture(current.id)) capture.releasePointerCapture(current.id);
        graph.classList.remove('dragging');
    };
    wirePointerDrag({ getDrag: () => drag, move, finish });
    gainAxis.addEventListener('pointerdown', event => {
        if (event.button !== 0 || drag) return;
        event.preventDefault(); close(); gainAxis.focus({ preventScroll: true });
        const { plotHeight, dbTop, dbRange } = metrics();
        drag = { id: event.pointerId, pointerType: event.pointerType, part: 'output', x: event.clientX, y: event.clientY,
            gain: config.gain, plotHeight, dbTop, dbRange, initial: normalizeAudioFilter(config), moved: false };
        gainAxis.setPointerCapture(event.pointerId);
    });
    const setGain = value => { config.gain = clamp(value, -60, 18); config.bypass = false; publish(); };
    gainField.addEventListener('change', () => {
        if (gainField.value.trim() && Number.isFinite(Number(gainField.value))) setGain(Number(gainField.value));
        refreshMenu();
    });
    const openGain = (x, y) => { open(x, y); gainField.focus({ preventScroll: true }); };
    gainAxis.addEventListener('contextmenu', event => { event.preventDefault(); openGain(event.clientX, event.clientY); });
    gainAxis.addEventListener('dblclick', () => { config.gain = 0; publish(); });
    gainAxis.addEventListener('keydown', event => {
        if (event.key === 'Escape' && drag) { event.preventDefault(); finish({ pointerId: drag.id }, true); return; }
        if (['ContextMenu', 'Enter', ' '].includes(event.key) || (event.shiftKey && event.key === 'F10')) {
            event.preventDefault(); const rect = gainAxis.getBoundingClientRect(); openGain(rect.left, rect.top); return;
        }
        const steps = { ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 };
        if (!(event.key in steps) && event.key !== 'Home') return;
        event.preventDefault(); setGain(event.key === 'Home' ? 0 : config.gain + steps[event.key] * (event.shiftKey ? .1 : 1));
    });
    graph.addEventListener('pointerdown', event => {
        const node = event.target.closest('[data-filter-key]');
        if (!node || event.button !== 0 || drag) return;
        event.preventDefault(); close(); selected = node.dataset.filterKey; node.focus({ preventScroll: true }); paint();
        const value = band(selected), { rect, plotHeight, dbTop, dbRange } = metrics();
        drag = { id: event.pointerId, pointerType: event.pointerType, key: selected, part: node.dataset.filterPart,
            x: event.clientX, y: event.clientY, frequency: value.frequency, gain: value.gain, slope: value.slope, bandwidth: value.bandwidth,
            edge: value.type ? filterBandEdges(value.frequency, value.bandwidth)[node.dataset.filterPart === 'lower' ? 'min' : 'max'] : null, rect, plotHeight, dbTop, dbRange,
            bounds: getBounds(), initial: normalizeAudioFilter(config), moved: false };
        graph.setPointerCapture(event.pointerId); graph.classList.add('dragging');
    });
    graph.addEventListener('contextmenu', event => {
        event.preventDefault(); const node = event.target.closest('[data-filter-key]'); open(event.clientX, event.clientY, node?.dataset.filterKey);
    });
    graph.addEventListener('keydown', event => {
        if (event.key === 'Escape' && drag) { event.preventDefault(); finish({ pointerId: drag.id }, true); return; }
        const node = event.target.closest('[data-filter-key]');
        if (['ContextMenu', 'Enter', ' '].includes(event.key) || (event.shiftKey && event.key === 'F10')) {
            event.preventDefault(); const rect = (node || graph).getBoundingClientRect(); open(rect.left + rect.width / 2, rect.bottom, node?.dataset.filterKey); return;
        }
        if (!node) return;
        const key = node.dataset.filterKey, value = band(key); selected = key;
        if (event.key === 'Delete' && value.type) { event.preventDefault(); remove(); return; }
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        const direction = ['ArrowRight', 'ArrowUp'].includes(event.key) ? 1 : -1;
        if (node.dataset.filterPart !== 'center' && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
            value.slope = clamp(value.slope - direction * (event.shiftKey ? .1 : 1), 0, 96);
        } else if (node.dataset.filterPart !== 'center' || (value.type === 'notch' && ['ArrowUp', 'ArrowDown'].includes(event.key))) {
            value.bandwidth = clamp(value.bandwidth * (1 + direction * (event.shiftKey ? .01 : .05)), 1, 10000);
        } else if (value.type === 'peak' && ['ArrowUp', 'ArrowDown'].includes(event.key)) value.gain = Math.max(0, value.gain + direction * (event.shiftKey ? .1 : .5));
        else if (!value.type && ['ArrowUp', 'ArrowDown'].includes(event.key)) value.slope = clamp(value.slope - direction * (event.shiftKey ? .1 : 1), 0, 96);
        else setFrequency(key, value.frequency * (1 + direction * (event.shiftKey ? .001 : .01)));
        activate(key); publish();
    });
    const remove = () => { if (!band(selected)?.type) return; config.bands = config.bands.filter(row => String(row.id) !== selected); selected = 'highpass'; publish(); refreshMenu(); (menu.hidden ? nodes.get('highpass:center') : fields.selection).focus(); };
    $('remove').addEventListener('click', remove);
    $('reset').addEventListener('click', () => { config = normalizeAudioFilter(); selected = 'highpass'; publish(); refreshMenu(); });
    toggle.addEventListener('change', () => { config.bypass = !toggle.checked; publish(); refreshMenu(); });
    for (const type of ['notch', 'peak']) $(type).addEventListener('click', () => {
        if (config.bands.length >= maxAudioFilters) return;
        let id = 1; while (config.bands.some(row => row.id === id)) id++;
        const frequency = Math.round(menuPoint);
        config.bands.push({ id, type, frequency, bandwidth: type === 'notch' ? 100 : 500, gain: 6, slope: 6, enabled: true });
        selected = String(id); config.bypass = false; publish(); refreshMenu(); fields.frequency.focus();
    });
    fields.selection.addEventListener('change', () => { selected = fields.selection.value; refreshMenu(); paint(); });
    for (const [key, field] of Object.entries(fields)) if (key !== 'selection') field.addEventListener('change', () => {
        const value = band(selected), numeric = Number(field.value);
        if (key !== 'enabled' && (!field.value.trim() || !Number.isFinite(numeric))) { refreshMenu(); return; }
        if (key === 'enabled') { value.enabled = field.checked; if (field.checked) config.bypass = false; }
        else { if (key === 'frequency') setFrequency(selected, numeric); else value[key] = numeric; activate(selected); }
        publish(); refreshMenu();
    });
    button.addEventListener('click', () => {
        if (!menu.hidden) { close(true); return; }
        const rect = graph.getBoundingClientRect(); open(rect.left + rect.width / 2, rect.top);
    });
    $('close').addEventListener('click', () => close(true));
    document.addEventListener('pointerdown', event => { if (!menu.hidden && !menu.contains(event.target) && !button.contains(event.target)) close(); });
    document.addEventListener('focusin', event => { if (!menu.hidden && !menu.contains(event.target) && !button.contains(event.target)) close(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) close(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !menu.hidden) { event.preventDefault(); close(true); } });
    window.addEventListener('blur', () => close());
    window.addEventListener('resize', () => { locateMenu(); paint(); });
    window.addEventListener('scroll', event => { if (!menu.contains(event.target)) close(); }, true);
    paint();
    return { paint, snapshot: () => normalizeAudioFilter(config) };
}
