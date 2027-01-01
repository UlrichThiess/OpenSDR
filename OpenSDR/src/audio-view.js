import { byId } from './workspace.js';
import { t, tr, locale } from './i18n.js';
import { SpectrumHistory3D } from './spectrum-3d.js';
import { paintSpectrumGrid, paintSpectrumTrace } from './spectrum-style.js';
import { rfColorIndex } from './rf-waterfall.js';
import { WaterfallClock } from './scope.js';
import { WaterfallRow } from './waterfall-row.js';
import { WaterfallSamples, initPlotCursor } from './plot-cursor.js';
import { waterfallScheme, wireWaterfallPalette } from './waterfall-colors.js';
import { WaterfallTimeline, paintWaterfallTimeline } from './waterfall-time.js';
import { wireVerticalScale, contrastFromDrag } from './gestures.js';
import { resolveLevelBounds, wireLevelScale, levelFraction } from './level-scale.js';
import { audioFrequencyTicks, audioFrequencyFont, audioHistoryCrop, initAudioFrequencyPlots } from './audio-frequency.js';
import { PeakHold } from './peak-hold.js';
import { MeterPeakHold, paintLevelMeter } from './audio-meter.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
function canvasContext(canvas, preserve = false, timeline = null, samples = null) {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return null;
    const ratio = Math.min(canvas.ownerDocument?.defaultView?.devicePixelRatio || window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        const copy = preserve ? document.createElement('canvas') : null, oldHeight = canvas.height, oldWidth = canvas.width;
        if (copy) { copy.width = canvas.width; copy.height = canvas.height; copy.getContext('2d').drawImage(canvas, 0, 0); }
        canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
        if (copy) canvas.getContext('2d').drawImage(copy, 0, 0, canvas.width, canvas.height);
        timeline?.resize(oldHeight, canvas.height);
        samples?.resize(oldWidth, oldHeight, canvas.width, canvas.height);
    }
    const ctx = canvas.getContext('2d'); ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (!preserve) ctx.clearRect(0, 0, width, height);
    ctx.font = audioFrequencyFont; ctx.lineWidth = 1;
    return { ctx, width, height, ratio };
}

export function initAudioView(analysis, mode, onChange, scaleState, isReceiving = () => true, diagnostics = () => null, onCapability = () => {}) {
    const button = byId('audio-meter');
    const meter = byId('audio-meter-canvas');
    const spectrum = byId('audio-spectrum');
    const spectrumPalette = byId('audio-spectrum-palette');
    const viewInput = byId('audio-spectrum-view');
    const perspectiveInput = byId('audio-spectrum-angle');
    const spectrumHistory = new SpectrumHistory3D(48, { diagnostics, label: 'Audio-3D', onCapability });
    let lastSpectrumAt = null;
    const updateView = () => {
        const threeD = viewInput.value === '3d';
        spectrum.parentElement.classList.toggle('spectrum-3d', threeD);
    };
    viewInput.addEventListener('change', () => { spectrumHistory.reset(); lastSpectrumAt = null; updateView(); });
    updateView();
    const waterfall = byId('audio-waterfall');
    const timeCanvas = byId('audio-waterfall-time');
    const axis = byId('audio-signal-axis');
    const offsetInput = byId('audio-level-offset');
    const contrastInput = byId('audio-contrast');
    const colorBar = byId('audio-waterfall-gradient');
    const frequencyPlots = initAudioFrequencyPlots(onChange, Math.min(20000, analysis.sampleRate / 2));
    let drawnFrequencyBounds = null, drawnLevelBounds = null;
    let spectrumBins, waterfallBins;
    let tickSignature = null, axisSignature = null, ticks = [];
    const clock = new WaterfallClock(), timeline = new WaterfallTimeline();
    const waterfallRow = new WaterfallRow();
    const waterfallSamples = new WaterfallSamples();
    let smooth = new Float32Array(analysis.size / 2);
    let peaks = new PeakHold(smooth.length);
    const peakDuration = byId('audio-peak-hold');
    peakDuration.addEventListener('change', () => peaks.setPeakDuration(Number(peakDuration.value)));
    let generation = null, initialized = false;
    const paletteInput = byId('audio-waterfall-palette');
    wireWaterfallPalette(waterfall, colorBar, paletteInput, onChange);
    let audioLevelScale = null;
    const audioBounds = () => resolveLevelBounds(scaleState.audioMin, scaleState.audioMax, { min: Number(offsetInput.value) - 90, max: Number(offsetInput.value) });
    const cursors = [spectrum, waterfall].map(canvas => initPlotCursor(canvas, { waterfall: canvas === waterfall, read: (x, y) => {
        const range = frequencyPlots.spectrum.bounds(), frequency = position => range.min * (range.max / range.min) ** position;
        if (canvas === waterfall) return { frequency: frequency(x), ...waterfallSamples.read(x * waterfall.width, y * waterfall.height) };
        if (viewInput.value === '3d') { const point = spectrumHistory.pick(x, y); return { frequency: frequency(point.position), db: point.db }; }
        const bounds = audioBounds(); return { frequency: frequency(x), db: bounds.max - y * (bounds.max - bounds.min) };
    } }));
    const updateAxes = () => {
        const bounds = audioBounds(), contrast = Number(contrastInput.value);
        axis.querySelectorAll(':scope > span').forEach((label, index) => { label.textContent = Math.round(bounds.max - (bounds.max - bounds.min) * index / 4); });
        audioLevelScale?.refresh();
        colorBar.setAttribute('aria-valuenow', String(contrast)); colorBar.setAttribute('aria-valuetext', tr`${contrast} Prozent Kontrast`);
        colorBar.style.setProperty('--contrast-position', `${(200 - contrast) / 150 * 100}%`);
        byId('audio-contrast-output').textContent = `${contrast} %`;
    };
    const setControl = (field, min, max) => number => { field.value = clamp(Math.round(number), min, max); updateAxes(); onChange(); };
    audioLevelScale = wireLevelScale(axis, {
        get: audioBounds,
        set: bounds => { scaleState.audioMin = bounds.min; scaleState.audioMax = bounds.max; updateAxes(); onChange(); },
        reset: () => { scaleState.audioMin = scaleState.audioMax = null; offsetInput.value = '0'; updateAxes(); onChange(); },
        capture: () => ({ min: scaleState.audioMin, max: scaleState.audioMax }),
        restore: bounds => { scaleState.audioMin = bounds.min; scaleState.audioMax = bounds.max; updateAxes(); onChange(); }
    });
    wireVerticalScale(colorBar, { get: () => Number(contrastInput.value), set: setControl(contrastInput, 50, 200), fromDrag: contrastFromDrag, home: 50, end: 200, reset: 100, step: 5 });
    updateAxes();
    const value = byId('audio-level-value');
    const type = byId('audio-meter-mode');
    type.value = mode === 'needle' ? 'needle' : 'bar';
    const levelFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
    const updateButton = () => {
        const label = type.value === 'needle' ? t('Pegelanzeige: Zeiger. Klicken für Balken.') : t('Pegelanzeige: Balken. Klicken für Zeiger.');
        button.dataset.help = label; button.setAttribute('aria-label', label);
    };
    updateButton();
    button.addEventListener('click', () => { type.value = type.value === 'needle' ? 'bar' : 'needle'; updateButton(); onChange(); paint(); });
    const meterPeak = new MeterPeakHold();
    let displayed = -60, last = 0, silent = false;
    function clearCanvas(canvas) {
        const ctx = canvas.getContext('2d');
        ctx.save(); ctx.resetTransform(); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.restore();
    }
    function resetHistory() {
        meterPeak.reset(); spectrumHistory.reset(); lastSpectrumAt = null;
        generation = analysis.generation; initialized = false; peaks.resetPeaks();
        clock.reset(); timeline.reset(); waterfallSamples.reset();
        drawnFrequencyBounds = drawnLevelBounds = null;
        clearCanvas(waterfall);
    }
    function setSilent(next) {
        if (silent === next) return;
        silent = next;
        if (!silent) return;
        // Keine alten Kurven oder Wasserfallzeilen in die neue Betriebsart uebernehmen.
        analysis.reset();
        resetHistory();
        smooth.fill(-120);
        displayed = -60; last = 0;
        for (const canvas of [spectrum, timeCanvas, meter]) clearCanvas(canvas);
        value.textContent = '−∞ dBFS';
        button.classList.toggle('clipped', false);
        spectrum.setAttribute('aria-label', t('Audiospektrum'));
    }
    function paint(now = performance.now(), utc = Date.now()) {
        if (silent) return;
        if (smooth.length !== analysis.size / 2) {
            smooth = new Float32Array(analysis.size / 2); peaks = new PeakHold(smooth.length); initialized = false;
            spectrumHistory.reset(); lastSpectrumAt = null;
        }
        const reading = analysis.read(now);
        // Bereits waehrend des asynchronen Stopps einfrieren: spaete Audiobloecke
        // duerfen nach einem Analyse-Reset keine neue Wasserfallhistorie beginnen.
        const active = isReceiving() && reading.active;
        if (active && generation !== analysis.generation) resetHistory();
        const target = active ? clamp(reading.rmsDb, -60, 0) : -60;
        const elapsed = last ? Math.max(0, (now - last) / 1000) : .1;
        const dt = Math.min(.25, elapsed); last = now;
        displayed += (target - displayed) * (1 - Math.exp(-dt / .10));
        value.textContent = active && reading.rmsDb > -100 ? `${levelFormat.format(reading.rmsDb)} dBFS` : '−∞ dBFS';
        button.classList.toggle('clipped', active && reading.clipped);
        const peakDb = meterPeak.update(reading.peakDb, now, active);
        const gauge = canvasContext(meter);
        if (gauge) paintLevelMeter(gauge, { mode: type.value, displayed, active, peakDb });
        const plot = canvasContext(spectrum);
        const history = canvasContext(waterfall, true, timeline, waterfallSamples);
        if (!plot || !history) { clock.reset(); timeline.last = null; return; }
        const frequencyRange = frequencyPlots.spectrum.bounds(), { min: minimum, max: maximum } = frequencyRange;
        const waterfallRange = frequencyPlots.waterfall.bounds();
        if (drawnFrequencyBounds && (drawnFrequencyBounds.min !== waterfallRange.min || drawnFrequencyBounds.max !== waterfallRange.max)) {
            const copy = document.createElement('canvas'); copy.width = waterfall.width; copy.height = waterfall.height;
            copy.getContext('2d').drawImage(waterfall, 0, 0);
            const crop = audioHistoryCrop(drawnFrequencyBounds, waterfallRange, waterfall.width), wc = history.ctx;
            wc.save(); wc.resetTransform(); wc.clearRect(0, 0, waterfall.width, waterfall.height);
            wc.fillStyle = '#000012'; wc.fillRect(0, 0, waterfall.width, waterfall.height);
            if (crop) wc.drawImage(copy, crop.sourceX, 0, crop.sourceWidth, copy.height, crop.targetX, 0, crop.targetWidth, waterfall.height);
            waterfallSamples.remap(crop);
            wc.restore();
        }
        drawnFrequencyBounds = waterfallRange;
        const frequencyAt = (x, width, range) => range.min * (range.max / range.min) ** (x / width);
        const binAt = hz => clamp(Math.round(hz * analysis.size / analysis.sampleRate), 1, reading.spectrum.length - 1);
        const { ctx, width: w, ratio } = plot;
        const { width, height } = spectrum;
        const bounds = audioBounds(), threeD = viewInput.value === '3d';
        const palette = spectrumPalette.value;
        // Dieselbe Pegelspanne fuer Wasserfall, Konturen und Flaechen. Den Kontrast nur einmal anwenden.
        const colorSpan = (bounds.max - bounds.min) * 100 / Number(contrastInput.value);
        const colorBounds = { min: bounds.min, max: bounds.min + colorSpan };
        if (drawnLevelBounds && (drawnLevelBounds.min !== bounds.min || drawnLevelBounds.max !== bounds.max)) {
            // Alte Farben gehoeren zum alten Pegelbereich und duerfen nicht irrefuehren.
            const wc = history.ctx; wc.save(); wc.resetTransform(); wc.clearRect(0, 0, waterfall.width, waterfall.height); wc.restore();
            clock.reset(); timeline.reset(); waterfallSamples.reset();
        }
        drawnLevelBounds = bounds;
        const tickKey = `${minimum}/${maximum}/${w}/${width}/${waterfall.width}/${analysis.size}/${analysis.sampleRate}`;
        if (tickSignature !== tickKey) {
            ticks = audioFrequencyTicks(frequencyRange, w).map(tick => ({ ...tick, major: !!tick.label }));
            // Logarithmische Pixelgrenzen nur bei Aenderung der Ansicht berechnen.
            const bins = pixels => Uint32Array.from({ length: pixels + 1 },
                (_, x) => binAt(frequencyAt(x, pixels, frequencyRange)));
            spectrumBins = bins(width);
            waterfallBins = width === waterfall.width ? spectrumBins : bins(waterfall.width);
            tickSignature = tickKey;
        }
        const pixelLevel = (values, x, bins = spectrumBins) => {
            let level = -120;
            for (let i = bins[x]; i <= bins[x + 1]; i++) level = Math.max(level, values[i]);
            return level;
        };
        // Wie im Signalspektrum auch auf Retina-Displays jedes Geraetepixel auswerten.
        ctx.resetTransform();
        if (!threeD) paintSpectrumGrid(ctx, width, height, ticks);
        const axisPlot = canvasContext(byId('audio-frequency').querySelector('.audio-ticks'), true);
        if (axisPlot) {
            const { ctx: a, width, height, ratio } = axisPlot;
            const key = `${frequencyRange.min}/${frequencyRange.max}/${width}/${height}/${ratio}`;
            if (axisSignature !== key) {
                axisSignature = key; a.clearRect(0, 0, width, height);
                for (const tick of width === w ? ticks : audioFrequencyTicks(frequencyRange, width)) {
                    const x = tick.position * width;
                    a.strokeStyle = tick.label ? '#5c7d91' : '#2c4556'; a.beginPath(); a.moveTo(x, 0); a.lineTo(x, tick.label ? 4 : 2); a.stroke();
                    if (tick.label) { a.fillStyle = '#91aebe'; a.textAlign = 'left'; a.fillText(tick.label, tick.labelX, 15); }
                }
            }
        }
        if (active) {
            const alpha = 1 - Math.exp(-dt / Number(byId('audio-averaging').value));
            for (let i = 0; i < smooth.length; i++) smooth[i] = initialized ? smooth[i] + alpha * (reading.spectrum[i] - smooth[i]) : reading.spectrum[i];
            peaks.setPeakDuration(Number(peakDuration.value));
            for (let i = 0; i < smooth.length; i++) peaks.updatePeak(i, Math.max(reading.spectrum[i], smooth[i]), elapsed);
            initialized = true;
            if (threeD && lastSpectrumAt !== analysis.updatedAt) {
                spectrumHistory.push(smooth, now, 0, 0, reading.spectrum); lastSpectrumAt = analysis.updatedAt;
            }
            if (!threeD) paintSpectrumTrace(ctx, { width, height, ratio, bounds, palette, colorBounds,
                levelAt: x => pixelLevel(smooth, x), colorAt: x => pixelLevel(reading.spectrum, x) });
            if (!threeD && peaks.peakSeconds) {
                ctx.beginPath();
                for (let x = 0; x < width; x++) {
                    const y = (1 - levelFraction(pixelLevel(peaks.peaks, x), bounds)) * height;
                    if (!x) ctx.moveTo(0, y); else ctx.lineTo(x, y);
                }
                ctx.strokeStyle = '#ecc45c'; ctx.lineWidth = ratio; ctx.stroke();
            }
            let peak = binAt(minimum);
            for (let i = peak + 1; i <= binAt(maximum); i++) if (reading.spectrum[i] > reading.spectrum[peak]) peak = i;
            spectrum.setAttribute('aria-label', reading.spectrum[peak] > -100 ? tr`Audiospektrum: Maximum bei ${Math.round(peak * analysis.sampleRate / analysis.size)} Hz` : t('Audiospektrum'));
            const rows = Math.min(waterfall.height, clock.rows(now, byId('audio-waterfall-speed').value, history.ratio));
            timeline.advance(rows, waterfall.height, utc);
            if (rows) {
                const colors = waterfallScheme(paletteInput.value).rgb;
                const wc = history.ctx; wc.save(); wc.resetTransform();
                wc.drawImage(waterfall, 0, 0, waterfall.width, waterfall.height - rows, 0, rows, waterfall.width, waterfall.height - rows);
                const samples = waterfallSamples.push(rows, waterfall.width, waterfall.height, utc,
                    x => pixelLevel(reading.spectrum, x, waterfallBins));
                waterfallRow.paint(wc, waterfall.width, rows, colors, x => rfColorIndex(samples[x], colorBounds.min, colorSpan));
                wc.restore();
            }
        } else { clock.reset(); timeline.last = null; spectrum.setAttribute('aria-label', t('Audiospektrum')); }
        if (threeD) spectrumHistory.paint(ctx, { width, height, ratio, bounds, colorBounds, palette,
            perspective: Number(perspectiveInput.value),
            binAt: position => binAt(frequencyAt(position, 1, frequencyRange)),
            ticks,
            peaks: peaks.peakSeconds ? peaks.peaks : null });
        if (timeCanvas.width !== waterfall.width || timeCanvas.height !== waterfall.height) { timeCanvas.width = waterfall.width; timeCanvas.height = waterfall.height; }
        paintWaterfallTimeline(timeCanvas, timeline, history.ratio);
        for (const cursor of cursors) cursor.refresh();
    }
    return { paint, setSilent, get renderer() { return spectrumHistory.renderer; }, ...frequencyPlots };
}
