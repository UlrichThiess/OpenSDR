import { showFlightTip, scrollReports } from './adsb/flight-tip.js';
import { moveOverlay, workspaceOn } from './workspace.js';
import { language } from './i18n.js';
import { receiverHelp, settingsHelp, interfaceHelp, modeHelp } from './receiver-help-text.js';
import { modeKeys } from './ui-shortcuts.js';
import { bandwidthLabel } from './bandwidth.js';
import { filterMaximum } from './receiver-profiles.js';

export function explanationText(entry, capacity) {
    let text = entry.text[language] || entry.text.en;
    if (entry.shortcut) text += '  [' + entry.shortcut + ']';
    if (entry.mode) {
        text += '  [' + modeKeys[entry.mode].split(' ').join('] [') + ']';
        text = text.replace('{bandwidth}', bandwidthLabel(1) + '–' + bandwidthLabel(filterMaximum(entry.mode, capacity)));
    }
    return text;
}

export function initReceiverHelp(root, settingsRoot, { applicationRoot = root.ownerDocument, enabled = true, filterCapacity, onShow } = {}) {
    const document = root.ownerDocument, window = document.defaultView;
    const popup = document.createElement('div'); popup.id = 'receiver-help-popup';
    popup.className = 'receiver-help-popup'; popup.setAttribute('role', 'tooltip'); popup.hidden = true;
    document.body.append(popup);
    const stationMenu = document.querySelector('#station-menu');
    const available = () => enabled && (!stationMenu || stationMenu.hidden);
    const controls = new WeakMap();
    for (const [container, entries] of [[root, receiverHelp], [settingsRoot, settingsHelp], [applicationRoot, [...interfaceHelp, ...modeHelp]]]) for (const entry of entries) {
        const control = container?.querySelector(entry.selector || '#' + entry.id);
        if (!control) continue;
        // Ganze Empfaengerzeile vor dem inneren Schalter-Label bevorzugen.
        const setting = control.closest('.control-row, .control-stack, .select-control, .number-control') || control.closest('label') || control;
        const label = control.closest('label');
        if (label && label !== setting) delete label.dataset.help;
        if (control !== setting) delete control.dataset.help;
        setting.dataset.help = explanationText(entry); controls.set(setting, control);
    }
    let active = null, hovered = null, pending = null, point = null, timer = null, description = null, keyboard = false;
    let width = 0, height = 0, flightTip;
    const wheel = event => scrollReports(flightTip?.list, event);
    // Live-Werte auch bei stillstehendem Mauszeiger nachfuehren.
    const observer = window.MutationObserver && new window.MutationObserver(() => {
        if (!active || !pending) return;
        if (!pending.dataset.help || pending.hidden) hide();
        else refresh(pending);
    });
    const hide = () => {
        observer?.disconnect();
        if (flightTip) pending.removeEventListener('wheel',wheel);
        flightTip = undefined;
        window.clearTimeout(timer); timer = null; popup.hidden = true;
        if (active) {
            if (description === null) active.removeAttribute('aria-describedby');
            else active.setAttribute('aria-describedby', description);
        }
        active = hovered = pending = point = null;
    };
    const position = () => {
        const view = popup.ownerDocument?.defaultView || window;
        popup.style.left = `${Math.max(8, Math.min(point.x + 14, view.innerWidth - width - 8))}px`;
        popup.style.top = `${Math.max(8, Math.min(point.y + 16, view.innerHeight - height - 8))}px`;
    };
    const content = (setting, control) => setting.dataset.help + (control.dataset.helpDetail ? '\n\n' + control.dataset.helpDetail : '');
    const refresh = setting => {
        const text = content(setting, active);
        if ((flightTip?.text ?? popup.textContent) !== text) {
            if (flightTip) flightTip = showFlightTip(popup,text,flightTip);
            else popup.textContent = text;
            width = popup.offsetWidth; height = popup.offsetHeight;
        }
        position();
    };
    const show = () => {
        timer = null;
        if (!available() || !pending || !point || !pending.isConnected || !pending.getClientRects().length) { hide(); return; }
        active = controls.get(pending) || pending;
        onShow?.(pending);
        if (filterCapacity && active.dataset.mode === 'AM') {
            const am = modeHelp.find(entry => entry.mode === 'AM');
            pending.dataset.help = explanationText(am, filterCapacity('AM'));
        }
        observer?.observe(pending, { attributes:true, attributeFilter:['data-help', 'data-help-detail', 'hidden'] });
        description = active.getAttribute('aria-describedby');
        // Auch Hinweise in modalen Dialogen muessen in deren oberster Ebene liegen.
        moveOverlay(popup,pending);
        const host = pending.closest('dialog[open]') || (pending.ownerDocument || document).body;
        if (popup.parentElement !== host) host.append(popup);
        popup.dataset.station = pending.classList?.contains('station-row') ? 'true' : 'false';
        popup.hidden = false;
        const text = content(pending, active);
        if (pending.dataset.aircraft) {
            flightTip = showFlightTip(popup,text);
            pending.addEventListener('wheel',wheel,{passive:false});
        } else popup.textContent = text;
        active.setAttribute('aria-describedby', [description, popup.id].filter(Boolean).join(' '));
        width = popup.offsetWidth; height = popup.offsetHeight; refresh(pending);
    };
    const find = target => {
        let setting = target?.closest?.('[data-help]');
        while (setting && !setting.dataset.help) setting = setting.parentElement?.closest?.('[data-help]');
        return setting || null;
    };
    const hover = event => {
        if (event.pointerType === 'touch') return;
        const setting = find(event.target);
        if (!available() || event.buttons || !setting) { hide(); return; }
        if (active && pending === setting) {
            hovered = setting; point = { x: event.clientX, y: event.clientY }; refresh(setting); return;
        }
        if (pending === setting && point?.x === event.clientX && point?.y === event.clientY) return;
        hide(); hovered = pending = setting; point = { x: event.clientX, y: event.clientY };
        if (setting.id === 'error-dialog') show();
        else timer = window.setTimeout(show, 400);
    };
    // Delegation erfasst auch spaeter erzeugte Favoriten, Sender und Filterpunkte.
    workspaceOn(document,'pointerover', hover, { passive: true, capture: true });
    workspaceOn(document,'pointermove', hover, { passive: true, capture: true });
    workspaceOn(document,'pointerout', event => { if (hovered && !hovered.contains(event.relatedTarget)) hide(); }, true);
    workspaceOn(document,'contextmenu', hide, true);
    workspaceOn(document,'pointerdown', () => { keyboard = false; hide(); }, true);
    workspaceOn(document,'keydown', () => { keyboard = true; hide(); }, true);
    workspaceOn(document,'focusin', event => {
        if (!available() || !keyboard) return;
        const setting = find(event.target); hide();
        if (!setting) return;
        pending = setting; const rect = event.target.getBoundingClientRect(); point = { x: rect.right, y: rect.bottom }; show();
    }, true);
    workspaceOn(document,'focusout', hide, true);
    workspaceOn(document,'close', hide, true);
    workspaceOn(window,'scroll',event => {
        if (!flightTip?.list || event.target !== flightTip.list) hide();
    },true);
    for (const event of ['blur', 'resize', 'pointercancel']) workspaceOn(window,event, hide, true);
    return { hide, setEnabled(value) { enabled = Boolean(value); if (!enabled) hide(); } };
}
