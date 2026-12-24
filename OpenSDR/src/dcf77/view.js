import { Dcf77Decoder, dcfFrequency } from './decoder.js';
import { language, locale, t } from '../i18n.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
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
    let running = false, decoder, rate, gaps, source;
    function display({status:key, clock:value, second, width:duration, bit, bits=''}) {
        const sec = ':'+String(second).padStart(2,'0');
        const zone = language === 'de' ? (value?.summer ? 'MESZ' : 'MEZ') : (value?.summer ? 'CEST' : 'CET');
        clock.textContent = value ? hhmm(value.local)+sec+' '+zone : '––:––:––';
        utc.textContent = value ? hhmm(value.utc)+sec+' UTC' : '';
        date.textContent = value ? day.format(value.local) : '';
        status.textContent = labels[key][lang];
        status.dataset.state = key;
        width.textContent = duration ? duration+' ms · '+bit : '';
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
