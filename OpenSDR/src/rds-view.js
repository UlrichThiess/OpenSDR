import { locale, tr } from './i18n.js';
import { formatTmc, formatTmcHistory } from './tmc-format.js';
import { TmcUpdates } from './tmc-updates.js';
import { removeCancelledTmc } from './tmc-history.js';
import { normalizeTrafficFilter, matchesTrafficFilter } from './traffic-filter.js';
import { RdsHistoryStore, rdsFields, emptyRdsRecords, musicText, addRadioText, addMusic, mergeRdsRecords } from './rds-history.js';

export function initRdsView(lists, { now = Date.now, limit = 10, formatTime = null, storage, onStorageError = () => {}, eccElement = null, tmcData = globalThis.OpenSDRTmcData, trafficFilter } = {}) {
    limit = Math.max(1, Math.min(10, limit));
    const formatter = new Intl.DateTimeFormat(locale, {
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
        hourCycle: 'h23', timeZoneName: 'short'
    });
    const timestamp = formatTime || (value => formatter.format(value));
    const store = new RdsHistoryStore(storage);
    let records, preview = null, pi = '', name = '', frequency = null, song = null, token = 0, storageReported = false;
    let updatingEnabled = true;
    let tmcUpdates = new TmcUpdates();
    const pendingCancellations = new Map();
    let filter = normalizeTrafficFilter(trafficFilter);
    const rendered = new Map();
    const itemTimes = new WeakMap();
    function save(stationName, stationPi, stationFrequency, stationRecords, seen) {
        if (!store.save(stationName, stationPi, stationFrequency, stationRecords, seen) && !storageReported) {
            storageReported = true; onStorageError();
        }
    }
    for (const station of store.snapshot().stations) {
        if (removeCancelledTmc(station.records, [], tmcData)) save(station.name, station.pi, null, station.records, station.tmcSeen);
    }
    function renderEcc(ecc = null) {
        if (!eccElement) return;
        const received = Number.isInteger(ecc) && ecc > 0 && ecc <= 255;
        eccElement.textContent = received ? ecc.toString(16).toUpperCase().padStart(2, '0') : '—';
        eccElement.title = received ? tr`Erweiterte Länderkennung des Senders, empfangen in RDS-Gruppe 1A.`
            : tr`ECC noch nicht empfangen. Warte auf RDS-Gruppe 1A des Senders.`;
    }
    function render() {
        const visible = preview && !name ? mergeRdsRecords(preview.records, records, limit) : records;
        for (const field of rdsFields) {
            const list = lists[field];
            const rows = field === 'current' ? visible[field].slice(0, 1) : field === 'tmc'
                ? visible[field].map(entry => formatTmcHistory(entry, tmcData)).filter(entry => matchesTrafficFilter(entry, filter)) : visible[field];
            if (['music', 'weather', 'traffic'].includes(field)) {
                const section = list.closest?.('details');
                if (section) section.hidden = !rows.length;
            }
            const values = rows.map(entry => ({ text: field === 'music' ? musicText(entry) : entry.text, time: entry.time,
                source: entry.source || (['weather', 'traffic'].includes(field) ? 'RT+' : '') }));
            const key = JSON.stringify(values);
            if (key === rendered.get(field)) continue;
            rendered.set(field, key);
            const available = new Set(list.children);
            const items = (values.length ? values : [{ text: '—' }]).map(entry => {
                const item = [...available].find(node => itemTimes.get(node) === entry.time) || list.ownerDocument.createElement('li');
                available.delete(item); itemTimes.set(item, entry.time);
                item.textContent = entry.text;
                item.title = entry.time === undefined ? '' : [timestamp(entry.time), entry.source && entry.source !== 'TMC' ? tr`Quelle: ${entry.source}` : ''].filter(Boolean).join('\n');
                return item;
            });
            list.replaceChildren(...items);
        }
    }
    function beginFrequency(hz = null, source = 'usb') {
        frequency = Number.isFinite(hz) ? `${source}:${Math.round(hz)}` : null;
        preview = store.atFrequency(frequency);
        records = emptyRdsRecords(); pi = ''; name = ''; song = null;
        tmcUpdates = new TmcUpdates();
        pendingCancellations.clear();
        renderEcc();
        render();
        const panel = lists.current.closest?.('.panel-content');
        if (panel) panel.scrollTop = 0;
        return preview?.name || '';
    }
    beginFrequency();
    return {
        beginFrequency,
        snapshot: () => store.snapshot(),
        setTrafficFilter(value) { filter = normalizeTrafficFilter(value); render(); },
        setUpdatingEnabled: enabled => { updatingEnabled = enabled; },
        clear: () => beginFrequency(),
        update(data) {
            // Waehrend eines Imports duerfen ausstehende Empfangsdaten den
            // gerade gespeicherten Verlauf vor dem Neuladen nicht ersetzen.
            if (!updatingEnabled) return;
            if ((pi && pi !== data.pi) || (!pi && preview?.pi && preview.pi !== data.pi)) {
                records = emptyRdsRecords(); preview = null; name = ''; song = null;
                tmcUpdates = new TmcUpdates();
                pendingCancellations.clear();
            }
            if (!pi && preview?.pi === data.pi) tmcUpdates.restore(preview.tmcSeen);
            pi = data.pi;
            renderEcc(data.ecc);
            let changed = false;
            if (data.stationName && data.stationName !== name) {
                // Vor dem vollstaendigen Sendernamen empfangene Texte behalten.
                // Ein bloss vorgeladener Verlauf darf dabei nicht mitwandern.
                const saved = store.get(data.stationName);
                removeCancelledTmc(saved?.records, [...pendingCancellations.values()], tmcData);
                records = mergeRdsRecords(saved?.records, records, limit);
                pendingCancellations.clear();
                if (saved?.pi === pi) tmcUpdates.restore(saved.tmcSeen);
                name = data.stationName; preview = null; changed = true;
            }
            if (data.textComplete) changed = addRadioText(records, 'current', data.text, now(), limit) || changed;
            const plus = data.rtPlus;
            if (plus?.running && (plus.title || plus.artist)) {
                if (song?.id !== plus.itemId) song = { id: plus.itemId, token: ++token, title: '', artist: '', time: now() };
                if (plus.title) song.title = plus.title;
                if (plus.artist) song.artist = plus.artist;
                changed = addMusic(records, song, limit) || changed;
            }
            for (const field of ['weather', 'traffic']) {
                if (plus?.[field]) changed = addRadioText(records, field, plus[field], now(), limit, { source: 'RT+' }) || changed;
            }
            for (const message of data.tmc?.messages || []) {
                const entry = formatTmc(message, data.tmc, tmcData);
                const time = now();
                if (!entry) continue;
                const accepted = tmcUpdates.accept(entry, time);
                if (entry.cancelled) {
                    changed = removeCancelledTmc(records, [entry], tmcData) || accepted || changed;
                    if (!name) {
                        pendingCancellations.set(entry.updateKey, entry);
                        while (pendingCancellations.size > 1024) pendingCancellations.delete(pendingCancellations.keys().next().value);
                        if (preview?.pi === pi) removeCancelledTmc(preview.records, [entry], tmcData);
                    }
                } else if (accepted) changed = addRadioText(records, 'tmc', entry.text, time, limit, entry) || changed;
            }
            if (changed && name) save(name, pi, frequency, records, tmcUpdates.snapshot());
            render();
        }
    };
}
