import { language, t } from './i18n.js';
import { receiverHelp } from './receiver-help-text.js';

export function initReceiverHelp(root) {
    const document = root.ownerDocument, window = document.defaultView;
    const popup = document.createElement('div'); popup.id = 'receiver-help-popup';
    popup.className = 'receiver-help-popup'; popup.setAttribute('role', 'tooltip'); popup.hidden = true;
    document.body.append(popup);
    let active = null, point = null;
    const hide = () => {
        popup.hidden = true; active?.removeAttribute('aria-describedby'); active = point = null;
    };
    window.addEventListener('pointermove', event => {
        if (point && (event.clientX !== point.x || event.clientY !== point.y)) hide();
    }, { passive: true });
    for (const event of ['blur', 'scroll', 'resize', 'pointercancel']) window.addEventListener(event, hide, true);
    document.addEventListener('pointerdown', hide, true);
    document.addEventListener('keydown', event => { if (event.key === 'Escape') hide(); });
    for (const { id, label, text } of receiverHelp) {
        const control = root.querySelector('#' + id);
        if (!control) continue;
        const setting = control.closest('.select-control, .number-control, .control-stack, .control-row');
        if (!setting) continue;
        const row = document.createElement('div'); row.className = 'receiver-help-row';
        setting.replaceWith(row); row.append(setting);
        // Keine nativen Hilfstexte zusaetzlich zum eigenen Fenster anzeigen.
        setting.removeAttribute('title'); control.removeAttribute('title');
        const button = document.createElement('button'); button.type = 'button'; button.className = 'receiver-help-button';
        button.textContent = 'i'; button.dataset.helpFor = id;
        button.setAttribute('aria-label', `${t('Erklärung')}: ${t(label)}`);
        row.append(button);
        button.addEventListener('click', event => {
            event.preventDefault(); event.stopPropagation(); hide();
            active = button;
            const rect = button.getBoundingClientRect();
            point = event.detail ? { x: event.clientX, y: event.clientY } : { x: rect.right, y: rect.bottom };
            popup.textContent = `${t(label)}\n\n${text[language] || text.en}`;
            popup.hidden = false; button.setAttribute('aria-describedby', popup.id);
            const width = popup.offsetWidth, height = popup.offsetHeight;
            popup.style.left = `${Math.max(8, Math.min(point.x + 14, window.innerWidth - width - 8))}px`;
            popup.style.top = `${Math.max(8, Math.min(point.y + 16, window.innerHeight - height - 8))}px`;
        });
        button.addEventListener('blur', hide);
    }
    return { hide };
}
