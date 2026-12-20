import { locatorCenter, normalizeLocator } from './locator.js';
import { mufFeed, mufBandState, mufLevels } from './muf.js';
import { mufColors, mapView, zoomAt, mufRenderer } from './muf-map.js';
import { mt, mufReading, mufNumber, mufStatus } from './muf-text.js';
import { kt } from './kiwi-i18n.js';
import { stationBandName } from './station-view.js';

export function initBandMuf({ button, dot, locator, load }) {
    const doc = button.ownerDocument, win = doc.defaultView;
    const dialog = doc.createElement('dialog');
    dialog.className = 'kiwi-dialog muf-dialog';
    dialog.id = 'muf-dialog';
    dialog.setAttribute('aria-labelledby', 'muf-title');
    dialog.innerHTML = `<form method="dialog" class="kiwi-heading">
            <h2 id="muf-title"></h2>
            <button type="button" class="muf-refresh">↻</button>
            <button type="submit" class="muf-close">×</button>
        </form>
        <div class="muf-info"><strong></strong><span role="status"></span></div>
        <div class="muf-view"><canvas tabindex="0"></canvas></div>
        <div class="muf-legend" aria-hidden="true"></div>
        <div class="muf-toolbar">
            <button type="button" class="muf-minus">−</button>
            <button type="button" class="muf-plus">+</button>
            <button type="button" class="muf-reset"></button>
            <label><span></span><input type="range" min="0" max="95" value="60"></label>
            <output class="muf-position"></output>
        </div>
        <div class="muf-footer"><span></span>
            <a href="https://prop.kc2g.com/about/" target="_blank" rel="noopener noreferrer">KC2G · GIRO / INGV ↗</a>
        </div>`;
    doc.body.append(dialog);
    const $ = sel => dialog.querySelector(sel);
    const canvas = $('canvas'), opacity = $('input'), pin = $('.muf-info strong');
    const plus = $('.muf-plus'), minus = $('.muf-minus'), reset = $('.muf-reset');
    const refresh = $('.muf-refresh'), position = $('.muf-position');
    $('#muf-title').textContent = mt('title') + ' · MUF(3000)';
    $('#muf-title').dataset.help = mt('meaning');
    $('.muf-footer span').textContent = mt('hint');
    $('label span').textContent = mt('opacity');
    $('.muf-close').setAttribute('aria-label', kt('close'));
    for (const [control, name] of [[refresh,mt('refresh')],[plus,'Zoom +'],[minus,'Zoom −'],[canvas,mt('title')]]) {
        control.setAttribute('aria-label', name);
        if (control !== canvas) control.dataset.help = name;
    }
    const legend = $('.muf-legend');
    for (const [i,color] of mufColors.entries()) {
        const part = doc.createElement('span');
        part.style.background = color;
        if (i) part.textContent = mufNumber(mufLevels[i-1]);
        legend.append(part);
    }
    const unit = doc.createElement('b');
    unit.textContent = 'MHz';
    legend.append(unit);

    let state = {}, visible = false, currentBand, home, code, reading;
    let render, view, drag, frame, selected, updateMenu, centered;
    const feed = mufFeed(data => {
        state = data;
        update();
    }, load);

    function decorate(mark, item, band) {
        const status = mufBandState(band, reading);
        mark.dataset.muf = status;
        const detail = [
            !home && mt('missing'), reading && 'MUF(3000) · ' + code + ' · ' + mufReading(reading),
            band && status !== 'unknown' && mt(status),
            (home || state.field) && mufStatus(state), mt('meaning')
        ].filter(Boolean).join('\n');
        item.dataset.helpDetail = band ? detail : '';
        mark.dataset.help = [mt('title'), band && item.dataset.help, detail].filter(Boolean).join('\n');
        mark.setAttribute('aria-label', [mt('title'), band && stationBandName(band), reading && mufReading(reading),
            band && status !== 'unknown' && mt(status)].filter(Boolean).join(' · '));
    }
    function update() {
        code = normalizeLocator(locator.value);
        home = locatorCenter(code);
        reading = home && state.field?.sample(home.lat, home.lon);
        decorate(dot, button, currentBand);
        updateMenu?.();
        if (!dialog.open) return;
        pin.textContent = [selected && stationBandName(selected), code || mt('missing'), mufReading(reading)].filter(Boolean).join(' · ');
        pin.dataset.muf = mufBandState(selected,reading);
        $('.muf-info span').textContent = mufStatus(state);
        reset.textContent = code || '1×';
        reset.dataset.help = code ? mt('reset') : '1×';
        refresh.disabled = !!state.pending;
        draw();
    }
    function sync() {
        feed.setActive(!doc.hidden && (dialog.open || Boolean(visible && home)));
    }
    function draw() {
        if (frame || !dialog.open) return;
        frame = win.requestAnimationFrame(() => {
            frame = null;
            if (!dialog.open) return;
            const width = canvas.clientWidth, height = canvas.clientHeight;
            if (!width || !height) return;
            const ratio = Math.min(win.devicePixelRatio || 1, 2);
            if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
                canvas.width = Math.round(width * ratio);
                canvas.height = Math.round(height * ratio);
            }
            view = mapView(width, height, view || home || {lat:0,lon:0}, view?.zoom);
            const ctx = canvas.getContext('2d');
            ctx.setTransform(ratio,0,0,ratio,0,0);
            render ??= mufRenderer(() => doc.createElement('canvas'));
            render(ctx, view, state.field, home, code, Number(opacity.value)/100);
            minus.disabled = view.zoom <= 1;
            plus.disabled = view.zoom >= 6;
        });
    }
    function open(band) {
        selected = band;
        centered = true;
        view = drag = null;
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
        const {lat,lon} = view.location(x,y);
        const point = state.field?.points?.find(p => {
            const [px,py] = view.project(p.lat,p.lon);
            return Math.hypot(px-x,py-y) <= 6;
        });
        position.textContent = point ? point.code + ' · ' + mufNumber(point.mhz) + ' MHz · ' + new Date(point.time).toISOString().slice(11,16) + ' UTC'
            : [mufNumber(lat) + '°, ' + mufNumber(lon) + '°', mufReading(state.field?.sample(lat,lon))].filter(Boolean).join(' · ');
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
            draw();
        }
        inspect(e.offsetX,e.offsetY);
    });
    canvas.addEventListener('lostpointercapture', () => { drag = null; });
    canvas.addEventListener('pointerleave', () => { position.textContent = ''; });
    canvas.addEventListener('wheel', e => {
        e.preventDefault();
        zoom(e.deltaY < 0 ? 1.2 : 1/1.2, e.offsetX, e.offsetY);
        if (view) inspect(e.offsetX,e.offsetY);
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
    plus.addEventListener('click', () => zoom(1.5));
    minus.addEventListener('click', () => zoom(1/1.5));
    reset.addEventListener('click', center);
    opacity.addEventListener('input', draw);
    refresh.addEventListener('click', () => feed.refresh(true));
    dialog.addEventListener('close', () => {
        drag = render = null;
        sync();
        dot.focus({preventScroll:true});
    });
    new win.ResizeObserver(draw).observe(canvas);
    dot.addEventListener('click', () => open(currentBand));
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
