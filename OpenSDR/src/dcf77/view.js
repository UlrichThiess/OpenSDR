import { Dcf77Decoder, dcfFrequency } from './decoder.js';
import { language, locale, t } from '../i18n.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    quality:['DCF77-Signalqualität','DCF77 signal quality','Qualité du signal DCF77','Qualità del segnale DCF77','Calidad de la señal DCF77','DCF77-signaalkwaliteit','Jakość sygnału DCF77','Qualidade do sinal DCF77'],
    qualityHelp:[
        'Die Qualität ergibt sich aus Dauer, Abstand und Tiefe der letzten acht Trägerabsenkungen. „Synchron“ bestätigt einen gültigen Zeitcode.',
        'Quality depends on the duration, spacing and depth of the last eight carrier dips. “Synchronized” confirms a valid time code.',
        'La qualité dépend de la durée, de l’espacement et de la profondeur des huit dernières baisses de la porteuse. « Synchronisé » confirme un code horaire valide.',
        'La qualità dipende da durata, intervallo e profondità delle ultime otto attenuazioni della portante. «Sincronizzato» conferma un codice orario valido.',
        'La calidad depende de la duración, la separación y la profundidad de las últimas ocho atenuaciones de la portadora. «Sincronizado» confirma un código horario válido.',
        'De kwaliteit hangt af van de duur, de tussenpozen en de diepte van de laatste acht draaggolfdempingen. ‘Synchroon’ bevestigt een geldige tijdcode.',
        'Jakość zależy od czasu trwania, odstępów i głębokości ostatnich ośmiu spadków amplitudy nośnej. „Zsynchronizowano” potwierdza prawidłowy kod czasu.',
        'A qualidade depende da duração, do intervalo e da profundidade das últimas oito atenuações da portadora. «Sincronizado» confirma um código horário válido.'
    ],
    stopped:['Angehalten','Stopped','Arrêté','Fermo','Detenido','Gestopt','Zatrzymany','Parado'],
    waiting:['Warte auf Minutenmarke','Waiting for minute marker','Attente du début de minute','Attesa inizio minuto','Esperando inicio de minuto','Wacht op minuutmarkering','Oczekiwanie na początek minuty','A aguardar início do minuto'],
    receiving:['Zeitcode wird empfangen','Receiving time code','Réception du code horaire','Ricezione codice orario','Recibiendo código horario','Tijdcode ontvangen','Odbiór kodu czasu','A receber código horário'],
    invalid:['Zeitcode ungültig','Invalid time code','Code horaire invalide','Codice orario non valido','Código horario no válido','Ongeldige tijdcode','Nieprawidłowy kod czasu','Código horário inválido'],
    lost:['Signal unterbrochen','Signal interrupted','Signal interrompu','Segnale interrotto','Señal interrumpida','Signaal onderbroken','Przerwany sygnał','Sinal interrompido'],
    locked:['Synchron','Synchronized','Synchronisé','Sincronizzato','Sincronizado','Synchroon','Zsynchronizowano','Sincronizado']
};
const day = new Intl.DateTimeFormat(locale,{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
const hhmm = ms => new Date(ms).toISOString().slice(11,16);

export function initDcf77({$,reveal}) {
    const clock = $('dcf-clock'), date = $('dcf-date'), utc = $('dcf-utc'), status = $('dcf-status');
    const strip = $('dcf-bits'), width = $('dcf-width'), caption = $('dcf-caption');
    const meter = $('dcf-quality');
    meter.setAttribute('aria-label',labels.quality[lang]);
    meter.dataset.help = labels.qualityHelp[lang];
    let running = false, decoder, rate, gaps, source, expiry;
    function display({status:key, clock:value, second, width:duration, bit, bits='', quality=0}) {
        const sec = ':'+String(second).padStart(2,'0');
        const zone = language === 'de' ? (value?.summer ? 'MESZ' : 'MEZ') : (value?.summer ? 'CEST' : 'CET');
        clock.textContent = value ? hhmm(value.local)+sec+' '+zone : '––:––:––';
        utc.textContent = value ? hhmm(value.utc)+sec+' UTC' : '';
        date.textContent = value ? day.format(value.local) : '';
        status.textContent = labels[key][lang];
        status.dataset.state = key;
        width.textContent = duration ? duration+' ms · '+bit : '';
        meter.textContent = quality+' %';
        meter.setAttribute('aria-valuenow',String(quality));
        meter.style.setProperty('--rate-fill',quality+'%');
        meter.dataset.helpDetail = duration ? status.textContent+' · '+width.textContent : '';
        // Auch beim Ausbleiben ganzer Audiobloecke veraltete Messwerte verwerfen.
        clearTimeout(expiry);
        if (duration || value) expiry = setTimeout(() => {
            decoder = undefined;
            display({status:'lost'});
        },3000);
        for (let i=0;i<strip.children.length;i++) {
            const cell = strip.children[i], digit = bits[i] ?? '';
            if (cell.dataset.bit !== digit) cell.dataset.bit = digit;
        }
    }
    strip.replaceChildren(...Array.from({length:59},()=>strip.ownerDocument.createElement('i')));
    display({status:'stopped'});
    return {
        sync(state, nextSource, playing=state.playing) {
            const active = playing && state.mode==='DCF77' && state.hz===dcfFrequency;
            if (active !== running || source !== nextSource) {
                decoder = gaps = undefined;
                display({status:active ? 'waiting' : 'stopped'});
                caption.textContent = nextSource === 'demo' ? t('Testsignal') : 'Mainflingen';
                running = active;
                source = nextSource;
                if (active) reveal();
            }
        },
        receive(samples, sampleRate, gapCount) {
            if (!running || !samples?.length) return;
            const gap = typeof gapCount==='boolean' ? gapCount : gaps!=null && gapCount>gaps;
            if (gap || rate!==sampleRate || !decoder) {
                if (decoder || gap) display({status:'lost'});
                decoder = new Dcf77Decoder(sampleRate,display);
            }
            rate = sampleRate;
            gaps = gapCount;
            decoder.push(samples);
        }
    };
}
