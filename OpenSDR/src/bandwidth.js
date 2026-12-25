import { locale } from './i18n.js';
import { fixedChannel, filterMaximum, receiverBandwidths, validFilterWidth, singleSideband } from './receiver-profiles.js';
import { dcfWidth } from './dcf77/decoder.js';
import { dgnssWidth } from './dgnss/decoder.js';
import { isFtMode } from './ft8/modes.js';
import { rttyCenter, rttyProfile } from './rtty.js';
import { sstvWidth, sstvScheme } from './sstv/channels.js';

const defaults = { WBFM:150000, NBFM:10000, AM:15000, USB:2800, LSB:2800, CW:50,
    DCF77:dcfWidth, DGNSS:dgnssWidth, DAB:1536000, DVB:8000000 };
const number = new Intl.NumberFormat(locale, { maximumFractionDigits:6 });

// Alle Betriebsarten zeigen im Kontextmenue dieselben Stufen, auch wenn
// einzelne Werte ausserhalb des nutzbaren Empfangsbereichs liegen.
const menuWidths = [50, 100, 250, 500, 1000, 1800, 2400, 2800, 3000, 4500, 6000, 9000,
    10000, 12500, 15000, 25000, 60000, 100000, 120000, 150000, 180000, 200000,
    1536000, 2048000, 7000000, 8000000];

const presetsFor = (field, mode) => field.id === 'bandwidth' ? menuWidths : receiverBandwidths[mode];

export function bandwidthLabel(hz) {
    if (hz >= 1e6) return number.format(hz/1e6) + ' MHz';
    return hz >= 1000 ? number.format(hz/1000) + ' kHz' : hz + ' Hz';
}

export function selectBandwidth(field, mode, hz, requested, kiwi = false, capacity = Infinity) {
    const widths = receiverBandwidths[mode];
    const standard = mode === 'SSTV' ? sstvWidth(hz) : mode === 'RTTY' ? rttyProfile(rttyCenter(hz)).bandwidthHz :
        isFtMode(mode) ? 3000 : defaults[mode];
    let width = validFilterWidth(mode, requested) ? requested : standard;
    const side = singleSideband(mode === 'SSTV' ? sstvScheme(hz) : mode);
    const max = fixedChannel(mode) ? filterMaximum(mode) : Math.min(filterMaximum(mode),
        kiwi ? 10000 : Math.floor(capacity/(side ? 2 : 1)));
    const min = Math.max(kiwi ? 100 : 1, widths[0]);
    width = Math.min(max,Math.max(min,width));
    const available = presetsFor(field,mode).filter(w => field.id === 'bandwidth' || (w >= min && w <= max));
    const extra = !available.includes(width);
    if (extra) available.push(width);
    const items = available.map(value => {
        const option = field.ownerDocument.createElement('option');
        option.textContent = bandwidthLabel(value);
        option.value = String(value);
        option.disabled = value < min || value > max;
        return option;
    });
    const current = extra ? items.at(-1) : null;
    if (field.id && min < max) {
        const custom = field.ownerDocument.createElement('option');
        custom.value = 'custom'; custom.textContent = 'Hz …';
        items.push(custom);
    }
    field.replaceChildren(...items);
    field.value = String(width);
    field.disabled = min >= max;
    field.filterRange = { mode, hz, min, max, width, kiwi, capacity, current };
    return width;
}

// Beim Ziehen nur den einen freien Eintrag aktualisieren. Die Liste der
// Standardbreiten bleibt unveraendert und waechst nicht mit jedem Mausereignis.
export function setFilterWidth(field, width) {
    const range = field.filterRange;
    if (range) {
        width = Math.min(range.max, Math.max(range.min, width));
        const extra = !presetsFor(field,range.mode).includes(width);
        if (extra !== !!range.current) {
            return selectBandwidth(field,range.mode,range.hz,width,range.kiwi,range.capacity);
        }
        if (extra) {
            range.current.value = String(width);
            range.current.textContent = bandwidthLabel(width);
        }
        range.width = width;
    }
    field.value = String(width);
    return width;
}

// Direkte Eingabe in Hz im selben Menuefeld. Abbruch laesst das Filter unveraendert.
export function wireCustomWidth(field) {
    field.addEventListener('change', event => {
        const range = field.filterRange;
        if (!range) return;
        if (field.value !== 'custom') {
            if (range.width !== Number(field.value)) setFilterWidth(field, Number(field.value));
            return;
        }
        event.stopImmediatePropagation();
        field.value = String(range.width);
        const input = field.ownerDocument.createElement('input');
        input.type = 'number'; input.min = range.min; input.max = range.max;
        input.step = 1; input.value = range.width;
        input.setAttribute('aria-label','Hz');
        field.hidden = true;
        field.after(input);
        input.focus(); input.select();
        function finish(save) {
            if (!input.isConnected) return;
            const width = input.valueAsNumber;
            input.onblur = null;
            input.remove(); field.hidden = false;
            if (save && field.filterRange === range && width >= range.min && width <= range.max &&
                Number.isInteger(width) && width !== range.width) {
                setFilterWidth(field,width);
                field.dispatchEvent(new Event('change',{bubbles:true}));
            }
        }
        input.onblur = () => finish(true);
        input.onkeydown = e => {
            if (e.key !== 'Enter' && e.key !== 'Escape') return;
            e.preventDefault(); e.stopPropagation();
            if (e.key === 'Enter' && !input.reportValidity()) return;
            finish(e.key === 'Enter'); field.focus({preventScroll:true});
        };
    },true);
}

export function setAnalogBandwidth(params, width) {
    // Die voreingestellten Grenzen der Bibliothek gelten nur fuer deren
    // schmalen Signalweg. Der Worker verarbeitet breite I/Q-Kanaele separat.
    params.mode = params.mode.scheme === 'NBFM' ? { ...params.mode, maxF:width/2 }
        : { ...params.mode, bandwidth:width };
}
