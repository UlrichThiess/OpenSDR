import { modelField } from './muf-ipe.js';
import { mufLevels } from './muf.js';
import { forecastHours } from './muf-noaa.js';
import { mt } from './muf-text.js';

export function initForecast(find, noaa, clock, changed) {
    const row = find('.muf-forecast'), slider = find('#muf-hours'), live = find('.muf-now');
    const horizon = find('.muf-horizon'), offset = find('.muf-offset');
    find('.muf-forecast-label').textContent = mt('forecast');
    live.textContent = mt('now');
    row.dataset.help = mt('forecastHelp');
    let active = false, hours = [null], selected = 0, field, pending = false, error = false;
    let timer, poll, controller, revision = 0;

    function display() {
        const last = hours.length-1;
        slider.disabled = !last;
        slider.max = String(last || 48);
        slider.value = String(selected);
        slider.style.width = (last || 48)/48*100 + '%';
        offset.textContent = selected ? '+'+selected+' h' : '';
        slider.setAttribute('aria-valuetext',offset.textContent || mt('now'));
        live.disabled = !selected;
        horizon.textContent = last ? (last < 48 ? '+'+last+' / 48 h' : '+48 h') : active && !poll ? '…' : '—';
    }
    function stop() {
        clearTimeout(timer);
        controller?.abort();
        controller = null;
    }
    function choose(value, delay = 0) {
        stop();
        selected = value;
        field = null;
        pending = selected > 0;
        error = false;
        display();
        changed();
        if (!pending) return;
        const frame = hours[selected];
        // Bei schnellem Ziehen nur den zuletzt gewaehlten Termin abrufen.
        timer = setTimeout(async () => {
            const job = controller = new AbortController();
            try {
                const snapshot = await noaa.load(frame,job.signal);
                if (job.signal.aborted) return;
                field = modelField(snapshot,mufLevels);
                if (!field || field.time !== frame.time) throw Error('WAM-IPE');
            } catch {
                if (job.signal.aborted) return;
                field = null;
                error = true;
            }
            pending = false;
            changed();
        },delay);
    }
    async function updateHours() {
        const id = ++revision;
        const frames = await noaa.forecast().catch(()=>new Map());
        if (!active || id !== revision) return;
        const previous = hours[selected];
        hours = forecastHours(frames,clock());
        poll = setTimeout(updateHours,hours.length > 1 ? 600000 : 120000);
        if (selected && hours[selected] !== previous) choose(Math.min(selected,hours.length-1));
        else display();
    }
    slider.addEventListener('input',()=>choose(Math.min(+slider.value,hours.length-1),180));
    live.addEventListener('click',()=>choose(0));
    return {
        get selected() { return selected; },
        get state() { return { field, pending, failed:error, canRefresh:!pending }; },
        get time() { return hours[selected]?.time; },
        retry() { choose(selected); },
        sync(visible, enabled) {
            row.hidden = !enabled;
            if (active === visible) return;
            active = visible;
            clearTimeout(poll);
            poll = undefined;
            revision++;
            if (!visible) {
                stop();
                selected = 0;
                field = null;
                pending = error = false;
            }
            display();
            if (visible) updateHours();
        }
    };
}
