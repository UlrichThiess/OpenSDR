import { aprsScheme } from './aprs/channels.js';
// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { hardwareWidths, hardwareWidth, channelSpan, windowSpan, rateForWindow, maxRfZoom, tuningOffset } from './hardware-bandwidth.js';
import { RSP_RATES, RTL_RATES } from './rsp-usb.js';
import { locale } from './i18n.js';
import { bandwidthLabel, filterWidth, kiwiFilterSpan, selectBandwidth } from './bandwidth.js';
import { sstvScheme } from './sstv/channels.js';
import { KIWI_WATERFALL_HZ } from './kiwi-profiles.js';

function fill(field, kind, requested, span, inactive, keepOther = false) {
    const choices = hardwareWidths(kind);
    const auto = hardwareWidth(kind, 0, span);
    const keep = keepOther && requested > 0 && !choices.includes(requested);
    const signature = [kind,auto,inactive,keep ? requested : 0].join('/');
    if (signature !== field.dataset.options) {
        field.dataset.options = signature;
        const option = (value, label) => {
            const node = field.ownerDocument.createElement('option');
            node.value = String(value); node.textContent = label;
            return node;
        };
        const steps = keep ? [...choices,requested].sort((a,b)=>a-b) : choices;
        const label = inactive ? 'Auto (—)' : 'Auto (' + bandwidthLabel(auto) + ')';
        field.replaceChildren(option(0,label), ...steps.map(hz => option(hz,bandwidthLabel(hz))));
    }
    field.value = String(keep || choices.includes(requested) ? requested : 0);
}

export function initRfControls({ $, state, radio, bounds, save, error, kiwiRate = () => undefined, kiwiClient = () => null, setBounds = () => {} }) {
    const receiver = $('hardware-bandwidth'), menu = $('plot-hardware-bandwidth');
    const rate = $('sample-rate'), choice = $('sample-rate-choice'), auto = $('rate-auto');
    const software = $('bandwidth');
    const usb = () => $('source').value === 'usb';
    const digital = () => ['DAB','DVB','ADS-B','AIS'].includes(state.mode);
    const kind = () => $('usb-receiver').value;
    const rates = () => kind() === 'sdrplay' ? RSP_RATES : RTL_RATES;
    const savedRate = () => $(kind() === 'sdrplay' ? 'rsp-sample-rate' : 'rtl-sample-rate');
    const bypass = () => !usb() || (kind() === 'rtl' && state.hz < 28800000 && $('direct-sampling').value !== 'off');
    const automatic = () => usb() && !digital() && auto.checked;
    const kiwi = () => $('source').value.startsWith('kiwi:');
    // Beim Kiwi hat der Wasserfall eine feste Untergrenze. Die Audioabtastrate
    // begrenzt nur den Filter. USB bleibt um die Abstimmfrequenz zentriert.
    const lowerEdge = () => kiwi() ? kiwiClient()?.frequencyOffset ?? 0 : undefined;
    const reference = () => kiwi() ? kiwiClient()?.maxFrequency ?? KIWI_WATERFALL_HZ
        : automatic() ? Number(rates().at(-1)) : Number(rate.value);
    const maxFactor = () => maxRfZoom(reference());
    const channel = (mode = state.mode, width = filterWidth(software), hz = state.hz) =>
        channelSpan(mode === 'HFDL' || mode === 'STANAG' ? 'USB' : mode === 'APRS' ? aprsScheme(hz) : mode === 'SSTV' ? sstvScheme(hz) : mode, width || 0);
    function capacity(mode = state.mode) {
        if (kiwi()) return kiwiFilterSpan(mode, kiwiRate(), Number($('cw-tone').value));
        const sample = automatic() ? Number(rates().at(-1)) : Number(rate.value);
        const filter = bypass() ? Infinity : Number(receiver.value) || hardwareWidths(kind()).at(-1);
        return Math.min(sample,filter);
    }
    const visible = () => windowSpan(state.hz, bounds());
    const coverage = () => Math.max(visible(), channel());
    const width = () => hardwareWidth(kind(), Number(receiver.value), coverage());
    function required() {
        const current = Number(rate.value);
        if (!automatic()) return current;
        const minimum = rateForWindow(rates(),state.hz,bounds(),channel());
        // Erst beim naechsten Start wieder kleiner waehlen. Ein Wechsel der
        // Abtastrate unterbricht den laufenden USB-Datenstrom.
        return state.playing ? Math.max(current,minimum) : minimum;
    }
    function offset(sampleRate) {
        if (digital()) return 0;
        const passband = bypass() ? sampleRate : Math.min(sampleRate,width());
        // Ein fester Versatz pro Stufe vermeidet staendiges Nachstimmen beim Zoomen.
        // Bei voller Ausnutzung der I/Q-Breite muessen beide Raender erhalten bleiben.
        return tuningOffset(sampleRate,passband,coverage());
    }

    const number = new Intl.NumberFormat(locale,{maximumFractionDigits:3});
    const label = hz => number.format(hz/1e6) + ' MS/s';
    function showRate() {
        const available = usb() && !digital();
        const key = [available, kind(), rate.value, digital(), usb()].join('/');
        if (choice.dataset.options !== key) {
            const option = (hz, text) => {
                const node = choice.ownerDocument.createElement('option');
                node.value = String(hz); node.textContent = text;
                return node;
            };
            const list = available || (!digital() && $('source').value === 'demo') ? rates() : [rate.value];
            const options = list.map(hz => option(hz,label(hz)));
            if (available) options.unshift(option(0, 'Auto (' + label(rate.value) + ')'));
            choice.replaceChildren(...options);
            choice.dataset.options = key;
        }
        choice.value = automatic() ? '0' : rate.value;
        choice.disabled = digital() || (!usb() && $('source').value !== 'demo');
    }

    let timer, pending, lastTuning, manualRate = false;
    const tuning = hz => [kind(),bypass(),width(),offset(hz)].join('/');
    function display(requested = Number(receiver.value)) {
        const span = coverage(), inactive = bypass();
        for (const field of [receiver, menu]) {
            fill(field, kind(), requested, span, inactive);
            field.disabled = !usb();
        }
        showRate();
        const range = software.filterRange;
        if (range && range.kiwi === kiwi() && range.mode === state.mode && range.capacity !== capacity()) {
            const old = filterWidth(software);
            const current = selectBandwidth(software,state.mode,state.hz,range.automatic ? null : old,range.kiwi,capacity(),range.preferred);
            if (old !== current) software.dispatchEvent(new Event('change',{bubbles:true}));
        }
    }
    // Erst bei ruhender Anzeige anwenden. Die Quelle liest beim Wechsel der
    // Abtastrate auch Filter und ZF, daher nie vorher einen zweiten Wechsel ausloesen.
    async function apply() {
        timer = null;
        if (pending || digital() && !usb()) return;
        const target = required(), before = Number(rate.value);
        const device = kind(), wasAuto = automatic();
        const next = tuning(target);
        const changeRate = !digital() && (manualRate || wasAuto && target !== before);
        manualRate = false;
        if (!changeRate && (lastTuning === next || !state.playing || bypass())) {
            lastTuning = next;
            return;
        }
        const ticket = pending = {};
        try {
            if (changeRate) {
                await radio.setSampleRate(target);
                if (ticket !== pending || kind() !== device || wasAuto !== automatic() || before !== Number(rate.value)) return;
                if (wasAuto) {
                    const actual = radio.getSampleRate?.() ?? target;
                    rate.value = String(rates().includes(String(actual)) ? actual : target);
                    savedRate().value = rate.value;
                    showRate();
                    save();
                }
            } else await radio.setParameter('hardware_bandwidth', width());
            lastTuning = next;
        } catch (e) { error(e); }
        finally {
            if (pending === ticket) {
                pending = null;
                if (ticket.again && !timer) schedule();
            }
        }
    }
    function schedule() {
        clearTimeout(timer);
        if (pending) pending.again = true;
        timer = setTimeout(apply, 360);
    }
    // Bei der ersten Auswahl die ganze Kiwi-Breite zeigen. Beim Wechsel
    // zwischen lokalem IQ und Kiwi den jeweiligen Ausschnitt wiederherstellen.
    let remoteView, previousView = { zoom: 1, frequencyOffset: 0 };
    function refresh(requested = Number(receiver.value)) {
        const remote = kiwi();
        if (remoteView !== undefined && remote !== remoteView) {
            const current = { zoom: state.zoom, frequencyOffset: state.frequencyOffset || 0 };
            Object.assign(state, previousView);
            previousView = current;
        }
        remoteView = remote;
        if (state.zoom > maxFactor()) {
            state.zoom = maxFactor();
            const limit = (remote ? 1 : .5) - .5/state.zoom;
            state.frequencyOffset = Math.min(limit, Math.max(-limit, state.frequencyOffset || 0));
        }
        display(requested);
        if (!state.playing) lastTuning = tuning(Number(rate.value));
        if (state.playing && !bypass() && lastTuning !== tuning(Number(rate.value))) schedule();
    }
    function followRate() {
        display();
        schedule();
    }
    function select(requested) {
        state.selectedHardwareWidth = state.playing ? null : requested;
        refresh(requested);
    }
    for (const field of [receiver,menu]) field.addEventListener('change', () => {
        select(Number(field.value));
        save();
    });
    choice.addEventListener('change', () => {
        if (choice.disabled) return;
        const selected = Number(choice.value);
        // Vor dem Wechsel zwischen fester Rate und Auto die absoluten Grenzen sichern.
        const previous = bounds();
        if (usb()) {
            auto.checked = selected === 0;
            if (!state.playing) state.selectedRate = selected;
        }
        if (selected) {
            manualRate = manualRate || selected !== Number(rate.value);
            rate.value = String(selected);
            if (usb()) savedRate().value = rate.value;
        }
        setBounds(previous, state.hz, reference());
        followRate();
        save();
    });
    function favorite(requested) {
        const mode = $('favorite-mode').value;
        const hz = Number($('favorite-frequency').value.replace(',', '.'))*1e6;
        const field = $('favorite-hardware-bandwidth');
        fill(field, kind(), requested ?? Number(field.value),
            Math.max(visible(),channel(mode,Number($('favorite-bandwidth').value),hz)), false, true);
    }
    $('favorite-bandwidth').addEventListener('change', () => favorite());
    return { select, refresh, width, favorite, capacity, reference, lowerEdge, maxFactor, required, followRate, automatic, offset, showRate };
}
