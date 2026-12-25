import { DgnssDecoder } from './decoder.js';
import { language, locale, t } from '../i18n.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    stopped:['Angehalten','Stopped','Arrêté','Fermo','Detenido','Gestopt','Zatrzymany','Parado'],
    waiting:['Suche RTCM 2','Searching for RTCM 2','Recherche RTCM 2','Ricerca RTCM 2','Buscando RTCM 2','Zoeken naar RTCM 2','Szukam RTCM 2','A procurar RTCM 2'],
    lost:['Signal unterbrochen','Signal interrupted','Signal interrompu','Segnale interrotto','Señal interrumpida','Signaal onderbroken','Sygnał przerwany','Sinal interrompido'],
    locked:['Synchron','Synchronized','Synchronisé','Sincronizzato','Sincronizado','Synchroon','Zsynchronizowano','Sincronizado'],
    parity:['Paritätsfehler','Parity error','Erreur de parité','Errore di parità','Error de paridad','Pariteitsfout','Błąd parzystości','Erro de paridade'],
    header:['Kopffehler','Header error','En-tête incorrect','Intestazione errata','Cabecera incorrecta','Kopfout','Błąd nagłówka','Cabeçalho inválido'],
    length:['Längenfehler','Length error','Longueur incorrecte','Lunghezza errata','Longitud incorrecta','Lengtefout','Błąd długości','Comprimento inválido'],
    type:['Typ','Type','Type','Tipo','Tipo','Type','Typ','Tipo'],
    errors:['Fehler','Errors','Erreurs','Errori','Errores','Fouten','Błędy','Erros'],
    gaps:['Lücken','Gaps','Lacunes','Lacune','Saltos','Hiaten','Luki','Lacunas'],
    quality:['DGNSS-Signalqualität','DGNSS signal quality','Qualité du signal DGNSS','Qualità del segnale DGNSS','Calidad de la señal DGNSS','DGNSS-signaalkwaliteit','Jakość sygnału DGNSS','Qualidade do sinal DGNSS'],
    help:[
        'MSK-Tontrennung und Anteil gültiger RTCM-Telegramme unter den letzten 16 Prüfungen. Die ID stammt aus dem Telegramm. Keine Navigationsfreigabe.',
        'MSK tone separation and valid RTCM frames over the last 16 checks. ID from the frame. Not for navigation.',
        'Séparation MSK et proportion de trames RTCM valides sur 16 contrôles. ID reçu. Hors navigation.',
        'Separazione MSK e percentuale di messaggi RTCM validi negli ultimi 16 controlli. ID ricevuto. Non per la navigazione.',
        'Separación MSK y tramas RTCM válidas en las últimas 16 comprobaciones. ID recibido. No apto para navegación.',
        'MSK-toonscheiding en geldige RTCM-berichten bij de laatste 16 controles. Ontvangen ID. Niet voor navigatie.',
        'Separacja tonów MSK i udział poprawnych ramek RTCM w ostatnich 16 kontrolach. ID z ramki. Nie do nawigacji.',
        'Separação MSK e proporção de tramas RTCM válidas nas últimas 16 verificações. ID recebido. Não usar para navegação.'
    ]
};
const label = key => labels[key][lang];
const number = (v, digits) => v.toLocaleString(locale,{minimumFractionDigits:digits,maximumFractionDigits:digits});

function details(frame) {
    if (frame.corrections) {
        const system = frame.type < 31 ? 'GPS' : 'GLONASS';
        return [system+' · PRC (m) · RRC (m/s) · UDRE · '+(system==='GPS'?'IOD':'Tb'),
            ...frame.corrections.map(c => [
                String(c.satellite).padStart(2,'0'), c.prc === null ? '⚠ —' : number(c.prc,2),
                c.rrc === null ? '—' : number(c.rrc,3), c.udre, c.iod ?? c.tb
            ].join(' · '))].join('\n');
    }
    if (frame.ecef) return frame.ecef.map((n,i)=>'ECEF '+'XYZ'[i]+'  '+number(n,2)+' m').join('\n');
    if (frame.fill) return 'RTCM · FILL';
    return frame.text ?? frame.words.map(w=>w.toString(16).padStart(6,'0')).join(' ');
}

export function initDgnss({$,reveal}) {
    const meter = $('dgnss-quality'), caption = $('dgnss-caption'), status = $('dgnss-status');
    const station = $('dgnss-station'), types = $('dgnss-types'), data = $('dgnss-data'), stats = $('dgnss-stats');
    meter.setAttribute('aria-label',label('quality'));
    meter.dataset.help = label('help');
    let running, source, hz, sampleRate, gaps, decoder, expiry;
    let good, errors, skipped, previous, recent, counts;

    function display(key) {
        status.dataset.state = key;
        status.textContent = label(key);
        stats.textContent = 'OK '+good+' · '+label('errors')+' '+errors+' · '+label('gaps')+' '+skipped;
        const quality = recent.length ? Math.round(100*recent.reduce((a,b)=>a+b,0)/recent.length) : 0;
        meter.textContent = quality+' %';
        meter.setAttribute('aria-valuenow',String(quality));
        meter.style.setProperty('--rate-fill',quality+'%');
        meter.dataset.helpDetail = status.textContent+' · '+stats.textContent;
    }

    function reset(key) {
        clearTimeout(expiry);
        decoder = gaps = previous = undefined;
        recent = [];
        counts = new Map();
        good = errors = skipped = 0;
        caption.textContent = source === 'demo' ? t('Testsignal') : 'MSK';
        station.textContent = types.textContent = data.textContent = '';
        display(key);
    }

    function report(frame) {
        if (frame.error) {
            if (previous && frame.rate !== previous.rate) return;
            errors++;
            recent.push(0);
        } else {
            if (previous && previous.id === frame.id && previous.rate === frame.rate) {
                if ((previous.sequence+1)%8 !== frame.sequence) skipped++;
            } else {
                counts.clear();
                recent = [];
            }
            previous = frame;
            good++;
            recent.push(frame.contrast);
            const id = String(frame.id).padStart(3,'0');
            caption.textContent = source === 'demo' ? t('Testsignal') : frame.rate+' bit/s';
            station.textContent = 'ID '+id+' · '+label('type')+' '+frame.type+' · SEQ '+frame.sequence+' · H '+frame.health;
            if (source === 'demo') station.textContent += ' · '+frame.rate+' bit/s';
            counts.set(frame.type,(counts.get(frame.type)||0)+1);
            types.textContent = 'RTCM 2 · '+Array.from(counts,([type,n])=>label('type')+' '+type+' × '+n).join(' · ');
            data.textContent = details(frame);
            // 33 Woerter dauern bei 100 bit/s bis zu 9,9 Sekunden.
            clearTimeout(expiry);
            expiry = setTimeout(()=>reset('lost'),990000/frame.rate+1500);
        }
        if (recent.length>16) recent.shift();
        display(frame.error || 'locked');
    }

    reset('stopped');
    return {
        sync(state,nextSource,playing=state.playing) {
            const active = playing && state.mode==='DGNSS';
            if (running === active && hz === state.hz && source === nextSource) return;
            const opening = active && !running;
            running = active;
            source = nextSource;
            hz = state.hz;
            reset(active ? 'waiting' : 'stopped');
            if (opening) reveal();
        },
        receive(samples,rate,gapCount) {
            if (!running || !samples?.length) return;
            const gap = typeof gapCount==='boolean' ? gapCount : gaps!=null && gapCount>gaps;
            if (gap || (decoder && sampleRate!==rate)) reset('lost');
            gaps = gapCount;
            sampleRate = rate;
            decoder ??= new DgnssDecoder(rate,report);
            decoder.push(samples);
        }
    };
}
