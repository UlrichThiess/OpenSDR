import { Rc28, keys, actions } from './rc28.js';
import { t, language } from './i18n.js';
import { MIN_HZ, MAX_HZ } from './frequency.js';

const labels = {
    connect: ['Verbinden …', 'Connect …', 'Connecter …', 'Connetti …', 'Conectar …', 'Verbinden …', 'Połącz …', 'Ligar …'],
    disconnect: ['Trennen', 'Disconnect', 'Déconnecter', 'Disconnetti', 'Desconectar', 'Verbinding verbreken', 'Rozłącz', 'Desligar'],
    connected: ['Verbunden', 'Connected', 'Connecté', 'Connesso', 'Conectado', 'Verbonden', 'Połączono', 'Ligado'],
    unavailable: ['WebHID nicht verfügbar', 'WebHID unavailable', 'WebHID indisponible', 'WebHID non disponibile', 'WebHID no disponible', 'WebHID niet beschikbaar', 'WebHID niedostępne', 'WebHID indisponível'],
    step: ['Schrittweite', 'Step size', 'Pas', 'Passo', 'Paso', 'Stapgrootte', 'Krok', 'Passo'],
    off: ['Aus', 'Off', 'Désactivé', 'Disattivato', 'Desactivado', 'Uit', 'Wyłączone', 'Desativado']
};
const text = id => labels[id][['de', 'en', 'fr', 'it', 'es', 'nl', 'pl', 'pt'].indexOf(language)];

export function dialTarget(hz, offset, bands) {
    const low = Math.max(MIN_HZ, bands?.[0] ?? MIN_HZ);
    const high = Math.min(MAX_HZ, bands?.[1] ?? MAX_HZ);
    return Math.max(low, Math.min(high, hz + offset));
}

// Schnelle Reports buendeln. Die Schrittweite gilt zum Zeitpunkt des Impulses.
export function dialQueue({ read, tune, schedule = setTimeout, cancel = clearTimeout }) {
    let pending = null, timer;
    function clear() {
        if (pending) cancel(timer);
        pending = null;
    }
    function turn(steps) {
        const { hz, step, source, busy, bands } = read();
        if (busy) return clear();
        if (pending && (pending.hz !== hz || pending.source !== source)) clear();
        if (!pending) {
            pending = { source, hz, target: hz };
            timer = schedule(() => {
                const current = read(), next = pending;
                pending = null;
                if (!current.busy && current.source === next.source && current.hz === next.hz && next.target !== current.hz) tune(next.target);
            }, 32);
        }
        pending.target = dialTarget(pending.target, steps * step, bands);
    }
    return { turn, clear };
}

export function initRc28({ settings, read, tune, step, save, report, muted, hid = navigator.hid }) {
    const el = id => document.getElementById('rc28-' + id);
    const toggle = el('toggle'), panel = el('panel'), connect = el('connect'), status = el('status');
    const queue = dialQueue({ read, tune });
    const caption = {
        smaller: text('step') + ' −', larger: text('step') + ' +', mute: t('Stumm'),
        down: t('Frequenz') + ' −', up: t('Frequenz') + ' +',
        quieter: t('Lautstärke') + ' −', louder: t('Lautstärke') + ' +', off: text('off')
    };
    const volume = document.getElementById('volume');
    const action = name => {
        switch (name) {
            case 'smaller': case 'larger': step(name === 'smaller' ? -1 : 1); break;
            case 'down': case 'up': queue.turn(name === 'down' ? -1 : 1); break;
            case 'mute': document.getElementById('audio-mute').click(); break;
            case 'quieter': case 'louder':
                volume.value = Number(volume.value) + (name === 'quieter' ? -5 : 5);
                volume.dispatchEvent(new Event('input', { bubbles: true }));
                break;
        }
    };
    let enabled = settings.enabled;
    function change() {
        if (!dial.device) queue.clear();
        const active = Boolean(dial.device && !dial.busy);
        status.textContent = !hid ? text('unavailable') : dial.busy ? t('Verbindet …') : active ? text('connected') : t('Nicht verbunden');
        status.classList.toggle('connected', active);
        connect.disabled = !hid || dial.busy;
        connect.textContent = active ? text('disconnect') : text('connect');
        if (enabled !== settings.enabled) { enabled = settings.enabled; save(); }
    }
    const dial = new Rc28({
        hid, settings, turn: queue.turn, action, change,
        error: (error, part) => report('Icom RC-28' + (part ? ' ' + part : '') + ' · ' + error.message, true)
    });
    toggle.addEventListener('click', () => {
        panel.hidden = !panel.hidden;
        toggle.setAttribute('aria-expanded', String(!panel.hidden));
    });
    for (const key of keys) {
        const select = el(key);
        for (const name of actions) select.add(new Option(caption[name], name));
        select.value = settings[key];
        select.addEventListener('change', () => {
            settings[key] = select.value;
            dial.updateLeds();
            save();
        });
    }
    connect.addEventListener('click', () => dial.device ? dial.close() : dial.connect());
    change();
    dial.updateLeds(muted);
    dial.restore();
    return dial;
}
