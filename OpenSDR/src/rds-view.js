import { locale, tr } from './i18n.js';
import { formatTmc } from './tmc-format.js';
import { TmcUpdates } from './tmc-updates.js';
import { removeCancelledTmc, compareTmcRoads, foreignTmcCountry } from './tmc-history.js';
import { tmcCountry } from './tmc-tables.js';
import { RdsTextBuffer } from './rds-text-buffer.js';
import { matchesTrafficFilter } from './traffic-filter.js';
import { RdsHistoryStore, rdsFields, emptyRdsRecords, musicText, addRadioText, addMusic, mergeRdsRecords } from './rds-history.js';

export function initRdsView(lists, { now = Date.now, limit = 10, formatTime = null, storage, onStorageError = () => {}, eccElement = null, stationElement = null, countElements = {}, tmcData = globalThis.OpenSDRTmcData, onTmcService = () => {}, onRadioText = () => {}, onReceptionReset = () => {}, onMusicCopy = () => {}, radioTextDelay = 3000, schedule = setTimeout, cancel = clearTimeout } = {}) {
    limit = Math.max(1, Math.min(10, limit));
    const formatter = new Intl.DateTimeFormat(locale, {
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
        hourCycle: 'h23', timeZoneName: 'short'
    });
    const timestamp = formatTime || (value => formatter.format(value));
    const countryNames = new Intl.DisplayNames([locale], { type: 'region' });
    const store = new RdsHistoryStore(storage);
    let records, preview = null, pi = '', name = '', frequency = null, song = null, token = 0, storageReported = false, stationId = null;
    let updatingEnabled = true, tmcRevision = 0, renderedTmcRevision = -1, receivedCountry = '';
    let dabMode = false, tpegRows = [], tpegService = null;
    const newTmcUpdates = () => new TmcUpdates([], { maxEntries: Infinity, maxAge: Infinity });
    let tmcUpdates = newTmcUpdates();
    let filter = { country: '', region: 'all' };
    const rendered = new Map(), itemTimes = new WeakMap(), musicButtons = new WeakMap();
    const radioTexts = new RdsTextBuffer({ now, limit, delay: radioTextDelay, schedule, cancel, onText: onRadioText,
        onChange: rows => { if (updatingEnabled) { records.current = rows; render(); } } });
    function storageResult(saved) {
        if (!saved && !storageReported) { storageReported = true; onStorageError(); }
    }
    storageResult(store.cleanup());
    function renderEcc(ecc = null) {
        if (!eccElement) return;
        const received = Number.isInteger(ecc) && ecc > 0 && ecc <= 255;
        eccElement.textContent = received ? ecc.toString(16).toUpperCase().padStart(2, '0') : '—';
        eccElement.title = received ? tr`Erweiterte Länderkennung des Senders, empfangen in RDS-Gruppe 1A.`
            : tr`ECC noch nicht empfangen. Warte auf RDS-Gruppe 1A des Senders.`;
    }
    function render() {
        const visible = { ...(preview && !name ? mergeRdsRecords(preview.records, records, limit, stationId ? 128 : 64) : records) };
        if (dabMode) visible.tmc = tpegRows;
        if (stationElement) {
            stationElement.hidden = !name;
            if (stationElement.textContent !== name) stationElement.textContent = stationElement.title = name;
        }
        renderCount('rds', visible.current.length + visible.weather.length + visible.traffic.length);
        for (const field of rdsFields) {
            // Lange TMC-Listen nur bei neuen Meldungen oder Filteraenderung
            // neu aufbauen, nicht fuer jede beliebige RDS-Gruppe.
            if (field === 'tmc' && renderedTmcRevision === tmcRevision) continue;
            if (field === 'tmc') renderedTmcRevision = tmcRevision;
            const list = lists[field];
            const rows = field === 'tmc' ? visible.tmc.filter(entry => matchesTrafficFilter(entry, filter)) : visible[field];
            if (field === 'tmc') {
                const hasRegion = filter.country && filter.region && filter.region !== 'all';
                // Alle sichtbaren Meldungen einschliesslich Ausland und unbekannter Orte zaehlen.
                renderCount('tmc', rows.length, hasRegion ? visible.tmc.length : null);
            }
            // Neue Inhalte stehen intern vorn; die Systemuhr kann zurueckspringen.
            const newest = field === 'tmc' ? rows[0] : null;
            if (field === 'tmc') rows.sort((a, b) => compareTmcRoads(a, b, receivedCountry));
            if (['music', 'weather', 'traffic'].includes(field)) {
                const section = list.closest?.('details');
                if (section) section.hidden = !rows.length;
            }
            const values = rows.map(entry => {
                const country = field === 'tmc' ? foreignTmcCountry(entry, receivedCountry) : '';
                const text = field === 'music' ? musicText(entry) : entry.text;
                return { text: country ? `${countryNames.of(country)} · ${text}` : text, time: entry.time, newest: entry === newest,
                    source: entry.source || (stationId && field === 'music' ? 'DL+' : ['weather', 'traffic'].includes(field) ? (stationId ? 'DL+' : 'RT+') : '') };
            });
            const key = JSON.stringify(values);
            if (key === rendered.get(field)) continue;
            rendered.set(field, key);
            const available = new Map();
            for (const node of list.children) {
                const time = itemTimes.get(node);
                if (!available.has(time)) available.set(time, []);
                available.get(time).push(node);
            }
            const items = (values.length ? values : [{ text: '—' }]).map(entry => {
                const item = available.get(entry.time)?.shift() || list.ownerDocument.createElement('li');
                itemTimes.set(item, entry.time);
                item.className = entry.newest ? 'latest-message' : '';
                item.title = entry.time === undefined ? '' : [timestamp(entry.time), entry.source && !['TMC', 'TPEG'].includes(entry.source) ? tr`Quelle: ${entry.source}` : ''].filter(Boolean).join('\n');
                if (field === 'music' && entry.time !== undefined) {
                    let button = musicButtons.get(item);
                    if (!button) {
                        button = list.ownerDocument.createElement('button');
                        button.type = 'button'; button.className = 'music-copy';
                        button.onclick = event => onMusicCopy(button.textContent, event);
                        musicButtons.set(item, button);
                        item.replaceChildren(button);
                    }
                    button.textContent = entry.text;
                    button.setAttribute('aria-label', tr`${entry.text} kopieren`);
                } else item.textContent = entry.text;
                return item;
            });
            list.replaceChildren(...items);
        }
    }
    function renderCount(panel, count, total = null) {
        const element = countElements[panel];
        if (!element) return;
        element.hidden = (total ?? count) === 0;
        const text = element.hidden ? '' : total === null ? count.toLocaleString(locale)
            : `${count.toLocaleString(locale)} / ${total.toLocaleString(locale)}`;
        if (element.textContent !== text) element.textContent = text;
    }
    function resetReceived() {
        records = emptyRdsRecords(); name = ''; song = null;
        receivedCountry = dabMode ? tmcCountry(tpegService, tmcData) : '';
        radioTexts.reset(); radioTexts.setEnabled(updatingEnabled); onReceptionReset();
        tmcUpdates = newTmcUpdates(); tmcRevision++;
    }
    function beginFrequency(hz = null, source = 'usb') {
        dabMode = false; tpegRows = []; tpegService = null;
        stationId = null;
        frequency = Number.isFinite(hz) ? `${source}:${Math.round(hz)}` : null;
        return beginReception();
    }
    function beginDab(hz, sid, source = 'usb') {
        dabMode = true;
        stationId = Number.isFinite(hz) && Number.isInteger(sid) && sid >= 0 ? `${source}:dab:${Math.round(hz)}:${sid}` : null;
        frequency = stationId;
        return beginReception();
    }
    function beginReception() {
        preview = store.atFrequency(frequency); pi = '';
        resetReceived(); onTmcService(dabMode ? tpegService : null);
        renderEcc(); render();
        for (const field of ['current', 'tmc']) {
            const panel = lists[field].closest?.('.panel-content');
            if (panel) panel.scrollTop = 0;
        }
        return preview?.name || '';
    }
    beginFrequency();
    return {
        beginFrequency,
        beginDab,
        setTpegTraffic(rows, service) {
            if (!updatingEnabled) return;
            tpegRows = rows; tpegService = service;
            if (!dabMode) return;
            receivedCountry = tmcCountry(service, tmcData); onTmcService(service);
            tmcRevision++; render();
        },
        snapshot: () => store.snapshot(),
        setTrafficFilter(value) { filter = value; tmcRevision++; render(); },
        setUpdatingEnabled: enabled => { updatingEnabled = enabled; radioTexts.setEnabled(enabled); },
        clear: () => beginFrequency(),
        update(data) {
            // Ausstehende Empfangsdaten duerfen einen Import vor dem Neuladen
            // weder in der Ansicht noch im gespeicherten Musikverlauf ersetzen.
            if (!updatingEnabled) return;
            if ((pi && pi !== data.pi) || (!pi && preview?.pi && preview.pi !== data.pi)
                || (name && data.stationName && name !== data.stationName)) {
                resetReceived(); preview = null;
            }
            pi = data.pi;
            if (!dabMode) {
                const country = tmcCountry(data.tmc, tmcData);
                if (country !== receivedCountry) { receivedCountry = country; tmcRevision++; }
                onTmcService(data.tmc);
            }
            renderEcc(data.ecc);
            let musicChanged = false;
            if (data.stationName && data.stationName !== name) {
                records = mergeRdsRecords(store.get(data.stationName, stationId)?.records, records, limit, stationId ? 128 : 64);
                name = data.stationName; preview = null; musicChanged = true;
            }
            const plus = data.rtPlus;
            records.current = radioTexts.update(data);
            if (plus?.running && (plus.title || plus.artist)) {
                if (song?.id !== plus.itemId) song = { id: plus.itemId, token: ++token, title: '', artist: '', time: now() };
                if (plus.title) song.title = plus.title;
                if (plus.artist) song.artist = plus.artist;
                musicChanged = addMusic(records, song, limit) || musicChanged;
            }
            for (const field of ['weather', 'traffic']) {
                if (plus?.[field]) addRadioText(records, field, plus[field], now(), limit, { source: stationId ? 'DL+' : 'RT+' });
            }
            for (const message of data.tmc?.messages || []) {
                const entry = formatTmc(message, data.tmc, tmcData), time = now();
                if (!entry) continue;
                // Aufhebungen immer sofort anwenden, auch bei Wiederholung.
                // Bekannte Nutzmeldungen duerfen entfernte Vorfaelle nicht beleben.
                if (!entry.cancelled && !tmcUpdates.accept(entry, time)) continue;
                const changed = entry.cancelled ? removeCancelledTmc(records, [entry])
                    : addRadioText(records, 'tmc', entry.text, time, Infinity, entry);
                if (changed) tmcRevision++;
            }
            if (musicChanged && name) storageResult(store.save(name, pi, frequency, records, stationId));
            render();
        }
    };
}
