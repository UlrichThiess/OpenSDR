import { t, locale } from './i18n.js';
import { MeterPeakHold, paintLevelMeter } from './audio-meter.js';

// Signals liefert unverschobene, durch N normierte FFT-Bins mit Blackman-Fenster.
// Leistungen linear addieren und die mittlere Fensterenergie herausrechnen.
export function channelLevel(spectrum, rate, bandwidth, mode) {
    const n = spectrum.length;
    if (n < 8 || !(rate > 0) || !(bandwidth > 0)) return -Infinity;
    const width = Math.min(bandwidth, rate);
    const lower = mode === 'USB' ? 0 : mode === 'LSB' ? -width : -width / 2;
    const upper = mode === 'USB' ? width : mode === 'LSB' ? 0 : width / 2;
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
        const rmsDb = active ? channelLevel(spectrum, rate, bandwidth, mode) : -Infinity;
        return { active, rmsDb, peakDb: rmsDb, clipped: active && rmsDb >= 0,
            generation: `${this.generation}/${frequency}/${rate}/${bandwidth}/${mode}` };
    }
}

// IARU-R1 S-Skala: 6 dB je Stufe, S9 = -73 dBm unter 30 MHz, sonst -93 dBm.
// https://vienna.iaru-r1.org/wp-content/uploads/2019/01/VHF_Handbook_V8.02a.pdf
export function signalScale(frequency) {
    const s9 = frequency < 30e6 ? -73 : -93;
    return { s9, minimum: s9 - 54, maximum: s9 + 60 };
}
export function sValue(dbm, frequency) {
    if (!Number.isFinite(dbm)) return 'S0';
    const { s9 } = signalScale(frequency);
    return dbm > s9 ? `S9 +${Math.round(dbm - s9)}` : `S${Math.max(0, Math.min(9, Math.round(9 + (dbm - s9) / 6)))}`;
}

export function initRfMeter(mode, onChange, calibration = () => ({ offset: 0, calibrated: false, frequency: 99.5e6 })) {
    const button = document.getElementById('rf-meter'), canvas = document.getElementById('rf-meter-canvas');
    const type = document.getElementById('rf-meter-mode'), value = document.getElementById('rf-level-value');
    const s = document.getElementById('rf-s-value'), status = document.getElementById('rf-calibration-status');
    type.value = mode === 'needle' ? 'needle' : 'bar';
    const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const peak = new MeterPeakHold();
    let displayed = -147, last = null, generation, reading = { active: false, rmsDb: -Infinity };
    const updateButton = () => {
        const hint = type.value === 'needle' ? t('Pegelanzeige: Zeiger. Klicken für Balken.') : t('Pegelanzeige: Balken. Klicken für Zeiger.');
        button.title = `${t('Signalpegel innerhalb der Filterbreite in dBm')} · ${t('dBm = dBFS + Korrektur. Kalibrierung gilt nur bei unveränderter Verstärkung.')} · ${hint}`;
        button.setAttribute('aria-label', `${t('Pegel')} · ${hint}`);
    };
    function paint(next = reading, now = performance.now()) {
        reading = next;
        const { offset, calibrated, frequency } = calibration();
        const { minimum, maximum, s9 } = signalScale(frequency);
        const currentGeneration = `${reading.generation}/${offset}/${s9}`;
        if (generation !== currentGeneration) { generation = currentGeneration; peak.reset(); displayed = minimum; }
        const dbm = reading.rmsDb + offset, peakDb = peak.update(reading.peakDb + offset, now, reading.active);
        const target = reading.active ? Math.max(minimum, Math.min(maximum, dbm)) : minimum;
        const dt = last === null ? .1 : Math.max(0, Math.min(.25, (now - last) / 1000)); last = now;
        displayed = reading.active ? displayed + (target - displayed) * (1 - Math.exp(-dt / .1)) : minimum;
        value.textContent = reading.active && Number.isFinite(dbm) ? `${calibrated ? '' : '≈ '}${number.format(dbm)} dBm` : '−∞ dBm';
        s.textContent = sValue(reading.active ? dbm : -Infinity, frequency);
        status.textContent = calibrated ? '' : t('Unkalibriert');
        button.classList.toggle('clipped', !!reading.clipped);
        const width = canvas.clientWidth, height = canvas.clientHeight;
        if (!width || !height) return;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
            canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
        }
        const ctx = canvas.getContext('2d'); ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, width, height);
        ctx.font = '10px ui-monospace, monospace'; ctx.lineWidth = 1;
        const units = width < 230 ? [1, 5, 9] : [1, 3, 5, 7, 9];
        const scaleTicks = [...units.map(unit => ({ db: s9 - (9 - unit) * 6, label: String(unit) })),
            ...(width < 230 ? [40, 60] : [20, 40, 60]).map(db => ({ db: s9 + db, label: `+${db}` }))];
        const innerTicks = [];
        for (let db = Math.ceil(minimum / 20) * 20; db < maximum; db += width < 230 ? 40 : 20) innerTicks.push(db);
        paintLevelMeter({ ctx, width, height }, { mode: type.value, displayed, active: reading.active, peakDb,
            minimum, maximum, scaleTicks, innerTicks, redFrom: s9 });
    }
    button.addEventListener('click', () => { type.value = type.value === 'needle' ? 'bar' : 'needle'; updateButton(); onChange(); paint(); });
    updateButton();
    return { paint };
}
