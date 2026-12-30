import { aprsScheme, aprsWidth } from './aprs/channels.js';
import { navtexWidth, navtexTone } from './navtex/decoder.js';
import { faxSignalWidth } from './wfax/channels.js';
import { locale } from './i18n.js';
import { filterMaximum, receiverBandwidths, validFilterWidth } from './receiver-profiles.js';
import { dcfTone, dcfWidth } from './dcf77/decoder.js';
import { dgnssTone, dgnssWidth } from './dgnss/decoder.js';
import { isFtMode } from './ft8/modes.js';
import { rttyCenter, rttyProfile, rttyTone } from './rtty.js';
import { sstvWidth, sstvScheme } from './sstv/channels.js';

// Gleiche Breiten teilen sich einen Eintrag in allen Betriebsarten.
// Die Auswahl aendert nur die Filterbreite, nicht den Demodulator.
const labels = new Map();
for (const [name,widths] of [
    ['DCF77',[dcfWidth]], ['NAVTEX',[navtexWidth]], ['RTTY / DGNSS',[dgnssWidth]], ['CW',[600]],
    ['SSB',receiverBandwidths.USB], ['AM',receiverBandwidths.AM], ['FT4/FT8 / SSTV / WFAX / HFDL',[3000]],
    ['STANAG 4285',[3300]], ['NFM',[12500]], ['AIS',[100000]], ['WFM',[150000]], ['DAB',[1536000]], ['ADS-B',[2400000]], ['DVB',[8000000]]
]) {
    for (const width of widths) labels.set(width, labels.has(width) ? labels.get(width)+' / '+name : name);
}
const presets = [...labels].sort(([a],[b])=>a-b);
const defaults = { WBFM:150000, NBFM:12500, AM:6000, USB:receiverBandwidths.USB.at(-1), LSB:receiverBandwidths.LSB.at(-1), CW:600,
    STANAG:3300, HFDL:3000, WFAX:faxSignalWidth, NAVTEX:navtexWidth, DCF77:dcfWidth, DGNSS:dgnssWidth, AIS:100000, 'ADS-B':2400000, DAB:1536000, DVB:8000000 };
const number = new Intl.NumberFormat(locale, { maximumFractionDigits:6 });

export function bandwidthLabel(hz) {
    if (hz >= 1e6) return number.format(hz/1e6) + ' MHz';
    return hz >= 1000 ? number.format(hz/1000) + ' kHz' : hz + ' Hz';
}

export function defaultFilterWidth(mode, hz) {
    if (mode === 'APRS') return aprsWidth(hz);
    if (mode === 'SSTV') return sstvWidth(hz);
    if (mode === 'RTTY') return rttyProfile(rttyCenter(hz)).bandwidthHz;
    return isFtMode(mode) ? 3000 : defaults[mode];
}

// Der Menuewert "auto" ist kein Zahlenwert. Signalweg, Favoriten und
// Anzeige brauchen stets die tatsaechlich wirksame Breite in Hertz.
export function filterWidth(field) {
    return field.value === 'auto' ? field.filterRange.width : Number(field.value);
}

// Der Kiwi-Server begrenzt jede Filterflanke auf Abtastrate/2 minus 1 Hz.
// Bei CW liegt die Kanalmitte um den Hoerton verschoben.
export function kiwiFilterSpan(mode, rate = 12000, cw = 600) {
    const shift = mode === 'CW' ? cw : mode === 'RTTY' ? rttyTone :
        mode === 'NAVTEX' ? navtexTone : mode === 'DCF77' ? dcfTone : mode === 'DGNSS' ? dgnssTone : 0;
    return 2 * (Math.floor(rate/2) - 1 - Math.abs(shift));
}

export function selectBandwidth(field, mode, hz, requested, kiwi = false, capacity = Infinity, preferred) {
    const widths = receiverBandwidths[mode];
    const menu = field.id === 'bandwidth';
    const scheme = mode === 'HFDL' || mode === 'STANAG' ? 'USB' : mode === 'APRS' ? aprsScheme(hz) : mode === 'SSTV' ? sstvScheme(hz) : mode;
    if (kiwi && !Number.isFinite(capacity)) capacity = kiwiFilterSpan(mode);
    const min = 1;
    const max = filterMaximum(scheme, capacity);
    const clamp = value => Math.min(max,Math.max(min,value));
    const standard = preferred > 0 ? Math.round(preferred) : defaultFilterWidth(mode,hz);
    const automatic = menu && !validFilterWidth(mode,requested);
    const width = clamp(validFilterWidth(mode,requested) ? requested : standard);
    const option = (value, label, disabled = false) => {
        const node = field.ownerDocument.createElement('option');
        node.textContent = label;
        node.value = String(value);
        node.disabled = disabled;
        return node;
    };
    const items = menu ? [option('auto','Auto (' + bandwidthLabel(clamp(standard)) + ')'),
        ...presets.map(([value,name])=>option(value,bandwidthLabel(value)+' ('+name+')',value<min || value>max))]
        : widths.filter(value=>value>=min && value<=max).map(value=>option(value,bandwidthLabel(value)));
    let current = null;
    if (!automatic && !items.some(node=>node.value===String(width))) {
        current = option(width,bandwidthLabel(width));
        items.push(current);
    }
    if (field.id && min < max) items.push(option('custom','Hz …'));
    field.replaceChildren(...items);
    field.value = automatic ? 'auto' : String(width);
    field.disabled = min >= max;
    field.filterRange = { mode, hz, min, max, width, kiwi, capacity, current, preferred, automatic };
    return width;
}

// Beim Ziehen nur den freien Eintrag aktualisieren. Auto bleibt als eigene
// Auswahl erhalten, auch wenn die manuelle Breite mit Auto uebereinstimmt.
export function setFilterWidth(field, width) {
    const range = field.filterRange;
    if (range) {
        const automatic = width === 'auto';
        if (!automatic) width = Math.min(range.max, Math.max(range.min, width));
        const extra = field.id === 'bandwidth' ? !labels.has(width)
            : !receiverBandwidths[range.mode].includes(width);
        if (automatic || extra !== !!range.current) {
            return selectBandwidth(field,range.mode,range.hz,width,range.kiwi,range.capacity,range.preferred);
        }
        if (extra) {
            range.current.value = String(width);
            range.current.textContent = bandwidthLabel(width);
        }
        range.automatic = false;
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
            if (field.value === 'auto') {
                if (!range.automatic) setFilterWidth(field,'auto');
            } else if (range.automatic || range.width !== Number(field.value)) setFilterWidth(field, Number(field.value));
            return;
        }
        event.stopImmediatePropagation();
        field.value = range.automatic ? 'auto' : String(range.width);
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
                Number.isInteger(width) && (range.automatic || width !== range.width)) {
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
