import { byId, workspaceOn } from './workspace.js';
import { validHardwareWidth } from './hardware-bandwidth.js';
import { validFilterWidth } from './receiver-profiles.js';
import { bandwidthLabel } from './bandwidth.js';
import { MIN_HZ, MAX_HZ } from './frequency.js';
import { t, tr, locale } from './i18n.js';
import { rttyProfiles, rttyMargin } from './rtty.js';
import { normalizeAudioFilter } from './audio-filter.js';
import { wirePointerDrag } from './pointer-drag.js';
import { bands, inBroadcastBand } from './bands.js';
export function favoriteDetails(preset) {
    const number = new Intl.NumberFormat(locale);
    const mhz = new Intl.NumberFormat(locale, { minimumFractionDigits: 3, maximumFractionDigits: 6 });
    const mode = { WBFM: 'WFM', NBFM: 'NFM', DAB: 'DAB / DAB+' }[preset.mode] || preset.mode;
    const lines = [`${t('Name')}: ${preset.name}`, `${t('Frequenz')}: ${number.format(preset.hz)} Hz (${mhz.format(preset.hz / 1e6)} MHz)`, `${t('Betriebsart')}: ${mode}`];
    if (preset.mode === 'RTTY' && preset.rttySettings) {
        const { baud, shiftHz, bandwidthHz } = preset.rttySettings;
        lines.push(baud.toLocaleString(locale,{maximumFractionDigits:2})+' Bd / '+shiftHz+' Hz · '+t('Bandbreite')+': '+bandwidthHz+' Hz');
    }
    if (preset.rxBandwidth && !preset.rttySettings) lines.push(t('Bandbreite') + ': ' + bandwidthLabel(preset.rxBandwidth));
    if (validHardwareWidth(preset.hardwareBandwidth)) lines.push(t('Hardware-Bandbreite') + ': ' + (preset.hardwareBandwidth ? bandwidthLabel(preset.hardwareBandwidth) : t('Auto')));
    if (Number.isInteger(preset.service)) lines.push(`${t('Programm-ID')}: 0x${preset.service.toString(16).toUpperCase().padStart(4, '0')} (${preset.service})`);
    return lines.join('\n');
}
// Baud und Shift als Wertepaar speichern, unabhaengig von der Menue-Reihenfolge.
function normalizeRttySettings(value) {
    const profile = rttyProfiles.find(p=>p.baud===value?.baud && p.shiftHz===value.shiftHz);
    if (!profile) return;
    const { baud, shiftHz } = profile;
    const bandwidthHz = validFilterWidth('RTTY',value.bandwidthHz) ? value.bandwidthHz : profile.bandwidthHz;
    const polarity = ['normal','reverse'].includes(value.polarity) ? value.polarity : 'auto';
    const offsetHz = Number.isInteger(value.offsetHz) && Math.abs(value.offsetHz)<=rttyMargin(profile) ? value.offsetHz : 0;
    const filter = value.filter && Array.isArray(value.filter.bands) ? normalizeAudioFilter(value.filter) : undefined;
    return { baud, shiftHz, bandwidthHz, auto:value.auto===true, polarity, offsetHz, ...(filter && {filter}) };
}
export function normalizeFavorites(value) {
    if (!Array.isArray(value)) return [];
    return value.filter((row) => row && Number.isFinite(row.hz) && row.hz >= MIN_HZ && row.hz <= MAX_HZ && typeof row.name === 'string' && row.name.trim())
        .map(row => {
            const mode = ['WBFM', 'NBFM', 'DMR', 'DRM', 'AM', 'USB', 'LSB', 'CW', 'RTTY', 'SSTV', 'WFAX', 'NAVTEX', 'STANAG', 'APRS', 'HFDL', 'DCF77', 'DGNSS', 'ADS-B', 'AIS', 'FT4/FT8', 'FT4', 'FT8', 'DAB', 'DVB'].includes(row.mode) ? row.mode : 'AM';
            const preset = { name:row.name.trim().slice(0,32), hz:Math.round(row.hz), mode };
            if (validHardwareWidth(row.hardwareBandwidth)) preset.hardwareBandwidth = row.hardwareBandwidth;
            if (validFilterWidth(mode,row.rxBandwidth)) preset.rxBandwidth = row.rxBandwidth;
            if (['DAB','DVB'].includes(mode) && Number.isInteger(row.service) && row.service>=0 && row.service<=65535) preset.service = row.service;
            if (mode === 'RTTY') {
                const settings = normalizeRttySettings(row.rttySettings);
                if (settings) preset.rttySettings = settings;
            }
            return preset;
        });
}

// Nur beim Bearbeiten den ausgewaehlten Eintrag ersetzen. Beim Hinzufuegen
// weder den ersten Sender der Sortierung noch einen gleichnamigen entfernen.
export function saveStationFavorite(items, preset, original, sort, plan) {
    const next = [...items];
    if (original) {
        const index = next.indexOf(original);
        if (index < 0) return null;
        next[index] = preset;
    } else {
        next.push(preset);
    }
    return sortFavorites(next, sort, plan);
}

export function isFavoriteActive(preset, { hz, mode, service = null, name = '' }) {
    if (!preset || preset.hz !== hz) return false;
    if (!['DAB','DVB'].includes(mode)) return !['DAB','DVB'].includes(preset.mode);
    if (preset.mode !== mode) return false;
    const normalizeName = value => String(value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase(locale);
    const station = normalizeName(name);
    // Bis zur Sendererkennung gilt der Kanal. Danach hat die Programm-ID
    // Vorrang vor eigenen Favoritennamen; alte Favoriten vergleichen den Namen.
    if (!station) return true;
    if (Number.isInteger(preset.service) && Number.isInteger(service)) return preset.service === service;
    return normalizeName(preset.name) === station;
}

// Aufsteigend sortieren, bei gleichen Werten die bisherige Reihenfolge erhalten.
export function sortFavorites(items, by, plan = bands) {
    const compareName = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' }).compare;
    const frequency = (a, b) => a.hz - b.hz || compareName(a.name, b.name);
    const name = (a, b) => compareName(a.name, b.name) || (a.hz ?? 0) - (b.hz ?? 0);
    if (by === 'frequency') return [...items].sort(frequency);
    if (by === 'name') return [...items].sort(name);
    if (by === 'band-frequency' || by === 'band-name') {
        const groups = new Map();
        for (const item of items) {
            const id = favoriteBand(item, plan);
            if (!groups.has(id)) groups.set(id, []);
            groups.get(id).push(item);
        }
        const low = ([id, rows]) => plan.find(band => band.id === id)?.low ?? Math.min(...rows.map(item => item.hz));
        return [...groups].sort((a, b) => low(a) - low(b) || compareName(a[0], b[0]))
            .flatMap(([, rows]) => rows.sort(by === 'band-frequency' ? frequency : name));
    }
    return [...items];
}

export function favoriteBand(preset, plan = bands) {
    // Die grossen Uebersichten duerfen getrennte Luecken im Dienstplan nicht zusammenlegen.
    const matches = plan.filter(band => (band.group !== 'frequency' || band.high <= 300000) && inBroadcastBand(band, preset.hz));
    // Bei ueberlappenden Bereichen hilft die Betriebsart, z.B. DAB und Flugfunk.
    const match = matches.find(band => band.mode === preset.mode) ?? matches[0];
    if (match) return match.id;
    // Freie Bereiche nicht ueber dazwischenliegende bekannte Baender zusammenfassen.
    const lower = Math.max(0, ...plan.filter(band => band.high < preset.hz).map(band => band.high));
    const upper = Math.min(Infinity, ...plan.filter(band => band.low > preset.hz).map(band => band.low));
    return `gap:${lower}:${upper}`;
}

// Zielindex bezieht sich auf die Liste ohne den gezogenen Eintrag.
export function dropFavorite(items, from, to, { outside = false, cancel = false } = {}) {
    const result = [...items];
    if (cancel || !Number.isInteger(from) || from < 0 || from >= items.length) return result;
    if (!outside && !Number.isInteger(to)) return result;
    const [item] = result.splice(from, 1);
    if (!outside) result.splice(Math.max(0, Math.min(result.length, to)), 0, item);
    return result;
}

export function favoriteInsertion(rectangles, x, y) {
    const index = rectangles.findIndex((rect) => y < rect.top || (y <= rect.bottom && x < (rect.left + rect.right) / 2));
    return index < 0 ? rectangles.length : index;
}

const contains = (rect, x, y) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;

export function initFavorites(list, { getItems, getFrequency = () => null, getSort = () => 'manual', getBands = () => bands, onChange, onSelect, onEdit, label, details = favoriteDetails, isActive, isSelectable, isMutable = () => true, contextEdit = true, onRender = () => {}, fallbackFocus = () => byId('save-preset') }) {
    let drag = null, suppressClick = false;
    const announcement = document.createElement('span');
    announcement.className = 'sr-only'; announcement.setAttribute('role', 'status');
    list.after(announcement);
    const wrappers = () => [...list.children].filter(child => child.classList.contains('preset-wrapper'));
    const refreshActive = () => {
        const frequency = getFrequency(), items = getItems();
        // Nur den Zustand aktualisieren, damit Fokus und laufende Mauszuege erhalten bleiben.
        for (const wrapper of [...wrappers(), ...(drag?.ghost ? [drag.ghost] : [])]) {
            const button = wrapper.querySelector('.preset'), preset = items[Number(wrapper.dataset.index)], active = isActive ? isActive(preset) : preset?.hz === frequency;
            button.classList.toggle('active', active);
            button.setAttribute('aria-current', String(active));
        }
    };

    const render = (focusIndex) => {
        if (drag) finish(null, true);
        const nodes = [], plan = getBands(); let previousBand = null;
        getItems().forEach((preset, index) => {
            if (['band-frequency', 'band-name'].includes(getSort())) {
                const band = favoriteBand(preset, plan);
                if (index && band !== previousBand) {
                    const divider = document.createElement('span');
                    divider.className = 'preset-band-divider'; divider.setAttribute('role', 'separator');
                    nodes.push(divider);
                }
                previousBand = band;
            }
            const wrapper = document.createElement('span');
            wrapper.className = 'preset-wrapper'; wrapper.dataset.index = index;
            const button = document.createElement('button');
            button.className = 'preset'; button.type = 'button'; button.draggable = false;
            button.textContent = label(preset);
            button.dataset.help = details(preset);
            // Nur das Abstimmen sperren. F2, Kontextmenue und Ziehen bleiben verfuegbar.
            if (isSelectable) button.setAttribute('aria-disabled', String(!isSelectable(preset)));
            const mutable = isMutable(preset);
            if (!mutable) button.classList.add('preset-fixed');
            if (mutable || !contextEdit) {
                button.setAttribute('aria-description', contextEdit
                    ? t('Rechtsklick / F2: bearbeiten · Ziehen: sortieren · außerhalb ablegen: entfernen · Alt + Pfeiltasten: sortieren · Entf: entfernen')
                    : mutable ? t('Rechtsklick: Sortierung · F2: bearbeiten · Ziehen: sortieren · außerhalb ablegen / Entf: entfernen') : t('Fester Favorit · Rechtsklick: Sortierung'));
                button.setAttribute('aria-haspopup', contextEdit ? 'dialog' : 'menu');
            }
            wrapper.append(button);
            nodes.push(wrapper);
        });
        list.replaceChildren(...nodes);
        refreshActive(); onRender();
        if (Number.isInteger(focusIndex)) {
            const index = Math.max(0, Math.min(getItems().length - 1, focusIndex));
            (wrappers()[index]?.querySelector('.preset') ?? fallbackFocus()).focus({ preventScroll: true });
        }
    };
    const commit = (items, focusIndex, message) => {
        const before = getItems(), reordered = items.length === before.length && items.some((item, index) => item !== before[index]);
        onChange(items, reordered); render(focusIndex); announcement.textContent = message;
    };
    const position = (event) => {
        const { wrapper, ghost, panel } = drag;
        ghost.style.left = `${event.clientX - drag.offsetX}px`;
        ghost.style.top = `${event.clientY - drag.offsetY}px`;
        drag.outside = !contains(panel.getBoundingClientRect(), event.clientX, event.clientY);
        ghost.classList.toggle('removing', drag.outside);
        panel.classList.toggle('favorite-removing', drag.outside);
        if (drag.outside || contains(wrapper.getBoundingClientRect(), event.clientX, event.clientY)) return;
        const others = wrappers().filter((child) => child !== wrapper);
        const index = favoriteInsertion(others.map((child) => child.getBoundingClientRect()), event.clientX, event.clientY);
        list.insertBefore(wrapper, others[index] ?? null);
    };
    const finish = (event, cancel = false) => {
        if (!drag || (event && drag.id !== event.pointerId)) return;
        const ended = drag; drag = null;
        // Die sichtbare Reihenfolge gilt beim Loslassen. Nur noch pruefen,
        // ob der Eintrag ausserhalb des Fensters entfernt werden soll.
        if (ended.active && event && !cancel) ended.outside = !contains(ended.panel.getBoundingClientRect(), event.clientX, event.clientY);
        if (list.hasPointerCapture(ended.id)) list.releasePointerCapture(ended.id);
        if (!ended.active) return;
        suppressClick = true;
        ended.ghost.remove(); ended.wrapper.classList.remove('preset-placeholder');
        (list.ownerDocument || document).body.classList.remove('favorite-dragging');
        ended.panel.classList.remove('favorite-removing'); list.style.minHeight = '';
        const to = wrappers().indexOf(ended.wrapper);
        const items = dropFavorite(ended.items, ended.from, to, { outside: ended.outside, cancel });
        if (cancel) render(ended.from);
        else commit(items, ended.outside ? ended.from : to, ended.outside ? tr`${ended.items[ended.from].name} entfernt.` : t('Reihenfolge gespeichert.'));
    };
    list.addEventListener('pointerdown', (event) => {
        const button = event.target.closest('.preset');
        if (!button || event.button !== 0 || !event.isPrimary || drag) return;
        const wrapper = button.closest('.preset-wrapper'), rect = wrapper.getBoundingClientRect();
        if (!isMutable(getItems()[Number(wrapper.dataset.index)])) return;
        drag = { id: event.pointerId, pointerType: event.pointerType, x: event.clientX, y: event.clientY, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top,
            wrapper, panel: list.closest('.dock-panel'), items: [...getItems()], from: Number(wrapper.dataset.index), active: false, outside: false };
    });
    workspaceOn(window,'pointerdown', () => { suppressClick = false; }, true);
    const move = (event) => {
        if (drag?.id !== event.pointerId) return;
        if (!drag.active) {
            if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
            drag.active = true;
            const rect = drag.wrapper.getBoundingClientRect();
            drag.ghost = drag.wrapper.cloneNode(true);
            drag.ghost.classList.add('preset-ghost'); drag.ghost.setAttribute('aria-hidden', 'true'); drag.ghost.inert = true;
            drag.ghost.style.width = `${rect.width}px`; drag.ghost.style.height = `${rect.height}px`;
            (list.ownerDocument || document).body.append(drag.ghost);
            (list.ownerDocument || document).body.classList.add('favorite-dragging');
            list.style.minHeight = `${list.getBoundingClientRect().height}px`;
            // Beim freien Ziehen zaehlen nur Favoriten als Ziele; Abbruch stellt die Baender wieder her.
            for (const child of [...list.children]) if (child.classList.contains('preset-band-divider')) child.remove();
            drag.wrapper.classList.add('preset-placeholder');
            list.setPointerCapture(event.pointerId);
        }
        event.preventDefault(); position(event);
    };
    wirePointerDrag({ getDrag: () => drag, move, finish });
    workspaceOn(window,'keydown', (event) => {
        if (event.key === 'Escape' && drag) { event.preventDefault(); finish(null, true); }
    });
    // Nach einem Drag darf der synthetische Klick keinen Sender abstimmen.
    workspaceOn(window,'click', (event) => {
        if (suppressClick && event.detail > 0) { suppressClick = false; event.preventDefault(); event.stopImmediatePropagation(); }
    }, true);
    list.addEventListener('click', (event) => {
        const button = event.target.closest('.preset');
        const preset = button && getItems()[Number(button.parentElement.dataset.index)];
        if (preset && (!isSelectable || isSelectable(preset))) onSelect(preset);
    });
    list.addEventListener('contextmenu', (event) => {
        const button = event.target.closest('.preset');
        if (!button || !contextEdit) return;
        event.preventDefault();
        const index = Number(button.parentElement.dataset.index);
        if (!isMutable(getItems()[index])) return;
        if (drag) finish(null, true);
        wrappers()[index]?.querySelector('.preset').focus({ preventScroll: true });
        onEdit(index);
    });
    list.addEventListener('keydown', (event) => {
        if (!event.target.matches('.preset') || drag) return;
        const from = Number(event.target.parentElement.dataset.index), items = getItems();
        if (!isMutable(items[from])) return;
        if (event.key === 'F2') {
            event.preventDefault(); onEdit(from);
        } else if (event.key === 'Delete') {
            event.preventDefault(); commit(dropFavorite(items, from, 0, { outside: true }), from, tr`${items[from].name} entfernt.`);
        } else if (event.altKey && ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].includes(event.key)) {
            event.preventDefault();
            const to = Math.max(0, Math.min(items.length - 1, from + (['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1)));
            commit(dropFavorite(items, from, to), to, t('Reihenfolge gespeichert.'));
        }
    });
    render.refreshActive = refreshActive;
    return render;
}
