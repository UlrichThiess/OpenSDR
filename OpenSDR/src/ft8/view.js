import { language, locale } from '../i18n.js';
import { copyText } from '../clipboard.js';
import { initContextMenu } from '../context-menu.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    demo:['Testsignal','Test signal','Signal de test','Segnale di prova','Señal de prueba','Testsignaal','Sygnał testowy','Sinal de teste'],
    waiting:['Warte auf FT8','Waiting for FT8','Attente FT8','In attesa di FT8','Esperando FT8','Wachten op FT8','Oczekiwanie na FT8','A aguardar FT8'],
    stopped:['Angehalten','Stopped','Arrêté','Fermo','Detenido','Gestopt','Zatrzymano','Parado'],
    error:['FT8-Decoder gestoppt','FT8 decoder stopped','Décodeur FT8 arrêté','Decoder FT8 arrestato','Decodificador FT8 detenido','FT8-decoder gestopt','Dekoder FT8 zatrzymany','Descodificador FT8 parado'],
    copy:['Kopieren','Copy','Copier','Copia','Copiar','Kopiëren','Kopiuj','Copiar'],
    clear:['Leeren','Clear','Effacer','Cancella','Borrar','Wissen','Wyczyść','Limpar']
};
const label = key => labels[key][lang];
const frequency = new Intl.NumberFormat(locale,{maximumFractionDigits:3});

export function initFt8({ $, makeWorker, onFirstText, onCopy }) {
    const log = $('ft8-text'), caption = $('ft8-caption'), status = $('ft8-status');
    const copy = $('ft8-copy'), clear = $('ft8-clear');
    let running = false, first = true, worker, rate, gaps, hz, source;
    const empty = () => {
        log.replaceChildren();
        copy.disabled = clear.disabled = true;
        status.textContent = label(running ? 'waiting' : 'stopped');
    };
    copy.textContent = label('copy');
    clear.textContent = label('clear');
    const menu = initContextMenu(log,$('ft8-menu'),[copy,clear],(button,event) => {
        if (button === clear) return empty();
        const text = Array.from(log.children, row => row.textContent).join('\n');
        copyText(text).then(()=>onCopy(event,true),()=>onCopy(event,false));
    });
    function append(messages,epoch) {
        const follow = log.scrollTop + log.clientHeight >= log.scrollHeight-12;
        for (const message of messages) {
            const row = document.createElement('li');
            const meta = document.createElement('small'), text = document.createElement('span');
            const utc = new Date(epoch + 1000*message.time).toISOString().slice(11,19);
            meta.textContent = utc+' UTC  '+String(message.hz).padStart(4)+' Hz  ';
            text.textContent = message.text;
            if (message.text.startsWith('CQ ')) text.className = 'cq';
            row.append(meta,text);
            log.append(row);
            if (log.childElementCount > 500) log.firstElementChild.remove();
        }
        status.textContent = 'FT8 · '+log.childElementCount;
        copy.disabled = clear.disabled = false;
        if (first) { first = false; onFirstText(); }
        if (follow) log.scrollTop = log.scrollHeight;
    }
    function reset() {
        worker?.terminate();
        worker = undefined;
        gaps = undefined;
    }
    function failed(error) {
        console.error('FT8',error);
        reset();
        running = false;
        status.textContent = label('error');
    }
    empty();
    return {
        sync(state, receiver, receiving = state.playing) {
            const active = state.mode === 'FT8' && receiving;
            const changed = hz !== state.hz || source !== receiver;
            if (active === running && !changed) return;
            running = active;
            reset();
            menu.close();
            first = true;
            if (state.mode === 'FT8') {
                hz = state.hz;
                source = receiver;
                caption.textContent = source === 'demo' ? label('demo') : frequency.format(hz/1000)+' kHz';
                if (changed) empty();
            }
            status.textContent = label(active ? 'waiting' : 'stopped');
        },
        receive(samples, sampleRate, gapCount) {
            if (!running || !samples?.length) return;
            const gap = typeof gapCount === 'boolean' ? gapCount : gaps != null && gapCount > gaps;
            if (gap || rate !== sampleRate) reset();
            gaps = gapCount;
            rate = sampleRate;
            try {
                if (!worker) {
                    const current = worker = makeWorker();
                    const epoch = Date.now() - 1000*samples.length/rate;
                    current.onmessage = ({data}) => { if (worker === current) append(data,epoch); };
                    current.onerror = current.onmessageerror = e => { if (worker === current) failed(e); };
                }
                // Niemals den gemeinsamen Puffer des Audioplayers abtrennen.
                const block = new Float32Array(samples);
                worker.postMessage({samples:block, rate},[block.buffer]);
            } catch (error) { failed(error); }
        }
    };
}
