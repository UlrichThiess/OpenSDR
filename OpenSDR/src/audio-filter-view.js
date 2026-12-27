import { byId, moveOverlay, workspaceOn } from './workspace.js';
import { t, locale } from './i18n.js';
import { normalizeAudioFilter, audioFilterSections, filterResponseDb, filterBandEdges, filterBandwidthAt, clampFilter as clamp, maxAudioFilters, minAudioFilterGain, maxAudioFilterGain, maxEdgeSlope, verticalSlope } from './audio-filter.js';
import { audioFrequencyPosition, audioFrequencyTicks, audioFrequencyFont } from './audio-frequency.js';
import { wirePointerDrag } from './pointer-drag.js';

export function initAudioFilterView({ initial, getBounds, onChange }) {
    const $ = id => byId(`audio-filter-${id}`);
    const graph = $('graph'), canvas = $('canvas'), handles = $('handles'), menu = $('menu'), toggle = $('toggle');
    const gainAxis = $('output'), gainValue = $('output-value'), gainField = $('output-gain'), scaleTicks = $('ticks');
    const fields = Object.fromEntries(['selection', 'frequency', 'bandwidth', 'gain', 'slope', 'enabled'].map(key => [key, $(key)]));
    const nodes = new Map(), format = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
    const roundedFilter = value => {
        const filter = normalizeAudioFilter(value), base = filter.gain;
        filter.gain = Math.round(filter.gain);
        for (const row of [filter.highpass, filter.lowpass, ...filter.bands]) {
            for (const key of ['frequency', 'bandwidth', 'slope']) {
                if (Number.isFinite(row[key])) {
                    // Exakte halbe Hz fuer beide RTTY-Toene beibehalten.
                    const scale = key === 'frequency' && row.type && row[key]%1 === .5 ? 2 : 1;
                    row[key] = Math.round(row[key]*scale)/scale;
                }
            }
            if (row.type) {
                row.bandwidth = Math.max(1, row.bandwidth);
                row.gain = Math.round(base + row.gain) - filter.gain;
            } else row.attenuation = row.slope ? filter.gain - Math.round(base - row.attenuation) : Math.round(row.attenuation);
        }
        return normalizeAudioFilter(filter);
    };
    let config = roundedFilter(initial), selected = 'highpass', drag = null, signature = '', menuPoint, menuAnchor;
    const band = key => key === 'highpass' || key === 'lowpass' ? config[key] : config.bands.find(row => String(row.id) === key);
    const rows = () => [{ key: 'highpass', label: t('T'), name: t('Tief'), type: 'highpass', value: config.highpass },
        { key: 'lowpass', label: t('H'), name: t('Hoch'), type: 'lowpass', value: config.lowpass },
        ...config.bands.map((row, index) => {
            const label = `${t('Filter')} ${index + 1}`;
            return { key: String(row.id), label: `F${index + 1}`, name: label, type: 'filter', value: row };
        })];
    const metrics = () => {
        const rect = graph.getBoundingClientRect();
        const dbTop = maxAudioFilterGain, dbBottom = minAudioFilterGain;
        return { rect, width: rect.width, height: rect.height, plotHeight: rect.height - 20, dbTop, dbBottom, dbRange: dbTop - dbBottom };
    };
    const level = value => config.gain + (value.type ? value.gain : value.slope ? -value.attenuation : 0);
    const setLevel = (value, gain) => {
        gain = Math.round(Math.min(maxAudioFilterGain, gain));
        if (value.type) value.gain = gain - config.gain;
        else {
            value.attenuation = config.gain - Math.max(minAudioFilterGain, gain);
            if (!value.slope) value.slope = 12;
        }
    };
    const setSlope = (value, slope) => {
        // Ein neutraler T/H-Griff bleibt beim Einstellen der Flanke neutral.
        if (!value.type && !value.slope) value.attenuation = 0;
        value.slope = slope;
    };
    // Uebliche Flanken fein bedienen; die letzten 24 Skalen-dB reichen bis senkrecht.
    const slopeDepth = slope => slope === verticalSlope ? 96 : slope <= 72 ? slope : 72 + 24 * (slope - 72) / (maxEdgeSlope - 72);
    const slopeAtDepth = depth => depth >= 96 - 1e-9 ? verticalSlope : Math.round(depth <= 72 ? Math.max(0, depth) : 72 + (maxEdgeSlope - 72) * (depth - 72) / 24);
    const edgeHandleWidth = 25, slopeHandleHeight = 21;
    const edgeX = (key, x, width) => key === 'highpass' ? clamp(x, 0, Math.max(0, width - edgeHandleWidth))
        : clamp(x, Math.min(edgeHandleWidth, width), width);
    // Mittelpunkt als Bezug; beide Endstellungen halten den ganzen Griff im Diagramm.
    const slopeEnd = height => height - slopeHandleHeight / 2;
    const slopeTravel = height => Math.max(1, slopeEnd(height) - Math.max(slopeHandleHeight / 2, height * maxAudioFilterGain / (maxAudioFilterGain - minAudioFilterGain)));
    const slopeLabel = value => value === verticalSlope ? t('Senkrecht') : `${format.format(value)} dB/${t('Oktave')}`;
    const hzAt = (x, rect, bounds = getBounds()) => clamp(bounds.min * (bounds.max / bounds.min) ** clamp((x - rect.left) / Math.max(1, rect.width), 0, 1), 20, 20000);
    const visibleFrequency = node => {
        const rect = graph.getBoundingClientRect();
        return hzAt(rect.left + parseFloat(node.style.left), rect);
    };
    const setFrequency = (key, value) => {
        const scale = band(key).type && value%1 === .5 ? 2 : 1;
        band(key).frequency = Math.round(scale*clamp(value, key === 'lowpass' ? config.highpass.frequency + 1 : 20, key === 'highpass' ? config.lowpass.frequency - 1 : 20000))/scale;
    };
    const publish = () => { config = roundedFilter(config); onChange(config); paint(); };
    const activate = key => { const value = band(key); if (value.slope === verticalSlope || value.slope > 0) { config.bypass = false; value.enabled = true; } };
    const locateMenu = () => {
        if (menu.hidden || !menuAnchor) return;
        const view = graph.ownerDocument?.defaultView || window;
        menu.style.left = `${clamp(menuAnchor.x, 8, Math.max(8, view.innerWidth - menu.offsetWidth - 8))}px`;
        menu.style.top = `${clamp(menuAnchor.y, 8, Math.max(8, view.innerHeight - menu.offsetHeight - 8))}px`;
    };
    const refreshMenu = () => {
        gainField.value = String(config.gain);
        const options = rows();
        if (!band(selected)) selected = 'highpass';
        fields.selection.replaceChildren(...options.map(row => { const option = document.createElement('option'); option.value = row.key; option.textContent = row.name; return option; }));
        fields.selection.value = selected;
        const value = band(selected), isBand = !!value.type;
        fields.frequency.value = value.frequency;
        fields.frequency.min = selected === 'lowpass' ? config.highpass.frequency + 1 : 20;
        fields.frequency.max = selected === 'highpass' ? config.lowpass.frequency - 1 : 20000;
        for (const key of ['bandwidth', 'gain', 'slope']) {
            fields[key].closest('label').hidden = false;
            fields[key].value = value[key] ?? '';
        }
        fields.bandwidth.disabled = !isBand;
        fields.gain.value = String(Math.round(level(value)));
        fields.gain.min = isBand ? '' : String(minAudioFilterGain);
        fields.bandwidth.closest('label').classList[isBand ? 'remove' : 'add']('disabled');
        fields.slope.type = isBand ? 'number' : 'text';
        fields.slope.max = isBand ? '96' : String(maxEdgeSlope);
        fields.slope.value = value.slope === verticalSlope ? t('Senkrecht') : String(value.slope);
        fields.slope.dataset.help = isBand ? '' : t('0 bis 768 dB/Okt. oder senkrecht (∞)');
        fields.enabled.checked = value.enabled;
        $('remove').disabled = !isBand;
        $('add').disabled = config.bands.length >= maxAudioFilters;
        $('limit').hidden = config.bands.length < maxAudioFilters;
        locateMenu();
    };
    const close = (focus = false) => {
        menu.hidden = true; graph.setAttribute('aria-expanded', 'false');
        if (focus) (nodes.get(`${selected}:center`) || graph).focus({ preventScroll: true });
    };
    const open = (x, y, key) => {
        if (key) selected = key;
        menuPoint = hzAt(x, graph.getBoundingClientRect()); menuAnchor = { x, y };
        moveOverlay(menu,graph);
        menu.hidden = false; graph.setAttribute('aria-expanded', 'true'); refreshMenu(); paint();
        (key ? fields.frequency : $('add')).focus({ preventScroll: true });
    };
    function paint() {
        toggle.checked = !config.bypass;
        const { width, height, plotHeight, dbTop, dbBottom, dbRange } = metrics(), bounds = getBounds();
        if (width <= 0 || plotHeight <= 0) return;
        const ratio = Math.min(canvas.ownerDocument?.defaultView?.devicePixelRatio || window.devicePixelRatio || 1, 2), next = JSON.stringify([config, selected, bounds, width, height, ratio, dbTop, dbBottom]);
        if (signature === next) return;
        signature = next; canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
        const ctx = canvas.getContext('2d'); ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        const yAt = db => clamp((dbTop - db) / dbRange * plotHeight, 0, plotHeight), xAt = hz => clamp(audioFrequencyPosition(hz, bounds) * width, 0, width);
        // Nur so viele Rasterlinien zeichnen, dass jede Beschriftung lesbar bleibt.
        const tickStep = Math.max(24, Math.ceil(dbRange * 10 / plotHeight / 24) * 24), ticks = [];
        for (let db = 0; db > dbBottom; db -= tickStep) ticks.push(db);
        if (plotHeight - yAt(ticks.at(-1)) < 10) ticks.pop();
        ticks.push(dbBottom);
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
        gainAxis.setAttribute('aria-valuemin', String(minAudioFilterGain)); gainAxis.setAttribute('aria-valuemax', String(maxAudioFilterGain));
        gainAxis.dataset.bypass = String(config.bypass);
        gainAxis.dataset.help = `${t('Grundpegel')}: ${gainLabel} · ${t('Ziehen: Grundpegel · ↑/↓: ändern · Doppelklick: 0 dB')}`;
        ctx.fillStyle = '#091521'; ctx.fillRect(0, 0, width, height); ctx.lineWidth = 1;
        for (const db of ticks) { ctx.strokeStyle = db === 0 ? '#46616e' : '#203341'; ctx.beginPath(); ctx.moveTo(0, yAt(db)); ctx.lineTo(width, yAt(db)); ctx.stroke(); }
        ctx.font = audioFrequencyFont; ctx.textBaseline = 'bottom';
        for (const tick of audioFrequencyTicks(bounds, width)) {
            const x = tick.position * width; ctx.strokeStyle = '#203341'; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, plotHeight); ctx.stroke();
            ctx.fillStyle = '#91aebe'; if (tick.label) ctx.fillText(tick.label, tick.labelX, height - 2);
        }
        // Die Endstellung als senkrechte Flanke zeigen; das Audio verwendet eine endliche Annaeherung.
        const vertical = ['highpass', 'lowpass'].filter(key => !config.bypass && config[key].enabled && config[key].slope === verticalSlope);
        const displayConfig = { ...config };
        for (const key of vertical) displayConfig[key] = { ...config[key], enabled: false };
        const sections = audioFilterSections(displayConfig);
        const response = hz => filterResponseDb(sections, hz) - vertical.reduce((sum, key) => sum
            + ((key === 'highpass' ? hz < config[key].frequency : hz > config[key].frequency) ? config[key].attenuation : 0), 0);
        ctx.strokeStyle = config.bypass ? '#647886' : '#68e6cf'; ctx.lineWidth = 1.6; ctx.beginPath();
        // Auch schmale Kerben zwischen zwei Pixeln mit ihrem exakten Zentrum zeichnen.
        const samples = new Set([0, width]);
        for (let x = 1; x < width; x++) samples.add(x);
        for (const row of config.bands) {
            const edges = filterBandEdges(row.frequency, row.bandwidth);
            for (const hz of [row.frequency, edges.min, edges.max]) if (hz >= bounds.min && hz <= bounds.max) samples.add(xAt(hz));
        }
        for (const key of vertical) for (const hz of [config[key].frequency - .0001, config[key].frequency, config[key].frequency + .0001]) {
            if (hz >= bounds.min && hz <= bounds.max) samples.add(xAt(hz));
        }
        for (const x of [...samples].sort((a, b) => a - b)) {
            const frequency = bounds.min * (bounds.max / bounds.min) ** (x / width), y = yAt(response(frequency));
            if (!x) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        const slopePositions = Object.fromEntries(['highpass', 'lowpass'].map(key => {
            const direction = key === 'highpass' ? 1 : -1;
            const center = edgeX(key, xAt(config[key].frequency), width) + direction * edgeHandleWidth / 2;
            let x = center + direction * 28;
            if (x < 7 || x > width - 7) x = center - direction * 28;
            return [key, { x: clamp(x, 7, Math.max(7, width - 7)),
                y: slopeEnd(plotHeight) - (96 - slopeDepth(config[key].slope)) / 96 * slopeTravel(plotHeight) }];
        }));
        const low = slopePositions.highpass, high = slopePositions.lowpass;
        if (Math.abs(low.x - high.x) < 16 && Math.abs(low.y - high.y) < slopeHandleHeight) {
            // Beide dauerhaft sichtbaren Griffe auch bei engem Zoom einzeln erreichbar halten.
            const middle = clamp((low.x + high.x) / 2, 15, Math.max(15, width - 15));
            low.x = middle - 8; high.x = middle + 8;
        }
        const wanted = new Set();
        const handle = (row, part, frequency, db) => {
            const id = `${row.key}:${part}`; wanted.add(id);
            let node = nodes.get(id);
            if (!node) { node = document.createElement('button'); node.type = 'button'; node.dataset.filterKey = row.key; node.dataset.filterPart = part; nodes.set(id, node); handles.append(node); }
            node.className = `audio-filter-handle ${row.type}${level(row.value) < config.gain ? ' cut' : ''}${part === 'center' ? row.value.type ? '' : ' edge-handle' : part === 'slope' ? ' slope-handle' : ' width-handle'}${config.bypass || !row.value.enabled || !row.value.slope || (row.value.type ? !row.value.gain : !row.value.attenuation) ? ' inactive' : ''}${selected === row.key ? ' selected' : ''}`;
            node.textContent = part === 'center' ? row.label : part === 'slope' ? '↕' : part === 'lower' ? '‹' : '›';
            const halfWidth = part === 'center' ? 13 : 7;
            const x = part === 'slope' ? slopePositions[row.key].x : xAt(frequency);
            node.style.left = `${part === 'center' && !row.value.type ? edgeX(row.key, x, width) : clamp(x, halfWidth, Math.max(halfWidth, width - halfWidth))}px`;
            node.style.top = `${part === 'center' ? clamp(yAt(db), 11, plotHeight - 10) : part === 'slope'
                ? slopePositions[row.key].y : yAt(-row.value.slope)}px`;
            const gain = level(row.value);
            const details = `${row.value.type ? ` · ${t('Bandbreite')}: ${format.format(row.value.bandwidth)} Hz` : ''} · ${gain > 0 ? '+' : ''}${format.format(gain)} dB · ${slopeLabel(row.value.slope)}`;
            node.dataset.help = `${row.name}: ${format.format(row.value.frequency)} Hz${details}${part === 'slope' ? ` · ${t('Ziehen: Flanke · unten: steiler · oben: flacher · ganz unten: senkrecht')}` : part !== 'center' ? ` · ${t('Ziehen: Bandbreite · hoch/runter: Flanke')}` : ''}`;
            node.setAttribute('aria-label', node.dataset.help); node.setAttribute('aria-pressed', String(selected === row.key));
        };
        for (const row of rows()) {
            handle(row, 'center', row.value.frequency, level(row.value));
            if (selected === row.key && row.value.type) {
                const edges = filterBandEdges(row.value.frequency, row.value.bandwidth);
                handle(row, 'lower', edges.min, config.gain + row.value.gain / 2);
                handle(row, 'upper', edges.max, config.gain + row.value.gain / 2);
            } else if (!row.value.type) handle(row, 'slope', row.value.frequency, 0);
        }
        for (const [id, node] of nodes) if (!wanted.has(id)) { node.remove(); nodes.delete(id); }
    }
    const snapGain = (gain, dy, event, current) => {
        const tolerance = Math.min(2, 4 * current.dbRange / Math.max(1, current.plotHeight));
        return dy && !event.altKey && Math.abs(gain) <= tolerance ? 0 : gain;
    };
    // Intern bleiben Anhebung/Daempfung relativ gespeichert (alte Sicherungen).
    // Bei Aenderung des Grundpegels die absoluten Filterpegel erhalten.
    const setBaseGain = (gain, initial = config) => {
        gain = clamp(Math.round(gain), minAudioFilterGain, maxAudioFilterGain);
        const delta = initial.gain - gain;
        config.bands = initial.bands.map(band => ({ ...band, gain: band.gain + delta }));
        for (const key of ['highpass', 'lowpass']) {
            const edge = initial[key];
            config[key] = { ...edge, attenuation: edge.slope ? edge.attenuation - delta : edge.attenuation };
        }
        config.gain = gain; config.bypass = false;
    };
    const move = (event, current = drag) => {
        if (current?.id !== event.pointerId || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
        const dx = event.clientX - current.x, dy = event.clientY - current.y;
        if (!dx && !dy && !current.moved) return;
        if (current.part === 'slope' && !dy && !current.moved) return;
        current.moved = true;
        if (current.part === 'output') {
            setBaseGain(dy ? Math.round(snapGain(current.gain - dy * current.dbRange / Math.max(1, current.plotHeight), dy, event, current)) : current.gain, current.initial);
            publish(); return;
        }
        const value = band(current.key);
        if (current.part === 'slope') {
            // Immer vom Beginn ausgehen, auch beim Zurueckziehen ueber die Nullstellung.
            value.slope = current.slope; value.attenuation = current.attenuation;
            const depth = slopeDepth(current.slope) + dy * 96 / slopeTravel(current.plotHeight);
            setSlope(value, dy ? slopeAtDepth(depth) : current.slope);
        } else if (current.part !== 'center') {
            if (dx) {
                const edge = current.edge * (current.bounds.max / current.bounds.min) ** (dx / Math.max(1, current.rect.width));
                value.bandwidth = Math.max(1, Math.round(filterBandwidthAt(value.frequency, current.part === 'lower' ? Math.min(value.frequency - .001, edge) : Math.max(value.frequency + .001, edge))));
            } else value.bandwidth = current.bandwidth;
            value.slope = Math.round(clamp(current.slope + dy * current.dbRange / Math.max(1, current.plotHeight), 0, 96));
        } else {
            if (value.type) setFrequency(current.key, current.frequency * (current.bounds.max / current.bounds.min) ** (dx / Math.max(1, current.rect.width)));
            else {
                // T/H koennen nach einem Zoom am Rand festgehalten werden.
                // Horizontal vom sichtbaren Griff ausgehen.
                const x = edgeX(current.key, current.handleX + dx, current.rect.width);
                setFrequency(current.key, dx ? hzAt(current.rect.left + x, current.rect, current.bounds) : current.frequency);
            }
            if (dy || value.type) {
                const gain = current.level - dy * current.dbRange / Math.max(1, current.plotHeight);
                setLevel(value, snapGain(gain, dy, event, current));
            } else {
                value.attenuation = current.attenuation; value.slope = current.slope;
            }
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
        const { plotHeight, dbTop, dbBottom, dbRange } = metrics();
        drag = { id: event.pointerId, pointerType: event.pointerType, part: 'output', x: event.clientX, y: event.clientY,
            gain: config.gain, plotHeight, dbTop, dbBottom, dbRange, initial: normalizeAudioFilter(config), moved: false };
        gainAxis.setPointerCapture(event.pointerId);
    });
    const setGain = value => { setBaseGain(value); publish(); };
    gainField.addEventListener('change', () => {
        if (gainField.value.trim() && Number.isFinite(Number(gainField.value))) setGain(Number(gainField.value));
        refreshMenu();
    });
    const openGain = (x, y) => { open(x, y); gainField.focus({ preventScroll: true }); };
    gainAxis.addEventListener('contextmenu', event => { event.preventDefault(); openGain(event.clientX, event.clientY); });
    gainAxis.addEventListener('dblclick', () => { setBaseGain(0); publish(); });
    gainAxis.addEventListener('keydown', event => {
        if (event.key === 'Escape' && drag) { event.preventDefault(); finish({ pointerId: drag.id }, true); return; }
        if (['ContextMenu', 'Enter', ' '].includes(event.key) || (event.shiftKey && event.key === 'F10')) {
            event.preventDefault(); const rect = gainAxis.getBoundingClientRect(); openGain(rect.left, rect.top); return;
        }
        const steps = { ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 };
        if (!(event.key in steps) && event.key !== 'Home') return;
        event.preventDefault(); setGain(event.key === 'Home' ? 0 : config.gain + steps[event.key]);
    });
    graph.addEventListener('pointerdown', event => {
        const node = event.target.closest('[data-filter-key]');
        if (!node || event.button !== 0 || drag) return;
        event.preventDefault(); close(); selected = node.dataset.filterKey; node.focus({ preventScroll: true }); paint();
        const value = band(selected), { rect, plotHeight, dbTop, dbBottom, dbRange } = metrics();
        drag = { id: event.pointerId, pointerType: event.pointerType, key: selected, part: node.dataset.filterPart,
            x: event.clientX, y: event.clientY, handleX: parseFloat(node.style.left), frequency: value.frequency, level: level(value), attenuation: value.attenuation, slope: value.slope, bandwidth: value.bandwidth,
            edge: value.type ? filterBandEdges(value.frequency, value.bandwidth)[node.dataset.filterPart === 'lower' ? 'min' : 'max'] : null, rect, plotHeight, dbTop, dbBottom, dbRange,
            bounds: getBounds(), initial: normalizeAudioFilter(config), moved: false };
        graph.setPointerCapture(event.pointerId); graph.classList.add('dragging');
    });
    graph.addEventListener('contextmenu', event => {
        event.preventDefault(); const node = event.target.closest('[data-filter-key]'); open(event.clientX, event.clientY, node?.dataset.filterKey);
        if (node?.dataset.filterPart === 'slope') fields.slope.focus({ preventScroll: true });
    });
    graph.addEventListener('keydown', event => {
        if (event.key === 'Escape' && drag) { event.preventDefault(); finish({ pointerId: drag.id }, true); return; }
        const node = event.target.closest('[data-filter-key]');
        if (['ContextMenu', 'Enter', ' '].includes(event.key) || (event.shiftKey && event.key === 'F10')) {
            event.preventDefault(); const rect = (node || graph).getBoundingClientRect(); open(rect.left + rect.width / 2, rect.bottom, node?.dataset.filterKey);
            if (node?.dataset.filterPart === 'slope') fields.slope.focus({ preventScroll: true });
            return;
        }
        if (!node) return;
        const key = node.dataset.filterKey, value = band(key); selected = key;
        if (node.dataset.filterPart === 'slope') {
            if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            if (['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
            const next = (value.slope === verticalSlope ? maxEdgeSlope : value.slope) + (event.key === 'ArrowDown' ? 1 : -1);
            setSlope(value, event.key === 'Home' ? 0 : event.key === 'End' || next > maxEdgeSlope ? verticalSlope : Math.max(0, next));
            activate(key); publish(); return;
        }
        if (!value.type && ['Home', 'End'].includes(event.key)) {
            event.preventDefault(); setLevel(value, event.key === 'Home' ? config.gain : minAudioFilterGain); activate(key); publish(); return;
        }
        if (event.key === 'Delete' && value.type) { event.preventDefault(); remove(); return; }
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        const direction = ['ArrowRight', 'ArrowUp'].includes(event.key) ? 1 : -1;
        if (node.dataset.filterPart !== 'center' && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
            value.slope = Math.round(clamp(value.slope - direction, 0, 96));
        } else if (node.dataset.filterPart !== 'center') {
            value.bandwidth = Math.round(clamp(value.bandwidth + direction, 1, 10000));
        } else if (['ArrowUp', 'ArrowDown'].includes(event.key)) setLevel(value, level(value) + direction);
        else setFrequency(key, (value.type ? value.frequency : visibleFrequency(node)) + direction);
        activate(key); publish();
    });
    const remove = () => {
        if (!band(selected)?.type) return;
        const options = rows(), index = options.findIndex(row => row.key === selected);
        config.bands = config.bands.filter(row => String(row.id) !== selected);
        selected = options[index - 1].key;
        publish(); refreshMenu(); (menu.hidden ? nodes.get(`${selected}:center`) : fields.selection).focus();
    };
    $('remove').addEventListener('click', remove);
    $('reset').addEventListener('click', () => { config = normalizeAudioFilter(); selected = 'highpass'; publish(); refreshMenu(); });
    toggle.addEventListener('change', () => { config.bypass = !toggle.checked; publish(); refreshMenu(); });
    $('add').addEventListener('click', () => {
        if (config.bands.length >= maxAudioFilters) return;
        let id = 1; while (config.bands.some(row => row.id === id)) id++;
        const frequency = Math.round(menuPoint);
        config.bands.push({ id, type: 'filter', frequency, bandwidth: 500, gain: 6 - config.gain, slope: 6, enabled: true });
        selected = String(id); config.bypass = false; publish(); refreshMenu(); fields.frequency.focus();
    });
    fields.selection.addEventListener('change', () => { selected = fields.selection.value; refreshMenu(); paint(); });
    for (const [key, field] of Object.entries(fields)) if (key !== 'selection') field.addEventListener('change', () => {
        if (field.disabled) return;
        const value = band(selected), numeric = Number(String(field.value).replace(',', '.'));
        if (key === 'slope' && !value.type && ['∞', 'infinity', 'vertical', t('Senkrecht').toLowerCase()].includes(field.value.trim().toLowerCase())) {
            setSlope(value, verticalSlope); activate(selected); publish(); refreshMenu(); return;
        }
        if (key !== 'enabled' && (!field.value.trim() || !Number.isFinite(numeric))) { refreshMenu(); return; }
        if (key === 'enabled') { value.enabled = field.checked; if (field.checked) config.bypass = false; }
        else {
            if (key === 'frequency') setFrequency(selected, numeric);
            else if (key === 'gain') setLevel(value, numeric);
            else if (key === 'slope') setSlope(value, Math.round(numeric));
            else value[key] = Math.round(numeric);
            activate(selected);
        }
        publish(); refreshMenu();
    });
    fields.slope.addEventListener('keydown', event => {
        if (fields.slope.type !== 'text' || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault(); const value = band(selected);
        const next = (value.slope === verticalSlope ? maxEdgeSlope : value.slope) + (event.key === 'ArrowUp' ? 1 : -1);
        setSlope(value, next > maxEdgeSlope ? verticalSlope : Math.round(Math.max(0, next)));
        activate(selected); publish(); refreshMenu();
    });
    $('close').addEventListener('click', () => close(true));
    workspaceOn(document,'pointerdown', event => { if (!menu.hidden && !menu.contains(event.target)) close(); });
    workspaceOn(document,'focusin', event => { if (!menu.hidden && !menu.contains(event.target)) close(); });
    workspaceOn(document,'visibilitychange', () => { if ((menu.ownerDocument || document).hidden) close(); });
    workspaceOn(document,'keydown', event => { if (event.key === 'Escape' && !menu.hidden) { event.preventDefault(); close(true); } });
    workspaceOn(window,'blur', () => close());
    workspaceOn(window,'resize', () => { locateMenu(); paint(); });
    workspaceOn(window,'scroll', event => { if (!menu.contains(event.target)) close(); }, true);
    paint();
    return { paint, close: () => close(true), snapshot: () => normalizeAudioFilter(config), restore(value) {
        if (drag) finish({ pointerId: drag.id }, true);
        config = roundedFilter(value); selected = 'highpass'; publish(); refreshMenu(); close(true);
    } };
}
