import { language } from '../i18n.js';
import { sstvScheme } from './channels.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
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
    let running = false, worker, rate, gaps, hz, source, image, scheme;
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
        if (data.type === 'unknown') {
            status.textContent = text('unknown')+' · VIS '+data.vis;
            return;
        }
        if (data.type === 'lost') {
            status.textContent = text('lost');
            return;
        }
        if (data.type === 'start') {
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
            const lines = new ImageData(data.pixels, image.width);
            ctx.putImageData(lines,0,data.row);
            save.disabled = false;
            status.textContent = data.complete && !image.partial ? text('complete') :
                (image.partial ? text('partial')+' · ' : '')+(data.row+lines.height)+' / '+image.height;
        }
        if (image) {
            info.textContent = scheme+' · '+image.width+' × '+image.height+' · '+
                (data.offset>0 ? '+' : '')+data.offset+' Hz';
        }
    }
    function failed(error) {
        console.error('SSTV',error);
        stopWorker();
        running = false;
        status.textContent = text('error');
    }
    reset();
    return {
        sync(state, receiver, receiving=state.playing) {
            const selected = state.mode==='SSTV', active = selected && receiving;
            const changed = selected && (state.hz!==hz || source!==receiver);
            if (running===active && !changed) return;
            stopWorker();
            const opening = !running && active;
            running = active;
            if (selected) {
                hz = state.hz;
                source = receiver;
                scheme = sstvScheme(hz).replace('NBFM','FM');
            }
            if (changed || active) reset();
            else status.textContent = text('stopped');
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
                if (!worker) {
                    const current = worker = makeWorker();
                    current.onmessage = ({data}) => { if (worker===current) display(data); };
                    current.onerror = current.onmessageerror = e => { if (worker===current) failed(e); };
                }
                const copy = new Float32Array(samples);
                worker.postMessage({samples:copy,rate},[copy.buffer]);
            } catch (error) { failed(error); }
        }
    };
}
