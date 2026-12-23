import { ftDecodeModes } from './modes.js';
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

const searchLabels = ['Suchen …','Search …','Rechercher …','Cerca …','Buscar …','Zoeken …','Szukaj …','Pesquisar …'];
export function ftFilter(query) {
    const words = query.toUpperCase().split(/\s+/).filter(Boolean);
    return line => {
        const text = line.toUpperCase();
        return words.every(word => text.includes(word));
    };
}

function renderCalls(target,message) {
    // Die Originalzeichen einschliesslich der spitzen Klammern bleiben
    // erhalten. Empfangene Daten gelangen nie als HTML in die Ausgabe.
    const calls = new Set(message.calls);
    for (const token of message.text.split(/([A-Z0-9/]+)/)) {
        if (!calls.has(token)) { target.append(token); continue; }
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'ft-call';
        button.textContent = token;
        target.append(button);
    }
}

export function initFt8({ $, makeWorker, onFirstText, onCopy, onStations }) {
    const log = $('ft8-text'), caption = $('ft8-caption'), status = $('ft8-status'), search = $('ft8-search');
    const copy = $('ft8-copy'), clear = $('ft8-clear');
    let running = false, first = true, rate, gaps, hz, source, modes = ['FT8'];
    const workers = new Map();
    const rows = [];
    let match = ftFilter(''), exact;
    const modeLabel = () => modes.join(' / ');
    const messageLabel = key => label(key).replace('FT8',modeLabel());
    const refresh = () => {
        const visible = rows.reduce((n,item) => n + !item.row.hidden,0);
        const count = visible === rows.length ? visible : visible+'/'+rows.length;
        status.textContent = rows.length ? modeLabel()+' · '+count : messageLabel(running ? 'waiting' : 'stopped');
        copy.disabled = !visible;
        clear.disabled = !rows.length;
    };
    function updateStations() {
        for (const mode of modes) {
            const stations = new Map();
            for (const {station} of rows) if (station?.mode === mode) stations.set(station.sender,station);
            onStations?.(mode,[...stations.values()]);
        }
    }
    function empty() {
        log.replaceChildren();
        rows.length = 0;
        search.value = '';
        exact = undefined;
        match = ftFilter('');
        refresh();
        updateStations();
    }
    function filter(call) {
        exact = call;
        match = ftFilter(search.value);
        for (const item of rows) item.row.hidden = !matches(item);
        refresh();
        log.scrollTop = log.scrollHeight;
    }
    function matches(item) {
        return exact ? item.calls?.includes(exact) : match(item.line);
    }
    search.placeholder = searchLabels[lang];
    search.setAttribute('aria-label',searchLabels[lang]);
    search.addEventListener('input', () => filter());
    log.addEventListener('click', event => {
        const button = event.target.closest('.ft-call');
        if (!button) return;
        const call = button.textContent;
        search.value = exact === call ? '' : call;
        filter(search.value || undefined);
    });
    copy.textContent = label('copy');
    clear.textContent = label('clear');
    const menu = initContextMenu(log,$('ft8-menu'),[copy,clear],(button,event) => {
        if (button === clear) return empty();
        const text = rows.filter(item => !item.row.hidden).map(item => item.line).join('\n');
        copyText(text).then(()=>onCopy(event,true),()=>onCopy(event,false));
    });
    function append(messages,epoch,mode) {
        const follow = log.scrollTop + log.clientHeight >= log.scrollHeight-12;
        let changed = false;
        for (const message of messages) {
            const row = document.createElement('li');
            const meta = document.createElement('small'), text = document.createElement('span');
            const utc = new Date(epoch + 1000*message.time).toISOString().slice(11,19);
            const details = utc+' UTC  '+String(message.hz).padStart(4)+' Hz  ';
            const tag = document.createElement('b');
            tag.className = mode === 'FT4' ? 'ft-mode4' : 'ft-mode8';
            tag.textContent = mode;
            meta.append(tag,'  '+details);
            renderCalls(text,message);
            if (message.text.startsWith('CQ ')) text.className = 'cq';
            row.append(meta,text);
            const {sender,grid,calls} = message;
            const station = sender && grid ? {sender,grid,utc,hz:hz+message.hz,mode} : null;
            const item = {row,station,calls,line:mode+'  '+details+message.text};
            row.hidden = !matches(item);
            rows.push(item);
            log.append(row);
            if (station) changed = true;
            if (rows.length > 500) {
                if (rows.shift().station) changed = true;
                log.firstElementChild.remove();
            }
        }
        if (changed) updateStations();
        refresh();
        if (first) { first = false; onFirstText(); }
        if (follow) log.scrollTop = log.scrollHeight;
    }
    function reset() {
        for (const worker of workers.values()) worker.terminate();
        workers.clear();
        gaps = undefined;
    }
    function failed(error) {
        console.error(modeLabel(),error);
        reset();
        running = false;
        status.textContent = messageLabel('error');
    }
    empty();
    return {
        sync(state, receiver, receiving = state.playing) {
            const next = ftDecodeModes(state.mode,state.hz);
            const active = next.length > 0 && receiving;
            const changed = hz !== state.hz || source !== receiver || !modes.includes(state.mode);
            if (active === running && !changed) return;
            running = active;
            reset();
            menu.close();
            first = true;
            if (next.length) {
                modes = next;
                hz = state.hz;
                source = receiver;
                caption.textContent = source === 'demo' ? label('demo') : frequency.format(hz/1000)+' kHz';
                if (changed) empty();
            }
            if (!active) status.textContent = label('stopped');
            else refresh();
        },
        receive(samples, sampleRate, gapCount) {
            if (!running || !samples?.length) return;
            const gap = typeof gapCount === 'boolean' ? gapCount : gaps != null && gapCount > gaps;
            if (gap || rate !== sampleRate) reset();
            gaps = gapCount;
            rate = sampleRate;
            try {
                // Gleiche UTC-Zeitbasis, getrennte Decoder und Puffer. Ein
                // langsamer Suchdurchgang soll den anderen nicht blockieren.
                if (!workers.size) {
                    const epoch = Date.now() - 1000*samples.length/rate;
                    for (const mode of modes) {
                        const worker = makeWorker();
                        workers.set(mode,worker);
                        worker.onmessage = ({data}) => {
                            if (workers.get(mode) === worker) append(data,epoch,mode);
                        };
                        worker.onerror = worker.onmessageerror = e => {
                            if (workers.get(mode) === worker) failed(e);
                        };
                    }
                }
                for (const [mode,worker] of workers) {
                    const block = new Float32Array(samples);
                    worker.postMessage({samples:block, rate, mode},[block.buffer]);
                }
            } catch (error) { failed(error); }
        }
    };
}
