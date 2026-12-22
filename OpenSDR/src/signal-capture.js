import { language } from './i18n.js';

const column = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    start:['Signalanalyse','Signal analysis','Analyse du signal','Analisi del segnale','Análisis de señal','Signaalanalyse','Analiza sygnału','Análise de sinal'],
    help:[
        'Zeichnet bis zu 20 Sekunden zur Bestimmung der Betriebsart auf. Lokale ZIP-Datei mit I/Q-Daten, Spektrum und Ton, soweit verfügbar. KiwiSDR liefert nur Ton. Kein Upload. Ein zweiter Klick bricht ab.',
        'Records up to 20 seconds to identify the modulation. Local ZIP with IQ, spectrum and audio where available. KiwiSDR supplies audio only. No upload. Click again to cancel.',
        'Enregistre jusqu’à 20 secondes pour identifier la modulation. ZIP local avec données I/Q, spectre et audio si disponible. KiwiSDR fournit uniquement le son. Aucun envoi. Un second clic annule.',
        'Registra fino a 20 secondi per identificare la modulazione. ZIP locale con dati I/Q, spettro e audio se disponibile. KiwiSDR fornisce solo audio. Nessun invio. Secondo clic per annullare.',
        'Graba hasta 20 segundos para identificar la modulación. ZIP local con datos I/Q, espectro y audio si está disponible. KiwiSDR solo proporciona audio. Sin envío. Otro clic cancela.',
        'Neemt tot 20 seconden op om de modulatie te bepalen. Lokale ZIP met I/Q, spectrum en waar mogelijk audio. KiwiSDR levert alleen audio. Geen upload. Nogmaals klikken annuleert.',
        'Nagrywa do 20 sekund w celu identyfikacji modulacji. Lokalny ZIP z danymi I/Q, widmem i dostępnym dźwiękiem. KiwiSDR dostarcza tylko dźwięk. Bez wysyłania. Ponowne kliknięcie anuluje.',
        'Grava até 20 segundos para identificar a modulação. ZIP local com dados I/Q, espectro e áudio quando disponível. KiwiSDR fornece apenas áudio. Sem envio. Outro clique cancela.'
    ],
    cancel:['Abbrechen','Cancel','Annuler','Annulla','Cancelar','Annuleren','Anuluj','Cancelar'],
    stopped:['Zuerst Empfang starten.','Start reception first.','Démarrer la réception.','Avviare la ricezione.','Iniciar la recepción.','Start eerst de ontvangst.','Najpierw włącz odbiór.','Iniciar a receção.'],
    cancelled:['Aufnahme abgebrochen','Recording cancelled','Enregistrement annulé','Registrazione annullata','Grabación cancelada','Opname geannuleerd','Nagrywanie anulowane','Gravação cancelada'],
    failed:['Signalanalyse fehlgeschlagen','Signal analysis failed','Échec de l’analyse','Analisi non riuscita','Error de análisis','Signaalanalyse mislukt','Błąd analizy','Falha na análise'],
    ready:['ZIP für die Analyse im Chat erstellt','ZIP ready for analysis in chat','ZIP prêt pour analyse dans le chat','ZIP pronto per l’analisi nella chat','ZIP listo para analizar en el chat','ZIP klaar voor analyse in de chat','ZIP gotowy do analizy na czacie','ZIP pronto para análise no chat']
};
const label = key => labels[key][column];

function download(zip,name) {
    const link = document.createElement('a');
    link.download = name;
    link.href = URL.createObjectURL(zip);
    document.body.append(link);
    try { link.click(); }
    finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href),60000);
    }
}

export function initSignalCapture({ button, settings, makeWorker, notify, save = download }) {
    let job = null;
    const reset = () => {
        button.textContent = label('start');
        button.dataset.help = label('help');
        button.setAttribute('aria-pressed','false');
    };
    button.dataset.label = label('start');
    reset();
    function failure(reason,config) {
        const causes = { rate:'Ungültige Abtastrate', bandwidth:'Ungültige Bandbreite',
            samples:'Ungültiger I/Q-Block', PCM:'Ungültige Audiodaten',
            Timeout:'Zehn Sekunden ohne Fortschritt', 'Buffer limit':'Aufnahmepuffer voll' };
        const message = (language === 'de' && causes[reason]) || reason || 'Worker';
        const detail = [config.source, config.frequencyHz+' Hz', config.mode,
            config.bandwidthHz+' Hz', config.inputHz+' S/s'].join(' · ');
        notify(label('failed')+' · '+message,true,detail);
    }
    function stop(message,detail) {
        if (!job) return;
        const { timer, worker, config } = job;
        clearTimeout(timer);
        worker.terminate();
        job = null;
        reset();
        if (message === 'failed') failure(detail,config);
        else if (message) notify(label(message));
    }
    function watchdog() {
        clearTimeout(job.timer);
        job.timer = setTimeout(()=>stop('failed','Timeout'),10000);
    }
    function matches() {
        const current = settings(), config = job.config;
        if (current && current.frequencyHz === config.frequencyHz && current.source === config.source &&
            current.mode === config.mode && current.bandwidthHz === config.bandwidthHz && current.inputHz === config.inputHz) return true;
        stop('cancelled');
        return false;
    }
    function start() {
        if (job) return stop('cancelled');
        const options = settings();
        if (!options) return notify(label('stopped'));
        const config = { ...options, utc:new Date().toISOString() };
        try {
            const worker = makeWorker();
            job = { worker, config, queued:0, progress:0 };
            button.textContent = '■ 0 %';
            button.dataset.help = label('cancel');
            button.setAttribute('aria-pressed','true');
            worker.onmessage = ({ data }) => {
                if (job?.worker !== worker) return;
                if (data.error) return stop('failed',data.error);
                if (data.zip) {
                    const name = 'OpenSDR-'+config.frequencyHz+'Hz-'+config.utc.slice(0,19).replace(/[-:]/g,'')+'Z.zip';
                    stop();
                    try { save(data.zip,name); notify(label('ready')); }
                    catch (error) { failure(error.message,config); }
                    return;
                }
                job.queued -= data.bytes;
                const progress = Math.floor(data.received/data.total*100);
                if (progress === job.progress) return;
                watchdog();
                job.progress = progress;
                button.textContent = progress === 100 ? 'ZIP …' : '■ '+progress+' %';
            };
            worker.onerror = event => {
                if (worker === job?.worker) stop('failed',event.message || 'Worker');
            };
            worker.onmessageerror = () => {
                if (worker === job?.worker) stop('failed','DataCloneError');
            };
            worker.postMessage({ config });
            watchdog();
        } catch (error) { stop(); failure(error.message,config); }
    }
    // Empfangspuffer sind auch bei aktiver Aufnahme Eigentum des Empfaengers.
    // Bei Rueckstau abbrechen, statt Pakete zu ueberspringen oder USB zu blockieren.
    function send(first,second,audio,gap) {
        if (job.progress === 100 || !first?.length) return;
        if (job.queued + first.byteLength > 16*1024*1024) return stop('failed','Buffer limit');
        try {
            const I = first.slice(), Q = second?.slice();
            job.queued += I.byteLength;
            job.worker.postMessage(audio ? {audio:I} : {I,Q,gap}, Q ? [I.buffer,Q.buffer] : [I.buffer]);
        } catch (error) { stop('failed',error.message); }
    }
    button.addEventListener('click',start);
    return {
        get active() { return Boolean(job); },
        cancel() { stop('cancelled'); },
        iq(block) {
            if (!job || job.config.source === 'kiwi' || !matches() || block.frequency !== job.config.frequencyHz) return;
            const gaps = block.data?.rspGaps;
            const gap = job.gaps != null && gaps > job.gaps;
            job.gaps = gaps;
            send(block.I,block.Q,false,gap);
        },
        audio(samples) {
            if (job && job.config.source !== 'kiwi' && matches()) send(samples,null,true);
        },
        kiwi(samples,gap) {
            if (job && job.config.source === 'kiwi' && matches()) send(samples,null,false,gap);
        }
    };
}
