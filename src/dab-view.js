// Copyright (c) 2026 Ulrich Thiess. GPL-3.0-or-later.
import { t, tr, locale } from './i18n.js';
import { dabChannels, nearestDabChannel, dabServiceChoice } from './dab.js';

export function initDabView({ onChannel, onSelect, getSelected }) {
    const $ = id => document.getElementById(id);
    let enabled = false, running = false, stations = [], listKey = '', totalAudio = 0, audioRate = 0, startedAt = Date.now();
    $('dab-channel').append(...dabChannels.map(channel => new Option(`${channel.name} · ${(channel.hz / 1e6).toLocaleString(locale, { minimumFractionDigits: 3 })} MHz`, String(channel.hz))));
    $('dab-channel').addEventListener('change', () => onChannel(Number($('dab-channel').value)));
    function renderList() {
        const selected = getSelected();
        const key = JSON.stringify([stations, selected]); if (key === listKey) return; listKey = key;
        $('dab-services').replaceChildren(...stations.map(station => {
            const button = document.createElement('button'); button.type = 'button'; button.className = 'dab-service';
            button.setAttribute('aria-pressed', String(station.sid === selected));
            button.disabled = !['DAB', 'DAB+'].includes(station.format) || station.start === undefined;
            const name = document.createElement('span'); name.textContent = station.label;
            const format = document.createElement('small'); format.textContent = station.format;
            button.append(name, format);
            button.addEventListener('click', () => onSelect(station.sid));
            return button;
        }));
    }
    function reset() {
        stations = []; listKey = ''; totalAudio = 0; audioRate = 0; startedAt = Date.now(); $('dab-services').replaceChildren();
        for (const id of ['dab-ensemble', 'dab-format', 'dab-text', 'dab-quality']) $(id).textContent = '—';
        $('dab-status').textContent = !enabled ? t('Betriebsart DAB/DAB+ wählen.') : running ? t('Suche DAB-Signal …') : t('Empfang starten und DAB-Kanal wählen.');
    }
    return {
        selectionChanged() { $('dab-text').textContent = '—'; $('dab-format').textContent = '—'; totalAudio = 0; audioRate = 0; renderList(); },
        selectedName: () => stations.find(row => row.sid === getSelected())?.label || '',
        setMode(value, active) { enabled = value; running = active; reset(); },
        setFrequency(hz) { const channel = nearestDabChannel(hz); $('dab-channel').value = channel.hz === hz ? String(hz) : ''; },
        update(data) {
            if (data.reset) { reset(); return; }
            if (data.error) { $('dab-status').textContent = tr`DAB-Fehler: ${data.error}`; return; }
            if (data.ens) $('dab-ensemble').textContent = data.ens.label || `0x${data.ens.id.toString(16).toUpperCase()}`;
            if (data.stations) {
                stations = data.stations;
                const choice = dabServiceChoice(stations, getSelected(), data.quality?.listDone, Date.now() - startedAt);
                if (choice !== null) onSelect(choice);
                renderList();
            }
            if (data.sel) {
                const format = data.sel.format;
                if (data.rate) audioRate = data.rate;
                $('dab-format').textContent = `${format} · ${data.sel.kbps} kbit/s${audioRate ? ` · ${audioRate / 1000} kHz` : ''}`;
                if (data.sel.label !== undefined) $('dab-text').textContent = data.sel.label || '—';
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
