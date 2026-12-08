// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { t, tr, locale } from './i18n.js';
import { dabChannels, nearestDabChannel, dabServiceChoice } from './dab.js';

export function initDabView({ onChannel, onSelect, onSearch, getSelected }) {
    const $ = id => document.getElementById(id);
    let enabled = false, running = false, stations = [], listKey = '', totalAudio = 0, audioRate = 0, startedAt = Date.now();
    let channels = null, frequency = 0, scanning = null;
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
        $('dab-services').replaceChildren(...stations.map(station => {
            const button = document.createElement('button'); button.type = 'button'; button.className = 'dab-service';
            button.title = station.label;
            button.setAttribute('aria-pressed', String(station.sid === selected));
            button.disabled = !!scanning || !['DAB', 'DAB+'].includes(station.format) || station.start === undefined;
            const name = document.createElement('span'); name.textContent = station.label;
            button.append(name);
            button.addEventListener('click', () => onSelect(station.sid));
            return button;
        }));
    }
    function reset() {
        stations = []; listKey = ''; totalAudio = 0; audioRate = 0; startedAt = Date.now(); $('dab-services').replaceChildren();
        renderHeader();
        for (const id of ['dab-ensemble', 'dab-format', 'dab-text', 'dab-quality']) $(id).textContent = '';
        $('dab-status').textContent = !enabled ? t('Betriebsart DAB/DAB+ wählen.') : running ? t('Suche DAB-Signal …') : t('Empfang starten und DAB-Kanal wählen.');
    }
    renderHeader();
    return {
        setChannels(value) {
            channels = value; renderChannels();
            $('dab-scan-status').hidden = value === null;
            $('dab-scan-status').textContent = value === null ? '' : tr`Gefundene Kanäle: ${value.length}`;
        },
        setScanning(progress) {
            const wasScanning = !!scanning; scanning = progress;
            $('dab-search').textContent = scanning ? t('Abbrechen') : t('Suchen');
            $('dab-search').disabled = !!progress?.pending;
            $('dab-channel').disabled = !!scanning;
            if (wasScanning !== !!scanning) { renderChannels(); renderList(); }
            if (progress?.channel) {
                $('dab-scan-status').hidden = false;
                $('dab-scan-status').textContent = tr`Suche ${progress.channel.name} · ${progress.index}/${progress.total} · ${progress.found} gefunden`;
            }
        },
        selectionChanged() { $('dab-text').textContent = ''; $('dab-format').textContent = ''; totalAudio = 0; audioRate = 0; renderList(); },
        selectedName: () => stations.find(row => row.sid === getSelected())?.label || '',
        setMode(value, active) { enabled = value; running = active; reset(); },
        setFrequency(hz) { frequency = hz; const channel = nearestDabChannel(hz); $('dab-channel').value = channel.hz === hz && (scanning || channels === null || channels.includes(hz)) ? String(hz) : ''; },
        update(data) {
            if (data.reset) { reset(); return; }
            if (data.error) { $('dab-status').textContent = tr`DAB-Fehler: ${data.error}`; return; }
            if (data.ens) $('dab-ensemble').textContent = data.ens.label || `0x${data.ens.id.toString(16).toUpperCase()}`;
            if (data.stations) {
                stations = data.stations;
                const choice = dabServiceChoice(stations, getSelected(), data.quality?.listDone, Date.now() - startedAt);
                if (!scanning && choice !== null) onSelect(choice);
                renderList();
            }
            if (data.sel) {
                const format = data.sel.format;
                if (data.rate) audioRate = data.rate;
                $('dab-format').textContent = `${format} · ${data.sel.kbps} kbit/s${audioRate ? ` · ${audioRate / 1000} kHz` : ''}`;
                if (data.sel.label !== undefined) $('dab-text').textContent = data.sel.label || '';
                totalAudio += data.sel.units || 0;
            }
            if (data.quality) {
                const q = data.quality;
                $('dab-quality').textContent = tr`${q.fibsOk} / ${q.fibs} gültige FIC-Blöcke · ${totalAudio} Audioframes`;
                $('dab-status').textContent = q.locked ? (totalAudio ? t('Digitalempfang aktiv') : t('Synchronisiert · warte auf Audio …')) : t('Suche DAB-Signal …');
            }
        }
    };
}
