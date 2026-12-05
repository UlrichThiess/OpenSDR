import { Radio, RtlProvider } from '@jtarrio/webrtlsdr/radio.js';
import { DirectSampling } from '@jtarrio/webrtlsdr/rtlsdr.js';
import { Demodulator } from '@jtarrio/signals/demod/demodulator.js';
import { getMode, modeParameters } from '@jtarrio/signals/demod/modes.js';
import { Spectrum } from '@jtarrio/signals/demod/spectrum.js';
import { CompositeReceiver } from '@jtarrio/signals/radio.js';
import { formatTime, isOnAir, parseEibi, parseFm, stationMatches } from './stations.js';
import { RdsDecoder } from './rds.js';
import { DemoSource } from './demo.js';
import { initLayout } from './layout.js';
import { WheelZoom, contrastFromDrag, levelOffsetFromDrag, snrMaxFromDrag } from './gestures.js';
import { ScopeLevels, waterfallPalette, waterfallGradient, frequencyTicks, snrTrace, scopeBinIndex } from './scope.js';
import { initDigits, LatestTuner, panFrequency, pointFrequency } from './frequency.js';
import { bands, bandGroups, bandRange, matchingBands, bandSettings } from './bands.js';
import { bandwidthOptions, controlDefaults, normalizePreferences, preferencesKey, readLocal, writeLocal } from './preferences.js';

const preferences = normalizePreferences(readLocal(preferencesKey));
let preferencesReady = false;

const $ = (id) => document.getElementById(id);
const modeNames = { WBFM: 'Breitband-FM · Rundfunk', NBFM: 'Schmalband-FM', AM: 'Amplitudenmodulation', USB: 'Oberes Seitenband', LSB: 'Unteres Seitenband', CW: 'Morsetelegrafie' };
const defaults = [{ name: 'UKW', hz: 99500000, mode: 'WBFM' }, { name: '40 m', hz: 7100000, mode: 'LSB' }, { name: '20 m', hz: 14200000, mode: 'USB' }, { name: 'Airband', hz: 121500000, mode: 'AM' }];
const demodulator = new Demodulator();
const spectrum = new Spectrum(4096);
const rds = new RdsDecoder((data) => {
    $('rds-ps').textContent = data.ps || '—';
    $('rds-pi').textContent = data.pi || '—';
    $('rds-text').textContent = data.text || '—';
    $('rds-status').textContent = data.ps ? 'RDS-Daten empfangen.' : 'RDS-Synchronisation gefunden · warte auf Sendername.';
});
const rtlProvider = new RtlProvider();
const radio = new Radio({ get: () => $('source').value === 'demo' ? Promise.resolve(new DemoSource()) : rtlProvider.get() }, CompositeReceiver.of(spectrum, rds, demodulator));
const state = { hz: preferences.hz, mode: preferences.mode, playing: false, busy: false, stations: [], custom: loadPresets(), lastRender: 0, followNow: preferences.followNow, lastRadioError: null, selectedStation: null, zoom: 2 ** preferences.controls.zoom, contrast: preferences.controls.contrast, step: preferences.step, ...preferences.scope };
const spec = new Float32Array(spectrum.size);
const levels = new ScopeLevels(spectrum.size);
const smooth = levels.smooth;
let lastSpectrumTime = 0;
let lastChartWidth = 0;
const axisTicks = new Map();
const axisSignatures = new Map();
const snr = new Float32Array(spectrum.size);
let renderDigits = () => {};
const tuner = new LatestTuner((hz) => radio.setFrequency(hz), (error) => showMessage(`Abstimmen fehlgeschlagen: ${error.message}`, true));

function showMessage(message, error = false) {
    $('message').textContent = message;
    $('message').classList.toggle('error', error);
}

function status(label, kind = '') {
    $('status-label').textContent = label;
    $('status-pill').className = `status-pill ${kind}`;
    document.querySelectorAll('.visual-state').forEach((label) => {
        label.textContent = kind === 'connected' ? ($('source').value === 'demo' ? 'TESTSIGNAL · SIMULIERT' : 'LIVE-SIGNAL') : kind === 'busy' ? 'VERBINDET …' : 'WARTET AUF EMPFANG';
        label.classList.toggle('demo', $('source').value === 'demo');
        label.parentElement.classList.toggle('connected', kind === 'connected');
    });
    $('source').disabled = kind === 'connected' || kind === 'busy';
    document.querySelectorAll('.plot-overlay').forEach((overlay) => overlay.classList.toggle('hidden', kind === 'connected'));
    $('connect-label').textContent = kind === 'connected' ? 'Empfang stoppen' : 'Empfang starten';
    $('connect').classList.toggle('active', kind === 'connected');
    $('connect').disabled = kind === 'busy';
    $('connect').querySelector('.button-icon').textContent = kind === 'connected' ? '■' : '▶';
}

function formatMHz(hz) {
    return (hz / 1e6).toFixed(hz % 1000 ? 6 : 3).replace('.', ',');
}

function plotSpan() { return Number($('sample-rate').value) / state.zoom; }
function stepSize() { return state.step; }

function clearCharts() {
    levels.reset();
    $('snr-reading').textContent = 'S/N: wartet auf Empfang';
    lastSpectrumTime = 0;
    const canvas = $('waterfall');
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0c1724';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function setAxes() {
    for (const id of ['spectrum', 'waterfall']) {
        const canvas = $(id);
        const width = canvas.clientWidth;
        const signature = `${state.hz}/${plotSpan()}/${width}`;
        if (width <= 0 || axisSignatures.get(id) === signature) continue;
        axisSignatures.set(id, signature);
        const ticks = frequencyTicks(state.hz, plotSpan(), width);
        axisTicks.set(id, ticks);
        const row = canvas.parentElement.querySelector('.chart-tick-row');
        row.replaceChildren(...ticks.map((tick) => {
            const marker = document.createElement('span');
            marker.className = `frequency-tick${tick.major ? ' major' : ''}${tick.center ? ' center' : ''}`;
            marker.style.left = `${tick.position * 100}%`;
            if (tick.label) {
                const label = document.createElement('span'); label.className = 'frequency-tick-label'; label.textContent = tick.label;
                label.style.transform = `translateX(calc(-50% + ${tick.labelOffset}px))`;
                marker.append(label);
            } else marker.setAttribute('aria-hidden', 'true');
            return marker;
        }));
    }
}

async function tune(hz, station = null, pan = false) {
    if (!Number.isFinite(hz) || hz < 100000 || hz > 1766000000) {
        showMessage('Bitte eine Frequenz zwischen 0,1 und 1766 MHz eingeben.', true);
        $('frequency').value = formatMHz(state.hz);
        return;
    }
    const previous = state.hz;
    state.hz = Math.round(hz);
    state.selectedStation = station;
    $('frequency').value = formatMHz(state.hz);
    renderDigits();
    setAxes();
    matchFrequency();
    highlightBands();
    if (pan) shiftHistory(state.hz - previous); else clearCharts();
    rds.reset();
    clearRds();
    if (state.playing && state.mode === 'WBFM') $('rds-status').textContent = 'Suche RDS-Signal bei 57 kHz …';
    persistPreferences();
    await tuner.set(state.hz);
}

function changeMode(mode, bandwidth = null) {
    state.mode = mode;
    document.querySelectorAll('.mode').forEach((button) => {
        const active = button.dataset.mode === mode;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
    });
    $('mode-note').textContent = modeNames[mode];
    const params = modeParameters(getMode(mode));
    if (mode === 'WBFM') params.setStereo($('stereo').checked);
    if (params.hasBandwidth() && bandwidthOptions[mode].includes(bandwidth)) params.setBandwidth(bandwidth);
    demodulator.setMode(params.mode);
    $('stereo').disabled = mode !== 'WBFM';
    $('bandwidth').disabled = !params.hasBandwidth();
    $('bandwidth').replaceChildren(...bandwidthOptions[mode].map((hz) => new Option(`${hz >= 1000 ? new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(hz / 1000) + ' kHz' : hz + ' Hz'}`, String(hz))));
    $('bandwidth').value = String(params.getBandwidth());
    rds.setEnabled(mode === 'WBFM');
    clearRds();
    $('rds-status').textContent = mode === 'WBFM' ? (state.playing ? 'Suche RDS-Signal bei 57 kHz …' : 'Starte WFM-Empfang für eine RDS-Analyse.') : 'RDS steht nur im WFM-Modus zur Verfügung.';
    persistPreferences();
}

function clearRds() {
    $('rds-ps').textContent = '—';
    $('rds-pi').textContent = '—';
    $('rds-text').textContent = '—';
    $('rds-diagnostics').textContent = 'Noch keine gültigen RDS-Gruppen.';
}

function updateRdsDiagnostics() {
    if (!state.playing || state.mode !== 'WBFM') return;
    const data = rds.diagnostics();
    $('rds-diagnostics').textContent = `${data.groups} gültige Gruppen · ${Math.floor(data.seconds)} s Empfangsdaten`;
    if (!data.seconds) $('rds-status').textContent = 'Warte auf IQ-Daten vom Empfänger.';
    else if (!data.groups && data.seconds > 5) $('rds-status').textContent = 'Noch kein gültiges RDS. Sender exakt abstimmen und Signal/Verstärkung prüfen; nicht jeder Sender sendet RDS.';
    else if (data.age > 5) $('rds-status').textContent = `RDS unterbrochen · letzte gültige Gruppe vor ${Math.floor(data.age)} s.`;
}

async function toggleReceiver() {
    if (state.busy) return;
    state.busy = true;
    status('Verbindet …', 'busy');
    try {
        if (state.playing) {
            await radio.stop();
            state.playing = false;
            $('snr-reading').textContent = 'S/N: Empfang gestoppt';
            status('Nicht verbunden');
            $('rds-status').textContent = 'Starte WFM-Empfang für eine RDS-Analyse.';
            showMessage('Empfang gestoppt.');
        } else {
            if ($('source').value === 'usb' && (!window.isSecureContext || !navigator.usb)) throw new Error('WebUSB benötigt Chrome oder Edge über HTTPS beziehungsweise localhost.');
            state.lastRadioError = null;
            clearCharts();
            rds.reset(); clearRds();
            // WebUSB muss aus der Benutzeraktion heraus gestartet werden.
            const starting = radio.start();
            await starting;
            if (!radio.isPlaying()) throw state.lastRadioError || new Error('Der RTL-SDR-Stick konnte nicht gestartet werden.');
            state.playing = true;
            status($('source').value === 'demo' ? 'Testsignal aktiv' : 'Empfang aktiv', 'connected');
            $('rds-status').textContent = state.mode === 'WBFM' ? 'Suche RDS-Signal bei 57 kHz …' : 'RDS steht nur im WFM-Modus zur Verfügung.';
            showMessage($('source').value === 'demo' ? 'Simulierter UKW-Sender auf 99,5 MHz · Testton 440 Hz · RDS TESTFM. Es wird kein Funksignal empfangen.' : 'RTL-SDR verbunden. Empfang und Verarbeitung laufen lokal in deinem Browser.');
        }
    } catch (error) {
        state.playing = false;
        status('Nicht verbunden');
        showMessage(`Verbindung fehlgeschlagen: ${error.message || error}`, true);
    } finally { state.busy = false; }
}

function loadPresets() {
    try {
        const rows = readLocal('websdr-presets', []);
        return Array.isArray(rows) ? rows.filter((x) => Number.isFinite(x.hz) && typeof x.name === 'string').slice(0, 30) : [];
    } catch { return []; }
}

function renderPresets() {
    const list = $('presets');
    list.replaceChildren();
    [...defaults, ...state.custom].forEach((preset, index) => {
        const wrapper = document.createElement('span');
        wrapper.className = 'preset-wrapper';
        const button = document.createElement('button');
        button.className = 'preset';
        button.type = 'button';
        button.textContent = `${preset.name} · ${formatMHz(preset.hz)}`;
        button.addEventListener('click', async () => { changeMode(preset.mode || 'AM'); await tune(preset.hz); });
        wrapper.append(button);
        if (index >= defaults.length) {
            const remove = document.createElement('button');
            remove.className = 'preset-delete';
            remove.type = 'button';
            remove.textContent = '×';
            remove.setAttribute('aria-label', `${preset.name} entfernen`);
            remove.addEventListener('click', () => {
                state.custom.splice(index - defaults.length, 1);
                writeLocal('websdr-presets', state.custom);
                renderPresets();
            });
            wrapper.append(remove);
        }
        list.append(wrapper);
    });
}

function selectedDate() {
    const date = new Date(`${$('station-date').value || new Date().toISOString().slice(0, 10)}T00:00:00Z`);
    const time = $('station-time').value;
    if (time) {
        const [hour, minute] = time.split(':').map(Number);
        date.setUTCHours(hour, minute, 0, 0);
    }
    return date;
}

function matchFrequency() {
    const khz = state.hz / 1000;
    if (state.selectedStation) {
        const row = state.selectedStation;
        $('frequency-match').textContent = `Ausgewählt: ${row.station}${row.fm ? ` · ${row.city} (UKW-Beobachtung)` : ' · EiBi'}`;
        return;
    }
    const entries = state.stations.filter((row) => !row.fm && Math.abs(row.khz - khz) < 0.6 && isOnAir(row, selectedDate()));
    $('frequency-match').textContent = entries.length ? `EiBi: ${entries.slice(0, 2).map((row) => row.station).join(' · ')}${entries.length > 2 ? ` (+${entries.length - 2})` : ''}` : '';
}

function stationElement(row) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'station-row';
    button.title = `${row.station} auf ${row.fm ? `${(row.khz / 1000).toFixed(1)} MHz` : `${row.khz} kHz`} abstimmen`;
    for (const [className, value] of [
        ['station-frequency', row.fm ? `${(row.khz / 1000).toFixed(1).replace('.', ',')} MHz` : `${row.khz} kHz`], ['station-name', row.station],
        ['station-detail', [row.language, row.target].filter(Boolean).join(' · ') || '—'],
        ['station-time', row.fm ? 'Zeitplan unbekannt' : `${formatTime(row.start)}–${formatTime(row.end)} UTC`],
        ['station-country', row.country]
    ]) {
        const span = document.createElement(className === 'station-frequency' ? 'strong' : 'span');
        span.className = className;
        span.textContent = value;
        button.append(span);
    }
    button.addEventListener('click', async () => {
        if (row.khz < 29000 && $('direct-sampling').value === 'off') {
            showMessage('Für Kurzwelle Direct Sampling (Q/I) aktivieren, sofern dein Stick einen HF-Eingang hat.', true);
        }
        changeMode(row.fm ? 'WBFM' : row.language === '-CW' ? 'CW' : row.language === '-USB' ? 'USB' : row.language === '-LSB' ? 'LSB' : 'AM');
        await tune(row.khz * 1000, row);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    return button;
}

function renderStations() {
    const query = $('station-search').value.trim().toLocaleLowerCase();
    const date = selectedDate();
    const currentOnly = $('station-now').checked;
    const rows = state.stations.filter((row) => {
        if ($('station-band').value === 'fm' && !row.fm) return false;
        if ($('station-band').value === 'sw' && row.fm) return false;
        if (currentOnly && !row.fm && !isOnAir(row, date)) return false;
        return stationMatches(row, query);
    });
    if (query) rows.sort((a, b) => a.khz - b.khz);
    else rows.sort((a, b) => Math.abs(a.khz - state.hz / 1000) - Math.abs(b.khz - state.hz / 1000));
    const band = $('station-band').value;
    const note = band === 'fm' ? 'UKW-Beobachtungen ohne Zeitplan' : currentOnly ? `EiBi zur gewählten UTC-Zeit${band === 'all' ? ' · UKW ohne Zeitplan' : ''}` : 'Alle Sendezeiten';
    $('station-count').textContent = `${rows.length.toLocaleString('de-DE')} Einträge · ${note}${rows.length > 80 ? ' · erste 80 angezeigt' : ''}`;
    const list = $('stations');
    list.replaceChildren(...rows.slice(0, 80).map(stationElement));
    if (!rows.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-stations';
        empty.textContent = state.stations.length ? 'Keine passenden Sendungen gefunden.' : 'Senderliste nicht verfügbar.';
        list.append(empty);
    }
    matchFrequency();
}

async function loadStations() {
    try {
        const data = window.WebSDRStations;
        if (data) {
            state.stations = [...parseEibi(data.eibi), ...parseFm(data.fm)];
            $('station-source').textContent = `EiBi ${data.season} · OnAir UKW · lokale Kopien`;
            renderStations();
            return;
        }
        const base = import.meta.env?.BASE_URL || './public/';
        const response = await fetch(`${base}eibi.csv`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        state.stations = parseEibi(await response.text());
        const fm = await fetch(`${base}fm-de.csv`);
        if (fm.ok) state.stations.push(...parseFm(await fm.text()));
        const metadata = await fetch(`${base}eibi-meta.json`);
        const season = metadata.ok ? (await metadata.json()).season : 'B26';
        $('station-source').textContent = `EiBi ${season} · OnAir UKW · lokale Kopien`;
        renderStations();
    } catch (error) {
        $('station-count').textContent = 'EiBi-Daten konnten nicht geladen werden.';
        showMessage(`Senderliste: ${error.message}`, true);
    }
}

function resizeCanvas(canvas) {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
}

function paintGrid(ctx, width, height) {
    ctx.fillStyle = '#0c1724';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#24384a';
    ctx.lineWidth = 1;
    for (const tick of axisTicks.get('spectrum') || []) {
        ctx.strokeStyle = tick.major ? '#2b4254' : '#182b3c';
        const x = tick.position * width;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    ctx.strokeStyle = '#24384a';
    for (let n = 1; n < 4; n++) { const y = n * height / 4; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
    ctx.strokeStyle = '#328479';
    ctx.beginPath(); ctx.moveTo(width / 2, 0); ctx.lineTo(width / 2, height); ctx.stroke();
}

function paintCharts() {
    const chart = $('spectrum');
    const waterfall = $('waterfall');
    resizeCanvas(chart);
    resizeCanvas(waterfall);
    setAxes();
    const ctx = chart.getContext('2d');
    const wctx = waterfall.getContext('2d');
    paintGrid(ctx, chart.width, chart.height);
    updateScopeAxes();
    if (!state.playing) { if (lastChartWidth !== waterfall.width) { wctx.fillStyle = '#0c1724'; wctx.fillRect(0, 0, waterfall.width, waterfall.height); lastChartWidth = waterfall.width; } return; }
    spectrum.getSpectrum(spec);
    // Vor den ersten IQ-Daten liefert das FFT noch keinen gueltigen Verlauf.
    if (!spec.some((v) => Number.isFinite(v) && v !== spec[0])) return;
    const n = spec.length;
    const now = performance.now();
    levels.update(spec, lastSpectrumTime ? (now - lastSpectrumTime) / 1000 : .07, Number($('averaging').value));
    snrTrace(smooth, levels.floor, snr);
    $('snr-reading').textContent = `S/N-Verlauf je FFT-Frequenzpunkt; geschätzter Rauschboden ${Math.round(levels.floor)} dB relativ`;
    updateScopeAxes();
    lastSpectrumTime = now;
    const { floor, range } = levels;
    const waterfallRange = range / (state.contrast / 100);
    ctx.beginPath();
    for (let x = 0; x < chart.width; x++) {
        const idx = scopeBinIndex(x, chart.width, n, state.zoom);
        const level = Math.max(0, Math.min(1, (smooth[idx] - floor + 5 - state.levelOffset) / range));
        const y = (1 - level) * chart.height;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.lineTo(chart.width, chart.height); ctx.lineTo(0, chart.height); ctx.closePath();
    const gradient = ctx.createLinearGradient(0, 0, 0, chart.height);
    gradient.addColorStop(0, '#a2d9ed60'); gradient.addColorStop(1, '#193f7100');
    ctx.fillStyle = gradient; ctx.fill();
    ctx.strokeStyle = '#d9f1f7'; ctx.lineWidth = 2; ctx.stroke();
    ctx.save(); ctx.strokeStyle = '#69e9bd'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x < chart.width; x++) {
        const idx = scopeBinIndex(x, chart.width, n, state.zoom);
        const y = Math.max(1, Math.min(chart.height - 1, (1 - snr[idx] / state.snrMax) * chart.height));
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke(); ctx.restore();
    wctx.drawImage(waterfall, 0, 0, waterfall.width, waterfall.height - 2, 0, 2, waterfall.width, waterfall.height - 2);
    for (let x = 0; x < waterfall.width; x++) {
        const idx = scopeBinIndex(x, waterfall.width, n, state.zoom);
        const level = Math.max(0, Math.min(1, (levels.raw[idx] - floor + 3) / waterfallRange));
        wctx.fillStyle = waterfallPalette[Math.round(level * 255)];
        wctx.fillRect(x, 0, 1, 2);
    }
}

function shiftHistory(deltaHz) {
    if (!deltaHz) return;
    const canvas = $('waterfall');
    const ctx = canvas.getContext('2d');
    const shift = Math.round(-deltaHz / plotSpan() * canvas.width);
    if (Math.abs(shift) >= canvas.width) { clearCharts(); return; }
    ctx.drawImage(canvas, shift, 0);
    ctx.fillStyle = '#0c1724';
    if (shift > 0) ctx.fillRect(0, 0, shift, canvas.height);
    if (shift < 0) ctx.fillRect(canvas.width + shift, 0, -shift, canvas.height);
    levels.reset(); lastSpectrumTime = 0;
}

function wireChart(canvas) {
    let drag = null;
    let frame = null;
    const applyPan = () => {
        frame = null;
        if (!drag?.moved) return;
        const hz = panFrequency(drag.hz, drag.x - drag.startX, drag.width, drag.span, drag.step);
        if (hz !== state.hz) tune(hz, null, true);
    };
    canvas.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || drag) return;
        const rect = canvas.getBoundingClientRect();
        drag = { startX: event.clientX, x: event.clientX, hz: state.hz, width: rect.width, left: rect.left, span: plotSpan(), step: stepSize(), moved: false };
        canvas.setPointerCapture(event.pointerId); canvas.classList.add('panning');
        event.preventDefault();
    });
    canvas.addEventListener('pointermove', (event) => {
        if (!drag) return;
        drag.x = event.clientX;
        if (Math.abs(drag.x - drag.startX) >= 4) drag.moved = true;
        if (drag.moved && frame === null) frame = requestAnimationFrame(applyPan);
    });
    const finish = (event, cancel = false) => {
        if (!drag) return;
        if (frame !== null) cancelAnimationFrame(frame);
        frame = null;
        if (!cancel) {
            drag.x = event.clientX;
            if (Math.abs(drag.x - drag.startX) >= 4) drag.moved = true;
            if (drag.moved) applyPan();
            else tune(pointFrequency(drag.hz, (event.clientX - drag.left) / drag.width, drag.span, drag.step));
        }
        drag = null; canvas.classList.remove('panning');
        if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    };
    canvas.addEventListener('pointerup', (event) => finish(event));
    canvas.addEventListener('pointercancel', (event) => finish(event, true));
    canvas.addEventListener('lostpointercapture', (event) => finish(event, true));
    canvas.addEventListener('keydown', (event) => {
        if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
            event.preventDefault(); tune(state.hz + (event.key === 'ArrowRight' ? 1 : -1) * stepSize(), null, true);
        }
    });
}

function updateScopeAxes() {
    document.querySelectorAll('.signal-axis span').forEach((label, index) => {
        label.textContent = Math.round(levels.floor - 5 + state.levelOffset + levels.range * (1 - index / 4));
    });
    document.querySelectorAll('.snr-axis span').forEach((label, index) => {
        label.textContent = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(state.snrMax * (1 - index / 4));
    });
    $('signal-axis').setAttribute('aria-valuenow', String(state.levelOffset));
    $('signal-axis').setAttribute('aria-valuetext', `${state.levelOffset} dB Pegelversatz`);
    $('snr-axis').setAttribute('aria-valuenow', String(state.snrMax));
    $('snr-axis').setAttribute('aria-valuetext', `0 bis ${state.snrMax} dB S/N`);
}

function wireScopeAxis(axis, property, fromDrag, defaultValue) {
    let drag = null;
    const set = (value) => {
        const min = Number(axis.getAttribute('aria-valuemin')), max = Number(axis.getAttribute('aria-valuemax'));
        state[property] = Math.max(min, Math.min(max, Math.round(value)));
        updateScopeAxes(); persistPreferences();
    };
    axis.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || drag) return;
        event.preventDefault(); axis.focus();
        drag = { id: event.pointerId, y: event.clientY, value: state[property], height: axis.getBoundingClientRect().height, range: levels.range };
        axis.setPointerCapture(event.pointerId); axis.classList.add('adjusting');
    });
    axis.addEventListener('pointermove', (event) => {
        if (drag?.id === event.pointerId) set(fromDrag(drag.value, event.clientY - drag.y, drag.height, drag.range));
    });
    const finish = (event, cancel = false) => {
        if (drag?.id !== event.pointerId) return;
        set(cancel ? drag.value : fromDrag(drag.value, event.clientY - drag.y, drag.height, drag.range));
        drag = null; axis.classList.remove('adjusting');
        if (axis.hasPointerCapture(event.pointerId)) axis.releasePointerCapture(event.pointerId);
    };
    axis.addEventListener('pointerup', (event) => finish(event));
    axis.addEventListener('pointercancel', (event) => finish(event, true));
    axis.addEventListener('lostpointercapture', (event) => finish(event, true));
    axis.addEventListener('dblclick', () => set(defaultValue));
    axis.addEventListener('keydown', (event) => {
        const steps = { ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 };
        if (!(event.key in steps) && event.key !== 'Home') return;
        event.preventDefault();
        set(event.key === 'Home' ? defaultValue : state[property] + steps[event.key] * (property === 'levelOffset' ? -1 : 1));
    });
}

function highlightBands() {
    for (const button of $('band-list').querySelectorAll('[data-band]')) {
        const band = bands.find((band) => band.id === button.dataset.band);
        const active = state.hz >= band.low && state.hz <= band.high;
        button.classList.toggle('selected', active); button.setAttribute('aria-pressed', String(active));
    }
}

function renderBands() {
    const list = $('band-list');
    const rows = matchingBands($('band-group').value, $('band-search').value);
    list.replaceChildren();
    let previous = '';
    for (const band of rows) {
        if (band.group !== previous) {
            const heading = document.createElement('h3'); heading.className = 'band-group-title'; heading.textContent = bandGroups[band.group];
            list.append(heading); previous = band.group;
        }
        const button = document.createElement('button'); button.type = 'button'; button.className = 'band-row'; button.dataset.band = band.id;
        const title = document.createElement('strong'); title.textContent = band.name;
        const range = document.createElement('span'); range.textContent = bandRange(band);
        const note = document.createElement('small'); note.textContent = [band.mode === 'WBFM' ? 'WFM' : band.mode === 'NBFM' ? 'NFM' : band.mode, band.note].filter(Boolean).join(' · ');
        button.append(title, range, note);
        button.addEventListener('click', async () => {
            const settings = bandSettings(band, Number($('sample-rate').value));
            if (!settings) return;
            if (settings.mode) changeMode(settings.mode);
            setZoom(settings.zoom);
            await tune(settings.hz);
            $('band-status').textContent = `${band.name} · ${bandRange(band)}${settings.partial ? ' · Band breiter als Empfangsausschnitt: zum Erkunden ziehen.' : ''}${!settings.mode ? ' · Nur Spektrum; kein passender Decoder eingebaut.' : ''}`;
        });
        list.append(button);
    }
    if (!rows.length) list.textContent = 'Kein passendes Band im Empfangsbereich.';
    highlightBands();
}

function updateScopeControls() {
    const zoomLabel = `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(state.zoom)}×`;
    document.querySelectorAll('[data-zoom]').forEach((label) => { label.textContent = zoomLabel; });
    const band = $('waterfall-gradient');
    band.setAttribute('aria-valuenow', String(state.contrast));
    band.setAttribute('aria-valuetext', `${state.contrast} Prozent Kontrast`);
    band.style.setProperty('--contrast-position', `${(200 - state.contrast) / 150 * 100}%`);
    $('contrast-output').textContent = `${state.contrast} %`;
}

function setZoom(level) {
    const zoom = 2 ** Math.max(0, Math.min(5, Math.round(level * 2) / 2));
    if (zoom === state.zoom) return;
    state.zoom = zoom; updateScopeControls();
    setAxes(); clearCharts(); persistPreferences();
}

function setContrast(value) {
    const contrast = Math.max(50, Math.min(200, Math.round(value)));
    if (contrast === state.contrast) return;
    state.contrast = contrast; updateScopeControls(); persistPreferences();
}

function wireFrequencyEditor() {
    const digits = $('frequency-digits'), editor = $('frequency-editor'), input = $('frequency');
    let editing = false;
    const open = () => {
        if (editing) return;
        editing = true;
        input.value = formatMHz(state.hz);
        input.removeAttribute('aria-invalid');
        digits.hidden = true; editor.hidden = false;
        input.focus(); input.select();
    };
    const finish = (commit, focusDigits) => {
        if (!editing) return;
        const hz = Number(input.value.trim().replace(',', '.')) * 1e6;
        if (commit && (!Number.isFinite(hz) || hz < 100000 || hz > 1766000000)) {
            input.setAttribute('aria-invalid', 'true');
            showMessage('Bitte eine Frequenz zwischen 0,1 und 1766 MHz eingeben.', true);
            if (focusDigits) input.focus();
            return;
        }
        const wasInvalid = input.hasAttribute('aria-invalid');
        editing = false; // Vor dem Ausblenden: blur darf nicht nochmals abstimmen.
        editor.hidden = true; digits.hidden = false;
        input.removeAttribute('aria-invalid');
        if (commit) tune(hz); else input.value = formatMHz(state.hz);
        if (wasInvalid) showMessage('');
        if (focusDigits) digits.querySelector('.selected')?.focus();
    };
    digits.addEventListener('contextmenu', (event) => { event.preventDefault(); open(); });
    digits.addEventListener('keydown', (event) => {
        if (event.key === 'F2') { event.preventDefault(); open(); }
    });
    input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === 'Escape') {
            event.preventDefault(); finish(event.key === 'Enter', true);
        }
    });
    input.addEventListener('blur', () => finish(true, false));
}

function wireControls() {
    renderDigits = initDigits($('frequency-digits'), () => state.hz, (hz) => tune(hz), (step) => { state.step = step; persistPreferences(); }, state.step);
    $('connect').addEventListener('click', toggleReceiver);
    $('source').addEventListener('change', async () => {
        showMessage('');
        if ($('source').value === 'demo') {
            $('sample-rate').value = '1024000';
            const rateChanged = radio.setSampleRate(1024000);
            changeMode('WBFM');
            await Promise.all([rateChanged, tune(99500000)]);
        }
        status('Nicht verbunden');
    });
    wireFrequencyEditor();
    document.querySelectorAll('.mode').forEach((button) => button.addEventListener('click', () => changeMode(button.dataset.mode)));
    $('agc').addEventListener('change', async () => {
        $('gain').disabled = $('agc').checked;
        $('gain-value').textContent = $('agc').checked ? 'Automatisch' : `${$('gain').value} dB`;
        try { await radio.setGain($('agc').checked ? null : Number($('gain').value)); } catch (e) { showMessage(e.message, true); }
    });
    $('gain').addEventListener('input', () => { $('gain-output').textContent = `${$('gain').value} dB`; $('gain-value').textContent = `${$('gain').value} dB`; });
    $('gain').addEventListener('change', async () => { try { await radio.setGain(Number($('gain').value)); } catch (e) { showMessage(e.message, true); } });
    $('bandwidth').addEventListener('change', () => { const params = modeParameters(demodulator.getMode()); params.setBandwidth(Number($('bandwidth').value)); demodulator.setMode(params.mode); });
    $('stereo').addEventListener('change', () => { const params = modeParameters(demodulator.getMode()); params.setStereo($('stereo').checked); demodulator.setMode(params.mode); });
    $('volume').addEventListener('input', () => { demodulator.setVolume(Number($('volume').value) / 100); $('volume-output').textContent = `${$('volume').value} %`; });
    $('sample-rate').addEventListener('change', async () => { setAxes(); clearCharts(); clearRds(); try { await radio.setSampleRate(Number($('sample-rate').value)); } catch (e) { showMessage(e.message, true); } });
    $('direct-sampling').addEventListener('change', async () => {
        const selected = $('direct-sampling').value;
        try { await radio.setDirectSamplingMethod(selected === 'q' ? DirectSampling.Q : selected === 'i' ? DirectSampling.I : DirectSampling.Off); }
        catch (e) { showMessage(e.message, true); }
    });
    $('ppm').addEventListener('change', async () => { try { await radio.setFrequencyCorrection(Number($('ppm').value) || 0); } catch (e) { showMessage(e.message, true); } });
    const favoriteDialog = $('favorite-dialog');
    let favoriteDraft = null;
    $('save-preset').addEventListener('click', () => {
        favoriteDraft = { hz: state.hz, mode: state.mode };
        $('favorite-frequency').textContent = `${formatMHz(state.hz)} MHz · ${state.mode === 'WBFM' ? 'WFM' : state.mode === 'NBFM' ? 'NFM' : state.mode}`;
        $('favorite-name').value = '';
        $('favorite-name').setCustomValidity('');
        favoriteDialog.showModal();
    });
    $('favorite-name').addEventListener('input', () => $('favorite-name').setCustomValidity(''));
    favoriteDialog.querySelector('form').addEventListener('submit', (event) => {
        if (event.submitter?.value !== 'save' || !favoriteDraft) return;
        const name = $('favorite-name').value.trim();
        if (!name) {
            event.preventDefault(); $('favorite-name').setCustomValidity('Bitte einen Namen eingeben.'); $('favorite-name').reportValidity(); return;
        }
        state.custom.push({ name: name.slice(0, 32), ...favoriteDraft });
        state.custom = state.custom.slice(-30);
        writeLocal('websdr-presets', state.custom);
        renderPresets();
    });
    favoriteDialog.addEventListener('close', () => { favoriteDraft = null; });
    $('station-search').addEventListener('input', renderStations);
    $('station-band').addEventListener('change', renderStations);
    $('station-now').addEventListener('change', renderStations);
    for (const id of ['station-date', 'station-time']) {
        $(id).addEventListener('input', () => { state.followNow = false; });
        $(id).addEventListener('change', () => { state.followNow = false; renderStations(); });
    }
    $('station-reset-time').addEventListener('click', () => { state.followNow = true; const now = new Date().toISOString(); $('station-date').value = now.slice(0, 10); $('station-time').value = now.slice(11, 16); renderStations(); persistPreferences(); });
    $('station-use-frequency').addEventListener('click', () => {
        $('station-search').value = state.mode === 'WBFM' ? `${state.hz / 1e6} MHz` : `${state.hz / 1000} kHz`;
        $('station-band').value = state.mode === 'WBFM' ? 'fm' : 'sw';
        renderStations();
        $('station-search').scrollIntoView({ behavior: 'smooth', block: 'center' });
        persistPreferences();
    });
    const wheelZoom = new WheelZoom();
    for (const canvas of [$('spectrum'), $('waterfall')]) {
        canvas.addEventListener('wheel', (event) => {
            event.preventDefault();
            const change = wheelZoom.consume(event, performance.now());
            if (change) setZoom(Math.log2(state.zoom) + change);
        }, { passive: false });
        canvas.addEventListener('keydown', (event) => {
            if (!['+', '=', '-', 'Home'].includes(event.key)) return;
            event.preventDefault();
            setZoom(event.key === 'Home' ? 0 : Math.log2(state.zoom) + (event.key === '-' ? -.5 : .5));
        });
    }
    const band = $('waterfall-gradient');
    let contrastDrag = null;
    band.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || contrastDrag) return;
        event.preventDefault(); band.focus();
        contrastDrag = { pointerId: event.pointerId, y: event.clientY, value: state.contrast, height: band.getBoundingClientRect().height };
        band.setPointerCapture(event.pointerId); band.classList.add('adjusting');
    });
    band.addEventListener('pointermove', (event) => {
        if (contrastDrag?.pointerId === event.pointerId) setContrast(contrastFromDrag(contrastDrag.value, event.clientY - contrastDrag.y, contrastDrag.height));
    });
    const endContrast = (event, cancel = false) => {
        if (contrastDrag?.pointerId !== event.pointerId) return;
        if (cancel) setContrast(contrastDrag.value);
        else setContrast(contrastFromDrag(contrastDrag.value, event.clientY - contrastDrag.y, contrastDrag.height));
        contrastDrag = null; band.classList.remove('adjusting');
        if (band.hasPointerCapture(event.pointerId)) band.releasePointerCapture(event.pointerId);
    };
    band.addEventListener('pointerup', (event) => endContrast(event));
    band.addEventListener('pointercancel', (event) => endContrast(event, true));
    band.addEventListener('lostpointercapture', (event) => endContrast(event, true));
    band.addEventListener('dblclick', () => setContrast(100));
    band.addEventListener('keydown', (event) => {
        const steps = { ArrowUp: 5, ArrowDown: -5, PageUp: 10, PageDown: -10 };
        if (!(event.key in steps) && !['Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        setContrast(event.key === 'Home' ? 50 : event.key === 'End' ? 200 : state.contrast + steps[event.key]);
    });
    wireScopeAxis($('signal-axis'), 'levelOffset', levelOffsetFromDrag, 0);
    wireScopeAxis($('snr-axis'), 'snrMax', snrMaxFromDrag, 60);
    $('band-group').addEventListener('change', renderBands);
    $('band-search').addEventListener('input', renderBands);
    wireChart($('spectrum'));
    wireChart($('waterfall'));
    window.addEventListener('resize', () => { lastChartWidth = 0; paintCharts(); });
    radio.addEventListener('radio', (event) => {
        if (event.detail.type === 'error') {
            state.lastRadioError = event.detail.exception || new Error('USB-Verbindung unterbrochen');
            if (!radio.isPlaying()) { state.playing = false; status('Verbindung verloren'); }
            showMessage(`Empfangsfehler: ${state.lastRadioError.message}`, true);
        }
        if (event.detail.type === 'stopped') { state.playing = false; status('Nicht verbunden'); }
    });
}

function persistPreferences() {
    if (!preferencesReady) return;
    const controls = {};
    for (const [id, defaultValue] of Object.entries(controlDefaults)) {
        if (id === 'zoom') { controls.zoom = Math.log2(state.zoom); continue; }
        if (id === 'contrast') { controls.contrast = state.contrast; continue; }
        const field = $(id);
        controls[id] = typeof defaultValue === 'boolean' ? field.checked : typeof defaultValue === 'number' || id === 'bandwidth' ? Number(field.value) : field.value;
    }
    const snapshot = normalizePreferences({ hz: state.hz, mode: state.mode, step: state.step, followNow: state.followNow, controls, scope: { levelOffset: state.levelOffset, snrMax: state.snrMax },
        details: { filters: document.querySelector('.station-filter-details').open }
    });
    if (!writeLocal(preferencesKey, snapshot)) showMessage('Die Einstellungen können in diesem Browser nicht lokal gespeichert werden.', true);
}

function restorePreferences() {
    for (const [id, value] of Object.entries(preferences.controls)) {
        if (['bandwidth', 'zoom', 'contrast'].includes(id)) continue;
        if (typeof value === 'boolean') $(id).checked = value; else $(id).value = String(value);
    }
    changeMode(preferences.mode, preferences.controls.bandwidth);
    $('frequency').value = formatMHz(state.hz);
    $('gain').disabled = $('agc').checked;
    $('gain-value').textContent = $('agc').checked ? 'Automatisch' : `${$('gain').value} dB`;
    $('gain-output').textContent = `${$('gain').value} dB`;
    $('volume-output').textContent = `${$('volume').value} %`;
    demodulator.setVolume(Number($('volume').value) / 100);
    updateScopeControls();
    document.querySelector('.station-filter-details').open = preferences.details.filters;
    // Nur Parameter vorladen. USB und Audio starten weiterhin aus einem Klick.
    $('connect').disabled = true;
    const direct = $('direct-sampling').value;
    Promise.all([
        radio.setSampleRate(Number($('sample-rate').value)),
        radio.setGain($('agc').checked ? null : Number($('gain').value)),
        radio.setFrequencyCorrection(Number($('ppm').value)),
        radio.setDirectSamplingMethod(direct === 'q' ? DirectSampling.Q : direct === 'i' ? DirectSampling.I : DirectSampling.Off),
        tuner.set(state.hz)
    ]).catch((error) => showMessage(`Einstellungen konnten nicht angewendet werden: ${error.message}`, true)).finally(() => status('Nicht verbunden'));
}

function loop(time) {
    if (time - state.lastRender > 70) { paintCharts(); state.lastRender = time; }
    requestAnimationFrame(loop);
}

initLayout();
restorePreferences();
wireControls();
preferencesReady = true;
for (const event of ['input', 'change']) document.addEventListener(event, persistPreferences);
document.querySelector('.station-filter-details').addEventListener('toggle', persistPreferences);
window.addEventListener('pagehide', persistPreferences);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') persistPreferences(); });
$('waterfall-gradient').style.background = waterfallGradient;
setAxes();
const axisObserver = new ResizeObserver(setAxes);
for (const id of ['spectrum', 'waterfall']) axisObserver.observe($(id));
renderPresets();
renderBands();
loadStations();
requestAnimationFrame(loop);
const updateClock = () => {
    const now = new Date();
    $('utc-clock').textContent = `${now.toISOString().slice(11, 19)} UTC`;
    $('local-clock').textContent = `${now.toLocaleTimeString('de-DE', { hour12: false })} Lokal`;
    $('local-clock').title = Intl.DateTimeFormat().resolvedOptions().timeZone;
    for (const id of ['utc-clock', 'local-clock']) $(id).dateTime = now.toISOString();
};
updateClock();
setInterval(updateClock, 1000);
setInterval(updateRdsDiagnostics, 1000);
setInterval(() => {
    if (state.followNow) { const now = new Date().toISOString(); $('station-date').value = now.slice(0, 10); $('station-time').value = now.slice(11, 16); }
    if ($('station-now').checked) renderStations();
}, 60000);
if (!window.isSecureContext || !navigator.usb) showMessage('Für USB-Empfang Chrome/Edge über HTTPS oder localhost öffnen.', true);
