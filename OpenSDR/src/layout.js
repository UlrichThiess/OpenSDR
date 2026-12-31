import { isFtMode } from './ft8/modes.js';
import { t, tr } from './i18n.js';
import { wirePanelTitle } from './ui-shortcuts.js';
import { createDesktop, detachAtPointer } from './desktop.js';
import { wirePointerDrag } from './pointer-drag.js';
import { readLocal, writeLocal } from './preferences.js';

export const layoutKey = 'websdr-layout-v3';
const key = layoutKey;
const zoneNames = { top: t('Oben · volle Breite'), left: t('Links · Spalte 1'), main: t('Mitte · Spalten 2–4'), side: t('Rechts · Spalte 5'), bottom: t('Unten · volle Breite') };
const initial = { top: [], left: ['settings', 'presets', 'mode', 'dab', 'drm', 'dvb', 'rds', 'tmc', 'receiver'], main: ['spectrum'], side: ['audio', 'stations', 'ft8', 'rtty', 'cw', 'sstv', 'wfax', 'stanag', 'dmr', 'navtex', 'dcf77', 'dgnss', 'adsb', 'ais', 'aprs', 'video'], bottom: [], width: null, collapsed: { rtty: true, cw: true, sstv: true, wfax: true, stanag: true, drm: true, dmr: true, navtex: true, dcf77: true, dgnss: true, adsb: true, ais: true, aprs: true, ft8: true, receiver: true, stations: true, rds: true, tmc: true, dab: true, dvb: true, video: true } };
const definitions = { settings: ['.settings-card', t('Abstimmung')], mode: ['.mode-card', t('Betriebsart')], receiver: ['.controls-card', t('Empfänger')], presets: ['.presets-card', t('Favoriten')], spectrum: ['.spectrum-card', t('Signal')], rtty: ['.rtty-card', 'RTTY'], cw: ['.cw-card', 'CW'], sstv: ['.sstv-card', 'SSTV'], wfax: ['.wfax-card', 'WFAX'], stanag: ['.stanag-card', 'STANAG 4285'], drm: ['.drm-card', 'DRM'], dmr: ['.dmr-card', 'DMR'], navtex: ['.navtex-card', 'NAVTEX'], dgnss: ['.dgnss-card', 'DGNSS'], adsb: ['.adsb-card', 'ADS-B / HFDL'], ais: ['.ais-card', 'AIS'], aprs: ['.aprs-card', 'APRS'], dcf77: ['.dcf77-card', 'DCF77'], ft8: ['.ft8-card', 'FT4 / FT8'], rds: ['.rds-card', 'RDS / DLS'], tmc: ['.tmc-card', 'TMC / TPEG'], dab: ['.dab-card', 'DAB / DAB+'], dvb: ['.dvb-card', 'DVB-T / T2'], video: ['.video-card', 'DVB · Video'], audio: ['.audio-card', 'Audio'], stations: ['.stations-card', t('Bandwahl') + ' / ' + t('Senderliste')] };
const fixedPanels = new Set(['settings', 'mode', 'receiver', 'presets', 'dab', 'drm', 'dvb', 'video', 'sstv', 'wfax', 'rds', 'dcf77', 'dgnss']);
export const panelMinHeight = (id, panel) => Math.max(({ settings: 160, mode: 110, receiver: 150, presets: 100, spectrum: 477, rtty: 315, cw: 160, sstv: 190, wfax: 190, stanag: 220, dmr: 208, navtex: 160, adsb: 175, ais: 175, aprs: 175, ft8: 160, rds: 120, tmc: 180, dab: 300, video: 150, audio: 514, stations: 180 })[id] ?? 100, Number(panel?.dataset?.minimumHeight) || 0);

// Das gemeinsame Fenster uebernimmt den Platz des Spektrums, ersatzweise des Wasserfalls.
// Die Migration entfernt den alten Schluessel und ist damit wiederholbar ohne Hoehenzuwachs.
export function migrateRfLayout(value) {
    const zones = Object.keys(zoneNames);
    const has = (object, key) => Object.hasOwn(object ?? {}, key);
    const legacy = zones.some(zone => Array.isArray(value[zone]) && value[zone].includes('waterfall'))
        || has(value.heights, 'waterfall') || has(value.collapsed, 'waterfall');
    if (!legacy) return value;
    const result = { ...value };
    const hasSpectrum = zones.some(zone => Array.isArray(value[zone]) && value[zone].includes('spectrum'));
    for (const zone of zones) if (Array.isArray(value[zone])) {
        result[zone] = value[zone].flatMap(id => id === 'waterfall' ? (hasSpectrum ? [] : ['spectrum']) : [id]);
    }
    if (value.heights) {
        result.heights = { ...value.heights };
        const { spectrum, waterfall } = value.heights;
        if (Number.isFinite(spectrum) || Number.isFinite(waterfall)) {
            result.heights.spectrum = (Number.isFinite(spectrum) ? Math.max(300, spectrum) : 350)
                + (Number.isFinite(waterfall) ? Math.max(270, waterfall) : 280);
        } else if (has(value.heights, 'waterfall')) result.heights.spectrum = null;
        delete result.heights.waterfall;
    }
    if (value.collapsed) {
        result.collapsed = { ...value.collapsed };
        if (has(value.collapsed, 'waterfall')) result.collapsed.spectrum = value.collapsed.waterfall === true
            && (!has(value.collapsed, 'spectrum') || value.collapsed.spectrum === true);
        delete result.collapsed.waterfall;
    }
    return result;
}

// Alte/defekte Speicherwerte duerfen Fenster weder verlieren noch duplizieren.
export function normalizeLayout(value) {
    const config = migrateRfLayout(value && typeof value === 'object' ? value : initial);
    const used = new Set();
    const sideWidth = (value) => Number.isFinite(value) ? Math.max(160, Math.min(620, value)) : null;
    const result = { version: 4, width: sideWidth(config.width), leftWidth: sideWidth(config.leftWidth), heights: {}, collapsed: {} };
    // Offen und automatische Hoehe ausdruecklich speichern: Ein fehlender Wert
    // bedeutet beim Laden einer Teilsicherung, den bisherigen Zustand zu behalten.
    for (const id of Object.keys(definitions)) {
        if (!fixedPanels.has(id)) result.heights[id] = Number.isFinite(config.heights?.[id]) ? Math.max(panelMinHeight(id), Math.min(2000, config.heights[id])) : null;
        result.collapsed[id] = ['tmc', 'drm', 'dvb', 'video', 'rtty', 'cw', 'sstv', 'wfax', 'stanag', 'dmr', 'navtex', 'dcf77', 'dgnss', 'adsb', 'ais', 'aprs', 'ft8'].includes(id) ? config.collapsed?.[id] !== false : config.collapsed?.[id] === true;
    }
    for (const zone of Object.keys(zoneNames)) {
        result[zone] = (Array.isArray(config[zone]) ? config[zone] : []).filter((id) => {
            if (!Object.hasOwn(definitions, id) || used.has(id)) return false;
            used.add(id); return true;
        });
    }
    // Neues Audiofenster auch bei bestehenden Layouts oberhalb der Senderliste ergaenzen.
    if (!used.has('audio')) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes('stations')) || 'side';
        result[zone].splice(Math.max(0, result[zone].indexOf('stations')), 0, 'audio'); used.add('audio');
    }
    // Unvollstaendige Sicherungen weiterhin in der bisherigen Reihenfolge ergaenzen.
    // Das neue Standardlayout gilt nur beim ersten Start und beim Zuruecksetzen.
    const missingPanels = { left: ['settings', 'presets', 'mode', 'receiver'], main: ['spectrum'], side: ['stations'] };
    for (const [zone, ids] of Object.entries(missingPanels)) {
        for (const id of ids) if (!used.has(id)) result[zone].push(id);
    }
    if (!used.has('dab')) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes('mode')) || 'left';
        result[zone].splice(result[zone].indexOf('mode') + 1, 0, 'dab');
    }
    if (!used.has('rds')) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes('dab')) || 'left';
        result[zone].splice(result[zone].indexOf('dab') + 1, 0, 'rds');
    }
    if (!used.has('tmc')) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes('rds')) || 'left';
        result[zone].splice(result[zone].indexOf('rds') + 1, 0, 'tmc');
    }
    for (const [id, after] of [['dvb','dab'], ['drm','dab'], ['video','dvb'], ['rtty','stations']]) if (!used.has(id)) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes(after));
        result[zone].splice(result[zone].indexOf(after)+1, 0, id);
    }
    // FT8 folgt der Bandwahl, auch wenn RTTY bereits verschoben wurde.
    if (!used.has('ft8')) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes('stations'));
        const pos = result[zone].indexOf('stations')+1;
        result[zone].splice(result[zone][pos] === 'rtty' ? pos+1 : pos,0,'ft8');
    }
    if (!used.has('sstv')) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes('rtty'));
        result[zone].splice(result[zone].indexOf('rtty')+1,0,'sstv');
    }
    if (!used.has('wfax')) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes('sstv'));
        result[zone].splice(result[zone].indexOf('sstv')+1,0,'wfax');
    }
    if (!used.has('navtex')) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes('wfax'));
        result[zone].splice(result[zone].indexOf('wfax')+1,0,'navtex');
    }
    if (!used.has('stanag')) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes('navtex'));
        result[zone].splice(result[zone].indexOf('navtex'),0,'stanag');
    }
    if (!used.has('dmr')) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes('stanag'));
        result[zone].splice(result[zone].indexOf('stanag')+1,0,'dmr');
    }
    if (!used.has('dcf77')) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes('navtex'));
        result[zone].splice(result[zone].indexOf('navtex')+1,0,'dcf77');
    }
    if (!used.has('dgnss')) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes('dcf77'));
        result[zone].splice(result[zone].indexOf('dcf77')+1,0,'dgnss');
    }
    if (!used.has('adsb')) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes('dgnss'));
        result[zone].splice(result[zone].indexOf('dgnss')+1,0,'adsb');
    }
    if (!used.has('ais')) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes('adsb'));
        result[zone].splice(result[zone].indexOf('adsb')+1,0,'ais');
    }
    if (!used.has('aprs')) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes('ais'));
        result[zone].splice(result[zone].indexOf('ais')+1,0,'aprs');
    }
    if (!used.has('cw')) {
        const zone = Object.keys(zoneNames).find(zone => result[zone].includes('rtty'));
        result[zone].splice(result[zone].indexOf('rtty')+1,0,'cw');
    }
    return result;
}

// Diese Decoder verarbeiten I/Q oder den FM-Diskriminator vor dem Audiofilter.
// Eine anschliessende Tonwiedergabe ist davon unabhaengig.
export function decodesBeforeAudioFilter(mode) {
    return ['ADS-B', 'AIS', 'DAB', 'DVB', 'DMR', 'DRM'].includes(mode);
}

// Sichtbarkeit und gespeicherter Einklappzustand bleiben unabhaengig.
export function receptionPanels(mode, playing, all, ndb = false) {
    const broadcast = mode === 'WBFM' || mode === 'DAB';
    return {
        receiver: all || playing,
        cw: all || (playing && (mode === 'CW' || (mode === 'AM' && ndb))),
        aprs: all || (playing && mode === 'APRS'),
        ais: all || (playing && mode === 'AIS'),
        adsb: all || (playing && (mode === 'ADS-B' || mode === 'HFDL')),
        dgnss: all || (playing && mode === 'DGNSS'),
        dcf77: all || (playing && mode === 'DCF77'),
        drm: all || (playing && mode === 'DRM'),
        dmr: all || (playing && mode === 'DMR'),
        stanag: all || (playing && mode === 'STANAG'),
        navtex: all || (playing && mode === 'NAVTEX'),
        wfax: all || (playing && mode === 'WFAX'),
        sstv: all || (playing && mode === 'SSTV'),
        rtty: all || (playing && mode === 'RTTY'),
        ft8: all || (playing && isFtMode(mode)),
        dab: all || (playing && mode === 'DAB'),
        dvb: all || (playing && mode === 'DVB'),
        video: all || (playing && mode === 'DVB'),
        rds: all || (playing && broadcast),
        tmc: all || (playing && broadcast)
    };
}

// Beide Seiten behalten ihre Breite; die mittleren drei Spalten teilen den Rest.
export function columnWidths(total, left, right) {
    const available = Math.max(0, total - 32);
    const limit = Math.max(160, Math.min(620, (available - 300) / 2));
    const fit = (value) => Math.min(limit, Math.max(160, value ?? available / 5));
    return { left: fit(left), right: fit(right) };
}

export function insertionIndex(rectangles, y) {
    const index = rectangles.findIndex((rect) => y < rect.top + rect.height / 2);
    return index < 0 ? rectangles.length : index;
}

// Randziele funktionieren auch, wenn die betreffende Spalte ausgeblendet ist.
const pointerMoved = (previous, x, y) => !previous || Math.hypot(x - previous.x, y - previous.y) >= 4;

export function dockTarget(x, y, bounds, rectangles, viewportHeight, stacked = false, previous = null) {
    if (x < bounds.left || x > bounds.right || y < Math.max(0, bounds.top) || y > viewportHeight) return null;
    // Eine umsortierte Vorschau darf unter einem ruhenden Zeiger nicht das Ziel wechseln.
    if (previous?.target && Object.hasOwn(rectangles, previous.target) && !pointerMoved(previous, x, y)) return previous.target;
    if (y <= Math.max(0, bounds.top) + 28) return 'top';
    if (y >= Math.min(bounds.bottom, viewportHeight) - 28) return 'bottom';
    if (!stacked) {
        if (x <= bounds.left + 28) return 'left';
        if (x >= bounds.right - 28) return 'side';
    }
    for (const name of ['top', 'bottom', 'left', 'side', 'main']) {
        const rect = rectangles[name];
        if (rect?.width > 0 && rect.height > 0 && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return name;
    }
    return 'main';
}

function groupSettings() {
    const settings = document.createElement('section'); settings.className = 'settings-card settings-body'; settings.setAttribute('aria-label', t('Abstimmung'));
    const tuning = document.querySelector('.tuning-card');
    const mode = document.createElement('section'); mode.className = 'mode-card settings-body'; mode.setAttribute('aria-label', t('Betriebsart'));
    settings.append(document.querySelector('.frequency-block'));
    mode.append(document.querySelector('.mode-block'));
    tuning.replaceWith(settings, mode);
}

export function initLayout({ onStorageError = () => {}, onPopupError = () => {}, migrateRtty = false } = {}) {
    let savingEnabled = true;
    let storageReported = false;
    const desktop = createDesktop({report:onPopupError,canSave:()=>savingEnabled});
    groupSettings();
    const main = document.querySelector('main');
    const layout = document.createElement('div'); layout.className = 'dock-layout';
    const zones = {};
    for (const [zone, name] of Object.entries(zoneNames)) {
        zones[zone] = document.createElement('div'); zones[zone].className = `dock-zone dock-${zone}`;
        zones[zone].dataset.zone = zone;
        zones[zone].setAttribute('aria-label', name);
    }
    const splitters = {};
    for (const [side, name] of [['left', 'linken'], ['side', 'rechten']]) {
        const splitter = document.createElement('div'); splitter.className = `dock-splitter dock-splitter-${side}`;
        splitter.tabIndex = 0; splitter.setAttribute('role', 'separator'); splitter.setAttribute('aria-orientation', 'vertical');
        splitter.setAttribute('aria-label', side === 'left' ? t('Breite des linken Bereichs') : t('Breite des rechten Bereichs'));
        splitter.setAttribute('aria-valuemin', '160'); splitter.setAttribute('aria-valuemax', '620');
        splitters[side] = splitter;
    }
    const announcement = document.createElement('div'); announcement.className = 'sr-only'; announcement.setAttribute('role', 'status'); announcement.setAttribute('aria-live', 'polite');
    const panels = {};
    let drag = null;
    let animationFrame = null;
    let width = null;
    let leftWidth = null;
    let heights = {};
    let collapsed = {}, pendingReveal, savedAudio;

    function revealPanel(panel) {
        const zone = panel.parentElement;
        if (panel.offsetTop < zone.scrollTop || panel.offsetTop + Math.min(panel.offsetHeight, zone.clientHeight) > zone.scrollTop + zone.clientHeight) zone.scrollTop = panel.offsetTop;
    }

    function setCollapsed(id, value) {
        collapsed[id] = value;
        if (desktop.has(id)) value = false;
        const panel = panels[id];
        panel.classList.toggle('is-collapsed', value);
        panel.querySelector('.panel-content').hidden = value;
        if (value) panel.style.removeProperty('height');
        else if (heights[id]) panel.style.height = `${heights[id]}px`;
        const resize = panel.querySelector('.panel-resize');
        if (resize) resize.hidden = value;
        const button = panel.querySelector('.panel-toggle');
        button.textContent = value ? '▶' : '▼';
        button.setAttribute('aria-expanded', String(!value));
        button.setAttribute('aria-label', value ? tr`${definitions[id][1]} ausklappen` : tr`${definitions[id][1]} einklappen`);
    }

    function togglePanel(id) {
        if (desktop.has(id)) return;
        setCollapsed(id, !collapsed[id]);
        save();
        if (id === 'audio' && !collapsed.audio) revealPanel(panels.audio);
    }

    function setPanelHeight(id, height) {
        const panel = panels[id];
        if (height === null) { heights[id] = null; panel.style.removeProperty('height'); }
        else { heights[id] = Math.max(panelMinHeight(id, panel), Math.min(2000, height)); panel.style.height = `${heights[id]}px`; }
        panel.classList.toggle('manual-height', height !== null);
        panel.querySelector('.panel-resize')?.setAttribute('aria-valuenow', String(Math.round(panel.offsetHeight)));
        updateZones();
        save();
    }

    function updateZones() {
        for (const [name, zone] of Object.entries(zones)) {
            const occupied = [...zone.children].some(panel => !panel.hidden && !panel.classList.contains('is-dragging'));
            zone.classList.toggle('is-empty', !occupied);
            layout.classList.toggle(`has-${name}`, occupied);
        }
        let minimum = 260;
        for (const name of ['top', 'bottom']) {
            const children = [...zones[name].children].filter(panel => !panel.hidden);
            const panelId = (panel) => panel.dataset.panel || panel.dataset.placeholder;
            const manual = children.some((panel) => !collapsed[panelId(panel)] && heights[panelId(panel)]);
            const fitted = manual || (children.length && children.every((panel) => fixedPanels.has(panelId(panel)) || collapsed[panelId(panel)]));
            const total = children.reduce((sum, panel) => sum + (collapsed[panelId(panel)] ? panel.offsetHeight : heights[panelId(panel)] ?? panel.offsetHeight), Math.max(0, children.length - 1) * 8);
            if (fitted) layout.style.setProperty(`--${name}-row-size`, `${total}px`);
            else layout.style.removeProperty(`--${name}-row-size`);
            if (children.length) minimum += (fitted ? total : 190) + 8;
        }
        layout.style.setProperty('--rows-min-height', `${minimum}px`);
        applyWidths();
    }
    function snapshot() {
        const config = { width, leftWidth, heights, collapsed };
        if (savedAudio != null) config.collapsed = { ...collapsed, audio: savedAudio };
        for (const [name, zone] of Object.entries(zones)) {
            config[name] = [...zone.querySelectorAll(':scope > .dock-panel')].map((panel) => panel.dataset.panel);
        }
        return normalizeLayout(config);
    }
    function save() {
        if (!savingEnabled || drag?.active) return;
        updateZones();
        if (writeLocal(key, snapshot())) storageReported = false;
        else if (!storageReported) { storageReported = true; onStorageError(); }
    }
    function applyWidths() {
        const actual = columnWidths(layout.clientWidth, leftWidth, width);
        layout.style.setProperty('--left-width', `${layout.classList.contains('has-left') ? actual.left : 0}px`);
        layout.style.setProperty('--side-width', `${layout.classList.contains('has-side') ? actual.right : 0}px`);
        splitters.left.setAttribute('aria-valuenow', String(Math.round(actual.left)));
        splitters.side.setAttribute('aria-valuenow', String(Math.round(actual.right)));
    }
    function setWidth(side, value) {
        const preferred = value === null ? null : Math.max(160, Math.min(620, value));
        if (side === 'left') leftWidth = preferred; else width = preferred;
        applyWidths();
    }
    function restore(value) {
        const config = normalizeLayout(value);
        for (const zone of Object.keys(zones)) for (const id of config[zone]) zones[zone].append(panels[id]);
        collapsed = config.collapsed;
        if (savedAudio != null) { savedAudio = collapsed.audio; collapsed.audio = true; }
        heights = config.heights;
        for (const id of Object.keys(definitions)) {
            panels[id].classList.toggle('manual-height', !!heights[id]);
            if (heights[id]) panels[id].style.height = `${heights[id]}px`; else panels[id].style.removeProperty('height');
            setCollapsed(id, !!collapsed[id]);
        }
        leftWidth = config.leftWidth; width = config.width; applyWidths(); save();
        Object.values(zones).forEach((zone) => { zone.scrollTop = 0; });
    }

    function animateReflow(change, moving = drag?.panel) {
        const elements = Object.values(panels).filter((panel) => panel !== moving && !panel.hidden && !desktop.has(panel.dataset.panel));
        elements.forEach((panel) => panel.getAnimations().forEach((animation) => animation.cancel()));
        const before = new Map(elements.map((panel) => [panel, panel.getBoundingClientRect()]));
        change(); updateZones();
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        for (const panel of elements) {
            const old = before.get(panel), next = panel.getBoundingClientRect();
            const dx = old.left - next.left, dy = old.top - next.top;
            if (Math.abs(dx) + Math.abs(dy) < 1) continue;
            // Titel bleiben sofort an ihrer tatsaechlichen Position greifbar.
            const body = panel.querySelector('.panel-content');
            body.getAnimations().forEach((animation) => animation.cancel());
            body.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], { duration: 100, easing: 'ease-out' });
        }
    }

    function beginDrag() {
        const { panel, name } = drag;
        Object.values(panels).forEach(item => item.dispatchEvent?.(new Event('paneldockstart')));
        const rect = panel.getBoundingClientRect();
        const placeholder = document.createElement('div'); placeholder.className = 'dock-placeholder';
        placeholder.dataset.placeholder = panel.dataset.panel;
        placeholder.setAttribute('aria-label', tr`${name}: Platzhalter`);
        placeholder.textContent = tr`${name} hier ablegen`;
        placeholder.style.setProperty('--preview-height', `${Math.min(rect.height, 360)}px`);
        drag.placeholder = placeholder; drag.origin = panel.parentElement;
        drag.next = panel.nextElementSibling; drag.originalHeight = panel.style.height; drag.active = true;
        drag.offsetX = Math.min(drag.startX - rect.left, rect.width - 20); drag.offsetY = drag.startY - rect.top;
        panel.before(placeholder);
        panel.classList.add('is-dragging');
        panel.style.width = `${rect.width}px`; panel.style.height = `${rect.height}px`;
        // Das gezogene Fenster bleibt sichtbar, wenn seine Quellspalte zuklappt.
        layout.append(panel);
        layout.classList.add('dragging');
        announcement.textContent = tr`${name} wird verschoben. Escape bricht ab.`;
        updateZones();
    }

    function preview(scrolled = false) {
        if (!drag?.active) return;
        const { panel, placeholder, x, y } = drag;
        panel.style.transform = `translate(${x - drag.offsetX}px, ${y - drag.offsetY}px)`;
        const rectangles = Object.fromEntries(Object.entries(zones).map(([name, zone]) => [name, zone.getBoundingClientRect()]));
        const target = scrolled ? drag.target?.dataset.zone : dockTarget(x, y, layout.getBoundingClientRect(), rectangles, window.innerHeight, window.innerWidth <= 1000, drag.preview);
        const zone = zones[target];
        Object.values(zones).forEach((candidate) => candidate.classList.toggle('drop-target', candidate === zone));
        drag.valid = !!zone && layout.contains(zone);
        drag.target = zone;
        placeholder.style.visibility = drag.valid ? '' : 'hidden';
        const stable = drag.preview?.target === target && !pointerMoved(drag.preview, x, y);
        if (stable && !scrolled) return;
        drag.preview = { x, y, target };
        if (!drag.valid) return;
        const rect = placeholder.getBoundingClientRect();
        const zoneRect = zone.getBoundingClientRect();
        const atEnd = zoneRect.height > 0 && y >= zoneRect.bottom - 64;
        // Der Rahmen bleibt unter der Maus stabil, waehrend Nachbarn umsortieren.
        if (!atEnd && placeholder.parentElement === zone && y >= rect.top && y <= rect.bottom) return;
        const children = [...zone.querySelectorAll(':scope > .dock-panel:not(.is-dragging)')].filter(panel => !panel.hidden);
        // Layoutkoordinaten ignorieren die kurzzeitige Verschiebeanimation.
        const index = atEnd ? children.length : insertionIndex(children.map((child) => ({ top: zoneRect.top + child.offsetTop - zone.scrollTop, height: child.offsetHeight })), y);
        const next = children[index] || null;
        if (placeholder.parentElement !== zone || placeholder.nextElementSibling !== next) {
            animateReflow(() => zone.insertBefore(placeholder, next));
            announcement.textContent = tr`Vorschau: ${drag.name}, ${zoneNames[zone.dataset.zone]}, Position ${index + 1}.`;
        }
    }

    function tick() {
        if (!drag?.active) { animationFrame = null; return; }
        let scrolled = false;
        const zone = drag.target;
        if (zone) {
            const rect = zone.getBoundingClientRect();
            const before = zone.scrollTop;
            if (drag.y < rect.top + 32) zone.scrollTop -= 8;
            if (drag.y > rect.bottom - 32) zone.scrollTop += 8;
            scrolled = before !== zone.scrollTop;
        }
        if (window.innerWidth <= 1000) {
            const before = window.scrollY;
            if (drag.y > window.innerHeight - 40) window.scrollBy(0, 8);
            if (drag.y < 40) window.scrollBy(0, -8);
            scrolled ||= before !== window.scrollY;
        }
        // Nur echtes Scrollen veraendert die Einfuegeposition ohne Mausbewegung.
        if (scrolled && drag.valid) preview(true);
        animationFrame = requestAnimationFrame(tick);
    }

    function finishDrag(cancel = false) {
        if (!drag) return;
        if (animationFrame !== null) cancelAnimationFrame(animationFrame);
        animationFrame = null;
        const current = drag;
        // Vor DOM-/Fokuswechseln abschliessen: nachlaufende Ereignisse duerfen
        // dieselbe Ablage weder erneut ausfuehren noch nachtraeglich abbrechen.
        drag = null;
        if (current.active) {
            const { panel, placeholder } = current;
            // Genau den sichtbaren Rahmen uebernehmen, keine neue Zielsuche beim Ablegen.
            const accepted = !cancel && current.valid && placeholder.parentElement === current.target;
            animateReflow(() => {
                if (accepted) placeholder.replaceWith(panel);
                else { current.origin.insertBefore(panel, current.next?.parentElement===current.origin ? current.next : null); placeholder.remove(); }
                panel.classList.remove('is-dragging');
                panel.style.removeProperty('width'); panel.style.height = current.originalHeight; panel.style.removeProperty('transform');
            }, panel);
            announcement.textContent = accepted ? `${current.name}: ${zoneNames[panel.parentElement.dataset.zone]}.` : t('Verschieben abgebrochen.');
            if (accepted) revealPanel(panel);
        }
        layout.classList.remove('dragging', 'panel-grabbing');
        if (current.active) Object.values(panels).forEach(item => item.dispatchEvent?.(new Event('paneldockend')));
        Object.values(zones).forEach((zone) => zone.classList.remove('drop-target'));
        if (current.capture.hasPointerCapture(current.pointerId)) current.capture.releasePointerCapture(current.pointerId);
        if (current.active) {
            current.grip.focus({ preventScroll: true });
            save();
        }
    }

    for (const [id, [selector, name]] of Object.entries(definitions)) {
        const content = document.querySelector(selector);
        const panel = document.createElement('section'); panel.className = 'dock-panel'; panel.dataset.panel = id;
        panel.classList.toggle('fixed-content', fixedPanels.has(id));
        const bar = document.createElement('div'); bar.className = 'panel-bar';
        const grip = document.createElement('button'); grip.type = 'button'; grip.draggable = false; grip.className = 'panel-grip';
        grip.textContent = name; grip.setAttribute('aria-label', tr`${name} verschieben`);
        bar.append(grip);
        const toggle = document.createElement('button'); toggle.type = 'button'; toggle.className = 'panel-toggle';
        toggle.setAttribute('aria-controls', `panel-content-${id}`);
        const toggleHere = () => togglePanel(id);
        toggle.addEventListener('click', toggleHere);
        wirePanelTitle(bar, toggleHere, () => !!drag);
        bar.prepend(toggle);
        if (id === 'presets') bar.append(document.getElementById('save-preset'));
        const caption = content.querySelector('.panel-caption');
        if (caption) {
            const controls = document.createElement('div'); controls.className = 'panel-bar-controls';
            controls.append(toggle, grip);
            bar.classList.add('has-caption'); bar.append(controls, caption);
        }
        const count = content.querySelector('.panel-count');
        if (count) { count.removeAttribute('data-help'); bar.append(count); }
        // Tastaturalternative ohne zusaetzliche Positionsanzeigen im Fenstertitel.
        grip.addEventListener('keydown', (event) => {
            if (desktop.has(id) || !event.altKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                const direction = event.key === 'ArrowUp' ? 'previousElementSibling' : 'nextElementSibling';
                let sibling = panel[direction];
                while (sibling?.hidden) sibling = sibling[direction];
                if (sibling) { if (event.key === 'ArrowUp') sibling.before(panel); else sibling.after(panel); }
            } else {
                const order = ['left', 'main', 'side'];
                const index = Math.max(0, order.indexOf(panel.parentElement.dataset.zone));
                const target = event.key === 'Home' ? 'top' : event.key === 'End' ? 'bottom' : order[Math.max(0, Math.min(2, index + (event.key === 'ArrowRight' ? 1 : -1)))];
                zones[target].append(panel);
            }
            save(); revealPanel(panel); grip.focus();
            announcement.textContent = `${name}: ${zoneNames[panel.parentElement.dataset.zone]}.`;
        });
        bar.addEventListener('pointerdown', (event) => {
            if (event.button !== 0 || drag || desktop.has(id)) return;
            // Sendername, Zaehler und Zwischenraeume gehoeren zum Ziehbereich.
            // Echte Bedienelemente behalten ihre eigene Funktion.
            const control = event.target.closest('button, input, select, textarea, a');
            if (control && control !== grip) return;
            event.preventDefault(); grip.focus({ preventScroll: true });
            layout.classList.add('panel-grabbing');
            drag = { panel, grip, name, pointerId: event.pointerId, pointerType: event.pointerType, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, active: false, valid: false };
            drag.capture = layout;
            drag.capture.setPointerCapture(event.pointerId);
        });
        const body = document.createElement('div'); body.className = 'panel-content'; body.id = `panel-content-${id}`; body.append(content);
        panel.append(bar, body); panels[id] = panel;
        if (fixedPanels.has(id)) continue;
        const resize = document.createElement('div'); resize.className = 'panel-resize'; resize.tabIndex = 0;
        resize.setAttribute('role', 'separator'); resize.setAttribute('aria-orientation', 'horizontal');
        resize.setAttribute('aria-label', tr`${name}: Fensterhöhe`); resize.setAttribute('aria-valuemin', String(panelMinHeight(id))); resize.setAttribute('aria-valuemax', '2000');
        resize.dataset.help = t('Fensterhöhe ziehen · Pfeiltasten: Höhe ändern · Pos1: Standard');
        let sizing = null;
        resize.addEventListener('pointerdown', event => {
            if (event.button !== 0 || sizing) return;
            event.preventDefault(); resize.focus({ preventScroll: true });
            sizing = { id: event.pointerId, pointerType: event.pointerType, y: event.clientY,
                height: panel.getBoundingClientRect().height, original: heights[id] ?? null };
            panel.dispatchEvent?.(new Event('panelresizestart'));
            resize.setPointerCapture(event.pointerId); resize.classList.add('adjusting');
        });
        const moveSize = (event, current = sizing) => {
            if (current?.id !== event.pointerId || !Number.isFinite(event.clientY) || (!current.moved && event.clientY === current.y)) return;
            current.moved = true; setPanelHeight(id, current.height + event.clientY - current.y);
        };
        const endSize = (event, cancel = false) => {
            if (sizing?.id !== event.pointerId) return;
            const current = sizing; sizing = null;
            if (cancel) setPanelHeight(id, current.original); else moveSize(event, current);
            panel.dispatchEvent?.(new Event(cancel ? 'panelresizecancel' : 'panelresizeend'));
            resize.classList.remove('adjusting');
            if (resize.hasPointerCapture(current.id)) resize.releasePointerCapture(current.id);
        };
        wirePointerDrag({ getDrag: () => sizing, move: moveSize, finish: endSize });
        resize.addEventListener('keydown', event => {
            if (event.key === 'Escape' && sizing) { event.preventDefault(); endSize({ pointerId: sizing.id }, true); return; }
            if (!['ArrowUp', 'ArrowDown', 'Home'].includes(event.key)) return;
            event.preventDefault(); setPanelHeight(id, event.key === 'Home' ? null : panel.offsetHeight + (event.key === 'ArrowDown' ? 20 : -20));
        });
        panel.append(resize);
    }
    function desktopChanged(id) {
        setCollapsed(id,collapsed[id]);
        panels[id].dispatchEvent?.(new Event('paneldockend'));
        updateZones();
        if (desktop.has(id)) announcement.textContent = definitions[id][1]+' · OpenSDR';
    }
    function detachDrag(event) {
        if (!drag.active || drag.pointerType==='touch' || !detachAtPointer(event)) return false;
        const {panel,name,offsetX,offsetY} = drag, id = panel.dataset.panel;
        const rect = panel.getBoundingClientRect();
        // Erst den Ursprungsplatz wiederherstellen, auch wenn Pop-ups gesperrt sind.
        finishDrag(true);
        desktop.open(id,panel,name,event,rect,panelMinHeight(id,panel),()=>desktopChanged(id),{offsetX,offsetY});
        return true;
    }
    const dragDistance = event => Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
    const dragThreshold = 5;
    const releaseDrag = (event) => {
        // Auch kurze Gesten ohne vorheriges Bewegungsereignis ausserhalb abdecken.
        if (detachDrag(event)) return;
        // Der letzte sichtbare Rahmen gilt sofort. Kein Warten auf Reflow/Animation.
        const bounds = layout.getBoundingClientRect();
        const outside = event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < Math.max(0, bounds.top) || event.clientY > window.innerHeight;
        // Wegen Pointer-Capture geht der Klick auf den Titel an das Layout.
        const openAudio = !outside && !drag.active && drag.panel === panels.audio && collapsed.audio
            && event.button === 0 && dragDistance(event) < dragThreshold;
        finishDrag(outside);
        if (openAudio) togglePanel('audio');
    };
    // Capture ist nur eine Hilfe fuer Ereignisse ausserhalb des Fensters.
    // Ein Verlust davon bedeutet keinen Abbruch; die globalen Listener bleiben aktiv.
    window.addEventListener('pointermove', (event) => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        if (drag.pointerType === 'mouse' && !(event.buttons & 1)) { releaseDrag(event); return; }
        drag.x = event.clientX; drag.y = event.clientY;
        if (!drag.active && dragDistance(event) >= dragThreshold) { beginDrag(); animationFrame = requestAnimationFrame(tick); }
        if (drag.active && !detachDrag(event)) preview();
    }, true);
    window.addEventListener('pointerup', (event) => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        releaseDrag(event);
    }, true);
    // Auch beim Loslassen einer Maustaste mit weiteren gedrueckten Tasten
    // bzw. ohne zugehoeriges pointerup die sichtbare Position uebernehmen.
    window.addEventListener('mouseup', (event) => {
        if (drag?.pointerType === 'mouse' && event.button === 0) releaseDrag(event);
    }, true);
    window.addEventListener('pointercancel', (event) => { if (drag?.pointerId === event.pointerId) finishDrag(true); }, true);
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && drag) { event.preventDefault(); finishDrag(true); } });
    window.addEventListener('blur', () => finishDrag(true));
    main.querySelector('.workspace').remove();
    main.append(layout, announcement);
    layout.append(zones.top, zones.left, zones.main, zones.side, splitters.left, splitters.side, zones.bottom);
    const config = readLocal(key);
    // Nur alte Standardpositionen einmalig verschieben. Auch eine spaetere
    // manuelle Rueckkehr ans linke Spaltenende muss erhalten bleiben.
    if (!config?.version && Array.isArray(config?.left)) {
        const left = config.left.join(',');
        const oldDefault = left === 'settings,presets,mode,dab,dvb,rds,tmc,receiver,rtty'
            && Array.isArray(config.side) && config.side.join(',') === 'audio,stations,video'
            && Array.isArray(config.main) && config.main.join(',') === 'spectrum'
            && !config.top?.length && !config.bottom?.length;
        if (oldDefault || (migrateRtty && left === 'settings,presets,mode,dab,dvb,rtty,rds,tmc,receiver')) {
            config.left = [...initial.left];
        }
    }
    restore(config);
    const topbar = document.querySelector('.topbar');
    const fitHeight = () => {
        const top = layout.getBoundingClientRect().top + window.scrollY;
        document.body.style.setProperty('--topbar-height', `${topbar.getBoundingClientRect().height}px`);
        layout.style.setProperty('--work-height', `${Math.max(390, window.innerHeight - top - 8)}px`);
        applyWidths();
    };
    const observer = new ResizeObserver(fitHeight);
    observer.observe(topbar);
    window.addEventListener('resize', fitHeight); fitHeight();
    for (const [side, splitter] of Object.entries(splitters)) {
        splitter.addEventListener('pointerdown', (event) => { if (event.button === 0) { splitter.setPointerCapture(event.pointerId); splitter.classList.add('resizing'); } });
        splitter.addEventListener('pointermove', (event) => {
            if (!splitter.hasPointerCapture(event.pointerId)) return;
            const rect = layout.getBoundingClientRect();
            setWidth(side, side === 'left' ? event.clientX - rect.left : rect.right - event.clientX);
            save();
        });
        const endResize = () => { splitter.classList.remove('resizing'); save(); };
        splitter.addEventListener('pointerup', endResize); splitter.addEventListener('lostpointercapture', endResize);
        splitter.addEventListener('keydown', (event) => {
            if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
                event.preventDefault();
                const larger = side === 'left' ? event.key === 'ArrowRight' : event.key === 'ArrowLeft';
                setWidth(side, event.key === 'Home' ? null : event.key === 'End' ? 620 : zones[side].getBoundingClientRect().width + (larger ? 20 : -20)); save();
            }
        });
    }
    const sizeObserver = new ResizeObserver(() => {
        for (const panel of Object.values(panels)) panel.querySelector('.panel-resize')?.setAttribute('aria-valuenow', String(Math.round(panel.offsetHeight)));
        updateZones();
    });
    for (const panel of Object.values(panels)) sizeObserver.observe(panel);
    window.addEventListener('pagehide', save);
    let wasPlaying = false, previousMode;
    function setReception(mode, playing, all, ndb = false) {
        const starting = playing && !wasPlaying;
        const stopping = !playing && wasPlaying;
        const modeChanged = previousMode != null && previousMode !== mode;
        previousMode = mode;
        wasPlaying = playing;
        const visibility = receptionPanels(mode,playing,all,ndb);
        if (pendingReveal && pendingReveal.mode !== mode && !(pendingReveal.id === 'adsb' && mode === 'HFDL')) pendingReveal = null;
        const changes = Object.keys(visibility).filter(id => Boolean(panels[id].hidden) !== !visibility[id]);
        // Manuelles Aufklappen bis zum naechsten Wechsel respektieren.
        const foldAudio = (modeChanged || starting) && decodesBeforeAudioFilter(mode);
        const restoreAudio = savedAudio != null && !foldAudio && (modeChanged || stopping);
        const switchAudio = foldAudio || restoreAudio;
        if (starting) {
            // Auch nach einer Popup-Sperre beim Programmstart erneut versuchen.
            for (const id of Object.keys(panels)) {
                if (!(id==='audio' && foldAudio) && !changes.includes(id)) resumePanel(id);
            }
        }
        if (!changes.length && !switchAudio) return;
        if (drag && (changes.includes(drag.panel.dataset.panel) || (switchAudio && drag.panel === panels.audio))) finishDrag(true);
        // Auch bei mehreren Wechseln die urspruengliche Fensterstellung behalten.
        if (foldAudio) {
            savedAudio ??= collapsed.audio;
            desktop.suspend('audio');
            setCollapsed('audio', true);
        } else if (restoreAudio) {
            setCollapsed('audio', savedAudio);
            savedAudio = undefined;
            resumePanel('audio');
        }
        for (const id of changes) {
            if (!visibility[id]) desktop.suspend(id);
            panels[id].hidden = !visibility[id];
            if (visibility[id]) resumePanel(id);
        }
        updateZones();
        if (pendingReveal && !panels[pendingReveal.id].hidden) {
            panels[pendingReveal.id].scrollIntoView?.({ block:'nearest', inline:'nearest' });
            pendingReveal = null;
        }
    }
    function resumePanel(id) {
        if (id==='audio' && savedAudio!=null) return;
        return desktop.resume(id,panels[id],definitions[id][1],()=>desktopChanged(id));
    }
    function restoreWindows() {
        return Promise.all(Object.keys(panels).map(resumePanel));
    }
    window.addEventListener('pageshow',event=>{ if (event.persisted) restoreWindows(); });
    return { desktop, snapshot, setReception, restoreWindows, showPanel(id, reveal = false) {
        if (collapsed[id]) { setCollapsed(id, false); save(); }
        if (reveal && panels[id].hidden) pendingReveal = { id, mode:id === 'video' ? 'DVB' : id === 'adsb' ? 'ADS-B' : id.toUpperCase() };
        else if (reveal) panels[id].scrollIntoView?.({ block:'nearest', inline:'nearest' });
    }, setPanelMinimum(id, height) {
        const panel = panels[id]; if (!panel || !Number.isFinite(height)) return;
        const minimum = Math.max(panelMinHeight(id), Math.ceil(height));
        panel.dataset.minimumHeight = String(minimum); panel.style.minHeight = `${minimum}px`;
        const resize = panel.querySelector('.panel-resize');
        resize?.setAttribute('aria-valuemin', String(minimum)); resize?.setAttribute('aria-valuemax', String(Math.max(2000, minimum)));
        if (heights[id] && heights[id] < minimum) setPanelHeight(id, minimum);
        else updateZones();
    }, growPanel(id, extra) {
        if (desktop.has(id) || !panels[id] || !Number.isFinite(extra) || extra === 0) return;
        const height = collapsed[id] ? heights[id] ?? panelMinHeight(id) : panels[id].getBoundingClientRect().height;
        setPanelHeight(id, height + extra);
    }, reset: () => { finishDrag(true); desktop.closeAll(true); restore(initial); }, setSavingEnabled: (enabled) => { savingEnabled = enabled; } };
}
