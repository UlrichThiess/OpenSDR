import { copyText } from './clipboard.js';

// Nur das X schliesst Fehlermeldungen; Hinweise und Empfangsneustarts tun es nicht.
export function initErrorDialog({ dialog, text, close, writeClipboard = copyText }) {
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
                } catch { /* Beim naechsten Klick im Fehlerfenster erneut versuchen. */ }
                if (requested === value) break;
            } while (true);
        } finally { copying = false; }
    };
    dialog.addEventListener('cancel', event => event.preventDefault());
    dialog.addEventListener('click', () => { if (copied !== text.textContent) void copyError(); });
    close.addEventListener('click', () => {
        if (copied !== text.textContent) void copyError();
        dialog.close();
    });
    return message => {
        if (!message) return;
        if (!dialog.open) { messages = []; copied = ''; }
        if (messages.includes(message)) return;
        messages.push(message); text.textContent = messages.join('\n\n');
        if (!dialog.open) dialog.showModal();
        void copyError();
    };
}
