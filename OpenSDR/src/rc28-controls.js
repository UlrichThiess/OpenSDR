import { byId } from './workspace.js';
import { Rc28, keys, actions, sensitivityDivisors } from './rc28.js';
import { t, language } from './i18n.js';
import { snapFrequency } from './frequency.js';

const labels = {
    connect: ['Verbinden …', 'Connect …', 'Connecter …', 'Connetti …', 'Conectar …', 'Verbinden …', 'Połącz …', 'Ligar …'],
    sensitivity: ['Empfindlichkeit', 'Sensitivity', 'Sensibilité', 'Sensibilità', 'Sensibilidad', 'Gevoeligheid', 'Czułość', 'Sensibilidade'],
    veryLow: ['Sehr niedrig', 'Very low', 'Très faible', 'Molto bassa', 'Muy baja', 'Zeer laag', 'Bardzo niska', 'Muito baixa'],
    low: ['Niedrig', 'Low', 'Faible', 'Bassa', 'Baja', 'Laag', 'Niska', 'Baixa'],
    normal: ['Normal', 'Normal', 'Normale', 'Normale', 'Normal', 'Normaal', 'Normalna', 'Normal'],
    high: ['Hoch', 'High', 'Élevée', 'Alta', 'Alta', 'Hoog', 'Wysoka', 'Alta'],
    veryHigh: ['Sehr hoch', 'Very high', 'Très élevée', 'Molto alta', 'Muy alta', 'Zeer hoog', 'Bardzo wysoka', 'Muito alta'],
    connected: ['Verbunden', 'Connected', 'Connecté', 'Connesso', 'Conectado', 'Verbonden', 'Połączono', 'Ligado'],
    unavailable: ['WebHID nicht verfügbar', 'WebHID unavailable', 'WebHID indisponible', 'WebHID non disponibile', 'WebHID no disponible', 'WebHID niet beschikbaar', 'WebHID niedostępne', 'WebHID indisponível'],
    step: ['Schrittweite', 'Step size', 'Pas', 'Passo', 'Paso', 'Stapgrootte', 'Krok', 'Passo'],
    off: ['Aus', 'Off', 'Désactivé', 'Disattivato', 'Desactivado', 'Uit', 'Wyłączone', 'Desativado']
};
const text = id => labels[id][['de', 'en', 'fr', 'it', 'es', 'nl', 'pl', 'pt'].indexOf(language)];

export function dialTarget(hz, offset, bands, step = 1) {
    if (!offset) return hz;
    // Ein exakt eingestellter Sender kann zwischen zwei Rasterpunkten liegen.
    // Der erste Impuls erreicht dann den naechsten Punkt in Drehrichtung.
    const start = (offset > 0 ? Math.floor(hz / step) : Math.ceil(hz / step)) * step;
    const target = snapFrequency(start + offset, step, bands);
    return target != null && (target - hz) * offset > 0 ? target : hz;
}

// Nur die Anzeige gleitet zwischen den gebuendelten Drehimpulsen. Den
// Empfaenger immer direkt auf die angeforderte ganze Frequenz abstimmen.
export class DialPan {
    constructor(from, target, time) {
        this.hz = this.from = from;
        this.target = target;
        this.start = time;
    }
    advance(time) {
        const previous = this.hz;
        const elapsed = Math.max(0, time - this.start);
        this.hz = elapsed >= 50 ? this.target : this.from + (this.target - this.from) * elapsed / 50;
        // Kurze Luecken zwischen Reports duerfen keinen Vollaufbau ausloesen.
        this.done = elapsed >= 150;
        return previous !== this.hz || this.done;
    }
}

// Schnelle Reports buendeln. Die Schrittweite gilt zum Zeitpunkt des Impulses.
export function dialQueue({ read, tune, schedule = setTimeout, cancel = clearTimeout }) {
    let pending = null, timer, remainder = 0, lastStep, lastSource;
    function clear() {
        if (pending) cancel(timer);
        pending = null;
        remainder = 0;
    }
    function turn(steps, divisor = 1) {
        const { hz, step, source, busy, bands } = read();
        if (busy) return clear();
        if (pending && (pending.hz !== hz || pending.source !== source)) clear();
        // Teilbewegungen ueber mehrere Reports erhalten. Gegenlaeufige
        // Impulse heben sich auf. Tasten bewegen immer einen ganzen Schritt.
        if (lastStep !== step || lastSource !== source) remainder = 0;
        lastStep = step;
        lastSource = source;
        if (divisor > 1) {
            remainder += steps;
            steps = Math.trunc(remainder / divisor);
            remainder %= divisor;
            if (!steps) return;
        }
        if (!pending) {
            pending = { source, hz, target: hz, step };
            timer = schedule(() => {
                const current = read(), next = pending;
                pending = null;
                if (current.busy || current.source !== next.source || current.hz !== next.hz) return;
                // Kein alter Feinimpuls darf nach der Umschaltung wieder Ziffern setzen.
                const target = current.step > next.step ? snapFrequency(next.target, current.step, current.bands) : next.target;
                if (target != null && target !== current.hz) tune(target);
            }, 32);
        }
        pending.step = step;
        pending.target = dialTarget(pending.target, steps * step, bands, step);
    }
    return { turn, clear };
}

export function initRc28({ settings, read, tune, step, zoom, save, report, muted, hid = navigator.hid }) {
    const el = id => byId('rc28-' + id);
    const toggle = el('toggle'), panel = el('panel'), connect = el('connect'), status = el('status');
    const queue = dialQueue({ read, tune });
    const axis = byId('rf-frequency');
    let bandwidth = false;
    const exitBandwidth = () => setBandwidth(false);
    function setBandwidth(active) {
        if (active === bandwidth) return;
        queue.clear();
        bandwidth = active;
        axis.toggleAttribute('data-rc28-zoom', active);
        if (active) document.addEventListener('mousemove', exitBandwidth, true);
        else document.removeEventListener('mousemove', exitBandwidth, true);
    }
    const turn = pulses => {
        const divisor = sensitivityDivisors[settings.sensitivity];
        if (!bandwidth) return queue.turn(pulses, divisor);
        zoom.zoomBy(pulses / (2 * divisor));
    };
    const caption = {
        smaller: text('step') + ' −', larger: text('step') + ' +', mute: t('Stumm'),
        down: t('Frequenz') + ' −', up: t('Frequenz') + ' +',
        quieter: t('Lautstärke') + ' −', louder: t('Lautstärke') + ' +', off: text('off')
    };
    const volume = byId('volume');
    const action = name => {
        switch (name) {
            case 'bandwidth': setBandwidth(!bandwidth); break;
            case 'smaller': case 'larger': step(name === 'smaller' ? -1 : 1); break;
            case 'down': case 'up': queue.turn(name === 'down' ? -1 : 1); break;
            case 'mute': byId('audio-mute').click(); break;
            case 'quieter': case 'louder':
                volume.value = Number(volume.value) + (name === 'quieter' ? -5 : 5);
                volume.dispatchEvent(new Event('input', { bubbles: true }));
                break;
        }
    };
    let enabled = settings.enabled;
    function change() {
        if (!dial.device) { queue.clear(); setBandwidth(false); }
        const active = Boolean(dial.device && !dial.busy);
        status.textContent = !hid ? text('unavailable') : dial.busy ? t('Verbindet …') : active ? text('connected') : t('Nicht verbunden');
        status.classList.toggle('connected', active);
        connect.disabled = !hid || dial.busy;
        connect.hidden = active;
        if (enabled !== settings.enabled) { enabled = settings.enabled; save(); }
    }
    const dial = new Rc28({
        hid, settings, turn, action, change,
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
    const sensitivity = el('sensitivity');
    el('sensitivity-label').textContent = text('sensitivity');
    for (const [level, pulses] of Object.entries(sensitivityDivisors)) {
        sensitivity.add(new Option(text(level) + ' (' + pulses + 'x)', level));
    }
    sensitivity.value = settings.sensitivity;
    sensitivity.addEventListener('change', () => {
        queue.clear();
        settings.sensitivity = sensitivity.value;
        save();
    });
    connect.textContent = text('connect');
    connect.addEventListener('click', () => dial.connect());
    change();
    dial.updateLeds(muted);
    dial.restore();
    return dial;
}
