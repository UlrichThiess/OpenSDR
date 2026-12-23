import { locatorCenter, locatorAt, greatCircleRoute } from './locator.js';
import { mufFeed, cachedMuf, mufBandState, mufLevels, fof2Levels } from './muf.js';
import { mapColors, mapView, zoomAt, mufRenderer, drawRoute } from './muf-map.js';
import { noaaMaps } from './muf-noaa.js';
import { initForecast } from './muf-forecast.js';
import { mapWspr } from './muf-wspr.js';
import { mapSpots } from './muf-dx.js';
import { locatorLevel } from './muf-locators.js';
import { mt, mufReading, mufNumber, mufStatus, mufTime } from './muf-text.js';
import { kt } from './kiwi-i18n.js';
import { stationBandName } from './station-view.js';

// Ein Raster entspricht etwa 100 Pixeln, drei Zeilen oder einer Seite.
// Kleine Bewegungen auf dem Trackpad nur anteilig anwenden.
export function wheelZoomFactor({ deltaMode, deltaY }) {
    const unit = deltaMode === 1 ? 3 : deltaMode === 2 ? 1 : 100;
    return 1.1 ** Math.max(-1, Math.min(1, -deltaY / unit));
}

function pathLabel(label, { bearing, km }) {
    const azimuth = bearing == null ? '—' : String(Math.round(bearing) % 360).padStart(3, '0') + '°';
    return label + ': ' + azimuth + ' · ' + mufNumber(Math.round(km)) + ' km';
}

// Die Peillinien liegen auf einer eigenen Zeichenflaeche ueber der Karte.
export function drawMufPaths(ctx, view, home, cursor, showLocators = false) {
    ctx.clearRect(0,0,view.width,view.height);
    if (!cursor || cursor.x < 0 || cursor.y < 0 || cursor.x > view.width || cursor.y > view.height) return '';
    const target = view.location(cursor.x,cursor.y);
    const code = showLocators ? locatorAt(target, locatorLevel(view).length + 2) : '';
    if (!home) return code;
    const short = greatCircleRoute(home, target);
    const long = greatCircleRoute(home, target, { longPath:true });
    drawRoute(ctx, view, long.points, { dashed:true });
    drawRoute(ctx, view, short.points);
    return [code, pathLabel('SP', short), pathLabel('LP', long)].filter(Boolean).join(' · ');
}

export function initBandMuf({ dot, locator, load, loadFoF2, loadWspr, clock = Date.now, noaa = noaaMaps({ clock }) }) {
    const doc = dot.ownerDocument, win = doc.defaultView;
    const dialog = doc.createElement('dialog');
    dialog.className = 'kiwi-dialog muf-dialog';
    dialog.id = 'muf-dialog';
    dialog.setAttribute('aria-labelledby', 'muf-title');
    dialog.innerHTML = `<form method="dialog" class="kiwi-heading">
            <h2 id="muf-title"></h2>
            <span class="muf-model" hidden></span>
            <time class="muf-time"></time>
            <button type="button" class="muf-refresh">↻</button>
            <button type="submit" class="muf-close">×</button>
        </form>
        <div class="muf-view">
            <canvas tabindex="0"></canvas>
            <canvas class="muf-wspr" aria-hidden="true" hidden></canvas>
            <canvas class="muf-spots" aria-hidden="true" hidden></canvas>
            <canvas class="muf-route" aria-hidden="true"></canvas>
            <span class="muf-spot-info wspr-info" hidden></span>
            <span class="muf-wspr-status" role="status" hidden></span>
            <span class="muf-spot-info dx-info" hidden></span>
            <span class="muf-dx-status" role="status" hidden></span>
            <span class="muf-status" role="status" hidden></span>
        </div>
        <div class="muf-legend" aria-hidden="true"></div>
        <div class="muf-toolbar">
            <select class="muf-layer" aria-labelledby="muf-title">
                <option value="muf">MUF(3000)</option>
                <option value="fof2">foF2</option>
            </select>
            <label><span class="muf-opacity-label"></span><input type="range" min="0" max="95" value="45"></label>
            <label><span class="muf-daylight-label"></span><input id="muf-daylight" class="settings-switch" type="checkbox" role="switch" checked></label>
            <label><span class="muf-locators-label"></span><input id="muf-locators" class="settings-switch" type="checkbox" role="switch"></label>
            <label><span>DX-Spots</span><input id="muf-dx" class="settings-switch" type="checkbox" role="switch"></label>
            <label><span>WSPR</span><input id="muf-wspr" class="settings-switch" type="checkbox" role="switch"></label>
            <output class="muf-position"></output>
        </div>
        <div class="muf-forecast">
            <label for="muf-hours" class="muf-forecast-label"></label>
            <button type="button" class="muf-now" disabled></button>
            <div class="muf-track"><input type="range" id="muf-hours" min="0" max="48" step="1" value="0" disabled></div>
            <output class="muf-offset" for="muf-hours"></output>
            <span class="muf-horizon"></span>
        </div>`;
    doc.body.append(dialog);
    const $ = sel => dialog.querySelector(sel);
    const canvas = $('canvas'), route = $('.muf-route');
    const opacity = $('input[type=range]'), daylight = $('#muf-daylight'), locators = $('#muf-locators');
    const toggleWspr = $('#muf-wspr');
    toggleWspr.dataset.help = mt('wsprHelp');
    const wspr = mapWspr($('.muf-wspr'),$('.muf-wspr-status'),$('.wspr-info'),clock,loadWspr);
    const dx = $('#muf-dx');
    const spots = mapSpots(dialog, $('.muf-dx-status'), $('.dx-info'), $('.muf-spots'));
    const forecast = initForecast($,noaa,clock,()=>{ sync(); update(); });
    const drawSpots = () => spots.draw(view, Math.min(win.devicePixelRatio || 1, 2), !forecast.selected && dx.checked, cursor);
    const model = $('.muf-model');
    const layer = $('.muf-layer'), status = $('.muf-status'), time = $('.muf-time');
    const refresh = $('.muf-refresh'), position = $('.muf-position');
    $('#muf-title').textContent = mt('title');
    $('.muf-opacity-label').textContent = mt('opacity');
    $('.muf-daylight-label').textContent = mt('daylight');
    $('.muf-locators-label').textContent = mt('locators');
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
    let render, view, drag, frame, updateMenu, centered, cursor, daylightTimer;
    const states = { muf:{}, fof2:{} };
    const feeds = {
        muf: mufFeed(data => { states.muf = data; update(); },
            load ?? cachedMuf('muf',clock,fetch,undefined,noaa.current), clock),
        fof2: mufFeed(data => { states.fof2 = data; update(); },
            loadFoF2 ?? cachedMuf('fof2', clock), clock)
    };

    function decorate(mark, band) {
        const status = mufBandState(band, reading);
        mark.dataset.muf = status;
        mark.disabled = status === 'neutral';
        mark.setAttribute('aria-haspopup', mark.disabled ? 'false' : 'dialog');
        mark.setAttribute('aria-label', [mt('title'), band && stationBandName(band), !mark.disabled && reading && mufReading(reading),
            band && status !== 'unknown' && mt(status)].filter(Boolean).join(' · '));
    }
    function update() {
        home = locatorCenter(locator.value);
        reading = home && !states.muf.stale && states.muf.field?.sample(home.lat, home.lon);
        decorate(dot, currentBand);
        updateMenu?.();
        if (!dialog.open) return;
        const state = forecast.selected ? forecast.state : states[mode];
        model.hidden = !forecast.selected && !state.field?.model;
        model.textContent = forecast.selected ? mt('prediction') : mt('model');
        model.dataset.help = mt(state.field?.plot ? 'modelPlot' : 'modelHelp');
        showLegend(state.field?.levels ?? (mode === 'muf' ? mufLevels : fof2Levels));
        const stamp = forecast.time ?? state.field?.time;
        const iso = stamp == null ? '' : new Date(stamp).toISOString();
        time.textContent = forecast.selected ? iso.slice(8,10)+'.'+iso.slice(5,7)+'. '+iso.slice(11,16)+' UTC' : mufTime(state.field);
        time.hidden = !iso;
        time.dataset.stale = String(Boolean(state.stale));
        if (iso) time.dateTime = iso;
        status.textContent = forecast.selected && state.failed ? mt('forecastFailed') : mufStatus(state) || (!home ? mt('missing') : '');
        status.hidden = !status.textContent;
        refresh.disabled = !state.canRefresh;
        draw();
    }
    function sync() {
        const open = !doc.hidden && dialog.open;
        forecast.sync(open && mode === 'muf', mode === 'muf');
        // Aktuelle Empfangswege und Spots nicht als Vorhersage darstellen.
        dx.disabled = toggleWspr.disabled = Boolean(forecast.selected);
        wspr.setActive(Boolean(open && !forecast.selected && toggleWspr.checked));
        const showDaylight = open && !forecast.selected && daylight.checked;
        if (showDaylight && daylightTimer == null) {
            draw();
            daylightTimer = setInterval(draw, 60000);
        } else if (!showDaylight && daylightTimer != null) {
            clearInterval(daylightTimer);
            daylightTimer = null;
        }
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
            const field = forecast.selected ? forecast.state.field : states[mode].field;
            render(ctx, view, field, home, Number(opacity.value)/100, daylight.checked ? (forecast.time ?? clock()) : null, locators.checked);
            wspr.draw(view,ratio);
            drawSpots();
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
    function inspect(x,y) {
        cursor = x == null ? null : {x,y};
        if (!view) return;
        spots.inspect(cursor);
        if (toggleWspr.checked) wspr.inspect($('.dx-info').hidden ? cursor : null);
        position.textContent = drawMufPaths(route.getContext('2d'), view, home, cursor, locators.checked);
    }
    canvas.addEventListener('pointerdown', e => {
        if (e.button !== 0 || !view || drag) return;
        canvas.setPointerCapture(e.pointerId);
        canvas.dataset.dragging = '';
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
    function endDrag(event) {
        if (event && drag?.id !== event.pointerId) return;
        drag = null;
        delete canvas.dataset.dragging;
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, endDrag);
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
    locators.addEventListener('change', draw);
    dx.addEventListener('change', drawSpots);
    toggleWspr.addEventListener('change', () => { sync(); draw(); });
    daylight.addEventListener('change', () => {
        sync();
        draw();
    });
    refresh.addEventListener('click', () => forecast.selected ? forecast.retry() : feeds[mode].refresh(true));
    dialog.addEventListener('close', () => {
        endDrag();
        render = cursor = null;
        spots.inspect(null);
        sync();
        returnFocus.focus({preventScroll:true});
    });
    new win.ResizeObserver(draw).observe(canvas);
    dot.addEventListener('click', () => { if (!dot.disabled) open(); });
    locator.addEventListener('input', () => { update(); sync(); });
    doc.addEventListener('visibilitychange', () => {
        sync();
        if (!doc.hidden && dialog.open) update();
    });
    update();
    new win.IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(dot);
    return {
        open, decorate,
        wantsDx: () => Boolean(dialog.open && !forecast.selected && dx.checked),
        updateDx(rows,error,last) {
            spots.update(rows,error,last);
            if (dialog.open && dx.checked) drawSpots();
        },
        setBand(band) { currentBand = band; update(); sync(); },
        onRefresh(fn) { updateMenu = fn; }
    };
}
