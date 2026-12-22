import { language, locale } from './i18n.js';
import { RttyDecoder, rttyProfiles, rttyProfile, rttyTones } from './rtty.js';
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
        'Lissajous-Anzeige zur Feinabstimmung. Bei richtiger Abstimmung liegt die Mark-Ellipse waagerecht und die Space-Ellipse senkrecht. Eine Verstimmung dreht das Kreuz. Die Frequenzen rechts sind die Sollwerte des Decoders.',
        'Lissajous tuning display. When tuned correctly, the Mark ellipse is horizontal and the Space ellipse vertical. Detuning rotates the cross. The frequencies on the right are the decoder targets.',
        'Affichage de Lissajous. Avec un accord correct, l’ellipse Mark est horizontale et l’ellipse Space verticale. Un décalage fait pivoter la croix. Les fréquences à droite sont les valeurs cibles du décodeur.',
        'Figura di Lissajous. Con la sintonia corretta, Mark è orizzontale e Space verticale. Uno scostamento fa ruotare la croce. A destra sono indicate le frequenze nominali del decodificatore.',
        'Figura de Lissajous. Con la sintonía correcta, Mark es horizontal y Space vertical. La desviación gira la cruz. A la derecha aparecen las frecuencias nominales del decodificador.',
        'Lissajous-figuur. Bij juiste afstemming is Mark horizontaal en Space verticaal. Bij een afwijking draait het kruis. Rechts staan de ingestelde frequenties van de decoder.',
        'Figura Lissajous. Przy prawidłowym dostrojeniu elipsa Mark jest pozioma, a Space pionowa. Odstrojenie obraca krzyż. Po prawej są częstotliwości zadane dekodera.',
        'Figura de Lissajous. Com a sintonia correta, Mark é horizontal e Space vertical. Um desvio roda a cruz. À direita aparecem as frequências nominais do descodificador.'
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
const description = p => number.format(p.baud)+' Bd / '+p.shiftHz+' Hz';
const auto = result => result ? label('auto')+' ('+result+')' : label('auto');

// Pro Sitzung nur den aktuellen Empfang halten. Beim Stoppen bleibt der
// letzte Text zum Lesen und Kopieren stehen. Paketluecken trennen Zeichen.
export function initRtty({ $, onProfile, onCopy, onText, onReset }) {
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
    let active, running, source, hz, selected, decoder, rate, gaps, lastQuality, lastSign;
    let tones = [], pending = '', dirty = false, nextPaint = 0;
    let selectedPolarity, tickerStart = null;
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
        const detail = tones.length ? text+'\n'+tones.join(' / ')+' Hz' : text;
        if (quality.dataset.helpDetail !== detail) quality.dataset.helpDetail = detail;
        const direction = sign || (selectedPolarity === 'reverse' ? -1 : 1);
        const markHz = tones.length ? tones[direction>0 ? 1 : 0]+' Hz' : '—';
        const spaceHz = tones.length ? tones[direction>0 ? 0 : 1]+' Hz' : '—';
        if (mark.textContent !== markHz) mark.textContent = markHz;
        if (space.textContent !== spaceHz) space.textContent = spaceHz;
        if (!decoder || !scope.closest('.is-collapsed, [hidden]')) paintRttyScope(scope,decoder?.scope,direction);
    }
    function reset() {
        // Noch nicht gezeichnete Zeichen auch nach Empfangsstopp erhalten.
        if (pending) setText(output.textContent+pending);
        dirty = false;
        tickerStart = null;
        selectedPolarity = polarity.value;
        nextPaint = 0;
        menu.close();
        decoder = gaps = undefined;
        onReset();
        updateStatus();
    }
    function settings() {
        if (!active) return;
        selected = profile.value === 'auto' ? rttyProfile(hz) : rttyProfiles[Number(profile.value)];
        tones = rttyTones(selected).map(value=>number.format(value));
        reset();
        onProfile(selected);
    }
    profile.replaceChildren(new Option('', 'auto'), ...rttyProfiles.map((p,i)=>new Option(description(p),String(i))));
    polarity.replaceChildren(...['auto','normal','reverse'].map(key=>new Option(label(key),key)));
    profile.labels[0].textContent = label('profile');
    polarity.labels[0].textContent = label('polarity');
    polarity.dataset.help = label('polarity')+' · '+[label('auto'),label('normal'),label('reverse')].join(' / ');
    profile.addEventListener('change',settings);
    polarity.addEventListener('change',reset);
    copy.textContent = label('copy');
    clear.textContent = label('clear');
    profile.options[0].textContent = label('auto');
    setText('');
    updateStatus();
    return {
        sync(state,receiver,receiving = state.playing) {
            const enabled = state.mode === 'RTTY';
            const playing = enabled && receiving;
            const changed = hz !== state.hz || source !== receiver;
            if (running !== playing || active !== enabled || changed) {
                running = playing;
                reset();
            }
            if (!enabled) {
                if (active) onProfile(null);
                active = false;
                return;
            }
            if (!active || changed) {
                active = true;
                hz = state.hz; source = receiver;
                const preset = rttyProfile(hz);
                caption.textContent = source === 'demo' ? label('demo') : preset.call
                    ? 'DWD 2 Pinneberg · '+preset.call : new Intl.NumberFormat(locale,{maximumFractionDigits:3}).format(hz/1000)+' kHz';
                profile.options[0].textContent = auto(description(preset));
                if (changed) { profile.value = 'auto'; setText(''); }
                settings();
            }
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
            if (!dirty || time < nextPaint) return;
            dirty = false;
            nextPaint = time + 100;
            if (tickerStart !== null) onReset();
            if (pending) {
                const text = pending.slice(tickerStart ?? 0);
                setText(output.textContent+pending);
                if (text) onText(text);
            }
            tickerStart = null;
            updateStatus();
        }
    };
}
