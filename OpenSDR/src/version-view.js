import { t, tr } from './i18n.js';
import { APP_VERSION, RELEASES_URL, checkForUpdate } from './version.js';

export function initVersionCheck({ version, button, update, check = checkForUpdate }) {
    version.textContent = `v${APP_VERSION}`;
    version.href = `${RELEASES_URL}/tag/v${APP_VERSION}`;
    let busy = false;
    const label = (text) => {
        button.textContent = text;
        button.setAttribute('aria-label', tr`Version prüfen: ${text}`);
    };
    const refresh = async () => {
        if (busy) return;
        busy = true;
        button.hidden = false;
        button.disabled = true;
        label(t('Prüfe …'));
        try {
            const result = await check();
            button.hidden = result.status === 'available';
            update.hidden = result.status !== 'available';
            if (result.status === 'available') {
                update.textContent = tr`Version ${result.version} verfügbar`;
                update.href = result.url;
            } else update.removeAttribute('href');
            const labels = {
                current: t('Aktuell'), available: t('Erneut prüfen'), ahead: t('Neuer als Release'),
                unreleased: t('Noch kein Release'), unavailable: t('Prüfung nicht möglich')
            };
            label(labels[result.status] || labels.unavailable);
        } catch {
            label(t('Prüfung nicht möglich'));
        } finally {
            busy = false;
            button.disabled = false;
        }
    };
    button.addEventListener('click', refresh);
    void refresh();
    return refresh;
}
