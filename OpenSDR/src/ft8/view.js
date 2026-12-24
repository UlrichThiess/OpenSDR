import { ftProtocols, isFtMode } from './modes.js';
import { language, locale } from '../i18n.js';
import { copyText } from '../clipboard.js';
import { initContextMenu } from '../context-menu.js';

const historyLimit = 1000;
const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    demo:['Testsignal','Test signal','Signal de test','Segnale di prova','Señal de prueba','Testsignaal','Sygnał testowy','Sinal de teste'],
    quality:['FT4 / FT8 Synchronqualität','FT4 / FT8 sync quality','Qualité de synchronisation FT4 / FT8','Qualità di sincronizzazione FT4 / FT8','Calidad de sincronización FT4 / FT8','FT4 / FT8-synchronisatiekwaliteit','Jakość synchronizacji FT4 / FT8','Qualidade de sincronização FT4 / FT8'],
    qualityHelp:[
        'Beste Übereinstimmung mit einem FT4- oder FT8-Synchronmuster in den letzten 8 Sekunden. Der Wert zeigt die Qualität der Synchronisation. Auch bei hohem Wert kann die Meldung unlesbar bleiben.',
        'Best match to an FT4 or FT8 sync pattern in the last 8 seconds. Even a strong match does not guarantee a readable message.',
        'Meilleure correspondance avec un motif de synchronisation FT4 ou FT8 des 8 dernières secondes. Une bonne synchronisation ne garantit pas le décodage.',
        'Migliore corrispondenza con uno schema di sincronizzazione FT4 o FT8 negli ultimi 8 secondi. Una buona sincronizzazione non garantisce la decodifica.',
        'Mejor coincidencia con un patrón de sincronización FT4 o FT8 en los últimos 8 segundos. Una buena sincronización no garantiza la decodificación.',
        'Beste overeenkomst met een FT4- of FT8-synchronisatiepatroon in de afgelopen 8 seconden. Goede synchronisatie garandeert geen leesbaar bericht.',
        'Najlepsza zgodność ze wzorcem synchronizacji FT4 lub FT8 w ostatnich 8 sekundach. Dobra synchronizacja nie gwarantuje odczytu wiadomości.',
        'Melhor correspondência com um padrão de sincronização FT4 ou FT8 nos últimos 8 segundos. Uma boa sincronização não garante a descodificação.'
    ],
    waiting:['Warte auf FT8','Waiting for FT8','Attente FT8','In attesa di FT8','Esperando FT8','Wachten op FT8','Oczekiwanie na FT8','A aguardar FT8'],
    stopped:['Angehalten','Stopped','Arrêté','Fermo','Detenido','Gestopt','Zatrzymano','Parado'],
    error:['FT8-Decoder gestoppt','FT8 decoder stopped','Décodeur FT8 arrêté','Decoder FT8 arrestato','Decodificador FT8 detenido','FT8-decoder gestopt','Dekoder FT8 zatrzymany','Descodificador FT8 parado'],
    copy:['Kopieren','Copy','Copier','Copia','Copiar','Kopiëren','Kopiuj','Copiar'],
    clear:['Leeren','Clear','Effacer','Cancella','Borrar','Wissen','Wyczyść','Limpar']
};
const label = key => labels[key][lang];
const frequency = new Intl.NumberFormat(locale,{maximumFractionDigits:3});

const filterLabels = ['Filter','Filter','Filtrer','Filtra','Filtrar','Filter','Filtruj','Filtrar'];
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
        if (!token) continue;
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
    let running = false, first = true, rate, gaps, hz, source;
    const workers = new Map();
    const meter = $('ft8-quality');
    meter.setAttribute('aria-label',label('quality'));
    meter.dataset.help = label('qualityHelp');
    // Die Synchronmuster sind nur abschnittsweise zu hoeren. Das Maximum
    // bleibt bis zum naechsten Sendeabschnitt sichtbar, auch bei Stille
    // oder ausbleibenden Audiobloecken laufen alte Messungen aus.
    const matchesByTime = [];
    let expiry;
    function updateQuality(mode, match) {
        clearTimeout(expiry);
        const now = performance.now();
        while (matchesByTime[0]?.until <= now) matchesByTime.shift();
        if (match) matchesByTime.push({ ...match, mode, until:now + 8000 });
        const best = matchesByTime.reduce((a,b) => a && a.percent > b.percent ? a : b, null);
        const value = best?.percent ?? 0;
        meter.textContent = value+' %';
        meter.setAttribute('aria-valuenow',String(value));
        meter.style.setProperty('--rate-fill',value+'%');
        meter.dataset.helpDetail = best ? best.mode+' · '+best.hz+' Hz' : '';
        if (best) expiry = setTimeout(updateQuality, Math.ceil(matchesByTime[0].until - now));
    }
    const rows = [];
    let match = ftFilter(''), exact;
    const modeLabel = ftProtocols.join(' / ');
    const messageLabel = key => label(key).replace('FT8',modeLabel);
    const refresh = () => {
        const visible = rows.reduce((n,item) => n + !item.row.hidden,0);
        const count = visible === rows.length ? visible : visible+'/'+rows.length;
        status.textContent = rows.length ? modeLabel+' · '+count : messageLabel(running ? 'waiting' : 'stopped');
        copy.disabled = !visible;
        clear.disabled = !rows.length;
    };
    const peers = new Map();
    function affectsMap({row, station, contacts}) {
        if (row.hidden) return !!station && peers.has(station.sender);
        return !!station || contacts.length > 0;
    }
    function updateStations() {
        // Nur sichtbare Meldungen liefern Verbindungen. Ausgefilterte
        // Zeilen koennen den fehlenden Standort eines Partners ergaenzen.
        peers.clear();
        const stations = new Map(ftProtocols.map(mode => [mode, new Map()]));
        const hiddenLocations = new Map();
        function connect(from, to) {
            if (!peers.has(from)) peers.set(from, new Set());
            peers.get(from).add(to);
        }
        for (const {row, station, contacts} of rows) {
            if (row.hidden) {
                if (station) hiddenLocations.set(station.sender, station);
                continue;
            }
            if (station) stations.get(station.mode).set(station.sender, station);
            for (const [a,b] of contacts) {
                if (a === b) continue;
                connect(a,b);
                connect(b,a);
            }
        }
        // Sichtbare Standorte haben Vorrang. Sonst gilt der letzte
        // bekannte Locator des Rufzeichens aus beiden Betriebsarten.
        for (const [sender, station] of hiddenLocations) {
            if (peers.has(sender) && !ftProtocols.some(mode => stations.get(mode).has(sender))) {
                stations.get(station.mode).set(sender, station);
            }
        }
        for (const [mode, located] of stations) {
            onStations?.(mode, [...located.values()].map(s => ({ ...s, contacts: [...(peers.get(s.sender) ?? [])] })));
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
        updateStations();
        log.scrollTop = log.scrollHeight;
    }
    function matches(item) {
        return exact ? item.calls?.includes(exact) : match(item.line);
    }
    function selectCall(call) {
        search.value = search.value.trim().toUpperCase() === call ? '' : call;
        filter(search.value || undefined);
        return exact;
    }
    search.placeholder = filterLabels[lang]+' …';
    search.setAttribute('aria-label',filterLabels[lang]);
    search.addEventListener('input', () => filter());
    log.addEventListener('click', event => {
        const button = event.target.closest('.ft-call');
        if (button) selectCall(button.textContent);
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
            const second = Math.floor((epoch + 1000*message.time)/1000);
            const utc = new Date(second*1000).toISOString().slice(11,19);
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
            const contacts = message.contacts ?? (calls.length === 2 ? [calls] : []);
            const item = {row,second,hz:message.hz,station,calls,contacts,line:mode+'  '+details+message.text};
            row.hidden = !matches(item);
            // Beide Decoder liefern zeitversetzt. Nach angezeigter Sekunde
            // samt Datum und dann nach Tonfrequenz stabil einsortieren.
            const index = rows.findLastIndex(other => other.second < second ||
                (other.second === second && other.hz <= item.hz)) + 1;
            log.insertBefore(row,rows[index]?.row ?? null);
            rows.splice(index,0,item);
            if (affectsMap(item)) changed = true;
            if (rows.length > historyLimit) {
                const removed = rows.shift();
                if (affectsMap(removed)) changed = true;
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
        matchesByTime.length = 0;
        updateQuality();
        gaps = undefined;
    }
    function failed(error) {
        console.error(modeLabel,error);
        reset();
        running = false;
        status.textContent = messageLabel('error');
    }
    empty();
    return {
        selectCall,
        sync(state, receiver, receiving = state.playing) {
            const selected = isFtMode(state.mode);
            const active = selected && receiving;
            const changed = hz !== state.hz || source !== receiver;
            if (active === running && !changed) return;
            running = active;
            reset();
            menu.close();
            first = true;
            if (selected) {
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
                    for (const mode of ftProtocols) {
                        const worker = makeWorker();
                        workers.set(mode,worker);
                        worker.onmessage = ({data}) => {
                            if (workers.get(mode) !== worker) return;
                            if (data.quality) updateQuality(mode,data.quality);
                            else append(data,epoch,mode);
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
