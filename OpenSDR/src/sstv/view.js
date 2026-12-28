import { language } from '../i18n.js';
import { sstvScheme, sstvTolerance } from './channels.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    quality:['SSTV-Synchronqualität','SSTV sync quality','Qualité de synchronisation SSTV','Qualità di sincronizzazione SSTV','Calidad de sincronización SSTV','SSTV-synchronisatiekwaliteit','Jakość synchronizacji SSTV','Qualidade de sincronização SSTV'],
    qualityHelp:[
        'Der Balken zeigt, wie deutlich der 1200-Hz-Synchronimpuls im erwarteten Zeilentakt messbar ist. Der Wert wird über mehrere Zeilen geglättet.',
        'The bar measures the strength of the 1200 Hz sync pulse at the expected line timing, averaged over several lines.',
        'La barre indique la netteté de l’impulsion de synchronisation à 1200 Hz au rythme attendu des lignes. La mesure est lissée sur plusieurs lignes.',
        'La barra indica la nitidezza dell’impulso di sincronizzazione a 1200 Hz al ritmo previsto delle righe, con una media su più righe.',
        'La barra indica la intensidad del pulso de sincronización de 1200 Hz al ritmo previsto de las líneas. El valor se promedia entre varias líneas.',
        'De balk toont hoe duidelijk de synchronisatiepuls van 1200 Hz in het verwachte lijnritme wordt gemeten. Het is een gemiddelde over meerdere lijnen.',
        'Pasek wskazuje wyrazistość impulsu synchronizacji 1200 Hz w oczekiwanym rytmie linii. Wynik jest uśredniany dla kilku linii.',
        'A barra indica a intensidade do impulso de sincronização de 1200 Hz ao ritmo previsto das linhas. O valor é a média de várias linhas.'
    ],
    waiting:['Warte auf SSTV-Signal','Waiting for SSTV','En attente SSTV','In attesa di SSTV','Esperando SSTV','Wachten op SSTV','Oczekiwanie na SSTV','A aguardar SSTV'],
    stopped:['Angehalten','Stopped','Arrêté','Fermo','Detenido','Gestopt','Zatrzymano','Parado'],
    error:['Decoder gestoppt','Decoder stopped','Décodeur arrêté','Decoder fermo','Decodificador detenido','Decoder gestopt','Dekoder zatrzymany','Descodificador parado'],
    partial:['Teilbild','Partial image','Image partielle','Immagine parziale','Imagen parcial','Deelbeeld','Część obrazu','Imagem parcial'],
    complete:['Bild vollständig','Image complete','Image complète','Immagine completa','Imagen completa','Beeld compleet','Pełny obraz','Imagem completa'],
    unknown:['Unbekanntes Format','Unknown format','Format inconnu','Formato sconosciuto','Formato desconocido','Onbekend formaat','Nieznany format','Formato desconhecido'],
    saveError:['PNG-Export fehlgeschlagen','PNG export failed','Échec de l’export PNG','Esportazione PNG non riuscita','Error al exportar PNG','PNG-export mislukt','Błąd eksportu PNG','Falha na exportação PNG'],
    autosave:['Autospeichern','Autosave','Enregistrement auto','Salvataggio automatico','Guardado automático','Automatisch opslaan','Autozapis','Guardar automaticamente'],
    autoHelp:[
        'Bei erkanntem Bildende werden auch Teilbilder gespeichert. Der Decoder wartet kurz auf eine CW- oder FSK-Kennung und ergänzt das erkannte Rufzeichen im Dateinamen. PNG speichert sofort.',
        'Saves partial images too when the end signal is detected. Waits briefly for a CW or FSK ID and includes the call sign in the PNG filename when available. PNG saves immediately.',
        'Enregistre aussi les images partielles si le signal de fin est détecté. Attend brièvement l’identification CW ou FSK et ajoute si possible l’indicatif au nom du fichier PNG. Le bouton PNG enregistre immédiatement.',
        'Salva anche le immagini parziali se rileva il segnale di fine. Attende brevemente l’identificazione CW o FSK e aggiunge il nominativo al nome del file PNG se disponibile. PNG salva subito.',
        'Guarda también las imágenes parciales al detectar la señal de fin. Espera brevemente la identificación CW o FSK y añade el indicativo al nombre del archivo PNG si está disponible. PNG guarda de inmediato.',
        'Slaat ook gedeeltelijke beelden op als het eindsignaal is herkend. Wacht kort op een CW- of FSK-identificatie en neemt de roepnaam zo mogelijk op in de PNG-bestandsnaam. PNG slaat meteen op.',
        'Po wykryciu sygnału końca zapisuje również niepełne obrazy. Krótko czeka na identyfikację CW lub FSK i w miarę możliwości dodaje znak wywoławczy do nazwy pliku PNG. Przycisk PNG zapisuje od razu.',
        'Guarda também imagens parciais ao detetar o sinal de fim. Aguarda brevemente a identificação CW ou FSK e inclui o indicativo no nome do ficheiro PNG quando disponível. PNG guarda imediatamente.'
    ],
    save:['Bild als PNG speichern','Save image as PNG','Enregistrer en PNG','Salva come PNG','Guardar como PNG','Opslaan als PNG','Zapisz jako PNG','Guardar como PNG']
};
const text = key => labels[key][lang];

export function initSstv({$, makeWorker, reveal}) {
    const canvas = $('sstv-image'), ctx = canvas.getContext('2d');
    const caption = $('sstv-caption'), status = $('sstv-status'), info = $('sstv-info'), save = $('sstv-save');
    const autosave = $('sstv-autosave');
    $('sstv-auto-label').textContent = text('autosave');
    autosave.dataset.help = $('sstv-auto-label').dataset.help = text('autoHelp');
    const meter = $('sstv-quality');
    meter.setAttribute('aria-label',text('quality'));
    meter.dataset.help = text('qualityHelp');
    let running = false, retrying = false, worker, rate, gaps, hz, source, image, scheme, expiry;
    let audioMs = 0, workerStart = 0, lastBlock;
    function quality(value=0) {
        clearTimeout(expiry);
        meter.textContent = value+' %';
        meter.setAttribute('aria-valuenow',String(value));
        meter.style.setProperty('--rate-fill',value+'%');
        if (value) expiry = setTimeout(()=>quality(),2500);
    }
    save.dataset.help = text('save');
    save.setAttribute('aria-label',text('save'));
    save.addEventListener('click',download);
    function download() {
        if (!image || save.disabled) return;
        image.pendingSave = false;
        const suffix = image.call ? '-'+image.call.replace(/[^A-Z0-9]/g,'-') : '';
        const name = 'OpenSDR-SSTV-'+(image.endHz ?? hz)+'Hz-'+image.stamp+suffix+'.png';
        canvas.toBlob(blob => {
            if (!blob) { status.textContent = text('saveError'); return; }
            const link = document.createElement('a');
            link.download = name;
            link.href = URL.createObjectURL(blob);
            document.body.append(link);
            try { link.click(); }
            finally {
                link.remove();
                setTimeout(() => URL.revokeObjectURL(link.href),60000);
            }
        },'image/png');
    }

    function lineStatus(row, note) {
        // Ziffernleerzeichen halten Schraegstrich und Status an festen Positionen.
        return String(row).padStart(3,'\u2007')+' / '+image.height+(note ? ' · '+note : '');
    }

    // Vor jedem Bild- oder Empfaengerwechsel noch den alten Canvas sichern.
    function finishId(data) {
        if (!image) return;
        if (!image.waiting && !(data?.call && !image.finished && image.next)) return;
        // Auch beim spaeten Einstieg belegt eine Kennung das Ende des Teilbilds.
        if (!image.finished) {
            image.pendingSave = autosave.checked;
            image.finished = true;
            image.endHz = hz;
            image.summary = lineStatus(image.next,text('partial'));
        }
        clearTimeout(image.timer);
        image.waiting = false;
        image.call = data?.call;
        status.textContent = image.summary+(image.call ? ' · '+data.encoding+' '+image.call : '');
        if (image.pendingSave && autosave.checked) download();
    }
    function stopWorker() {
        finishId();
        quality();
        worker?.terminate();
        worker = gaps = undefined;
    }
    function reset() {
        image = null;
        caption.textContent = '';
        info.textContent = scheme || '';
        canvas.hidden = save.disabled = true;
        status.textContent = text(running ? 'waiting' : 'stopped');
    }
    function blackRows(row,count) {
        if (!image || !(count>0)) return;
        ctx.fillStyle = '#000';
        ctx.fillRect(0,row,image.width,count);
    }
    function syncLost(next = image?.next || 0) {
        if (!image || image.finished) return;
        image.progress = Math.min(image.height,Math.max(image.progress || 0,next));
        status.textContent = lineStatus(image.progress,'Sync ?');
    }
    function waitForId() {
        image.finished = true;
        image.endHz = hz;
        image.pendingSave = autosave.checked && !save.disabled;
        image.waiting = true;
        image.summary = status.textContent;
        status.textContent += ' · ID …';
        // Der Decoder wartet drei Sekunden auf die Kennung. Reserve fuer
        // gepuffertes Audio und den Fall, dass der Audiostrom stehen bleibt.
        image.timer = setTimeout(()=>finishId(),3500);
    }
    function display(data) {
        if (data.type === 'end') {
            if (!image?.next || image.finished) return;
            // Die provisorisch weitergezaehlten Sync-Luecken sind keine Bildzeilen.
            image.partial = true;
            status.textContent = lineStatus(image.next,text('partial'));
            quality();
            return waitForId();
        }
        if (data.type === 'id') return finishId(data);
        if (data.type === 'id-active') {
            if (image?.waiting) {
                clearTimeout(image.timer);
                image.timer = setTimeout(()=>finishId(),20000);
            }
            return;
        }
        if (data.type === 'start' || data.type === 'unknown') finishId();
        if (data.type === 'quality') {
            if (data.next!=null) syncLost(data.next);
            quality(data.quality);
            return;
        }
        if (data.type !== 'rows') quality();
        if (data.type === 'unknown') {
            if (image) image.finished = true;
            status.textContent = text('unknown')+' · VIS '+data.vis;
            return;
        }
        if (data.type === 'lost' || data.type === 'gap') {
            if (!image || image.finished) return;
            const row = Math.max(image.next || 0,data.row);
            const next = Math.min(data.row+data.count,image.height);
            blackRows(row,next-row);
            image.partial = true;
            syncLost(next);
            if (next>=image.height) waitForId();
            return;
        }
        if (data.type === 'resume') {
            if (!image || image.finished || image.vis!==data.vis || data.row<image.next) return;
            blackRows(image.next,data.row-image.next);
            image.next = data.row;
            image.partial = true;
            image.progress = Math.max(image.progress || 0,data.row);
            status.textContent = lineStatus(image.progress,text('partial'));
        } else if (data.type === 'start') {
            image = {...data,hz,stamp:new Date().toISOString().slice(0,19).replace(/[-:]/g,'')+'Z'};
            canvas.width = data.width;
            canvas.height = data.height;
            ctx.fillStyle = '#09121d';
            ctx.fillRect(0,0,data.width,data.height);
            canvas.hidden = false;
            save.disabled = true;
            caption.textContent = data.name;
            status.textContent = lineStatus(0);
        } else if (data.type === 'rows' && image && !image.finished) {
            retrying = false;
            const lines = new ImageData(data.pixels, image.width);
            image.next = data.row+lines.height;
            image.nextSyncMs = workerStart+data.nextSyncMs;
            image.progress = Math.max(image.progress || 0,image.next);
            image.periodMs = data.periodMs;
            image.offset = data.offset;
            quality(data.quality);
            ctx.putImageData(lines,0,data.row);
            save.disabled = false;
            status.textContent = lineStatus(image.progress,image.partial ? text('partial') : data.complete ? text('complete') : '');
            if (image.next>=image.height) waitForId();
        }
        if (image) {
            info.textContent = scheme+' · '+image.width+'\u00a0×\u00a0'+image.height+' · '+
                (data.offset>0 ? '+' : '')+data.offset+'\u00a0Hz';
        }
    }
    function failed(error) {
        console.error('SSTV',error);
        stopWorker();
        // Bei einem einmaligen Workerfehler am letzten Bildstand ansetzen.
        // Falls der Neustart selbst scheitert, keine Endlosschleife erzeugen.
        running = !retrying && !!image?.next && !image.finished;
        retrying = true;
        if (running) syncLost();
        else status.textContent = text('error');
    }
    reset();
    return {
        sync(state, receiver, receiving=state.playing) {
            const selected = state.mode==='SSTV', active = selected && receiving;
            const changed = selected && (state.hz!==hz || source!==receiver);
            if (running===active && !changed) return;
            // Kleine Korrekturen am Abstimmknopf duerfen das Bild nicht loeschen.
            // Die Toleranz gilt ab Bildanfang, nicht je Mausradschritt.
            if (running && active && image && source===receiver &&
                Math.abs(state.hz-image.hz)<=sstvTolerance && scheme===sstvScheme(state.hz).replace('NBFM','FM')) {
                const shift = scheme==='USB' ? hz-state.hz : scheme==='LSB' ? state.hz-hz : 0;
                hz = state.hz;
                if (shift && worker) worker.postMessage({shift});
                return;
            }
            stopWorker();
            const opening = !running && active;
            retrying = false;
            running = active;
            if (selected) {
                hz = state.hz;
                source = receiver;
                scheme = sstvScheme(hz).replace('NBFM','FM');
            }
            if (changed || (active && !image)) reset();
            else status.textContent = text(active ? 'waiting' : 'stopped');
            if (opening) reveal();
        },
        receive(samples, sampleRate, gapCount) {
            if (!running || !samples?.length) return;
            const gap = typeof gapCount==='boolean' ? gapCount : gaps!=null && gapCount>gaps;
            const duration = 1000*samples.length/sampleRate;
            const now = performance.now();
            // Der Audiotakt bleibt ueber Workerwechsel hinweg erhalten.
            // Bei gemeldetem Paketverlust fehlt auch Zeit im Audiostrom.
            if (gap && lastBlock!=null) audioMs += Math.max(0,now-lastBlock-duration);
            lastBlock = now;
            if (gap || rate!==sampleRate) {
                stopWorker();
                syncLost();
            }
            gaps = gapCount;
            rate = sampleRate;
            try {
                let interrupted;
                if (!worker) {
                    workerStart = audioMs;
                    if (image?.next && !image.finished) {
                        interrupted = {vis:image.vis,row:image.next};
                        if (Number.isFinite(image.nextSyncMs)) {
                            interrupted.nextSyncMs = image.nextSyncMs-workerStart;
                            interrupted.periodMs = image.periodMs;
                            interrupted.offset = image.offset;
                        }
                    }
                    const current = worker = makeWorker();
                    current.onmessage = ({data}) => { if (worker===current) display(data); };
                    current.onerror = current.onmessageerror = e => { if (worker===current) failed(e); };
                }
                audioMs += duration;
                const copy = new Float32Array(samples);
                worker.postMessage({samples:copy,rate,interrupted},[copy.buffer]);
            } catch (error) { failed(error); }
        }
    };
}
