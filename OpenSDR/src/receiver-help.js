import { language, locale } from './i18n.js';
import { receiverHelp, settingsHelp, interfaceHelp, modeHelp } from './receiver-help-text.js';
import { receiverBandwidths } from './receiver-profiles.js';

export function explanationText(entry) {
    let text = entry.text[language] || entry.text.en;
    if (entry.mode) {
        const values = receiverBandwidths[entry.mode], min = values[0], max = values.at(-1);
        const divisor = max >= 1e6 ? 1e6 : max > 1000 ? 1000 : 1;
        const format = value => new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(value / divisor);
        text = text.replace('{bandwidth}', (min === max ? format(max) : format(min) + '–' + format(max)) + ' ' + (divisor === 1e6 ? 'MHz' : divisor === 1000 ? 'kHz' : 'Hz'));
    }
    return text;
}

export function initReceiverHelp(root, settingsRoot, { applicationRoot = root.ownerDocument, enabled = true } = {}) {
    const document = root.ownerDocument, window = document.defaultView;
    const popup = document.createElement('div'); popup.id = 'receiver-help-popup';
    popup.className = 'receiver-help-popup'; popup.setAttribute('role', 'tooltip'); popup.hidden = true;
    document.body.append(popup);
    let active = null, hovered = null, point = null, timer = null, description = null, keyboard = false;
    let width = 0, height = 0;
    const hide = () => {
        window.clearTimeout(timer); timer = null; popup.hidden = true;
        if (active) {
            if (description === null) active.removeAttribute('aria-describedby');
            else active.setAttribute('aria-describedby', description);
        }
        active = hovered = point = null;
    };
    const position = () => {
        popup.style.left = `${Math.max(8, Math.min(point.x + 14, window.innerWidth - width - 8))}px`;
        popup.style.top = `${Math.max(8, Math.min(point.y + 16, window.innerHeight - height - 8))}px`;
    };
    window.addEventListener('pointermove', event => {
        if (point && !hovered?.contains(event.target)) hide();
    }, { passive: true });
    for (const event of ['blur', 'scroll', 'resize', 'pointercancel']) window.addEventListener(event, hide, true);
    document.addEventListener('pointerdown', () => { keyboard = false; hide(); }, true);
    document.addEventListener('keydown', () => { keyboard = true; hide(); }, true);
    for (const [container, entries] of [[root, receiverHelp], [settingsRoot, settingsHelp], [applicationRoot, [...interfaceHelp, ...modeHelp]]]) for (const entry of entries) {
        const control = container?.querySelector(entry.selector || '#' + entry.id);
        if (!control) continue;
        const setting = control.closest('.select-control, .number-control, .control-stack, .control-row, label') || control;
        // Keine nativen Hilfstexte zusaetzlich zum eigenen Fenster anzeigen.
        setting.removeAttribute('title'); control.removeAttribute('title');
        const show = () => {
            timer = null;
            if (!enabled || !point || !setting.getClientRects().length) return;
            active = control; description = control.getAttribute('aria-describedby');
            popup.textContent = explanationText(entry) + (control.dataset.helpDetail ? '\n\n' + control.dataset.helpDetail : '');
            popup.hidden = false; control.setAttribute('aria-describedby', [description, popup.id].filter(Boolean).join(' '));
            width = popup.offsetWidth; height = popup.offsetHeight; position();
        };
        const hover = event => {
            if (!enabled || event.pointerType === 'touch' || event.buttons) return;
            if (point?.x === event.clientX && point?.y === event.clientY) return;
            if (active === control) {
                hovered = setting; point = { x: event.clientX, y: event.clientY }; position(); return;
            }
            hide(); hovered = setting; point = { x: event.clientX, y: event.clientY };
            // Nach kurzem Verweilen oeffnen, danach innerhalb des Feldes mitwandern.
            timer = window.setTimeout(show, 400);
        };
        setting.addEventListener('pointerenter', hover);
        setting.addEventListener('pointermove', hover, { passive: true });
        setting.addEventListener('pointerleave', hide);
        setting.addEventListener('focusin', () => {
            if (!enabled || !keyboard) return;
            hide(); const rect = control.getBoundingClientRect(); point = { x: rect.right, y: rect.bottom }; show();
        });
        setting.addEventListener('focusout', hide);
    }
    return { hide, setEnabled(value) { enabled = Boolean(value); if (!enabled) hide(); } };
}
