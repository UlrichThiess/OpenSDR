// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { hardwareWidths, hardwareWidth, channelSpan, tuningOffset, rateForWindow, maxRfZoom } from './hardware-bandwidth.js';
import { RSP_RATES, RTL_RATES } from './rsp-usb.js';
import { bandwidthLabel } from './bandwidth.js';
import { sstvScheme } from './sstv/channels.js';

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

export function initRfControls({ $, state, radio, bounds, save, error }) {
    const receiver = $('hardware-bandwidth'), menu = $('plot-hardware-bandwidth');
    const rate = $('sample-rate'), software = $('bandwidth');
    const usb = () => $('source').value === 'usb';
    const digital = () => state.mode === 'DAB' || state.mode === 'DVB';
    const kind = () => $('usb-receiver').value;
    const rates = () => kind() === 'sdrplay' ? RSP_RATES : RTL_RATES;
    const bypass = () => !usb() || (kind() === 'rtl' && state.hz < 28800000 && $('direct-sampling').value !== 'off');
    const span = (mode = state.mode, width = Number(software.value), hz = state.hz) =>
        channelSpan(mode === 'SSTV' ? sstvScheme(hz) : mode, width);
    const width = () => hardwareWidth(kind(), Number(receiver.value), span());
    const offset = sampleRate => digital() ? 0 : bypass() ? sampleRate / 32 : tuningOffset(sampleRate,width(),span());
    let lastFilter, lastTuning, filterTimer, rateTimer, pendingRate;

    function refresh(requested = Number(receiver.value)) {
        if (state.zoom > maxFactor()) {
            state.zoom = maxFactor();
            const limit = .5 - .5/state.zoom;
            state.frequencyOffset = Math.min(limit, Math.max(-limit, state.frequencyOffset || 0));
        }
        const inactive = bypass();
        const key = [usb(), kind(), inactive, span(), requested, state.mode].join('/');
        if (key === lastFilter) return;
        lastFilter = key;
        for (const field of [receiver, menu]) {
            fill(field, kind(), requested, span(), inactive);
            field.disabled = !usb();
        }
        // Bei schmalen Softwarefiltern bleiben Hardwarestufe und ZF oft gleich.
        const tuning = [kind(), inactive, width(), offset(Number(rate.value))].join('/');
        if (lastTuning === tuning) return;
        lastTuning = tuning;
        clearTimeout(filterTimer);
        if (!inactive && state.playing) {
            // Ziehen der Filterkante darf keine Folge von USB-Neustarts ausloesen.
            filterTimer = setTimeout(() => {
                if (state.playing && !bypass()) radio.setParameter('hardware_bandwidth', width()).catch(error);
            }, 180);
        }
    }
    function select(requested) {
        // Ein Favorit kann vor der Auswahl des passenden USB-Geraets geladen werden.
        state.selectedHardwareWidth = state.playing ? null : requested;
        refresh(requested);
    }
    for (const field of [receiver,menu]) field.addEventListener('change', () => {
        select(Number(field.value));
        save();
    });
    function favorite(requested) {
        const mode = $('favorite-mode').value;
        const hz = Number($('favorite-frequency').value.replace(',', '.'))*1e6;
        const field = $('favorite-hardware-bandwidth');
        fill(field, kind(), requested ?? Number(field.value), span(mode, Number($('favorite-bandwidth').value), hz), false, true);
    }
    $('favorite-bandwidth').addEventListener('change', () => favorite());

    // Der Zoom bezieht sich auf den maximalen Ausschnitt. Die physische Abtastrate
    // darf den sichtbaren Bereich weder erneut verkleinern noch verschieben.
    const automatic = () => usb() && !digital();
    const reference = () => automatic() ? Number(rates().at(-1)) : Number(rate.value);
    const maxFactor = () => automatic() ? maxRfZoom(reference()) : 32;
    const required = () => automatic() ? rateForWindow(rates(),state.hz,bounds()) : Number(rate.value);
    function followRate() {
        clearTimeout(rateTimer);
        if (!automatic()) return;
        rateTimer = setTimeout(async () => {
            if (!automatic()) return;
            const next = required();
            if (next === (pendingRate?.value ?? Number(rate.value))) return;
            const change = { value: next, kind: kind(), previous: rate.value };
            pendingRate = change;
            try {
                await radio.setSampleRate(next);
                if (pendingRate !== change || !automatic() || change.kind !== kind() || rate.value !== change.previous) return;
                rate.value = String(next);
                $(kind() === 'sdrplay' ? 'rsp-sample-rate' : 'rtl-sample-rate').value = rate.value;
                save();
            } catch (e) { error(e); }
            finally { if (pendingRate === change) pendingRate = null; }
        }, 320);
    }
    return { select, refresh, width, favorite, reference, maxFactor, required, followRate, automatic, offset };
}
