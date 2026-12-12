import { language } from './i18n.js';
import { receiverHelp, settingsHelp } from './receiver-help-text.js';

export function initReceiverHelp(root, settingsRoot) {
    const document = root.ownerDocument, window = document.defaultView;
    const popup = document.createElement('div'); popup.id = 'receiver-help-popup';
    popup.className = 'receiver-help-popup'; popup.setAttribute('role', 'tooltip'); popup.hidden = true;
    document.body.append(popup);
    let active = null, point = null, timer = null, description = null, keyboard = false;
    const hide = () => {
        window.clearTimeout(timer); timer = null; popup.hidden = true;
        if (active) {
            if (description === null) active.removeAttribute('aria-describedby');
            else active.setAttribute('aria-describedby', description);
        }
        active = point = null;
    };
    window.addEventListener('pointermove', event => {
        if (point && (event.clientX !== point.x || event.clientY !== point.y)) hide();
    }, { passive: true });
    for (const event of ['blur', 'scroll', 'resize', 'pointercancel']) window.addEventListener(event, hide, true);
    document.addEventListener('pointerdown', () => { keyboard = false; hide(); }, true);
    document.addEventListener('keydown', () => { keyboard = true; hide(); }, true);
    for (const [container, entries] of [[root, receiverHelp], [settingsRoot, settingsHelp]]) for (const { id, text } of entries) {
        const control = container?.querySelector('#' + id);
        if (!control) continue;
        const setting = control.closest('.select-control, .number-control, .control-stack, .control-row, .source-select') || control;
        // Keine nativen Hilfstexte zusaetzlich zum eigenen Fenster anzeigen.
        setting.removeAttribute('title'); control.removeAttribute('title');
        const show = () => {
            timer = null;
            if (!point || !setting.getClientRects().length) return;
            active = control; description = control.getAttribute('aria-describedby');
            popup.textContent = (text[language] || text.en) + (control.dataset.helpDetail ? '\n\n' + control.dataset.helpDetail : '');
            popup.hidden = false; control.setAttribute('aria-describedby', [description, popup.id].filter(Boolean).join(' '));
            const width = popup.offsetWidth, height = popup.offsetHeight;
            popup.style.left = `${Math.max(8, Math.min(point.x + 14, window.innerWidth - width - 8))}px`;
            popup.style.top = `${Math.max(8, Math.min(point.y + 16, window.innerHeight - height - 8))}px`;
        };
        const hover = event => {
            if (event.pointerType === 'touch' || event.buttons) return;
            if (point?.x === event.clientX && point?.y === event.clientY) return;
            hide(); point = { x: event.clientX, y: event.clientY };
            // Erst bei ruhendem Zeiger einblenden; Ziehen und Durchfahren bleiben frei.
            timer = window.setTimeout(show, 400);
        };
        setting.addEventListener('pointerenter', hover);
        setting.addEventListener('pointermove', hover, { passive: true });
        setting.addEventListener('pointerleave', hide);
        setting.addEventListener('focusin', () => {
            if (!keyboard) return;
            hide(); const rect = control.getBoundingClientRect(); point = { x: rect.right, y: rect.bottom }; show();
        });
        setting.addEventListener('focusout', hide);
    }
    return { hide };
}
