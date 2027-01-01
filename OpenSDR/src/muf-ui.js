import { aprsInfo } from './aprs/view.js';
import { detachAtPointer } from './desktop.js';
import { workspaceFrame, workspaceOn } from './workspace.js';
import { locatorCenter, locatorAt, greatCircleRoute } from './locator.js';
import { mufFeed, cachedMuf, mufBandState } from './muf.js';
import { mapView, trafficOverview, zoomAt, mufRenderer, drawRoute } from './muf-map.js';
import { noaaCurrent } from './muf-noaa.js';
import { mapWspr } from './muf-wspr.js';
import { shipInfo } from './ais/text.js';
import { mapDetails } from './map-details.js';
import { mapAircraft, mapTraffic } from './adsb/map.js';
import { mapFt } from './muf-ft.js';
import { mapSpots } from './muf-dx.js';
import { locatorLevel } from './muf-locators.js';
import { mt, mufReading, mufNumber, mufStatus, mufTime } from './muf-text.js';
import { kt } from './kiwi-i18n.js';
import { stationBandName, stationHelp } from './station-view.js';
import { mapStations } from './muf-stations.js';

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
export function drawMufPaths(ctx, view, home, cursor, showLocators = false, showBearings = true) {
    ctx.clearRect(0,0,view.width,view.height);
    if (!cursor || cursor.x < 0 || cursor.y < 0 || cursor.x > view.width || cursor.y > view.height) return '';
    const target = view.location(cursor.x,cursor.y);
    const code = showLocators ? locatorAt(target, locatorLevel(view).length + 2) : '';
    if (!home) return code;
    const short = greatCircleRoute(home, target);
    const long = greatCircleRoute(home, target, { longPath:true });
    if (showBearings) {
        drawRoute(ctx, view, long.points, { dashed:true });
        drawRoute(ctx, view, short.points);
    }
    return [code, pathLabel('SP', short), pathLabel('LP', long)].filter(Boolean).join('\n');
}

export function initBandMuf({ desktop, dot, locator, stationButton, refreshStations, selectStation, stationTime, hfdlActivity, aprsButton, aisButton, adsbButton, inspectAircraft, ftButton, ftSearch, selectFtCall, load, loadFoF2, loadWspr, clock = Date.now }) {
    const doc = dot.ownerDocument, win = doc.defaultView;
    const schedule = desktop ? workspaceFrame : callback=>win.requestAnimationFrame(callback);
    const pixelRatio = () => Math.min(dialog.ownerDocument?.defaultView?.devicePixelRatio || win.devicePixelRatio || 1, 2);
    const dialog = doc.createElement('dialog');
    dialog.className = 'kiwi-dialog muf-dialog';
    dialog.id = 'muf-dialog';
    dialog.setAttribute('aria-labelledby', 'muf-title');
    dialog.innerHTML = `<form method="dialog" class="kiwi-heading">
            <h2 id="muf-title"></h2>
            <span class="muf-model" hidden></span>
            <time class="muf-time"></time>
            <button type="button" class="muf-refresh">↻</button>
            <button type="button" class="muf-size">
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4">
                    <path/>
                </svg>
            </button>
            <button type="submit" class="muf-close">×</button>
        </form>
        <div class="muf-body">
        <div class="muf-view">
            <canvas tabindex="0"></canvas>
            <canvas class="muf-wspr" aria-hidden="true" hidden></canvas>
            <canvas class="muf-spots" aria-hidden="true" hidden></canvas>
            <canvas class="muf-ft" aria-hidden="true" hidden></canvas>
            <canvas class="muf-adsb" aria-hidden="true" hidden></canvas>
            <div class="muf-spot-info adsb-info" hidden></div>
            <canvas class="muf-adsb muf-ships" aria-hidden="true" hidden></canvas>
            <canvas class="muf-adsb muf-aprs" aria-hidden="true" hidden></canvas>
            <span class="muf-spot-info ship-info" hidden></span>
            <span class="muf-spot-info aprs-info" hidden></span>
            <span class="muf-spot-info ft-info" hidden></span>
            <canvas class="muf-stations" aria-hidden="true" hidden></canvas>
            <span class="muf-spot-info station-info" hidden></span>
            <canvas class="muf-route" aria-hidden="true"></canvas>
            <span class="muf-spot-info wspr-info" hidden></span>
            <span class="muf-wspr-status" role="status" hidden></span>
            <span class="muf-spot-info dx-info" hidden></span>
            <span class="muf-dx-status" role="status" hidden></span>
            <span class="muf-status" role="status" hidden></span>
        </div>
        <div class="muf-toolbar">
            <select class="muf-layer" aria-labelledby="muf-title">
                <option value="muf">MUF(3000)</option>
                <option value="fof2">foF2</option>
                <option value="off">${mt('off')}</option>
            </select>
            <label><span class="muf-opacity-label"></span><input type="range" min="0" max="95" value="45"></label>
            <label><span class="muf-path-label"></span><input id="muf-path" class="settings-switch" type="checkbox" role="switch" checked></label>
            <label><span class="muf-daylight-label"></span><input id="muf-daylight" class="settings-switch" type="checkbox" role="switch" checked></label>
            <label><span class="muf-locators-label"></span><input id="muf-locators" class="settings-switch" type="checkbox" role="switch"></label>
            <label><span class="muf-water-label"></span><input id="muf-water" class="settings-switch" type="checkbox" role="switch"></label>
            <label><span class="muf-cities-label"></span><input id="muf-cities" class="settings-switch" type="checkbox" role="switch"></label>
            <label><span class="muf-regions-label"></span><input id="muf-regions" class="settings-switch" type="checkbox" role="switch"></label>
            <label><span class="muf-stations-label"></span><input id="muf-stations" class="settings-switch" type="checkbox" role="switch"></label>
            <label><span>DX-Spots</span><input id="muf-dx" class="settings-switch" type="checkbox" role="switch"></label>
            <label><span>WSPR</span><input id="muf-wspr" class="settings-switch" type="checkbox" role="switch"></label>
            <label><span><span class="muf-ft4">FT4</span> / <span class="muf-ft8">FT8</span></span><input id="muf-ft" class="settings-switch" type="checkbox" role="switch"></label>
            <label><span>AIS</span><input id="muf-ais" class="settings-switch" type="checkbox" role="switch"></label>
            <label><span>APRS</span><input id="muf-aprs" class="settings-switch" type="checkbox" role="switch"></label>
            <label><span>ADS-B / HFDL</span><input id="muf-adsb" class="settings-switch" type="checkbox" role="switch"></label>
            <output class="muf-position"></output>
        </div>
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
    const drawSpots = () => spots.draw(view, pixelRatio(), dx.checked, cursor);
    const ft = mapFt($('.muf-ft'), $('.ft-info'));
    const toggleFt = $('#muf-ft');
    toggleFt.dataset.help = mt('ftHelp');
    const drawFt = () => ft.draw(view, pixelRatio(), toggleFt.checked, cursor, ftCall);
    const air = mapAircraft($('.muf-adsb'),$('.adsb-info'),inspectAircraft);
    const sea = mapTraffic($('.muf-ships'),$('.ship-info'),{
        ship:true, info:shipInfo, label:row=>row.name || row.call || row.id, direction:row=>row.heading ?? row.track
    });
    const details = mapDetails(doc,draw);
    const water = $('#muf-water'), cities = $('#muf-cities'), regions = $('#muf-regions');
    let marine = false, stationSession, generalView;
    const toggleStations = $('#muf-stations');
    const stations = mapStations($('.muf-stations'),$('.station-info'),row=>{
        const text = row.dab || row.dvb ? stationHelp(row) : stationHelp(row,home,stationTime?.());
        const activity = row.hfdl && hfdlActivity?.label(row);
        return activity ? text+'\n'+activity : text;
    });
    let stationRows = [], stationFit;
    const choices = {...desktop?.mapDetails};
    function rememberChoice(key,value) {
        if (stationSession || (key==='path' && pathBeforeTraffic!=null)) return;
        choices[key] = value;
        if (desktop) desktop.mapDetails = choices;
    }
    if (choices.opacity!=null) opacity.value = String(choices.opacity);
    opacity.addEventListener('change',()=>rememberChoice('opacity',Number(opacity.value)));
    for (const key of ['water','cities','regions','stations','daylight','locators','path','dx','wspr','ft']) {
        const input = $('#muf-'+key);
        if (choices[key]!=null) input.checked = choices[key];
        input.addEventListener('change',()=>rememberChoice(key==='water' && marine ? 'marine' : key,input.checked));
    }
    for (const key of ['water','cities','regions','stations']) {
        $('.muf-'+key+'-label').textContent = mt(key);
        const input = $('#muf-'+key);
        input.dataset.help = mt(key+'Help');
        input.addEventListener('change',()=>{
            if (key==='stations') {
                stationFit = undefined;
                if (input.checked) refreshStations?.();
            }
            draw();
        });
    }
    const toggleAprs = $('#muf-aprs');
    const radio = mapTraffic($('.muf-aprs'),$('.aprs-info'),{
        aprs:true, info:aprsInfo, label:row=>row.name || row.source
    });
    let packets=[],selectedAprs,receivingAprs=false;
    const toggleShips = $('#muf-ais');
    let ships=[],selectedShip,receivingShips=false;
    const toggleAir = $('#muf-adsb'), togglePath = $('#muf-path');
    let planes=[],selectedPlane,receivingAir=false,pathBeforeTraffic;
    function setTrafficLayer(toggle,enabled,syncLayer = true) {
        toggle.checked = enabled;
        if (syncLayer && toggle !== toggleAprs) syncTrafficMode();
        else if (toggle === toggleShips) syncWater();
        if (toggleAprs.checked || toggleShips.checked || toggleAir.checked) {
            // Nur beim Einschalten ausblenden. Die manuelle Wahl bleibt
            // auch beim Wechsel zwischen einzelnen Flugzeugen erhalten.
            if (pathBeforeTraffic != null) return;
            pathBeforeTraffic = togglePath.checked;
            togglePath.checked = false;
        } else if (pathBeforeTraffic != null) {
            togglePath.checked = pathBeforeTraffic;
            pathBeforeTraffic = undefined;
        }
    }
    function drawTraffic() {
        air.draw(view,pixelRatio(),planes,toggleAir.checked,selectedPlane);
        sea.draw(view,pixelRatio(),ships,toggleShips.checked,selectedShip);
        radio.draw(view,pixelRatio(),packets,toggleAprs.checked,selectedAprs);
    }
    const model = $('.muf-model');
    model.textContent = mt('model');
    const layer = $('.muf-layer'), status = $('.muf-status'), time = $('.muf-time');
    const refresh = $('.muf-refresh'), position = $('.muf-position');
    $('#muf-title').textContent = mt('title');
    $('.muf-opacity-label').textContent = mt('opacity');
    $('.muf-path-label').textContent = mt('path');
    $('.muf-daylight-label').textContent = mt('daylight');
    $('.muf-locators-label').textContent = mt('locators');
    $('.muf-close').setAttribute('aria-label', kt('close'));
    const size = $('.muf-size');
    function maximize(enabled) {
        dialog.dataset.maximized = String(enabled);
        size.dataset.help = mt(enabled ? 'restore' : 'maximize');
        size.setAttribute('aria-label', size.dataset.help);
        $('.muf-size path').setAttribute('d', enabled ? 'M5 5V2H14V11H11 M2 5H11V14H2Z' : 'M2 2H14V14H2Z');
    }
    maximize(desktop?.mapMaximized ?? false);
    size.addEventListener('click', () => {
        cursor = null;
        maximize(dialog.dataset.maximized !== 'true');
        if (desktop && !stationSession) desktop.mapMaximized = dialog.dataset.maximized === 'true';
        draw();
    });
    refresh.setAttribute('aria-label', mt('refresh'));
    refresh.dataset.help = mt('refresh');
    canvas.setAttribute('aria-label', mt('title'));

    let visible = false, currentBand, currentArea, home, reading, layerBeforeTraffic;
    let restoreLayerOnClose = false;
    let render, view, initialView, drag, frame, updateMenu, centered, cursor, daylightTimer;
    layer.value = desktop?.mapLayer ?? 'muf';
    const states = { muf:{}, fof2:{}, off:{} };
    const feeds = {
        muf: mufFeed(data => { states.muf = data; update(); },
            load ?? cachedMuf('muf', clock, fetch, undefined, noaaCurrent({ clock })), clock),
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
        const state = states[layer.value];
        const off = layer.value === 'off';
        opacity.disabled = off;
        refresh.hidden = off;
        model.hidden = !state.field?.model;
        model.dataset.help = mt(state.field?.plot ? 'modelPlot' : 'modelHelp');
        time.textContent = mufTime(state.field);
        time.hidden = !state.field;
        time.dataset.stale = String(Boolean(state.stale));
        if (state.field) time.dateTime = new Date(state.field.time).toISOString();
        updateStatus();
        refresh.disabled = !state.canRefresh;
        draw();
    }
    function updateStatus() {
        const missing = stationSession && toggleStations.checked && stations.empty;
        const message = missing ? mt('noStations') :
            (layer.value!=='off' && mufStatus(states[layer.value])) || (!home && togglePath.checked ? mt('missing') : '');
        if (status.textContent!==message) status.textContent = message;
        status.hidden = !message;
    }
    function sync() {
        const open = !(dialog.ownerDocument || doc).hidden && dialog.open;
        // Die Tag-Nacht-Grenze folgt der Uhr auch ohne neue Ionosphaerendaten.
        wspr.setActive(Boolean(open && toggleWspr.checked));
        const showDaylight = open && daylight.checked;
        if (showDaylight && daylightTimer == null) {
            draw();
            daylightTimer = setInterval(draw, 60000);
        } else if (!showDaylight && daylightTimer != null) {
            clearInterval(daylightTimer);
            daylightTimer = null;
        }
        feeds.muf.setActive((open && layer.value === 'muf') || Boolean(!dot.ownerDocument.hidden && visible && home));
        feeds.fof2.setActive(open && layer.value === 'fof2');
    }
    function syncWater() {
        if (stationSession) return;
        const shipping = currentArea === 'marine' || !!toggleShips.checked;
        if (marine !== shipping) {
            marine = shipping;
            water.checked = marine ? choices.marine !== false : !!choices.water;
        }
    }
    function syncTrafficMode() {
        if (stationSession) return;
        // Nur beim Wechsel umschalten. Eine manuelle Wahl waehrend des
        // Schiffs- oder Flugfunks bleibt auch bei neuen Positionen erhalten.
        syncWater();
        const traffic = restoreLayerOnClose || marine || currentArea === 'air' || toggleAir.checked;
        if (traffic && layerBeforeTraffic == null) {
            layerBeforeTraffic = layer.value;
            layer.value = 'off';
        } else if (!traffic && layerBeforeTraffic != null) {
            layer.value = layerBeforeTraffic;
            layerBeforeTraffic = undefined;
        }
        sync();
    }
    layer.addEventListener('change', () => {
        if (desktop && !stationSession && layerBeforeTraffic == null) desktop.mapLayer = layer.value;
        sync();
        update();
    });
    function drawDetails(ctx,view) {
        details(ctx,view,{water:water.checked,ports:toggleShips.checked,cities:cities.checked,regions:regions.checked});
    }
    function draw() {
        if (frame || !dialog.open) return;
        frame = schedule(() => {
            frame = null;
            if (!dialog.open) return;
            const width = canvas.clientWidth, height = canvas.clientHeight;
            if (!width || !height) return;
            const ratio = pixelRatio();
            if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
                canvas.width = route.width = Math.round(width * ratio);
                canvas.height = route.height = Math.round(height * ratio);
            }
            if (toggleStations.checked) {
                const fit = stations.update(stationRows);
                // Bei einer neuen Treffergeometrie einpassen. Reine Zeit- oder
                // Sortieraenderungen duerfen manuelles Zoomen nicht zuruecksetzen.
                if (fit !== stationFit) {
                    if (!stationFit || fit.lat!==stationFit.lat || fit.lon!==stationFit.lon || fit.zoom!==stationFit.zoom) {
                        centered = false;
                        view = null;
                        initialView = fit;
                    }
                    stationFit = fit;
                }
            }
            if (stationSession) updateStatus();
            const target = view || initialView || home || {lat:0,lon:0};
            view = mapView(width, height, target, target.zoom);
            initialView = null;
            const ctx = canvas.getContext('2d');
            ctx.setTransform(ratio,0,0,ratio,0,0);
            render ??= mufRenderer(() => doc.createElement('canvas'));
            render(ctx, view, states[layer.value].field, stationSession && !togglePath.checked ? null : home, Number(opacity.value)/100, daylight.checked ? clock() : null, locators.checked, drawDetails);
            wspr.draw(view,ratio);
            drawSpots();
            drawFt();
            drawTraffic();
            stations.draw(view,ratio,toggleStations.checked);
            route.getContext('2d').setTransform(ratio,0,0,ratio,0,0);
            inspect(cursor?.x, cursor?.y);
        });
    }
    let returnFocus = dot, ftCall;
    function detachMap(event, start) {
        const rect = dialog.getBoundingClientRect();
        const maximized = dialog.dataset.maximized==='true';
        const grab = start ? {offsetX:start.clientX-rect.left,offsetY:start.clientY-rect.top} : undefined;
        const changed = detached=>{
            if (detached && !stationSession) desktop.mapDetached = true;
            maximize(detached || maximized);
            sync();
            draw();
        };
        if (!event) return desktop.resume('map',dialog,mt('title'),changed);
        return desktop.open('map',dialog,mt('title'),event,rect,320,changed,grab);
    }
    function activeTraffic() {
        if (receivingShips) return toggleShips;
        if (receivingAprs) return toggleAprs;
        if (receivingAir) return toggleAir;
        if (toggleShips.checked || currentBand?.mode === 'AIS') return toggleShips;
        if (toggleAprs.checked || currentBand?.mode === 'APRS') return toggleAprs;
        if (toggleAir.checked || currentArea === 'air') return toggleAir;
    }
    // Die Senderansicht belegt nur voruebergehend dasselbe Kartenfenster.
    // Auch voruebergehende MUF- und Pfadwerte der Verkehrsfenster erhalten.
    const switches = [togglePath,daylight,locators,water,cities,regions,toggleStations,dx,toggleWspr,
        toggleFt,toggleShips,toggleAprs,toggleAir];
    function openStations() {
        stationSession ??= {
            checks:switches.map(input=>input.checked), layer:layer.value, opacity:opacity.value,
            pathBeforeTraffic,layerBeforeTraffic,restoreLayerOnClose,marine,stationFit,
            maximized:dialog.dataset.maximized==='true', view:dialog.open ? view : generalView
        };
        for (const input of switches) input.checked = input===daylight || input===toggleStations;
        layer.value = 'off';
        pathBeforeTraffic = layerBeforeTraffic = stationFit = undefined;
        restoreLayerOnClose = false;
        open(stationButton,true,null,null);
    }
    function restoreStations() {
        if (!stationSession) return;
        switches.forEach((input,i)=>{ input.checked=stationSession.checks[i]; });
        layer.value = stationSession.layer;
        opacity.value = stationSession.opacity;
        ({pathBeforeTraffic,layerBeforeTraffic,restoreLayerOnClose,marine,stationFit} = stationSession);
        generalView = stationSession.view;
        maximize(stationSession.maximized);
        stationSession = null;
        stations.inspect(null);
    }
    function open(trigger = dot, restore = false, row, toggle) {
        const senderView = trigger===stationButton;
        if (!senderView) restoreStations();
        if (toggle===undefined) toggle = trigger===ftButton ? null : activeTraffic();
        returnFocus = trigger;
        ftCall = trigger === ftButton ? ftSearch?.value.trim().toUpperCase() : undefined;
        selectedAprs = toggle === toggleAprs ? row?.id : undefined;
        selectedPlane = toggle === toggleAir ? row?.id : undefined;
        selectedShip = toggle === toggleShips ? row?.id : undefined;
        // Nur beim Oeffnen einpassen. Neue Meldungen sollen den vom
        // Benutzer gewaehlten Ausschnitt nicht wieder veraendern.
        initialView = !senderView && restore && !toggle ? generalView : null;
        if (toggle) {
            const rows = toggle === toggleShips ? ships : toggle === toggleAprs ? packets : planes;
            const zoom = toggle === toggleShips ? 1024 : toggle === toggleAprs ? 256 : 64;
            initialView = trafficOverview(row ? [row] : rows,zoom);
            // Bei W bleibt die wiederhergestellte MUF-Wahl bestehen.
            if (initialView && !toggle.checked) setTrafficLayer(toggle,true,false);
        }
        if (toggleStations.checked && !toggle && !initialView) stationFit = undefined;
        centered = !initialView;
        view = drag = cursor = null;
        position.textContent = '';
        if (dialog.open) dialog.ownerDocument.defaultView.focus();
        else {
            if (desktop) maximize(desktop.mapMaximized);
            dialog.showModal();
            if (restore && desktop?.mapDetached) detachMap(desktop.shouldRestore('map') ? null : desktop.mapPointer());
            else if (desktop && !senderView) desktop.mapDetached = false;
        }
        if (toggleStations.checked) refreshStations?.();
        update();
        sync();
    }
    function center() {
        centered = true;
        initialView = view = null;
        position.textContent = '';
        draw();
    }
    function zoom(factor, x, y) {
        if (!view) return;
        if (x != null) centered = false;
        view = zoomAt(view,x ?? view.width/2,y ?? view.height/2,factor,{ais:toggleShips.checked || toggleAprs.checked || toggleStations.checked});
        if (centered && home) view = mapView(view.width,view.height,home,view.zoom);
        position.textContent = '';
        draw();
    }
    function inspect(x,y) {
        cursor = x == null ? null : {x,y};
        if (!view) return;
        const stationHit = stations.inspect(toggleStations.checked ? cursor : null);
        const packetHit = radio.inspect(stationHit ? null : cursor) || stationHit;
        const vesselHit = sea.inspect(packetHit ? null : cursor) || packetHit;
        const aircraftHit = air.inspect(vesselHit ? null : cursor) || vesselHit;
        const hit = ft.inspect(aircraftHit ? null : cursor) || aircraftHit;
        canvas.toggleAttribute('data-ft-call', !!ft.hoveredCall);
        canvas.toggleAttribute('data-station', stationHit);
        spots.inspect(hit ? null : cursor);
        if (toggleWspr.checked) wspr.inspect(!hit && $('.dx-info').hidden ? cursor : null);
        position.textContent = drawMufPaths(route.getContext('2d'), view, togglePath.checked ? home : null,
            cursor, locators.checked, !ft.hasPaths);
    }
    canvas.addEventListener('pointerdown', e => {
        if (e.button !== 0 || !view || drag) return;
        canvas.setPointerCapture(e.pointerId);
        inspect(e.offsetX,e.offsetY);
        drag = { view, id:e.pointerId, x:e.clientX, y:e.clientY, call:ft.hoveredCall, point:stations.point };
        if (!drag.call && !drag.point) canvas.dataset.dragging = '';
    });
    // Nach einer echten Verschiebung auch beim Zurueckziehen auf
    // dasselbe Rufzeichen keinen Klick mehr ausloesen.
    const nearStart = e => Math.hypot(e.clientX-drag.x, e.clientY-drag.y) < 4;
    canvas.addEventListener('pointermove', e => {
        if (!view) return;
        if (drag?.id === e.pointerId) {
            if (drag.call || drag.point) {
                if (nearStart(e)) return;
                drag.call = drag.point = undefined;
                canvas.dataset.dragging = '';
            }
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
        if (!drag || (event && drag.id !== event.pointerId)) return;
        const {call,point} = event?.type === 'pointerup' && event.button === 0 && nearStart(event) ? drag : {};
        drag = null;
        delete canvas.dataset.dragging;
        if (point) {
            inspect(event.offsetX,event.offsetY);
            if (point !== stations.point) return;
            const index = point.index || 0, row = point.rows[index];
            if (event.shiftKey && point.rows.length > 1) {
                point.index = (index+1)%point.rows.length;
                draw();
            } else if (selectStation && stationRows.includes(row) && selectStation(row) !== false) {
                dialog.close();
            }
        } else if (call) {
            inspect(event.offsetX,event.offsetY);
            if (call === ft.hoveredCall) ftCall = selectFtCall(call);
        }
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, endDrag);
    canvas.addEventListener('pointerleave', () => inspect());
    canvas.addEventListener('wheel', e => {
        if (stations.scroll(e) || air.scroll(e)) return;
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
    let ftPending = false;
    function refreshFt() {
        drawFt();
        inspect(cursor?.x,cursor?.y);
    }
    toggleFt.addEventListener('change',refreshFt);
    togglePath.addEventListener('change',()=>{ update(); inspect(cursor?.x,cursor?.y); });
    function refreshTraffic() {
        if (!dialog.open || !view?.project) return;
        drawTraffic();
        inspect(cursor?.x,cursor?.y);
    }
    toggleAprs.addEventListener('change',()=>{
        setTrafficLayer(toggleAprs,toggleAprs.checked);
        update();
        refreshTraffic();
    });
    toggleShips.addEventListener('change',()=>{
        setTrafficLayer(toggleShips,toggleShips.checked);
        update();
    });
    toggleAir.addEventListener('change',()=>{
        setTrafficLayer(toggleAir,toggleAir.checked);
        update();
        refreshTraffic();
    });
    toggleWspr.addEventListener('change', () => { sync(); draw(); });
    daylight.addEventListener('change', () => {
        sync();
        draw();
    });
    refresh.addEventListener('click', () => feeds[layer.value]?.refresh(true));
    dialog.addEventListener('keydown', event => {
        if (stationSession && !event.defaultPrevented && !event.isComposing) {
            const general = event.key?.toUpperCase()==='W' && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey;
            if (!general && event.key!=='Escape') return;
            event.preventDefault();
            event.stopPropagation();
            if (!event.repeat) {
                if (general) open(dot,true);
                else dialog.close();
            }
            return;
        }
        if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
        if (!event.repeat && !ftSearch?.value) return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) ftCall = selectFtCall('');
    });
    if (desktop) {
        const heading = $('.kiwi-heading');
        let move;
        const stop = () => {
            if (!move) return;
            const id = move.pointerId;
            move = null;
            dialog.style.removeProperty('translate');
            if (heading.hasPointerCapture(id)) heading.releasePointerCapture(id);
        };
        heading.addEventListener('pointerdown', event=>{
            if (event.button!==0 || move || event.target.closest('button') || desktop.has('map')) return;
            event.preventDefault();
            move = event;
            heading.setPointerCapture(event.pointerId);
        });
        const detach = event=>{
            const start = move;
            stop();
            detachMap(event,start);
        };
        heading.addEventListener('pointermove', event=>{
            if (move?.pointerId!==event.pointerId) return;
            if (detachAtPointer(event,win)) return detach(event);
            dialog.style.translate = (event.clientX-move.clientX)+'px '+(event.clientY-move.clientY)+'px';
        });
        heading.addEventListener('pointerup', event=>{
            if (move?.pointerId!==event.pointerId) return;
            if (detachAtPointer(event,win)) detach(event);
            else stop();
        });
        heading.addEventListener('lostpointercapture',stop);
        win.addEventListener('blur',stop);
        dialog.addEventListener('cancel',event=>{
            if (move) { event.preventDefault(); stop(); }
        });
    }
    dialog.addEventListener('close', () => {
        if (dialog.open) return;
        desktop?.dock('map');
        endDrag();
        render = cursor = null;
        spots.inspect(null);
        ft.inspect(null);
        air.inspect(null);
        radio.inspect(null);
        sea.inspect(null);
        stations.clear();
        if (stationSession) {
            restoreStations();
            sync();
            returnFocus.focus({preventScroll:true});
            return;
        }
        if (!toggleShips.checked && !toggleAprs.checked && !toggleAir.checked && returnFocus!==ftButton) {
            generalView = centered && view?.zoom===1 ? null : view;
        }
        setTrafficLayer(toggleAprs,false);
        setTrafficLayer(toggleShips,false);
        setTrafficLayer(toggleAir,false);
        if (restoreLayerOnClose) {
            // Auch bei weiterlaufendem Empfang zur alten Ebene zurueck.
            restoreLayerOnClose = false;
            layer.value = layerBeforeTraffic;
            layerBeforeTraffic = undefined;
        }
        sync();
        returnFocus.focus({preventScroll:true});
    });
    new win.ResizeObserver(draw).observe(canvas);
    dot.addEventListener('click', () => { if (!dot.disabled) open(); });
    if (stationButton) {
        stationButton.dataset.help = mt('title')+' · '+mt('stations');
        stationButton.setAttribute('aria-label',stationButton.dataset.help);
        stationButton.addEventListener('click',openStations);
    }
    if (ftButton) {
        ftButton.dataset.help = mt('title') + ' · FT4 / FT8';
        ftButton.setAttribute('aria-label', ftButton.dataset.help);
        ftButton.addEventListener('click', () => {
            restoreStations();
            toggleFt.checked = true;
            open(ftButton);
        });
    }
    locator.addEventListener('input', () => { update(); sync(); });
    workspaceOn(doc,'visibilitychange', () => {
        sync();
        if (!(dialog.ownerDocument || doc).hidden && dialog.open && toggleWspr.checked) draw();
    });
    update();
    new win.IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(dot);
    function restoreWindow() {
        if (desktop?.shouldRestore('map') && !dialog.open) open(dot,true);
    }
    function openTrafficMap(toggle,row) {
        restoreStations();
        // Nur der Flugfunk- und AIS-Globus starten ohne MUF. Bei weiteren Klicks
        // bleibt die urspruengliche Auswahl bis zum Schliessen erhalten.
        if (!row && toggle !== toggleAprs) {
            layerBeforeTraffic ??= layer.value;
            restoreLayerOnClose = true;
            layer.value = 'off';
        }
        setTrafficLayer(toggle,true);
        const button = toggle === toggleShips ? aisButton : toggle === toggleAprs ? aprsButton : adsbButton;
        open(button || dot,true,row,toggle);
    }
    if (desktop) win.addEventListener('pageshow',event=>{ if (event.persisted) restoreWindow(); });
    return {
        open, decorate, restoreWindow,
        wantsStations: () => Boolean(dialog.open && toggleStations.checked),
        updateStations(rows) {
            stationRows = rows;
            if (dialog.open && toggleStations.checked) draw();
        },
        openAprs(row) {
            openTrafficMap(toggleAprs,row);
        },
        updateAprs(rows,receiving) {
            packets=rows;
            if (receiving!==receivingAprs) {
                receivingAprs=receiving;
                if (stationSession) return;
                setTrafficLayer(toggleAprs,receiving);
                if (dialog.open) update();
            } else if (toggleAprs.checked) refreshTraffic();
        },
        openShips(row) {
            openTrafficMap(toggleShips,row);
        },
        updateShips(rows,receiving) {
            ships=rows;
            if (receiving!==receivingShips) {
                receivingShips=receiving;
                if (stationSession) return;
                setTrafficLayer(toggleShips,receiving);
                if (dialog.open) update();
            } else if (toggleShips.checked) refreshTraffic();
        },
        openAircraft(row) {
            openTrafficMap(toggleAir,row);
        },
        updateAircraft(rows,receiving) {
            planes=rows;
            // Nur ein Empfangswechsel schaltet die Ebene automatisch um.
            // Eine leere Liste oder ein neuer Datenblock aendert die Wahl nicht.
            if (receiving!==receivingAir) {
                receivingAir=receiving;
                if (stationSession) return;
                setTrafficLayer(toggleAir,receiving);
                if (dialog.open) update();
            } else if (!toggleAir.checked) return;
            refreshTraffic();
        },
        wantsDx: () => Boolean(dialog.open && dx.checked),
        updateFt(mode,stations) {
            ft.update(mode,stations);
            // Beide Betriebsarten gemeinsam zeichnen, auch wenn mehrere
            // Decoderantworten innerhalb eines Bildes eintreffen.
            if (!dialog.open || !toggleFt.checked || ftPending) return;
            ftPending = true;
            schedule(() => {
                ftPending = false;
                if (dialog.open && toggleFt.checked) refreshFt();
            });
        },
        updateDx(rows,error,last) {
            spots.update(rows,error,last);
            if (dialog.open && dx.checked) drawSpots();
        },
        setBand(band,area = band?.group) {
            currentBand = band;
            currentArea = area;
            syncTrafficMode();
            update();
        },
        onRefresh(fn) { updateMenu = fn; }
    };
}
