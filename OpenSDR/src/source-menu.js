import { language, t } from './i18n.js';
import { kt } from './kiwi-i18n.js';
import { kiwiCountry, kiwiPlaceLabel } from './kiwi-countries.js';

export function kiwiShortName(name, limit = 20) {
    const text = String(name).trim();
    const characters = typeof Intl.Segmenter === 'function'
        ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), item => item.segment)
        : Array.from(text);
    return characters.slice(0, limit).join('');
}

export function kiwiSourceName(receiver, saved = []) {
    const country = kiwiCountry(receiver.gps);
    const code = country === 'unknown' ? '??' : country;
    const place = kiwiPlaceLabel(receiver.loc, country) || new URL(receiver.url).hostname;
    const base = code + ' ' + place;
    const used = new Set(saved.map(row => kiwiShortName(row.name).normalize('NFC').toLowerCase()));
    let name = kiwiShortName(base), number = 1;
    while (used.has(name.normalize('NFC').toLowerCase())) {
        const suffix = ' ' + ++number;
        name = kiwiShortName(base, 20 - suffix.length).trimEnd() + suffix;
    }
    return name;
}

export function initSourceMenu({ root, list, source, saved, onSelect, onRemove, onBrowse, onRename = () => {} }) {
    const doc = root.ownerDocument;
    const byName = new Intl.Collator(language, { numeric: true, sensitivity: 'base' });
    const button = root.querySelector('button'), choices = root.querySelector('[role="menu"]');
    let busy = false;
    const close = () => { choices.hidden = true; button.setAttribute('aria-expanded', 'false'); };
    const options = [['usb', 'USB'], ['kiwi-picker', 'KiwiSDR...'], ['demo', t('Testsignal')]];
    for (const [value, label] of options) {
        const item = doc.createElement('button'); item.type = 'button'; item.textContent = label;
        item.dataset.help = kt(value === 'usb' ? 'usbHelp' : value === 'demo' ? 'demoHelp' : 'browseHelp');
        item.dataset.source = value; item.setAttribute('role', 'menuitem');
        item.addEventListener('click', () => {
            if (busy) return;
            close(); button.focus();
            if (value === 'kiwi-picker') onBrowse(); else onSelect(value);
        });
        choices.append(item);
    }
    const items = () => [...choices.children];
    const open = () => { if (busy) return; choices.hidden = false; button.setAttribute('aria-expanded', 'true'); items()[0].focus(); };
    button.addEventListener('click', () => choices.hidden ? open() : close());
    root.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !choices.hidden) { event.preventDefault(); event.stopPropagation(); close(); button.focus(); }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault(); event.stopPropagation();
        if (choices.hidden) { open(); return; }
        const all = items(), index = all.indexOf(doc.activeElement);
        all[event.key === 'Home' ? 0 : event.key === 'End' ? all.length - 1 : (index + (event.key === 'ArrowUp' ? -1 : 1) + all.length) % all.length].focus();
    });
    root.addEventListener('focusout', event => { if (!root.contains(event.relatedTarget)) close(); });
    doc.addEventListener('pointerdown', event => { if (!root.contains(event.target)) close(); });
    function render() {
        button.textContent = source().startsWith('kiwi:') ? 'KiwiSDR...' : source() === 'demo' ? t('Testsignal') : 'USB';
        const sorted = [...saved()].sort((a, b) => byName.compare(a.name.trim(), b.name.trim()) || byName.compare(a.url, b.url));
        list.replaceChildren(...sorted.map(row => {
            const wrapper = doc.createElement('div'); wrapper.className = 'kiwi-source-row';
            const select = doc.createElement('button'); select.type = 'button'; select.className = 'kiwi-source-name';
            select.textContent = kiwiShortName(row.name); select.dataset.help = row.name + '\n' + row.url + '\n\n' + kt('savedHelp') + ' ' + kt('renameHelp');
            select.setAttribute('aria-label', row.name);
            select.setAttribute('aria-pressed', String(source() === 'kiwi:' + row.url));
            select.addEventListener('click', () => { if (!busy) onSelect('kiwi:' + row.url, { start: true }); });
            select.setAttribute('aria-haspopup', 'dialog');
            select.addEventListener('contextmenu', event => { event.preventDefault(); event.stopPropagation(); if (!busy) onRename(row.url); });
            select.addEventListener('keydown', event => { if (event.key === 'F2') { event.preventDefault(); event.stopPropagation(); if (!busy) onRename(row.url); } });
            const remove = doc.createElement('button'); remove.type = 'button'; remove.className = 'kiwi-remove'; remove.textContent = '−';
            remove.setAttribute('aria-label', kt('remove') + ': ' + row.name); remove.dataset.help = kt('removeHelp');
            remove.addEventListener('click', () => {
                if (busy) return;
                // Fokus vor dem Entfernen auf ein dauerhaftes Element im Einstellungsmenue legen.
                // Auch beim Stoppen der aktiven Quelle bleibt dieser Anker bedienbar.
                (doc.getElementById?.('settings-button') || button).focus({ preventScroll: true });
                onRemove(row.url);
            });
            wrapper.append(select, remove); return wrapper;
        }));
        setBusy(busy);
    }
    function setBusy(value) {
        busy = value; button.disabled = busy;
        for (const item of [...items(), ...list.querySelectorAll('button')]) item.disabled = busy;
        if (busy) close();
    }
    render();
    return { render, setBusy };
}
