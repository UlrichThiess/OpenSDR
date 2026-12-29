import { faxPngName, faxReception } from './help.js';
import { language } from '../i18n.js';
import { imageText, savePng } from '../image-panel.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    start:['Start','Start','Démarrer','Avvia','Iniciar','Start','Start','Iniciar'],
    stop:['Stop','Stop','Arrêter','Ferma','Parar','Stop','Stop','Parar'],
    startHelp:['Laufendes Bild mit 120 Zeilen pro Minute aufzeichnen. Der linke Bildrand wird bei eindeutigem Rahmen automatisch gesetzt. Ein Klick ins Bild hat Vorrang.','Join at 120 lines per minute. A clear left border is detected automatically. Click to override.','Démarrage à 120 lignes par minute. Le bord gauche est détecté automatiquement si le cadre est net. Un clic est prioritaire.','Avvio a 120 righe al minuto. Il bordo sinistro viene rilevato se è ben visibile. Un clic ha la precedenza.','Inicio a 120 líneas por minuto. El borde izquierdo se detecta si el marco es claro. Un clic tiene prioridad.','Start met 120 lijnen per minuut. Bij een duidelijk kader wordt de linkerrand automatisch bepaald. Een klik heeft voorrang.','Start przy 120 liniach na minutę. Lewa krawędź jest wykrywana przy wyraźnej ramce. Kliknięcie ma pierwszeństwo.','Início a 120 linhas por minuto. A margem esquerda é detetada se a moldura for nítida. Um clique tem prioridade.'],
    stopHelp:['Manuelle Bildaufzeichnung beenden.','Stop manual recording.','Arrêter l’enregistrement manuel.','Interrompi la registrazione manuale.','Detener la grabación manual.','Handmatige opname stoppen.','Zakończ nagrywanie ręczne.','Parar a gravação manual.'],
    sync:['Startvorbereitung ...','Synchronising','Synchronisation','Sincronizzazione','Sincronización','Synchronisatie','Synchronizacja','Sincronização'],
    quality:['Anteil der Messwerte im Bildtonbereich der letzten Zeile.','Samples within the image tone range on the last line.','Part des mesures dans la plage des tonalités de la dernière ligne.','Campioni nella banda dei toni dell’ultima riga.','Muestras dentro de la banda de tonos de la última línea.','Metingen in het toonbereik van de laatste lijn.','Próbki w zakresie tonów obrazu w ostatniej linii.','Amostras na faixa de tons da última linha.'],
    end:['Bildende erkannt','End detected','Fin détectée','Fine rilevata','Fin detectado','Einde gedetecteerd','Wykryto koniec','Fim detetado'],
    edge:['Klick setzt den linken Bildrand.','Click to set the left edge.','Un clic définit le bord gauche.','Un clic imposta il margine sinistro.','Un clic fija el borde izquierdo.','Klik om de linkerrand in te stellen.','Kliknięcie ustawia lewą krawędź.','Um clique define a margem esquerda.'],
    autoHelp:['Das erkannte Bildende speichert die Wetterkarte als PNG.','Save the chart as PNG on the end signal.','Enregistrement PNG au signal de fin.','Salvataggio PNG al segnale di fine.','Guardar PNG al detectar el final.','PNG opslaan bij het eindsignaal.','Zapis PNG po sygnale końca.','Guardar PNG ao detetar o fim.']
};
const text = key => labels[key]?.[lang] ?? imageText(key);
const tileHeight = 128;

export function initWfax({$,makeWorker,reveal}) {
    const picture = $('wfax-image'), screen = picture.parentElement;
    const program = $('wfax-program');
    const caption = $('wfax-caption'), status = $('wfax-status'), info = $('wfax-info');
    const toggle = $('wfax-start'), save = $('wfax-save'), auto = $('wfax-autosave'), meter = $('wfax-quality');
    let running = false, drawing = false, worker, rate, source, hz, image, gaps, lastBlock;
    let channels = [], selected, minute, ended;
    function schedule(date) {
        return faxReception(channels,hz,selected,date,source==='demo');
    }
    function showProgram(value) {
        program.textContent = value || '';
        program.hidden = !value;
    }
    function refresh(date=new Date()) {
        minute = Math.floor(date.getTime()/60000);
        const plan = drawing ? image.program : schedule(date);
        caption.textContent = plan.call || '';
        if (ended!==plan.slot) ended = null;
        // Nach einem echten Stoppsignal ist das nominale Zeitfenster
        // ggf. noch offen. Das gespeicherte Bild behaelt seinen Titel.
        showProgram(ended || !plan.current ? plan.next : plan.current);
    }
    function help(el,key) {
        el.dataset.help = text(key);
        el.setAttribute('aria-label',text(key));
    }
    $('wfax-auto-label').textContent = language==='de' ? 'Automatisch speichern' : text('autosave');
    auto.dataset.help = $('wfax-auto-label').dataset.help = text('autoHelp');
    help(meter,'quality');
    help(save,'save');
    picture.dataset.help = text('edge');
    function quality(value=0) {
        meter.textContent = value+' %';
        meter.setAttribute('aria-valuenow',String(value));
        meter.style.setProperty('--rate-fill',value+'%');
    }
    function updateToggle(sync=false) {
        const action = drawing && image.manual ? 'stop' : 'start';
        toggle.hidden = sync || (drawing && !image.manual);
        toggle.disabled = toggle.hidden || !worker;
        toggle.textContent = action==='stop' ? '■' : '▶';
        toggle.setAttribute('aria-label',text(action));
        toggle.dataset.help = text(action+'Help');
    }
    toggle.addEventListener('click',()=>{
        if (toggle.disabled || !worker) return;
        toggle.disabled = true;
        worker.postMessage({action:drawing ? 'stop' : 'start'});
    });
    save.addEventListener('click',download);
    function download() {
        if (!image?.rows.length) return;
        const canvas = picture.ownerDocument.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.rows.length;
        const ctx = canvas.getContext('2d');
        image.tiles.forEach((c,i)=>ctx.drawImage(c.canvas,0,i*tileHeight));
        savePng(canvas,faxPngName(image),status);
    }
    // Die Endhoehe einer Funkfaxkarte ist nicht vorgegeben. Nur neue
    // Streifen anlegen, statt das ganze Bild je Zeile umzukopieren.
    function draw(pixels,y) {
        const {tiles,width} = image;
        const shift = (image.shift+Math.round(y*image.slope)%width+width)%width;
        const index = Math.floor(y/tileHeight);
        if (!tiles[index]) {
            const canvas = picture.ownerDocument.createElement('canvas');
            canvas.width = width;
            canvas.height = tileHeight;
            tiles.push(canvas.getContext('2d'));
            picture.append(canvas);
        }
        const ctx = tiles[index], line = ctx.createImageData(width,1);
        for (let x=0; x<width; x++) {
            const v = pixels[(x+shift)%width];
            line.data[4*x] = line.data[4*x+1] = line.data[4*x+2] = v;
            line.data[4*x+3] = 255;
        }
        ctx.putImageData(line,0,y%tileHeight);
    }
    picture.addEventListener('click',event=>{
        if (!image?.rows.length) return;
        const rect = picture.getBoundingClientRect();
        image.edgeClicked = true;
        image.shift = (image.shift+Math.round((event.clientX-rect.left)*image.width/rect.width))%image.width;
        image.rows.forEach(draw);
    });

    // Immer aus den unveraenderten Zeilen neu zeichnen. Der per Klick
    // gesetzte Rand und der Versatz pro Zeile bleiben voneinander unabhaengig.
    function align({slope=image.slope,shift}) {
        const before = image.slope;
        const move = image.manual && !image.edgeClicked && shift!=null && shift!==image.shift;
        if (!move && slope===before) return;
        if (move) image.shift = shift;
        image.slope = slope;
        image.rows.forEach((pixels,y)=>{
            if (move || Math.round(y*slope)!==Math.round(y*before)) draw(pixels,y);
        });
    }
    function parameters({speed,ioc}) {
        return [speed && speed+' LPM','IOC '+ioc].filter(Boolean).join(' · ');
    }
    function display(data) {
        if (data.type==='sync') {
            updateToggle(true);
            ended = null;
            refresh();
            status.textContent = text('sync');
            info.textContent = parameters(data);
        } else if (data.type==='start') {
            const started = new Date();
            image = {...data,hz,rows:[],tiles:[],shift:0,slope:0,started,program:schedule(started),
                stamp:started.toISOString().slice(0,19).replace(/[-:]/g,'')+'Z'};
            picture.replaceChildren();
            picture.style.aspectRatio = '';
            ended = null;
            drawing = true;
            updateToggle();
            refresh(started);
            save.disabled = true;
            status.textContent = data.width+'×0';
            info.textContent = parameters(data);
        } else if (data.type==='row' && drawing) {
            const follow = screen.scrollHeight-screen.scrollTop-screen.clientHeight<5;
            align(data);
            image.rows.push(data.pixels);
            draw(data.pixels,data.row);
            picture.style.aspectRatio = image.width+' / '+image.rows.length;
            if (follow) screen.scrollTop = screen.scrollHeight;
            quality(data.quality);
            status.textContent = image.width+'×'+image.rows.length;
            save.disabled = false;
        } else if (data.type==='end') {
            if (drawing) align(data);
            if (drawing && data.rows && ['stop','restart'].includes(data.reason)) {
                if (auto.checked) download();
                ended = image.program?.slot;
            }
            drawing = false;
            updateToggle();
            refresh();
            quality();
            status.textContent = text(data.reason==='stop' ? 'end' : 'waiting');
            info.textContent = image?.rows.length ? image.width+'×'+image.rows.length : '';
        }
    }

    function stop() {
        worker?.terminate();
        worker = rate = gaps = lastBlock = null;
        ended = null;
        showProgram();
        caption.textContent = '';
        quality();
        drawing = false;
        updateToggle();
        status.textContent = text('stopped');
    }
    function failed(error) {
        console.error('WFAX',error);
        stop();
        running = false;
        status.textContent = text('error');
    }
    stop();
    return {
        setStations(rows) {
            const unique = new Map();
            for (const row of rows) {
                if (row.mode==='WFAX') unique.set(row.khz+'|'+row.station,row);
            }
            channels = [...unique.values()];
            if (running) {
                if (drawing && !image.program?.title) image.program = schedule(image.started);
                refresh();
            }
        },
        clock(date) {
            if (running && !drawing && minute!==Math.floor(date.getTime()/60000)) refresh(date);
        },
        sync(state,receiver,receiving=state.playing) {
            const active = state.mode==='WFAX' && receiving;
            const name = state.tunedStation?.station || state.tunedStation?.dialName;
            if (active===running && (!active || (source===receiver && hz===state.hz))) {
                if (active && name!==selected) {
                    selected = name;
                    if (!drawing) refresh();
                }
                return;
            }
            stop();
            running = active;
            if (active) {
                if (image && (source!==receiver || state.hz!==hz)) {
                    image = null;
                    picture.replaceChildren();
                    picture.style.aspectRatio = '';
                    save.disabled = true;
                    info.textContent = '';
                }
                source = receiver;
                hz = state.hz;
                selected = name;
                refresh();
                status.textContent = text('waiting');
                reveal();
            }
        },
        receive(samples,sampleRate,gapCount) {
            if (!running || !samples?.length) return;
            try {
                if (worker && rate!==sampleRate) { stop(); refresh(); }
                if (!worker) {
                    const current = worker = makeWorker();
                    rate = sampleRate;
                    current.onmessage = ({data})=>{ if (current===worker) display(data); };
                    current.onmessageerror = current.onerror = error=>{ if (current===worker) failed(error); };
                    drawing = false;
                    updateToggle();
                    status.textContent = text('waiting');
                }
                const now = performance.now();
                const lost = typeof gapCount==='boolean' ? gapCount : gaps!=null && gapCount>gaps;
                const gap = lost && lastBlock!=null ? Math.max(0,(now-lastBlock)/1000-samples.length/rate) : 0;
                lastBlock = now;
                gaps = gapCount;
                const copy = new Float32Array(samples);
                worker.postMessage({samples:copy,rate,gap,hz},[copy.buffer]);
            } catch (error) { failed(error); }
        }
    };
}
