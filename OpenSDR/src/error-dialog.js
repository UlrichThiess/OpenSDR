import { copyText } from './clipboard.js';
import { t } from './i18n.js';

// Nur das X schliesst Fehlermeldungen; Hinweise und Empfangsneustarts tun es nicht.
export function initErrorDialog({ dialog, text, close, copy, feedback, writeClipboard = copyText }) {
    let messages = [], copied = '', copying = false, requested = '';
    const copyError = async () => {
        requested = text.textContent;
        if (copying) return;
        copying = true;
        try {
            do {
                const value = requested;
                try {
                    await writeClipboard(value);
                    copied = value;
                    if (text.textContent === value) feedback.textContent = t('Fehlertext kopiert.');
                } catch {
                    if (text.textContent === value) feedback.textContent = t('Automatisches Kopieren nicht möglich. Bitte „Kopieren“ anklicken.');
                }
                if (requested === value) break;
            } while (true);
        } finally { copying = false; }
    };
    dialog.addEventListener('cancel', event => event.preventDefault());
    copy.addEventListener('click', copyError);
    close.addEventListener('click', () => {
        if (copied !== text.textContent) void copyError();
        dialog.close();
    });
    return message => {
        if (!message) return;
        if (!dialog.open) { messages = []; copied = ''; feedback.textContent = ''; }
        if (messages.includes(message)) return;
        messages.push(message); text.textContent = messages.join('\n\n'); feedback.textContent = '';
        if (!dialog.open) dialog.showModal();
        void copyError();
    };
}
