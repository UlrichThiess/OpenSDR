import { t, tr, locale } from './i18n.js';
import { waterfallPalette, waterfallGradient, WaterfallClock } from './scope.js';
import { WaterfallTimeline, paintWaterfallTimeline } from './waterfall-time.js';
import { wireVerticalScale, contrastFromDrag } from './gestures.js';
import { initAudioSplit } from './audio-layout.js';
import { resolveLevelBounds, wireLevelScale, levelFraction } from './level-scale.js';
import { audioFrequencyTicks, audioHistoryCrop, initAudioFrequencyPlots } from './audio-frequency.js';
import { PeakHold } from './peak-hold.js';
import { needleGeometry } from './audio-meter.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
function canvasContext(canvas, preserve = false, timeline = null) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return null;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        const copy = preserve ? document.createElement('canvas') : null, oldHeight = canvas.height;
        if (copy) { copy.width = canvas.width; copy.height = canvas.height; copy.getContext('2d').drawImage(canvas, 0, 0); }
        canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
        if (copy) canvas.getContext('2d').drawImage(copy, 0, 0, canvas.width, canvas.height);
        timeline?.resize(oldHeight, canvas.height);
    }
    const ctx = canvas.getContext('2d'); ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (!preserve) ctx.clearRect(0, 0, width, height);
    ctx.font = '9px ui-monospace, monospace'; ctx.lineWidth = 1;
    return { ctx, width, height, ratio };
}

export function initAudioView(analysis, mode, onChange, scaleState, isReceiving = () => true) {
    initAudioSplit(onChange);
    const button = document.getElementById('audio-meter');
    const meter = document.getElementById('audio-meter-canvas');
    const spectrum = document.getElementById('audio-spectrum');
    const waterfall = document.getElementById('audio-waterfall');
    const timeCanvas = document.getElementById('audio-waterfall-time');
    const axis = document.getElementById('audio-signal-axis');
    const offsetInput = document.getElementById('audio-level-offset');
    const contrastInput = document.getElementById('audio-contrast');
    const colorBar = document.getElementById('audio-waterfall-gradient');
    const frequencyPlots = initAudioFrequencyPlots(onChange, Math.min(20000, analysis.sampleRate / 2));
    let drawnFrequencyBounds = null, drawnLevelBounds = null;
    const clock = new WaterfallClock(), timeline = new WaterfallTimeline();
    const smooth = new Float32Array(analysis.size / 2);
    const peaks = new PeakHold(smooth.length);
    const peakDuration = document.getElementById('audio-peak-hold');
    peakDuration.addEventListener('change', () => peaks.setPeakDuration(Number(peakDuration.value)));
    let generation = null, initialized = false;
    colorBar.style.background = waterfallGradient;
    let audioLevelScale = null;
    const audioBounds = () => resolveLevelBounds(scaleState.audioMin, scaleState.audioMax, { min: Number(offsetInput.value) - 90, max: Number(offsetInput.value) });
    const updateAxes = () => {
        const bounds = audioBounds(), contrast = Number(contrastInput.value);
        axis.querySelectorAll(':scope > span').forEach((label, index) => { label.textContent = Math.round(bounds.max - (bounds.max - bounds.min) * index / 3); });
        audioLevelScale?.refresh();
        colorBar.setAttribute('aria-valuenow', String(contrast)); colorBar.setAttribute('aria-valuetext', tr`${contrast} Prozent Kontrast`);
        colorBar.style.setProperty('--contrast-position', `${(200 - contrast) / 150 * 100}%`);
        document.getElementById('audio-contrast-output').textContent = `${contrast} %`;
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
    const value = document.getElementById('audio-level-value');
    const type = document.getElementById('audio-meter-mode');
    type.value = mode === 'needle' ? 'needle' : 'bar';
    const levelFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
    const updateButton = () => {
        const label = type.value === 'needle' ? t('Pegelanzeige: Zeiger. Klicken für Balken.') : t('Pegelanzeige: Balken. Klicken für Zeiger.');
        button.title = label; button.setAttribute('aria-label', label);
    };
    updateButton();
    button.addEventListener('click', () => { type.value = type.value === 'needle' ? 'bar' : 'needle'; updateButton(); onChange(); paint(); });
    let displayed = -60, last = 0;
    function paint(now = performance.now(), utc = Date.now()) {
        const reading = analysis.read(now);
        // Bereits waehrend des asynchronen Stopps einfrieren: spaete Audiobloecke
        // duerfen nach einem Analyse-Reset keine neue Wasserfallhistorie beginnen.
        const active = isReceiving() && reading.active;
        if (active && generation !== analysis.generation) {
            generation = analysis.generation; initialized = false; peaks.resetPeaks(); clock.reset(); timeline.reset(); drawnFrequencyBounds = drawnLevelBounds = null;
            const ctx = waterfall.getContext('2d'); ctx.save(); ctx.resetTransform(); ctx.clearRect(0, 0, waterfall.width, waterfall.height); ctx.restore();
        }
        const target = active ? clamp(reading.rmsDb, -60, 0) : -60;
        const elapsed = last ? Math.max(0, (now - last) / 1000) : .1;
        const dt = Math.min(.25, elapsed); last = now;
        displayed += (target - displayed) * (1 - Math.exp(-dt / .10));
        value.textContent = active && reading.rmsDb > -100 ? `${levelFormat.format(reading.rmsDb)} dBFS` : '−∞ dBFS';
        button.classList.toggle('clipped', active && reading.clipped);
        const gauge = canvasContext(meter);
        if (gauge) {
            const { ctx, width: w, height: h } = gauge;
            if (type.value === 'bar') {
                const left = 9, span = w - 18, y = h / 2 - 9;
                const gradient = ctx.createLinearGradient(left, 0, w - 9, 0);
                gradient.addColorStop(0, '#258ac2'); gradient.addColorStop(.65, '#60e1bc'); gradient.addColorStop(.88, '#ecc45c'); gradient.addColorStop(1, '#f26962');
                ctx.fillStyle = '#203341'; ctx.fillRect(left, y, span, 18);
                ctx.fillStyle = gradient; ctx.fillRect(left, y, span * (displayed + 60) / 60, 18);
                for (let i = 1; i < 30; i++) { ctx.fillStyle = '#0c1826'; ctx.fillRect(left + span * i / 30, y, 2, 18); }
                for (const db of [-60, -40, -20, 0]) {
                    const x = left + span * (db + 60) / 60;
                    ctx.fillStyle = '#a4bbcb'; ctx.textAlign = db === -60 ? 'left' : db === 0 ? 'right' : 'center'; ctx.fillText(String(db), x, y + 34);
                }
                if (active) { ctx.fillStyle = '#fff'; ctx.fillRect(left + span * (clamp(reading.peakDb, -60, 0) + 60) / 60 - 1, y - 3, 2, 24); }
            } else {
                // Grosser Skalenbogen; der Zeigerursprung liegt unter dem sichtbaren Ausschnitt.
                const { radius, cx, cy, angle } = needleGeometry(w, h);
                for (const [from, to, color] of [[-60, -12, '#5bcdbd'], [-12, -3, '#e8c15d'], [-3, 0, '#ed7167']]) {
                    ctx.strokeStyle = color; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(cx, cy, radius, angle(from), angle(to)); ctx.stroke();
                }
                for (const db of [-60, -40, -20, -10, 0]) {
                    const a = angle(db); ctx.strokeStyle = '#b7cbd7'; ctx.lineWidth = 1;
                    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (radius - 7), cy + Math.sin(a) * (radius - 7)); ctx.lineTo(cx + Math.cos(a) * (radius + 7), cy + Math.sin(a) * (radius + 7)); ctx.stroke();
                    ctx.fillStyle = '#a4bbcb'; ctx.textAlign = db === -60 ? 'left' : db === 0 ? 'right' : 'center'; ctx.fillText(String(db), cx + Math.cos(a) * (radius + 13), cy + Math.sin(a) * (radius + 13) + 3);
                }
                const a = angle(displayed); ctx.strokeStyle = '#f2f7fb'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (radius + 5), cy + Math.sin(a) * (radius + 5)); ctx.stroke();
            }
        }
        const plot = canvasContext(spectrum);
        const history = canvasContext(waterfall, true, timeline);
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
            wc.restore();
        }
        drawnFrequencyBounds = waterfallRange;
        const frequencyAt = (x, width, range) => range.min * (range.max / range.min) ** (x / width);
        const binAt = hz => clamp(Math.round(hz * analysis.size / analysis.sampleRate), 1, reading.spectrum.length - 1);
        const pixelLevel = (values, x, width, range = frequencyRange) => {
            const bin = binAt(frequencyAt(x, width, range)), end = binAt(frequencyAt(x + 1, width, range));
            let level = -120;
            for (let i = bin; i <= end; i++) level = Math.max(level, values[i]);
            return level;
        };
        const { ctx, width: w, height: h } = plot;
        const bounds = audioBounds();
        if (drawnLevelBounds && (drawnLevelBounds.min !== bounds.min || drawnLevelBounds.max !== bounds.max)) {
            // Alte Farben gehoeren zum alten Pegelbereich und duerfen nicht irrefuehren.
            const wc = history.ctx; wc.save(); wc.resetTransform(); wc.clearRect(0, 0, waterfall.width, waterfall.height); wc.restore();
            clock.reset(); timeline.reset();
        }
        drawnLevelBounds = bounds;
        const yAt = db => (1 - levelFraction(db, bounds)) * h;
        for (let index = 0; index <= 3; index++) {
            const y = index / 3 * h; ctx.strokeStyle = '#24394b'; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }
        for (const tick of audioFrequencyTicks(frequencyRange, w).filter(tick => tick.label)) {
            const x = tick.position * w;
            ctx.strokeStyle = '#24394b'; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
        }
        for (const [id, frequencies] of Object.entries(frequencyPlots)) {
            const ticks = document.getElementById('audio-' + id + '-frequency').querySelector('.audio-ticks');
            const axisPlot = canvasContext(ticks); if (!axisPlot) continue;
            const { ctx: a, width } = axisPlot;
            for (const tick of audioFrequencyTicks(frequencies.bounds(), width)) {
                const x = tick.position * width;
                a.strokeStyle = tick.label ? '#5c7d91' : '#2c4556'; a.beginPath(); a.moveTo(x, 0); a.lineTo(x, tick.label ? 4 : 2); a.stroke();
                if (tick.label) { a.fillStyle = '#91aebe'; a.textAlign = 'left'; a.fillText(tick.label, tick.labelX, 15); }
            }
        }
        if (active) {
            const alpha = 1 - Math.exp(-dt / Number(document.getElementById('audio-averaging').value));
            for (let i = 0; i < smooth.length; i++) smooth[i] = initialized ? smooth[i] + alpha * (reading.spectrum[i] - smooth[i]) : reading.spectrum[i];
            peaks.setPeakDuration(Number(peakDuration.value));
            for (let i = 0; i < smooth.length; i++) peaks.updatePeak(i, Math.max(reading.spectrum[i], smooth[i]), elapsed);
            initialized = true;
            ctx.beginPath();
            for (let x = 0; x <= Math.floor(w); x++) {
                const y = yAt(pixelLevel(smooth, x, w));
                if (!x) ctx.moveTo(0, y); else ctx.lineTo(x, y);
            }
            ctx.strokeStyle = '#d9f1f7'; ctx.lineWidth = 1.5; ctx.stroke();
            ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
            const gradient = ctx.createLinearGradient(0, 0, 0, h); gradient.addColorStop(0, '#a2d9ed60'); gradient.addColorStop(1, '#193f7100'); ctx.fillStyle = gradient; ctx.fill();
            if (peaks.peakSeconds) {
                ctx.beginPath();
                for (let x = 0; x <= Math.floor(w); x++) {
                    const y = yAt(pixelLevel(peaks.peaks, x, w));
                    if (!x) ctx.moveTo(0, y); else ctx.lineTo(x, y);
                }
                ctx.strokeStyle = '#ecc45c'; ctx.lineWidth = 1; ctx.stroke();
            }
            let peak = binAt(minimum);
            for (let i = peak + 1; i <= binAt(maximum); i++) if (reading.spectrum[i] > reading.spectrum[peak]) peak = i;
            spectrum.setAttribute('aria-label', reading.spectrum[peak] > -100 ? tr`Audiospektrum: Maximum bei ${Math.round(peak * analysis.sampleRate / analysis.size)} Hz` : t('Audiospektrum'));
            const rows = Math.min(waterfall.height, clock.rows(now, document.getElementById('audio-waterfall-speed').value, history.ratio));
            timeline.advance(rows, waterfall.height, utc);
            if (rows) {
                const wc = history.ctx; wc.save(); wc.resetTransform();
                wc.drawImage(waterfall, 0, 0, waterfall.width, waterfall.height - rows, 0, rows, waterfall.width, waterfall.height - rows);
                for (let x = 0; x < waterfall.width; x++) {
                    const level = levelFraction(pixelLevel(reading.spectrum, x, waterfall.width, waterfallRange), bounds, Number(contrastInput.value));
                    wc.fillStyle = waterfallPalette[Math.round(level * 255)]; wc.fillRect(x, 0, 1, rows);
                }
                wc.restore();
            }
        } else { clock.reset(); timeline.last = null; spectrum.setAttribute('aria-label', t('Audiospektrum')); }
        if (timeCanvas.width !== waterfall.width || timeCanvas.height !== waterfall.height) { timeCanvas.width = waterfall.width; timeCanvas.height = waterfall.height; }
        paintWaterfallTimeline(timeCanvas, timeline, history.ratio);
    }
    return { paint, ...frequencyPlots };
}
