import { aprsScheme } from './aprs/channels.js';
import { sstvScheme } from './sstv/channels.js';
import { filterOffsets } from './rf-passband.js';
import { t, locale } from './i18n.js';
import { MeterPeakHold, paintLevelMeter } from './audio-meter.js';

// Signals liefert unverschobene, durch N normierte FFT-Bins mit Blackman-Fenster.
// Leistungen linear addieren und die mittlere Fensterenergie herausrechnen.
export function channelLevel(spectrum, rate, bandwidth, mode) {
    const n = spectrum.length;
    if (n < 8 || !(rate > 0) || !(bandwidth > 0)) return -Infinity;
    const width = Math.min(bandwidth, rate);
    const { low: lower, high: upper } = filterOffsets(mode,width);
    let power = 0;
    for (let i = 0; i < n; i++) {
        const frequency = (i < n / 2 ? i : i - n) * rate / n;
        if (frequency >= lower && frequency <= upper && Number.isFinite(spectrum[i])) power += 10 ** (spectrum[i] / 10);
    }
    const windowEnergy = .3046 * (n - 1) / n;
    return power > 0 ? 10 * Math.log10(power / windowEnergy) : -Infinity;
}

export class RfLevel {
    constructor() { this.reset(); }
    reset() { this.frequency = null; this.count = 0; this.updatedAt = -Infinity; this.generation = (this.generation || 0) + 1; }
    receiveSamples(block, now = performance.now()) {
        if (block.frequency !== this.frequency) { this.count = 0; this.generation++; }
        this.frequency = block.frequency;
        this.count = Math.min(131072, this.count + Math.min(block.I.length, block.Q.length));
        this.updatedAt = now;
    }
    read(spectrum, { receiving, frequency, rate, bandwidth, mode }, now = performance.now()) {
        const active = receiving && this.frequency === frequency && this.count >= spectrum.length && now - this.updatedAt < 500;
        const scheme = mode === 'HFDL' || mode === 'STANAG' ? 'USB' : mode === 'APRS' ? aprsScheme(frequency) : mode === 'SSTV' ? sstvScheme(frequency) : mode;
        const rmsDb = active ? channelLevel(spectrum, rate, bandwidth, scheme) : -Infinity;
        const streamId = `${this.generation}/${frequency}/${rate}/${mode}`;
        return { active, rmsDb, peakDb: rmsDb, clipped: active && rmsDb >= 0,
            streamId, generation: `${streamId}/${bandwidth}` };
    }
}

export function initRfMeter(mode, onChange) {
    const button = document.getElementById('rf-meter'), canvas = document.getElementById('rf-meter-canvas');
    const type = document.getElementById('rf-meter-mode'), value = document.getElementById('rf-level-value');
    type.value = mode === 'needle' ? 'needle' : 'bar';
    const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const peak = new MeterPeakHold();
    let displayed = -120, last = null, reading = { active: false, rmsDb: -Infinity };
    const updateButton = () => {
        const hint = type.value === 'needle' ? t('Pegelanzeige: Zeiger. Klicken für Balken.') : t('Pegelanzeige: Balken. Klicken für Zeiger.');
        button.dataset.help = `${reading.unit === 'dBm' ? 'KiwiSDR · dBm' : t('Signalpegel innerhalb der Filterbreite in dBFS')} · ${hint}`;
        button.setAttribute('aria-label', `${t('Pegel')} · ${hint}`);
    };
    function paint(next = reading, now = performance.now()) {
        const unitChanged = reading.unit !== next.unit;
        if (reading.generation !== next.generation) {
            // Der Spitzenwert gilt nur fuer die bisherige Filterbreite.
            // Bei gleichem Empfangsstrom laufen Balken und Zeiger weiter.
            peak.reset();
            if (next.streamId == null || next.streamId !== reading.streamId) displayed = -120;
        }
        reading = next;
        if (unitChanged) updateButton();
        const peakDb = peak.update(reading.peakDb, now, reading.active);
        const target = reading.active ? Math.max(-120, Math.min(0, reading.rmsDb)) : -120;
        const dt = last === null ? .1 : Math.max(0, Math.min(.25, (now - last) / 1000)); last = now;
        displayed = reading.active ? displayed + (target - displayed) * (1 - Math.exp(-dt / .1)) : -120;
        value.textContent = reading.active && Number.isFinite(reading.rmsDb) ? `${number.format(reading.rmsDb)} ${reading.unit || 'dBFS'}` : `−∞ ${reading.unit || 'dBFS'}`;
        button.classList.toggle('clipped', !!reading.clipped);
        const width = canvas.clientWidth, height = canvas.clientHeight;
        if (!width || !height) return;
        const ratio = Math.min(canvas.ownerDocument?.defaultView?.devicePixelRatio || window.devicePixelRatio || 1, 2);
        if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
            canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
        }
        const ctx = canvas.getContext('2d'); ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, width, height);
        ctx.font = '10px ui-monospace, monospace'; ctx.lineWidth = 1;
        paintLevelMeter({ ctx, width, height }, { mode: type.value, displayed, active: reading.active, peakDb, minimum: -120, tickScale: 1.25 });
    }
    button.addEventListener('click', () => { type.value = type.value === 'needle' ? 'bar' : 'needle'; updateButton(); onChange(); paint(); });
    updateButton();
    return { paint };
}
