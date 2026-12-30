import { tr, locale, groupSeparator } from './i18n.js';
export const MIN_HZ = 1000;
export const MAX_HZ = 2000000000;
export const RTL_MAX_HZ = 1766000000;
export const HI_Z_MAX_HZ = 30000000;

export function receiverMaximum(kind, tuner, antenna) {
    if (kind === 'rtl') return RTL_MAX_HZ;
    if (kind === 'sdrplay' && tuner === '1' && antenna === 'hiz') return HI_Z_MAX_HZ;
    return MAX_HZ;
}

export function frequencyWarning(maxHz) {
    return tr`Bitte eine Frequenz zwischen 1 kHz und ${maxHz / 1e6} MHz eingeben.`;
}

const clamp = (hz) => Math.max(MIN_HZ, Math.min(MAX_HZ, hz));

const kilohertz = new Intl.NumberFormat(locale, { useGrouping:false, maximumFractionDigits:3 });
const megahertz = new Intl.NumberFormat(locale, { useGrouping:false, minimumFractionDigits:3, maximumFractionDigits:6 });

export function radioFrequency(hz, wholeKhz = false) {
    const value = wholeKhz ? Math.round(hz / 1000) * 1000 : Math.round(hz);
    return hz > 1000000 ? megahertz.format(value / 1e6) + ' MHz' : kilohertz.format(value / 1000) + ' kHz';
}

export function snapFrequency(hz, step, bands) {
    // Auch an den Bandgrenzen bleibt die Frequenz auf dem gewaehlten Raster.
    const first = Math.ceil(Math.max(MIN_HZ, bands?.[0] ?? MIN_HZ) / step) * step;
    const last = Math.floor(Math.min(MAX_HZ, bands?.[1] ?? MAX_HZ) / step) * step;
    if (first > last) return null;
    return Math.max(first, Math.min(last, Math.round(hz / step) * step));
}

export function changeDigit(hz, exponent, direction) {
    return clamp(Math.round(hz) + direction * 10 ** exponent);
}

export function panFrequency(startHz, deltaX, width, span, step) {
    return snapFrequency(startHz - deltaX / width * span, step);
}

export function pointFrequency(hz, ratio, span, step = 1) {
    const min = hz - span / 2, max = hz + span / 2;
    const point = min + Math.max(0, Math.min(1, ratio)) * span;
    // Bei zu grober Ziffer nicht aus einem schmalen Ausschnitt auf z.B. 10 MHz springen.
    if (!(step > 1 && step < span)) return clamp(Math.round(point));
    const first = Math.ceil(Math.max(min, MIN_HZ) / step) * step;
    const last = Math.floor(Math.min(max, MAX_HZ) / step) * step;
    return first <= last ? Math.max(first, Math.min(last, snapFrequency(point, step))) : clamp(Math.round(point));
}

export function stepLabel(step) {
    return step >= 1e6 ? `${step / 1e6} MHz` : step >= 1000 ? `${step / 1000} kHz` : `${step} Hz`;
}

// USB-Befehle nicht ueberlappen; beim Ziehen nur den neuesten Wunsch nachziehen.
export class LatestTuner {
    constructor(apply, onError) { this.apply = apply; this.onError = onError; this.pending = null; this.running = null; }
    set(hz) {
        this.pending = hz;
        if (!this.running) this.running = this.drain().finally(() => {
            this.running = null;
            if (this.pending !== null) this.set(this.pending);
        });
        return this.running;
    }
    async drain() {
        while (this.pending !== null) {
            const hz = this.pending;
            this.pending = null;
            try { await this.apply(hz); } catch (error) { this.onError(error); }
        }
    }
}

export function initDigits(container, getHz, onChange, onStep, step = 10000, getBands) {
    let selected = Math.max(0, Math.min(9, Math.round(Math.log10(step))));
    const digits = [];
    const select = (exponent, round = true) => {
        const coarser = exponent > selected;
        selected = exponent;
        for (const digit of digits) {
            const active = Number(digit.dataset.exponent) === selected;
            digit.classList.toggle('selected', active);
            digit.setAttribute('aria-current', String(active));
        }
        const nextStep = 10 ** exponent;
        onStep(nextStep);
        // Nur beim Wechsel nach links runden. Direkte Zifferneingaben und
        // die beim Start wiederhergestellte Frequenz bleiben exakt erhalten.
        if (round && coarser) {
            const hz = getHz(), target = snapFrequency(hz, nextStep, getBands?.());
            if (target != null && target !== hz) onChange(target);
        }
    };
    for (let exponent = 9; exponent >= 0; exponent--) {
        const digit = document.createElement('button');
        digit.type = 'button'; digit.className = 'frequency-digit'; digit.dataset.exponent = exponent;
        digit.dataset.help = tr`${stepLabel(10 ** exponent)}: zuerst wählen; danach oben +1, unten −1; 0–9: Ziffer ersetzen; Pfeiltasten zum Abstimmen`;
        digit.innerHTML = '<span class="digit-value"></span>';
        digit.addEventListener('click', (event) => {
            // Fokus kommt beim Mausklick vor click: erst hier die Stelle waehlen.
            if (selected !== exponent) { select(exponent); return; }
            const rect = digit.getBoundingClientRect();
            const direction = event.detail === 0 || event.clientY < rect.top + rect.height / 2 ? 1 : -1;
            select(exponent); onChange(changeDigit(getHz(), exponent, direction));
        });
        digit.addEventListener('keydown', (event) => {
            if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
            if (/^[0-9]$/.test(event.key)) {
                event.preventDefault();
                const place = 10 ** exponent, hz = Math.round(getHz());
                onChange(clamp(hz + (Number(event.key) - Math.floor(hz / place) % 10) * place));
                const next = digits[Math.min(9, 10 - exponent)];
                select(Number(next.dataset.exponent), false); next.focus();
                return;
            }
            if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                event.preventDefault(); select(exponent, false);
                onChange(changeDigit(getHz(), exponent, event.key === 'ArrowUp' ? 1 : -1));
            }
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault();
                const next = digits[Math.max(0, Math.min(9, 9 - exponent + (event.key === 'ArrowLeft' ? -1 : 1)))];
                select(Number(next.dataset.exponent)); next.focus();
            }
        });
        digits.push(digit); container.append(digit);
        if ([9, 6, 3].includes(exponent)) {
            const separator = document.createElement('span'); separator.className = 'digit-separator'; separator.textContent = groupSeparator; separator.setAttribute('aria-hidden', 'true'); container.append(separator);
        }
    }
    let previous = '';
    const format = new Intl.NumberFormat(locale);
    const render = () => {
        const value = String(Math.round(getHz())).padStart(10, '0');
        digits.forEach((digit, i) => {
            if (previous[i] === value[i]) return;
            digit.querySelector('.digit-value').textContent = value[i];
            digit.setAttribute('aria-label', tr`${stepLabel(10 ** (9 - i))}-Ziffer: ${value[i]}`);
        });
        previous = value;
        container.setAttribute('aria-label', tr`Empfangsfrequenz ${format.format(getHz())} Hz`);
    };
    render.moveStep = delta => select(Math.min(9, Math.max(0, selected + delta)));
    select(selected); render();
    return render;
}
