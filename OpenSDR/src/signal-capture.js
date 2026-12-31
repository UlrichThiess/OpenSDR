import { language, locale } from './i18n.js';

const column = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    start:['Signalanalyse','Signal analysis','Analyse du signal','Analisi del segnale','Análisis de señal','Signaalanalyse','Analiza sygnału','Análise de sinal'],
    help:[
        'Zeichnet bis zu 20 Sekunden zur Bestimmung der Betriebsart auf. Erkennt STANAG 4285 und prüft auf Überhorizontradar (OTHR). Bei Zweiton-FSK werden Baudrate und Shift gemessen. Lokale ZIP-Datei mit I/Q-Daten, Spektrum und Ton, soweit verfügbar. KiwiSDR liefert nur Ton. Kein Upload. Ein zweiter Klick speichert die bisherige Aufnahme. Der Empfang läuft weiter.',
        'Records up to 20 seconds to identify the modulation. Detects STANAG 4285 and checks for over-the-horizon radar (OTHR). Measures baud rate and shift for two-tone FSK. Local ZIP with IQ, spectrum and audio where available. KiwiSDR supplies audio only. No upload. Click again to save the recording so far. Reception continues.',
        'Enregistre jusqu’à 20 secondes pour identifier la modulation. Détecte le STANAG 4285 et recherche les signaux de radar transhorizon (OTHR). Mesure la vitesse en bauds et l’écart de fréquence en FSK à deux tons. ZIP local avec données I/Q, spectre et audio si disponible. KiwiSDR fournit uniquement le son. Aucun envoi. Un second clic sauvegarde la partie déjà enregistrée. La réception continue.',
        'Registra fino a 20 secondi per identificare la modulazione. Riconosce STANAG 4285 e cerca segnali radar oltre l’orizzonte (OTHR). Misura la velocità in baud e lo shift per FSK a due toni. ZIP locale con dati I/Q, spettro e audio se disponibile. KiwiSDR fornisce solo audio. Nessun invio. Un secondo clic salva quanto registrato finora. La ricezione continua.',
        'Graba hasta 20 segundos para identificar la modulación. Detecta STANAG 4285 y busca señales de radar transhorizonte (OTHR). Mide los baudios y la separación de frecuencias en FSK de dos tonos. ZIP local con datos I/Q, espectro y audio si está disponible. KiwiSDR solo proporciona audio. Sin envío. Otro clic guarda lo grabado hasta ese momento. La recepción continúa.',
        'Neemt tot 20 seconden op om de modulatie te bepalen. Herkent STANAG 4285 en controleert op over-de-horizonradar (OTHR). Meet de baudrate en de shift bij tweetonige FSK. Lokale ZIP met I/Q, spectrum en waar mogelijk audio. KiwiSDR levert alleen audio. Geen upload. Nogmaals klikken slaat de opname tot nu toe op. De ontvangst gaat door.',
        'Nagrywa do 20 sekund w celu identyfikacji modulacji. Rozpoznaje STANAG 4285 i szuka sygnałów radaru pozahoryzontalnego (OTHR). Dla dwutonowej FSK mierzy szybkość w bodach i odstęp między częstotliwościami. Lokalny ZIP z danymi I/Q, widmem i dostępnym dźwiękiem. KiwiSDR dostarcza tylko dźwięk. Bez wysyłania. Ponowne kliknięcie zapisuje dotychczasowe nagranie. Odbiór trwa nadal.',
        'Grava até 20 segundos para identificar a modulação. Deteta STANAG 4285 e procura sinais de radar além do horizonte (OTHR). Mede a taxa em baud e o desvio de frequência em FSK de dois tons. ZIP local com dados I/Q, espectro e áudio quando disponível. KiwiSDR fornece apenas áudio. Sem envio. Outro clique guarda o que já foi gravado. A receção continua.'
    ],
    last:['Letzte Analyse','Last analysis','Dernière analyse','Ultima analisi','Último análisis','Laatste analyse','Ostatnia analiza','Última análise'],
    radar:['Mögliches Überhorizontradar','Possible over-the-horizon radar','Radar transhorizon possible','Possibile radar oltre l’orizzonte','Posible radar transhorizonte','Mogelijk over-de-horizonradar','Możliwy radar pozahoryzontalny','Possível radar além do horizonte'],
    pulses:['Impulse','Pulses','Impulsions','Impulsi','Pulsos','Pulsen','Impulsy','Pulsos'],
    sweeps:['Sweeps','Sweeps','Balayages','Scansioni','Barridos','Sweeps','Przemiatania','Varrimentos'],
    period:['Periode','Period','Période','Periodo','Período','Periode','Okres','Período'],
    pulseWidth:['Impulsdauer','Pulse width','Durée d’impulsion','Durata impulso','Duración del pulso','Pulsduur','Czas impulsu','Duração do pulso'],
    frames:['Rahmen','Frames','Trames','Trame','Tramas','Frames','Ramki','Tramas'],
    shift:['Shift','Shift','Écart','Shift','Desplazamiento','Shift','Przesunięcie','Desvio'],
    finish:['Aufnahme stoppen und ZIP speichern. Der Empfang läuft weiter.','Stop recording and save the ZIP. Reception continues.','Arrêter l’enregistrement et sauvegarder le ZIP. La réception continue.','Interrompi la registrazione e salva lo ZIP. La ricezione continua.','Detener la grabación y guardar el ZIP. La recepción continúa.','Opname stoppen en ZIP opslaan. De ontvangst gaat door.','Zatrzymaj nagrywanie i zapisz ZIP. Odbiór trwa nadal.','Parar a gravação e guardar o ZIP. A receção continua.'],
    empty:['Noch keine Signaldaten für die Aufnahme empfangen.','No signal data received yet.','Aucune donnée de signal reçue.','Nessun dato del segnale ancora ricevuto.','Aún no se han recibido datos de señal.','Nog geen signaalgegevens ontvangen.','Nie odebrano jeszcze danych sygnału.','Ainda não foram recebidos dados do sinal.'],
    stopped:['Zuerst Empfang starten.','Start reception first.','Démarrer la réception.','Avviare la ricezione.','Iniciar la recepción.','Start eerst de ontvangst.','Najpierw włącz odbiór.','Iniciar a receção.'],
    cancelled:['Aufnahme abgebrochen','Recording cancelled','Enregistrement annulé','Registrazione annullata','Grabación cancelada','Opname geannuleerd','Nagrywanie anulowane','Gravação cancelada'],
    failed:['Signalanalyse fehlgeschlagen','Signal analysis failed','Échec de l’analyse','Analisi non riuscita','Error de análisis','Signaalanalyse mislukt','Błąd analizy','Falha na análise'],
    ready:['ZIP erstellt.','ZIP created.','ZIP créé.','ZIP creato.','ZIP creado.','ZIP gemaakt.','Utworzono ZIP.','ZIP criado.'],
    download:['Herunterladen','Download','Télécharger','Scarica','Descargar','Downloaden','Pobierz','Transferir']
};
const label = key => labels[key][column];

function download(zip,name) {
    const link = document.createElement('a');
    link.download = name;
    link.textContent = label('download');
    link.href = URL.createObjectURL(zip);
    document.body.append(link);
    try { link.click(); }
    finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href),60000);
    }
    return link;
}

export function initSignalCapture({ button, settings, makeWorker, notify, save = download }) {
    let job = null, lastAnalysis = '';
    const recording = () => Boolean(job && !job.finishing);
    const reset = () => {
        button.disabled = false;
        button.textContent = label('start');
        button.dataset.help = lastAnalysis+label('help');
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
    function packing() {
        job.finishing = true;
        button.textContent = 'ZIP …';
        button.dataset.help = '';
        button.disabled = true;
        watchdog();
    }
    function finish() {
        if (!recording()) return;
        // Die Stoppnachricht folgt allen bereits gesendeten Datenpaketen.
        try {
            job.worker.postMessage({ finish:true });
            packing();
        } catch (error) { stop('failed',error.message); }
    }
    function start() {
        if (job) return finish();
        const options = settings();
        if (!options) return notify(label('stopped'));
        const config = { ...options, utc:new Date().toISOString() };
        try {
            const worker = makeWorker();
            job = { worker, config, queued:0, progress:0, finishing:false };
            button.textContent = '■ 0 %';
            button.dataset.help = label('finish');
            button.setAttribute('aria-pressed','true');
            worker.onmessage = ({ data }) => {
                if (job?.worker !== worker) return;
                if (data.error) return stop('failed',data.error);
                if (data.empty) return stop('empty');
                if (data.zip) {
                    const name = 'OpenSDR-'+config.frequencyHz+'Hz-'+config.utc.slice(0,19).replace(/[-:]/g,'')+'Z.zip';
                    const { fsk, stanag4285, othr } = data;
                    let result = '';
                    lastAnalysis = '';
                    if (stanag4285 || fsk || othr) {
                        const number = new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format;
                        let detail;
                        if (stanag4285) {
                            const {format,modulation,baud,input,matchedFrames,frameMs} = stanag4285;
                            result = format+' · '+modulation+' · '+number(baud)+' Bd';
                            detail = (input==='iq.wav' ? 'I/Q' : 'Audio')+' · '+label('frames')+' · '+
                                number(matchedFrames)+' × '+number(frameMs)+' ms';
                        } else if (othr) {
                            result = label('radar')+' · '+number(othr.repetitionHz)+' Hz';
                            detail = 'OTHR'+(othr.candidate ? ' · '+othr.candidate+'?' : '')+' · '+
                                (othr.input==='iq.wav' ? 'I/Q' : 'Audio')+'\n'+
                                label(othr.pattern==='pulse' ? 'pulses' : 'sweeps')+' '+number(othr.count)+
                                ' · '+label('period')+' '+number(othr.periodMs)+' ms';
                            if (othr.pulseMs) detail += '\n'+label('pulseWidth')+' '+number(othr.pulseMs)+' ms';
                            if (othr.sweepSpanHz) detail += '\nΔf '+number(othr.sweepSpanHz)+' Hz '+(othr.direction==='up' ? '↗' : '↘');
                        } else {
                            result = 'FSK · '+number(fsk.baud)+' Bd · '+label('shift')+' '+number(fsk.shiftHz)+' Hz';
                            const axis = fsk.input==='iq.wav' ? 'I/Q Δf' : 'Audio';
                            detail = axis+' · '+fsk.tonesHz.map(number).join(' / ')+' Hz';
                        }
                        lastAnalysis = label('last')+' · '+number(config.frequencyHz)+' Hz\n'+result+'\n'+detail+'\n\n';
                    }
                    stop();
                    try {
                        // Browser koennen automatische Downloads ohne Fehler unterdruecken.
                        const link = save(data.zip,name);
                        if (link && notify.withLink) notify.withLink(result || label('ready'),link);
                        else notify(result ? result+' · '+label('ready') : label('ready'));
                    } catch (error) { failure(error.message,config); }
                    return;
                }
                if (job.finishing) return;
                if (data.received === data.total) return packing();
                job.queued -= data.bytes;
                const progress = Math.floor(data.received/data.total*100);
                if (progress === job.progress) return;
                watchdog();
                job.progress = progress;
                button.textContent = '■ '+progress+' %';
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
        if (!first?.length) return;
        if (job.queued + first.byteLength > 16*1024*1024) return stop('failed','Buffer limit');
        try {
            const I = first.slice(), Q = second?.slice();
            job.queued += I.byteLength;
            job.worker.postMessage(audio ? {audio:I} : {I,Q,gap}, Q ? [I.buffer,Q.buffer] : [I.buffer]);
        } catch (error) { stop('failed',error.message); }
    }
    button.addEventListener('click',start);
    return {
        get active() { return recording(); },
        finish,
        cancel() { if (recording()) stop('cancelled'); },
        iq(block) {
            if (!recording() || job.config.source === 'kiwi' || !matches() || block.frequency !== job.config.frequencyHz) return;
            const gaps = block.data?.rspGaps;
            const gap = job.gaps != null && gaps > job.gaps;
            job.gaps = gaps;
            send(block.I,block.Q,false,gap);
        },
        audio(samples) {
            if (recording() && job.config.source !== 'kiwi' && matches()) send(samples,null,true);
        },
        kiwi(samples,gap) {
            if (recording() && job.config.source === 'kiwi' && matches()) send(samples,null,false,gap);
        }
    };
}
