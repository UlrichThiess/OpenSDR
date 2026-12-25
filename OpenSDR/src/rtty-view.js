import { language, locale } from './i18n.js';
import { RttyDecoder, rttyProfiles, rttyProfile, rttyCenter } from './rtty.js';
import { paintRttyScope } from './rtty-scope.js';
import { copyText } from './clipboard.js';
import { initContextMenu } from './context-menu.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    demo:['Testsignal','Test signal','Signal de test','Segnale di prova','Señal de prueba','Testsignaal','Sygnał testowy','Sinal de teste'],
    waiting:['Warte auf RTTY','Waiting for RTTY','Attente RTTY','In attesa di RTTY','Esperando RTTY','Wachten op RTTY','Oczekiwanie na RTTY','A aguardar RTTY'],
    synced:['Synchron','In sync','Synchronisé','Sincronizzato','Sincronizado','Synchroon','Synchronizacja','Sincronizado'],
    idle:['Angehalten','Stopped','Arrêté','Fermo','Detenido','Gestopt','Zatrzymano','Parado'],
    auto:['Auto','Auto','Auto','Auto','Auto','Auto','Auto','Auto'],
    normal:['Normal','Normal','Normale','Normale','Normal','Normaal','Normalna','Normal'],
    reverse:['Invertiert','Inverted','Inversée','Invertita','Invertida','Omgekeerd','Odwrócona','Invertida'],
    profile:['Baud / Shift','Baud / Shift','Baud/écart','Baud/scarto','Baudios/desvío','Baud/afstand','Bod/odstęp','Baud/desvio'],
    quality:['RTTY-Signalqualität','RTTY signal quality','Qualité du signal RTTY','Qualità del segnale RTTY','Calidad de señal RTTY','RTTY-signaalkwaliteit','Jakość sygnału RTTY','Qualidade do sinal RTTY'],
    scopeHelp:[
        'Bei richtiger Abstimmung liegt Mark waagerecht und Space senkrecht. Beide Tonfrequenzen werden im gefilterten Audio gemessen. Ein Strich bedeutet, dass für den Ton kein stabiler Messwert vorliegt. Bis zur automatischen Erkennung gilt die normale Polarität.',
        'When tuned correctly, Mark is horizontal and Space vertical. Each tone is measured in the filtered audio. A dash means no stable reading. Normal polarity is assumed until detected.',
        'Avec un bon accord, Mark est horizontal et Space vertical. Chaque fréquence est mesurée dans le son filtré. Un tiret indique une mesure instable ou absente. La polarité normale est supposée avant détection.',
        'Con la sintonia corretta, Mark è orizzontale e Space verticale. Le frequenze sono misurate nel segnale audio filtrato. Un trattino indica che manca una misura stabile. Prima del rilevamento si presume la polarità normale.',
        'Con la sintonía correcta, Mark es horizontal y Space vertical. Las frecuencias se miden en el audio filtrado. Un guion indica que falta una medida estable. Se supone polaridad normal hasta detectarla.',
        'Bij juiste afstemming is Mark horizontaal en Space verticaal. Beide tonen worden in de gefilterde audio gemeten. Een streepje betekent dat een stabiele meting ontbreekt. Tot de detectie geldt de normale polariteit.',
        'Przy prawidłowym dostrojeniu Mark jest poziomy, a Space pionowy. Obie częstotliwości są mierzone w przefiltrowanym dźwięku. Kreska oznacza brak stabilnego pomiaru. Do wykrycia polaryzacji przyjmowana jest normalna.',
        'Com a sintonia correta, Mark é horizontal e Space vertical. As frequências são medidas no áudio filtrado. Um traço indica que não há medição estável. Até à deteção presume-se a polaridade normal.'
    ],
    qualityHelp:[
        'Der Prozentwert zeigt, wie deutlich sich die beiden Töne in den Datenbits der letzten Zeichen unterscheiden. Ohne Synchronisation fällt der Wert auf null. Die Zeichenfehlerrate lässt sich daraus nicht ablesen.',
        'The percentage shows how clearly the two tones differ in the data bits of recent characters. It drops to zero without synchronization. It does not measure the character error rate.',
        'Le pourcentage indique la distinction des deux tonalités dans les bits des derniers caractères. Il tombe à zéro sans synchronisation. Il ne mesure pas le taux d’erreur.',
        'La percentuale indica la distinzione tra i due toni nei bit degli ultimi caratteri. Scende a zero senza sincronizzazione. Non misura il tasso di errore.',
        'El porcentaje indica la distinción entre los dos tonos en los bits de los últimos caracteres. Baja a cero sin sincronización. No mide la tasa de errores.',
        'Het percentage toont hoe duidelijk de twee tonen verschillen in de bits van de laatste tekens. Zonder synchronisatie daalt het naar nul. Het meet geen foutpercentage.',
        'Procent pokazuje rozróżnialność tonów w bitach ostatnich znaków. Bez synchronizacji spada do zera. Nie określa stopy błędów.',
        'A percentagem indica a distinção entre os dois tons nos bits dos últimos carateres. Desce a zero sem sincronização. Não mede a taxa de erros.'
    ],
    polarity:['Polarität','Polarity','Polarité','Polarità','Polaridad','Polariteit','Polaryzacja','Polaridade'],
    copy:['Kopieren','Copy','Copier','Copia','Copiar','Kopiëren','Kopiuj','Copiar'],
    clear:['Leeren','Clear','Effacer','Cancella','Borrar','Wissen','Wyczyść','Limpar']
};
const label = key => labels[key][lang];
const number = new Intl.NumberFormat(locale,{maximumFractionDigits:2});
const frequency = new Intl.NumberFormat(locale,{maximumFractionDigits:3});
const toneNumber = new Intl.NumberFormat(locale,{maximumFractionDigits:1});
const measured = hz => Number.isFinite(hz) ? toneNumber.format(hz)+' Hz' : '—';
const description = p => number.format(p.baud)+' Bd / '+p.shiftHz+' Hz';
const auto = result => result ? label('auto')+' ('+result+')' : label('auto');

// Pro Sitzung nur den aktuellen Empfang halten. Beim Stoppen bleibt der
// letzte Text zum Lesen und Kopieren stehen. Paketluecken trennen Zeichen.
export function initRtty({ $, onProfile, onCopy, onText, onFirstText, onReset }) {
    const profile = $('rtty-profile'), polarity = $('rtty-polarity'), caption = $('rtty-caption');
    const output = $('rtty-text');
    const copy = $('rtty-copy'), clear = $('rtty-clear');
    const quality = $('rtty-quality'), scope = $('rtty-scope'), status = $('rtty-status');
    const mark = $('rtty-mark'), space = $('rtty-space');
    scope.setAttribute('aria-label','RTTY · Lissajous');
    scope.dataset.help = label('scopeHelp');
    quality.setAttribute('aria-label',label('quality'));
    quality.dataset.help = label('qualityHelp');
    const menu = initContextMenu(output,$('rtty-menu'),[copy,clear],(button,event) => {
        if (button === copy) {
            copyText(output.textContent).then(()=>onCopy(event,true),()=>onCopy(event,false));
        } else {
            setText('');
            onReset();
        }
    });
    let active, running, source, hz, center, automatic, selected, decoder, rate, gaps, lastQuality, lastSign;
    let pending = '', dirty = false, nextPaint = 0, staleAt = Infinity;
    let selectedPolarity, tickerStart = null, awaitingText = true;
    const setText = text => {
        pending = '';
        tickerStart = null;
        const follow = output.scrollTop + output.clientHeight >= output.scrollHeight-12;
        output.textContent = text.slice(-32000);
        if (follow) output.scrollTop = output.scrollHeight;
        copy.disabled = clear.disabled = !text;
    };
    function updateStatus() {
        const sign = decoder?.lock;
        const percent = decoder?.quality ?? 0;
        if (percent !== lastQuality) {
            quality.textContent = percent+' %';
            quality.setAttribute('aria-valuenow',String(percent));
            quality.style.setProperty('--rate-fill',percent+'%');
            lastQuality = percent;
        }
        if (lastSign !== sign) {
            polarity.options[0].textContent = auto(sign && polarity.value === 'auto' ? label(sign>0 ? 'normal' : 'reverse') : '');
            lastSign = sign;
        }
        const text = !running ? label('idle') : !sign ? label('waiting') : label('synced');
        if (status.textContent !== text) {
            status.textContent = text;
            status.dataset.sync = String(Boolean(sign));
        }
        const direction = sign || (selectedPolarity === 'reverse' ? -1 : 1);
        const low = measured(decoder?.meter.low), high = measured(decoder?.meter.high);
        const markHz = direction>0 ? high : low;
        const spaceHz = direction>0 ? low : high;
        const detail = text+'\nMark '+markHz+'\nSpace '+spaceHz;
        if (quality.dataset.helpDetail !== detail) quality.dataset.helpDetail = detail;
        if (mark.textContent !== markHz) mark.textContent = markHz;
        if (space.textContent !== spaceHz) space.textContent = spaceHz;
        if (!decoder || !scope.closest('.is-collapsed, [hidden]')) paintRttyScope(scope,decoder?.scope,direction);
    }
    function reset() {
        // Noch nicht gezeichnete Zeichen auch nach Empfangsstopp erhalten.
        if (pending) setText(output.textContent+pending);
        dirty = false;
        awaitingText = true;
        tickerStart = null;
        selectedPolarity = polarity.value;
        nextPaint = 0;
        staleAt = Infinity;
        menu.close();
        decoder = gaps = undefined;
        onReset();
        updateStatus();
    }
    function tuneDisplay() {
        // Die Sendermitte dient nur der Senderzuordnung und dem Favoriten.
        center = rttyCenter(hz,selected,center);
        const station = rttyProfile(center);
        caption.textContent = source === 'demo' ? label('demo') : station.call
            ? 'DWD 2 Pinneberg · '+station.call : frequency.format(hz/1000)+' kHz';
    }
    function settings(saved) {
        selected = profile.value === 'auto' ? automatic : rttyProfiles[Number(profile.value)];
        tuneDisplay();
        reset();
        onProfile(selected,saved);
    }
    profile.replaceChildren(new Option('', 'auto'), ...rttyProfiles.map((p,i)=>new Option(description(p),String(i))));
    polarity.replaceChildren(...['auto','normal','reverse'].map(key=>new Option(label(key),key)));
    profile.labels[0].textContent = label('profile');
    polarity.labels[0].textContent = label('polarity');
    polarity.dataset.help = label('polarity')+' · '+[label('auto'),label('normal'),label('reverse')].join(' / ');
    profile.addEventListener('change',()=>{
        if (!active) return;
        if (profile.value==='auto') {
            automatic = rttyProfile(rttyCenter(hz));
            profile.options[0].textContent = auto(description(automatic));
        }
        settings();
    });
    polarity.addEventListener('change',reset);
    copy.textContent = label('copy');
    clear.textContent = label('clear');
    profile.options[0].textContent = label('auto');
    setText('');
    updateStatus();
    return {
        sync(state,receiver,receiving = state.playing,{select = false, saved, bandwidthHz} = {}) {
            const enabled = state.mode === 'RTTY';
            const playing = enabled && receiving;
            const restart = running !== playing;
            running = playing;
            if (!enabled) {
                if (active) { reset(); onProfile(null); }
                active = false;
                return;
            }
            const changed = hz !== state.hz || source !== receiver;
            hz = state.hz;
            source = receiver;
            if (changed) setText('');
            if (!active || select) {
                active = true;
                center = saved ? hz+saved.offsetHz : rttyCenter(hz);
                const index = saved ? rttyProfiles.findIndex(p=>p.baud===saved.baud && p.shiftHz===saved.shiftHz) : -1;
                automatic = saved?.auto && index>=0 ? rttyProfiles[index] : rttyProfile(center);
                profile.options[0].textContent = auto(description(automatic));
                profile.value = index<0 || saved?.auto ? 'auto' : String(index);
                if (saved) polarity.value = saved.polarity;
                // Auch ein direkt aus der Liste gespeicherter Favorit kann nur die HF-Breite vorgeben.
                settings(saved ?? (bandwidthHz ? { bandwidthHz } : undefined));
            } else if (changed || restart) {
                // Kein Profil- oder Filterwechsel beim Drehen, auch bei Auto.
                tuneDisplay();
                reset();
            }
        },
        snapshot() {
            if (!active) return;
            return { baud:selected.baud, shiftHz:selected.shiftHz, auto:profile.value==='auto',
                polarity:polarity.value, offsetHz:center-hz };
        },
        get profile() { return active ? selected : undefined; },
        receive(samples,sampleRate,gapCount) {
            if (!running || !samples?.length) return;
            const gap = typeof gapCount === 'boolean' ? gapCount : gaps != null && gapCount > gaps;
            gaps = gapCount;
            if (!decoder || rate !== sampleRate || gap) {
                if (decoder) tickerStart = pending.length;
                rate = sampleRate;
                decoder = new RttyDecoder(rate,selected,selectedPolarity);
            }
            // Keine DOM-Zugriffe im Audiopfad. Auch bei ruhender Anzeige
            // im Hintergrund bleibt der Textpuffer begrenzt.
            const text = decoder.push(samples);
            if (text) {
                pending += text;
                if (pending.length > 32000) {
                    if (tickerStart !== null) tickerStart = Math.max(0,tickerStart-(pending.length-32000));
                    pending = pending.slice(-32000);
                }
            }
            dirty = true;
        },
        paint(time) {
            // Auch ohne weitere Audiopakete alte Messwerte und Sync verwerfen.
            if (!dirty && time>=staleAt) {
                staleAt = Infinity;
                decoder = undefined;
                awaitingText = true;
                tickerStart = 0;
                updateStatus();
            }
            if (!dirty || time < nextPaint) return;
            staleAt = time+1200;
            dirty = false;
            nextPaint = time + 100;
            if (tickerStart !== null) onReset();
            if (pending) {
                const text = pending.slice(tickerStart ?? 0);
                // Pro Signal einmal oeffnen. Manuelles Einklappen waehrend
                // derselben Aussendung respektieren, auch ohne Laufband.
                if (awaitingText && /\S/.test(pending)) {
                    awaitingText = false;
                    onFirstText();
                }
                setText(output.textContent+pending);
                if (text) onText(text);
            }
            if (!decoder.lock) awaitingText = true;
            tickerStart = null;
            updateStatus();
        }
    };
}
