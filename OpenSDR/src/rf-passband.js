import { aprsScheme } from './aprs/channels.js';
import { bandwidthLabel, filterWidth, kiwiFilterSpan, setFilterWidth } from './bandwidth.js';
import { faxTone, wfaxSpan } from './wfax/channels.js';
import { isFtMode } from './ft8/modes.js';
import { sstvScheme } from './sstv/channels.js';
import { filterMaximum } from './receiver-profiles.js';

// HF-Grenzen relativ zur Abstimmfrequenz. Der Hoerton bei CW und RTTY
// entsteht erst beim Demodulieren und verschiebt den Empfangsbereich nicht.
export function filterOffsets(mode, width, kiwi = false, rate, cw) {
    const max = kiwi ? filterMaximum(mode, kiwiFilterSpan(mode,rate,cw)) : Infinity;
    width = Math.min(width,max);
    if (mode === 'WFAX') {
        const {high} = wfaxSpan(0,width);
        const limit = Math.min(high,max);
        return {low:limit-width, high:limit};
    }
    // Auch bei sehr schmalen Seitenbaendern muss die innere Flanke
    // innerhalb der eingestellten Breite bleiben.
    const inner = kiwi ? Math.min(100, Math.floor(width / 2)) : 0;
    if (mode === 'USB' || mode === 'HFDL' || mode === 'STANAG' || isFtMode(mode)) return { low: inner, high: width };
    if (mode === 'LSB') return { low: -width, high: 0 - inner };
    return { low: -width / 2, high: width / 2 };
}

export function passbandPosition({ mode, hz, kiwi, bounds, kiwiRate, cw }, width) {
    const scheme = mode === 'APRS' ? aprsScheme(hz) : mode === 'SSTV' ? sstvScheme(hz) : mode;
    const { low, high } = filterOffsets(scheme, width, kiwi, kiwiRate, cw);
    const span = bounds.max - bounds.min;
    const center = hz - bounds.min;
    // Unbeschnittene Positionen: Am Rand eines gezoomten Ausschnitts
    // darf keine kuenstliche Filtergrenze entstehen.
    return { left: (center+low)/span, right: (center+high)/span, span,
        side: mode==='WFAX' && low>0 ? 0 : high <= 0 ? -1 : low >= 0 ? 1 : 0 };
}

export function passbandEdge({ left, right, side }, x, pixels, tolerance = 5) {
    if (!(pixels > 0)) return 0;
    const lower = side !== 1 && left >= 0 && left <= 1 ? Math.abs(x-left)*pixels : Infinity;
    const upper = side !== -1 && right >= 0 && right <= 1 ? Math.abs(x-right)*pixels : Infinity;
    if (Math.min(lower,upper) > tolerance) return 0;
    return lower < upper ? -1 : 1;
}

// Der Zeiger verschiebt eine Flanke. Bei symmetrischen Filtern bewegt
// sich die gegenueberliegende Flanke um denselben Betrag mit.
export function draggedBandwidth({ mode, min, max, initial, edge, pixelsPerHz }, deltaX) {
    const delta = edge*deltaX/pixelsPerHz;
    let width = Math.round(initial+delta);
    if (mode==='WFAX') {
        // Bis zur USB-Traegerfrequenz bewegen sich beide Flanken,
        // darueber hinaus laesst sich nur noch die obere verschieben.
        const limit = 2*faxTone;
        const excess = Math.max(0,initial-limit);
        const distance = (initial-limit+excess)/2+delta;
        width = Math.round(limit+(distance<0 ? 2*distance : edge>0 ? distance : 0));
    }
    return Math.max(min, Math.min(max, width));
}

export function initRfPassband(charts, field, read, receiving, save = () => {}) {
    const layers = charts.map(chart => {
        const layer = document.createElement('div');
        layer.className = 'rf-passband';
        layer.hidden = true;
        layer.setAttribute('aria-hidden','true');
        layer.append(document.createElement('span'));
        chart.parentElement.append(layer);
        return layer;
    });
    let last, active;
    const position = () => passbandPosition(read(), filterWidth(field));
    function refresh() {
        if (!receiving()) {
            if (active) finish(active);
            if (last) {
                for (const layer of layers) layer.hidden = true;
                for (const chart of charts) chart.classList.remove('filter-edge');
                last = null;
            }
            return;
        }
        const view = read();
        const band = passbandPosition(view, filterWidth(field));
        band.threeD = view.threeD;
        if (last?.left === band.left && last.right === band.right && last.threeD === band.threeD) return;
        if (band.threeD) {
            if (active?.chart === charts[0]) finish(active);
            charts[0].classList.remove('filter-edge');
        }
        last = band;
        for (const layer of layers) {
            layer.hidden = layer === layers[0] && !!band.threeD;
            if (layer.hidden) continue;
            layer.style.setProperty('--low', band.left*100+'%');
            layer.style.setProperty('--high', band.right*100+'%');
        }
    }
    function hit(chart, x, touch = false) {
        if (!receiving() || field.disabled || !field.filterRange) return 0;
        if (chart === charts[0] && read().threeD) return 0;
        return passbandEdge(position(),x,chart.clientWidth,touch ? 10 : 5);
    }
    function hover(chart, x) {
        chart.classList.toggle('filter-edge', x != null && !active && !!hit(chart,x));
    }
    function begin(chart, x, touch) {
        if (active) return;
        const edge = hit(chart,x,touch);
        if (!edge) return;
        const { side, span } = position();
        const layer = layers[charts.indexOf(chart)];
        const { mode, kiwi } = read();
        const { min, max } = field.filterRange;
        active = { chart, layer, mode, kiwi, edge, initial: filterWidth(field), automatic: field.value === 'auto', min, max,
            pixelsPerHz: chart.clientWidth/span/(side || mode==='WFAX' ? 1 : 2) };
        chart.classList.add('filter-resizing');
        layer.dataset.edge = edge<0 ? 'low' : 'high';
        layer.dataset.width = bandwidthLabel(filterWidth(field));
        return active;
    }
    function resize(drag, deltaX) {
        if (drag !== active || !receiving() || field.disabled) return;
        const { mode, kiwi } = read();
        if (mode !== drag.mode || kiwi !== drag.kiwi) return;
        const width = draggedBandwidth(drag,deltaX);
        const restore = drag.automatic && width === drag.initial;
        if (width === filterWidth(field) && (!restore || field.value === 'auto')) return;
        setFilterWidth(field,restore ? 'auto' : width);
        // Filter live nachfuehren. Der globale change-Handler wuerde bei jeder
        // Mausbewegung alle Einstellungen in den Browserspeicher schreiben.
        field.dispatchEvent(new Event('change'));
        drag.layer.dataset.width = bandwidthLabel(filterWidth(field));
        refresh();
    }
    function finish(drag) {
        if (drag !== active) return;
        drag.chart.classList.remove('filter-resizing','filter-edge');
        delete drag.layer.dataset.edge;
        delete drag.layer.dataset.width;
        active = null;
        if (drag.initial !== filterWidth(field) && drag.mode === read().mode) save();
    }
    return { refresh, hover, begin, resize, finish };
}
