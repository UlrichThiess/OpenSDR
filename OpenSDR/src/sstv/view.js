import { language } from '../i18n.js';
import { sstvScheme } from './channels.js';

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
    lost:['Synchronisation verloren','Sync lost','Synchronisation perdue','Sincronismo perso','Sincronía perdida','Synchronisatie verloren','Brak synchronizacji','Sincronização perdida'],
    error:['Decoder gestoppt','Decoder stopped','Décodeur arrêté','Decoder fermo','Decodificador detenido','Decoder gestopt','Dekoder zatrzymany','Descodificador parado'],
    partial:['Teilbild','Partial image','Image partielle','Immagine parziale','Imagen parcial','Deelbeeld','Część obrazu','Imagem parcial'],
    complete:['Bild vollständig','Image complete','Image complète','Immagine completa','Imagen completa','Beeld compleet','Pełny obraz','Imagem completa'],
    unknown:['Unbekanntes Format','Unknown format','Format inconnu','Formato sconosciuto','Formato desconocido','Onbekend formaat','Nieznany format','Formato desconhecido'],
    saveError:['PNG-Export fehlgeschlagen','PNG export failed','Échec de l’export PNG','Esportazione PNG non riuscita','Error al exportar PNG','PNG-export mislukt','Błąd eksportu PNG','Falha na exportação PNG'],
    save:['Bild als PNG speichern','Save image as PNG','Enregistrer en PNG','Salva come PNG','Guardar como PNG','Opslaan als PNG','Zapisz jako PNG','Guardar como PNG']
};
const text = key => labels[key][lang];

export function initSstv({$, makeWorker, reveal}) {
    const canvas = $('sstv-image'), ctx = canvas.getContext('2d');
    const caption = $('sstv-caption'), status = $('sstv-status'), info = $('sstv-info'), save = $('sstv-save');
    const meter = $('sstv-quality');
    meter.setAttribute('aria-label',text('quality'));
    meter.dataset.help = text('qualityHelp');
    let running = false, retrying = false, worker, rate, gaps, hz, source, image, scheme, expiry;
    function quality(value=0) {
        clearTimeout(expiry);
        meter.textContent = value+' %';
        meter.setAttribute('aria-valuenow',String(value));
        meter.style.setProperty('--rate-fill',value+'%');
        if (value) expiry = setTimeout(()=>quality(),2500);
    }
    save.dataset.help = text('save');
    save.setAttribute('aria-label',text('save'));
    save.addEventListener('click', () => {
        if (!image || save.disabled) return;
        const name = 'OpenSDR-SSTV-'+hz+'Hz-'+image.stamp+'.png';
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
    });

    function stopWorker() {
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
    function display(data) {
        if (data.type === 'quality') {
            quality(data.quality);
            return;
        }
        if (data.type !== 'rows') quality();
        if (data.type === 'unknown') {
            if (image) image.finished = true;
            status.textContent = text('unknown')+' · VIS '+data.vis;
            return;
        }
        if (data.type === 'lost') {
            status.textContent = text('lost');
            return;
        }
        if (data.type === 'resume') {
            if (!image || image.vis!==data.vis || image.next!==data.row) return;
            image.partial = true;
            status.textContent = text('partial')+' · '+data.row+' / '+image.height;
        } else if (data.type === 'start') {
            image = {...data,stamp:new Date().toISOString().slice(0,19).replace(/[-:]/g,'')+'Z'};
            canvas.width = data.width;
            canvas.height = data.height;
            ctx.fillStyle = '#09121d';
            ctx.fillRect(0,0,data.width,data.height);
            canvas.hidden = false;
            save.disabled = true;
            caption.textContent = data.name;
            status.textContent = '0 / '+data.height;
        } else if (data.type === 'rows' && image) {
            retrying = false;
            const lines = new ImageData(data.pixels, image.width);
            image.next = data.row+lines.height;
            image.finished = image.next>=image.height;
            quality(data.quality);
            ctx.putImageData(lines,0,data.row);
            save.disabled = false;
            status.textContent = data.complete && !image.partial ? text('complete') :
                (image.partial ? text('partial')+' · ' : '')+image.next+' / '+image.height;
        }
        if (image) {
            info.textContent = scheme+' · '+image.width+' × '+image.height+' · '+
                (data.offset>0 ? '+' : '')+data.offset+' Hz';
        }
    }
    function failed(error) {
        console.error('SSTV',error);
        stopWorker();
        // Bei einem einmaligen Workerfehler am letzten Bildstand ansetzen.
        // Falls der Neustart selbst scheitert, keine Endlosschleife erzeugen.
        running = !retrying && !!image?.next && !image.finished;
        retrying = true;
        status.textContent = text(running ? 'lost' : 'error');
    }
    reset();
    return {
        sync(state, receiver, receiving=state.playing) {
            const selected = state.mode==='SSTV', active = selected && receiving;
            const changed = selected && (state.hz!==hz || source!==receiver);
            if (running===active && !changed) return;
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
            if (gap || rate!==sampleRate) {
                stopWorker();
                if (image) status.textContent = text('lost');
            }
            gaps = gapCount;
            rate = sampleRate;
            try {
                let interrupted;
                if (!worker) {
                    if (image?.next && !image.finished) interrupted = {vis:image.vis,row:image.next};
                    const current = worker = makeWorker();
                    current.onmessage = ({data}) => { if (worker===current) display(data); };
                    current.onerror = current.onmessageerror = e => { if (worker===current) failed(e); };
                }
                const copy = new Float32Array(samples);
                worker.postMessage({samples:copy,rate,interrupted},[copy.buffer]);
            } catch (error) { failed(error); }
        }
    };
}
