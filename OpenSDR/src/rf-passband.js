import { spectrum3DPlane } from './spectrum-3d.js';
import { isFtMode } from './ft8/modes.js';
import { sstvScheme } from './sstv/channels.js';

export const kiwiBandwidth = width => Math.max(100, Math.min(10000, width));

// HF-Grenzen relativ zur Abstimmfrequenz. Der Hoerton bei CW und RTTY
// entsteht erst beim Demodulieren und verschiebt den Empfangsbereich nicht.
export function filterOffsets(mode, width, kiwi = false) {
    if (kiwi) width = kiwiBandwidth(width);
    if (mode === 'USB' || isFtMode(mode)) return { low: kiwi ? 100 : 0, high: width };
    if (mode === 'LSB') return { low: -width, high: kiwi ? -100 : 0 };
    return { low: -width / 2, high: width / 2 };
}

export function passbandPosition({ mode, hz, kiwi, bounds }, width) {
    const scheme = mode === 'SSTV' ? sstvScheme(hz) : mode;
    const { low, high } = filterOffsets(scheme, width, kiwi);
    const span = bounds.max - bounds.min;
    const center = hz - bounds.min;
    // Unbeschnittene Positionen: Am Rand eines gezoomten Ausschnitts
    // darf keine kuenstliche Filtergrenze entstehen.
    return { left: (center+low)/span, right: (center+high)/span, span,
        side: high <= 0 ? -1 : low >= 0 ? 1 : 0 };
}

export function passbandEdge({ left, right, side }, x, pixels, tolerance = 5) {
    if (!(pixels > 0)) return 0;
    const lower = side !== 1 && left >= 0 && left <= 1 ? Math.abs(x-left)*pixels : Infinity;
    const upper = side !== -1 && right >= 0 && right <= 1 ? Math.abs(x-right)*pixels : Infinity;
    if (Math.min(lower,upper) > tolerance) return 0;
    return lower < upper ? -1 : 1;
}

// Bei kleinem Zoom liegen z.B. mehrere CW-Stufen in einem einzigen Pixel.
// Den Ziehweg dann strecken, damit jede Stufe einzeln erreichbar bleibt.
export function draggedBandwidth({ widths, initial, edge, pixelsPerHz }, deltaX) {
    const distance = edge * deltaX, direction = Math.sign(distance);
    let index = widths.indexOf(initial), travel = 0;
    if (index < 0 || !direction) return initial;
    while (widths[index+direction] !== undefined) {
        const step = Math.max(6, Math.abs(widths[index+direction]-widths[index])*pixelsPerHz);
        if (Math.abs(distance) < travel+step/2) break;
        travel += step;
        index += direction;
    }
    return widths[index];
}

// Dieselbe Projektion wie das Frequenzraster. Die hinterste Ebene
// begrenzt die gezeichnete Flaeche und den Bereich fuer Maus und Touch.
export function passbandPlane(perspective, y) {
    if (perspective == null) return { left:0, width:1 };
    const back = spectrum3DPlane(1,1,1,perspective);
    if (y < back.bottom || y > 1) return null;
    return spectrum3DPlane(1,1,(1-y)/(1-back.bottom),perspective);
}

function drawPerspective(layer, band, perspective) {
    if (perspective == null) {
        if (layer.svg) layer.svg.style.display = 'none';
        delete layer.dataset.perspective;
        return;
    }
    const back = spectrum3DPlane(1,1,1,perspective);
    if (!layer.svg) {
        const node = tag => document.createElementNS('http://www.w3.org/2000/svg',tag);
        const svg = layer.svg = node('svg');
        svg.setAttribute('viewBox','0 0 1 1');
        svg.setAttribute('preserveAspectRatio','none');
        svg.append(node('path'),node('path'));
        layer.append(svg);
    }
    layer.dataset.perspective = '3d';
    layer.svg.style.display = '';
    const left = Math.max(0, band.left), right = Math.min(1, band.right);
    const far = x => (back.left + back.width*x) + ' ' + back.bottom;
    layer.svg.firstChild.setAttribute('d', left >= right ? '' :
        'M '+left+' 1 L '+far(left)+' L '+far(right)+' L '+right+' 1 Z');
    const line = x => x >= 0 && x <= 1 ? 'M '+x+' 1 L '+far(x)+' ' : '';
    layer.svg.lastChild.setAttribute('d', line(band.left) + line(band.right));
}

export function initRfPassband(charts, field, read, receiving) {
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
    const position = () => passbandPosition(read(), Number(field.value));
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
        const band = position();
        band.perspective = read().perspective;
        if (last?.left === band.left && last.right === band.right && last.perspective === band.perspective) return;
        drawPerspective(layers[0],band,band.perspective);
        last = band;
        for (const layer of layers) {
            if (layer.hidden) layer.hidden = false;
            layer.style.setProperty('--low', band.left*100+'%');
            layer.style.setProperty('--high', band.right*100+'%');
        }
    }
    function hit(chart, x, y, touch = false) {
        if (!receiving() || field.disabled || field.options.length<2) return 0;
        const plane = passbandPlane(chart === charts[0] ? read().perspective : null, y);
        return plane ? passbandEdge(position(), (x-plane.left)/plane.width, chart.clientWidth*plane.width, touch ? 10 : 5) : 0;
    }
    function hover(chart, x, y = 1) {
        chart.classList.toggle('filter-edge', x != null && !active && !!hit(chart,x,y));
    }
    function begin(chart, x, touch, y = 1) {
        if (active) return;
        const edge = hit(chart,x,y,touch);
        if (!edge) return;
        const { side, span } = position();
        const layer = layers[charts.indexOf(chart)];
        const plane = passbandPlane(chart === charts[0] ? read().perspective : null, y);
        const { mode, kiwi } = read();
        active = { chart, layer, mode, kiwi, edge, initial: Number(field.value),
            widths: Array.from(field.options, option=>Number(option.value)),
            pixelsPerHz: chart.clientWidth*plane.width/span/(side ? 1 : 2) };
        chart.classList.add('filter-resizing');
        layer.dataset.edge = edge<0 ? 'low' : 'high';
        layer.dataset.width = field.selectedOptions[0].text;
        return active;
    }
    function resize(drag, deltaX) {
        if (drag !== active || !receiving() || field.disabled) return;
        const { mode, kiwi } = read();
        if (mode !== drag.mode || kiwi !== drag.kiwi) return;
        const width = draggedBandwidth(drag,deltaX);
        if (width === Number(field.value)) return;
        field.value = String(width);
        field.dispatchEvent(new Event('change', { bubbles:true }));
        drag.layer.dataset.width = field.selectedOptions[0].text;
        refresh();
    }
    function finish(drag) {
        if (drag !== active) return;
        drag.chart.classList.remove('filter-resizing','filter-edge');
        delete drag.layer.dataset.edge;
        delete drag.layer.dataset.width;
        active = null;
    }
    return { refresh, hover, begin, resize, finish };
}
