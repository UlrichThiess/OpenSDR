import { consoleDiagnostics } from './console-diagnostics.js';
import { t } from './i18n.js';

const messages = {
    software: 'Die 3D-Anzeige läuft mit Software-Rendering statt mit Grafikbeschleunigung.',
    unavailable: 'WebGL ist nicht verfügbar. Die 3D-Anzeige verwendet die Canvas-Darstellung.',
    caveat: 'Der Browser meldet eingeschränkte Grafikleistung für die 3D-Anzeige.',
    unsupported: 'Dieser Browser unterstützt die ausgelagerte 3D-Darstellung nicht. Die Anzeige verwendet Canvas.',
    failed: 'Die beschleunigte 3D-Darstellung ist ausgefallen. Die Anzeige verwendet Canvas.',
};

export function initGraphicsWarning({ dialog, text, close, ok, log = consoleDiagnostics }) {
    const states = {}, seen = new Set();
    let visible = [];
    dialog.addEventListener('cancel', event => event.preventDefault());
    for (const button of [close, ok]) button.addEventListener('click', () => dialog.close());
    return {
        update(capability, label) {
            if (!capability?.status) return;
            const previous = states[label];
            states[label] = { ...capability };
            if (previous?.status !== capability.status) {
                if (messages[capability.status]) log.warn('graphics-' + label, t(messages[capability.status]), { display: label, ...capability });
                else if (previous && messages[previous.status]) log.info('graphics-recovered-' + label, 'Grafikdarstellung wieder verfügbar.', { display: label, ...capability });
            }
            const message = messages[capability.status];
            if (!message || seen.has(capability.status)) return;
            seen.add(capability.status);
            if (!dialog.open) visible = [];
            visible.push(t(message));
            text.textContent = visible.join('\n\n') + '\n\n' + t('Die Grafikbeschleunigung lässt sich in den Browsereinstellungen prüfen. Änderungen erfordern einen Browserneustart. Alternativ können die Spektren auf 2D umgestellt werden.');
            if (!dialog.open) dialog.showModal();
        },
        snapshot: () => Object.fromEntries(Object.entries(states).map(([label, state]) => [label, { ...state }])),
    };
}
