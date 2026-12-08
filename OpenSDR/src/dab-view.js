// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { t, tr, locale } from './i18n.js';
import { dabChannels, nearestDabChannel, dabServiceChoice } from './dab.js';

export function initDabView({ onChannel, onSelect, onSearch, getSelected }) {
    const $ = id => document.getElementById(id);
    let enabled = false, running = false, stations = [], listKey = '', hasAudio = false, startedAt = Date.now();
    let channels = null, frequency = 0, scanning = null;
    const audioInfo = new Map(), buttons = new Map();
    function setStatus(message) {
        $('dab-status').textContent = message;
        $('dab-status').hidden = !message;
    }
    function renderScanStatus() {
        $('dab-scan-status').hidden = !scanning?.channel;
        $('dab-scan-status').textContent = scanning?.channel ? tr`Suche ${scanning.channel.name} · ${scanning.index}/${scanning.total} · ${scanning.found} gefunden` : '';
    }
    function stationHint(station) {
        const info = audioInfo.get(station.sid) || station;
        const details = [];
        if (['DAB', 'DAB+'].includes(info.format)) details.push(info.format);
        if (info.kbps > 0) details.push(`${info.kbps} kbit/s`);
        if (info.rate > 0) details.push(`${(info.rate / 1000).toLocaleString(locale)} kHz`);
        return [station.label, details.join(' · ')].filter(Boolean).join('\n');
    }
    function updateHints() {
        for (const station of stations) {
            const button = buttons.get(station.sid);
            if (button) button.title = stationHint(station);
        }
    }
    function renderChannels() {
        const choices = channels === null || scanning ? dabChannels : dabChannels.filter(channel => channels.includes(channel.hz));
        $('dab-channel').replaceChildren(new Option(choices.length ? '—' : t('Keine Kanäle gefunden'), ''), ...choices.map(channel => new Option(`${channel.name} · ${(channel.hz / 1e6).toLocaleString(locale, { minimumFractionDigits: 3 })} MHz`, String(channel.hz))));
        $('dab-channel').value = choices.some(channel => channel.hz === frequency) ? String(frequency) : '';
    }
    renderChannels();
    $('dab-channel').addEventListener('change', () => { if ($('dab-channel').value) onChannel(Number($('dab-channel').value)); });
    $('dab-search').addEventListener('click', onSearch);
    function renderHeader() {
        const name = stations.find(station => station.sid === getSelected())?.label?.trim() || '';
        $('dab-station').textContent = name;
        $('dab-station').title = name;
        $('dab-station').hidden = !name;
        $('dab-count').textContent = stations.length ? String(stations.length) : '';
        $('dab-count').hidden = !stations.length;
    }
    function renderList() {
        renderHeader();
        const selected = getSelected();
        const key = JSON.stringify([stations, selected, !!scanning]); if (key === listKey) return; listKey = key;
        buttons.clear();
        $('dab-services').replaceChildren(...stations.map(station => {
            const button = document.createElement('button'); button.type = 'button'; button.className = 'dab-service';
            button.title = stationHint(station);
            buttons.set(station.sid, button);
            button.setAttribute('aria-pressed', String(station.sid === selected));
            button.disabled = !!scanning || !['DAB', 'DAB+'].includes(station.format) || station.start === undefined;
            const name = document.createElement('span'); name.textContent = station.label;
            button.append(name);
            button.addEventListener('click', () => onSelect(station.sid));
            return button;
        }));
    }
    function reset() {
        stations = []; listKey = ''; hasAudio = false; startedAt = Date.now(); $('dab-services').replaceChildren();
        audioInfo.clear(); buttons.clear();
        renderHeader();
        for (const id of ['dab-ensemble', 'dab-text']) $(id).textContent = '';
        setStatus(!enabled ? t('Betriebsart DAB/DAB+ wählen.') : running ? t('Suche DAB-Signal …') : t('Empfang starten und DAB-Kanal wählen.'));
    }
    renderHeader();
    return {
        setChannels(value) {
            channels = value; renderChannels();
            renderScanStatus();
        },
        setScanning(progress) {
            const wasScanning = !!scanning; scanning = progress;
            $('dab-search').textContent = scanning ? t('Abbrechen') : t('Suchen');
            $('dab-search').disabled = !!progress?.pending;
            $('dab-channel').disabled = !!scanning;
            if (wasScanning !== !!scanning) { renderChannels(); renderList(); }
            renderScanStatus();
        },
        selectionChanged() { $('dab-text').textContent = ''; hasAudio = false; renderList(); },
        selectedName: () => stations.find(row => row.sid === getSelected())?.label || '',
        setMode(value, active) { enabled = value; running = active; reset(); },
        setFrequency(hz) { frequency = hz; const channel = nearestDabChannel(hz); $('dab-channel').value = channel.hz === hz && (scanning || channels === null || channels.includes(hz)) ? String(hz) : ''; },
        update(data) {
            if (data.reset) { reset(); return; }
            if (data.error) { setStatus(tr`DAB-Fehler: ${data.error}`); return; }
            if (data.ens) $('dab-ensemble').textContent = data.ens.label || `0x${data.ens.id.toString(16).toUpperCase()}`;
            if (data.stations) {
                stations = data.stations;
                const choice = dabServiceChoice(stations, getSelected(), data.quality?.listDone, Date.now() - startedAt);
                if (!scanning && choice !== null) onSelect(choice);
                renderList();
            }
            if (data.sel) {
                const info = audioInfo.get(data.sel.sid) || {};
                if (data.sel.format) info.format = data.sel.format;
                if (data.sel.kbps > 0) info.kbps = data.sel.kbps;
                if (data.rate > 0) info.rate = data.rate;
                audioInfo.set(data.sel.sid, info);
                updateHints();
                if (data.sel.sid === getSelected()) {
                    if (data.sel.label !== undefined) $('dab-text').textContent = data.sel.label || '';
                    if (data.sel.units > 0) hasAudio = true;
                }
            }
            if (data.quality) {
                const q = data.quality;
                if (!q.locked) hasAudio = false;
                setStatus(q.locked ? (hasAudio ? '' : t('Synchronisiert · warte auf Audio …')) : t('Suche DAB-Signal …'));
            }
        }
    };
}
