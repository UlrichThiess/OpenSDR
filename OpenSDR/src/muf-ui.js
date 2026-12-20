import { locatorCenter, greatCircleRoute } from './locator.js';
import { mufFeed, fetchMuf, mufBandState, mufLevels, fof2Levels } from './muf.js';
import { mapColors, mapView, zoomAt, mufRenderer, drawRoute } from './muf-map.js';
import { mt, mufReading, mufNumber, mufStatus, mufTime } from './muf-text.js';
import { kt } from './kiwi-i18n.js';
import { stationBandName } from './station-view.js';

// Ein Raster entspricht etwa 100 Pixeln, drei Zeilen oder einer Seite.
// Kleine Bewegungen auf dem Trackpad nur anteilig anwenden.
export function wheelZoomFactor({ deltaMode, deltaY }) {
    const unit = deltaMode === 1 ? 3 : deltaMode === 2 ? 1 : 100;
    return 1.1 ** Math.max(-1, Math.min(1, -deltaY / unit));
}

export function initBandMuf({ dot, locator, load, loadFoF2, clock }) {
    const doc = dot.ownerDocument, win = doc.defaultView;
    const dialog = doc.createElement('dialog');
    dialog.className = 'kiwi-dialog muf-dialog';
    dialog.id = 'muf-dialog';
    dialog.setAttribute('aria-labelledby', 'muf-title');
    dialog.innerHTML = `<form method="dialog" class="kiwi-heading">
            <h2 id="muf-title"></h2>
            <select class="muf-layer" aria-labelledby="muf-title">
                <option value="muf">MUF(3000)</option>
                <option value="fof2">foF2</option>
            </select>
            <time class="muf-time"></time>
            <button type="button" class="muf-refresh">↻</button>
            <button type="submit" class="muf-close">×</button>
        </form>
        <div class="muf-view">
            <canvas tabindex="0"></canvas>
            <canvas class="muf-route" aria-hidden="true"></canvas>
            <span class="muf-status" role="status" hidden></span>
        </div>
        <div class="muf-legend" aria-hidden="true"></div>
        <div class="muf-toolbar">
            <label><span></span><input type="range" min="0" max="95" value="45"></label>
            <output class="muf-position"></output>
        </div>`;
    doc.body.append(dialog);
    const $ = sel => dialog.querySelector(sel);
    const canvas = $('canvas'), route = $('.muf-route'), opacity = $('input');
    const layer = $('.muf-layer'), status = $('.muf-status'), time = $('.muf-time');
    const refresh = $('.muf-refresh'), position = $('.muf-position');
    $('#muf-title').textContent = mt('title');
    $('label span').textContent = mt('opacity');
    $('.muf-close').setAttribute('aria-label', kt('close'));
    refresh.setAttribute('aria-label', mt('refresh'));
    refresh.dataset.help = mt('refresh');
    canvas.setAttribute('aria-label', mt('title'));
    const legend = $('.muf-legend');
    let previousLevels;
    function showLegend(levels) {
        if (previousLevels === levels) return;
        previousLevels = levels;
        legend.replaceChildren();
        for (const [i,color] of mapColors(levels).entries()) {
            const part = doc.createElement('span');
            part.style.background = color;
            if (i) part.textContent = mufNumber(levels[i-1]);
            legend.append(part);
        }
        const unit = doc.createElement('b');
        unit.textContent = 'MHz';
        legend.append(unit);
    }

    let visible = false, currentBand, home, reading, mode = 'muf';
    let render, view, drag, frame, updateMenu, centered, cursor;
    const states = { muf:{}, fof2:{} };
    const feeds = {
        muf: mufFeed(data => { states.muf = data; update(); }, load, clock),
        fof2: mufFeed(data => { states.fof2 = data; update(); },
            loadFoF2 ?? (() => fetchMuf(fetch, clock, 'fof2')), clock)
    };

    function decorate(mark, band) {
        const status = mufBandState(band, reading);
        mark.dataset.muf = status;
        mark.setAttribute('aria-label', [mt('title'), band && stationBandName(band), reading && mufReading(reading),
            band && status !== 'unknown' && mt(status)].filter(Boolean).join(' · '));
    }
    function update() {
        home = locatorCenter(locator.value);
        reading = home && states.muf.field?.sample(home.lat, home.lon);
        decorate(dot, currentBand);
        updateMenu?.();
        if (!dialog.open) return;
        const state = states[mode];
        showLegend(state.field?.levels ?? (mode === 'muf' ? mufLevels : fof2Levels));
        time.textContent = mufTime(state.field);
        time.hidden = !state.field;
        if (state.field) time.dateTime = new Date(state.field.time).toISOString();
        status.textContent = mufStatus(state) || (!home ? mt('missing') : '');
        status.hidden = !status.textContent;
        refresh.disabled = !state.canRefresh;
        draw();
    }
    function sync() {
        const open = !doc.hidden && dialog.open;
        feeds.muf.setActive((open && mode === 'muf') || Boolean(!doc.hidden && visible && home));
        feeds.fof2.setActive(open && mode === 'fof2');
    }
    layer.addEventListener('change', () => {
        mode = layer.value;
        sync();
        update();
    });
    function draw() {
        if (frame || !dialog.open) return;
        frame = win.requestAnimationFrame(() => {
            frame = null;
            if (!dialog.open) return;
            const width = canvas.clientWidth, height = canvas.clientHeight;
            if (!width || !height) return;
            const ratio = Math.min(win.devicePixelRatio || 1, 2);
            if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
                canvas.width = route.width = Math.round(width * ratio);
                canvas.height = route.height = Math.round(height * ratio);
            }
            view = mapView(width, height, view || home || {lat:0,lon:0}, view?.zoom);
            const ctx = canvas.getContext('2d');
            ctx.setTransform(ratio,0,0,ratio,0,0);
            render ??= mufRenderer(() => doc.createElement('canvas'));
            render(ctx, view, states[mode].field, home, Number(opacity.value)/100);
            route.getContext('2d').setTransform(ratio,0,0,ratio,0,0);
            inspect(cursor?.x, cursor?.y);
        });
    }
    let returnFocus = dot;
    function open(trigger = dot) {
        returnFocus = trigger;
        centered = true;
        view = drag = cursor = null;
        position.textContent = '';
        dialog.showModal();
        update();
        sync();
    }
    function center() {
        centered = true;
        view = null;
        position.textContent = '';
        draw();
    }
    function zoom(factor, x, y) {
        if (!view) return;
        if (x != null) centered = false;
        view = zoomAt(view,x ?? view.width/2,y ?? view.height/2,factor);
        if (centered && home) view = mapView(view.width,view.height,home,view.zoom);
        position.textContent = '';
        draw();
    }
    // Die Peillinie hat eine eigene Zeichenflaeche. Mausbewegungen zeichnen
    // weder die Landkarte noch die Isolinien neu.
    function inspect(x,y) {
        cursor = x == null ? null : {x,y};
        if (!view) return;
        const ctx = route.getContext('2d');
        ctx.clearRect(0,0,view.width,view.height);
        position.textContent = '';
        if (!cursor || x < 0 || y < 0 || x > view.width || y > view.height) return;
        const field = states[mode].field;
        const target = view.location(x,y);
        const point = field?.points?.find(p => {
            const [px,py] = view.project(p.lat,p.lon);
            return Math.hypot(px-x,py-y) <= 6;
        });
        const details = [];
        if (home) {
            const path = greatCircleRoute(home, target);
            drawRoute(ctx, view, path.points);
            if (path.bearing != null) details.push(Math.round(path.bearing) % 360 + '°');
            details.push(mufNumber(Math.round(path.km)) + ' km');
        }
        if (point) details.push(point.code, mufNumber(point.mhz) + ' MHz', new Date(point.time).toISOString().slice(11,16) + ' UTC');
        else details.push(mufReading(field?.sample(target.lat,target.lon)));
        position.textContent = details.filter(Boolean).join(' · ');
    }
    canvas.addEventListener('pointerdown', e => {
        if (e.button !== 0 || !view || drag) return;
        canvas.setPointerCapture(e.pointerId);
        drag = { view, id:e.pointerId, x:e.clientX, y:e.clientY };
        inspect(e.offsetX,e.offsetY);
    });
    canvas.addEventListener('pointermove', e => {
        if (!view) return;
        if (drag?.id === e.pointerId) {
            const { width,height,zoom } = drag.view;
            const target = drag.view.location(width/2+drag.x-e.clientX, height/2+drag.y-e.clientY);
            centered = false;
            view = mapView(width,height,target,zoom);
            cursor = { x:e.offsetX, y:e.offsetY };
            draw();
            return;
        }
        inspect(e.offsetX,e.offsetY);
    });
    canvas.addEventListener('lostpointercapture', () => { drag = null; });
    canvas.addEventListener('pointerleave', () => inspect());
    canvas.addEventListener('wheel', e => {
        e.preventDefault();
        const factor = wheelZoomFactor(e);
        if (factor === 1) return;
        zoom(factor, e.offsetX, e.offsetY);
        cursor = { x:e.offsetX, y:e.offsetY };
    }, { passive:false });
    canvas.addEventListener('keydown', e => {
        if (!view) return;
        const moves = { ArrowRight:[60,0], ArrowLeft:[-60,0], ArrowUp:[0,-60], ArrowDown:[0,60] };
        if (e.key === 'Home') center();
        else if (['+','=','-'].includes(e.key)) zoom(e.key === '-' ? 1/1.5 : 1.5);
        else if (Object.hasOwn(moves,e.key)) {
            const [x,y] = moves[e.key];
            const target = view.location(view.width/2+x, view.height/2+y);
            centered = false;
            view = mapView(view.width,view.height,target,view.zoom);
            draw();
        } else return;
        e.preventDefault();
        e.stopPropagation();
    });
    opacity.addEventListener('input', draw);
    refresh.addEventListener('click', () => feeds[mode].refresh(true));
    dialog.addEventListener('close', () => {
        drag = render = cursor = null;
        sync();
        returnFocus.focus({preventScroll:true});
    });
    new win.ResizeObserver(draw).observe(canvas);
    dot.addEventListener('click', () => open());
    locator.addEventListener('input', () => { update(); sync(); });
    doc.addEventListener('visibilitychange', sync);
    update();
    new win.IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(dot);
    return {
        open, decorate,
        setBand(band) { currentBand = band; update(); sync(); },
        onRefresh(fn) { updateMenu = fn; }
    };
}
