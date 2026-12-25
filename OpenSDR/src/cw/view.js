import { filterWidth } from '../bandwidth.js';
import { language, t } from '../i18n.js';
import { radioFrequency } from '../frequency.js';
import { copyText } from '../clipboard.js';
import { initContextMenu } from '../context-menu.js';
import { CwDecoder } from './decoder.js';
import { NdbIdentification, ndbFrequency } from './ndb.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    quality:['CW-Signalqualität','CW signal quality','Qualité du signal CW','Qualità del segnale CW','Calidad de la señal CW','CW-signaalkwaliteit','Jakość sygnału CW','Qualidade do sinal CW'],
    help:[
        'Die Qualität bewertet die Deutlichkeit des Tons und die Regelmäßigkeit der Punkte und Striche. Der Wert ist eine Schätzung, keine Zeichenfehlerrate.',
        'Quality estimates tone clarity and the consistency of dots and dashes. It is not a character error rate.',
        'La qualité estime la netteté du son et la régularité des points et traits. Elle ne mesure pas le taux d’erreur.',
        'La qualità stima la chiarezza del tono e la regolarità di punti e linee. Non indica il tasso di errore.',
        'La calidad estima la claridad del tono y la regularidad de puntos y rayas. No indica la tasa de errores.',
        'De kwaliteit schat de helderheid van de toon en de regelmaat van punten en strepen. Dit is geen foutpercentage.',
        'Jakość ocenia wyrazistość tonu i regularność kropek i kresek. Nie określa stopy błędów.',
        'A qualidade estima a nitidez do tom e a regularidade dos pontos e traços. Não indica a taxa de erros.'
    ],
    waiting:['Warte auf Signal','Waiting for signal','En attente du signal','In attesa del segnale','Esperando señal','Wachten op signaal','Oczekiwanie na sygnał','A aguardar sinal'],
    stopped:['Angehalten','Stopped','Arrêté','Fermo','Detenido','Gestopt','Zatrzymano','Parado'],
    copy:['Kopieren','Copy','Copier','Copia','Copiar','Kopiëren','Kopiuj','Copiar'],
    clear:['Leeren','Clear','Effacer','Cancella','Borrar','Wissen','Wyczyść','Limpar']
};
const label = key => labels[key][lang];

export function initCw({ $, onCopy, onFirstText, stations }) {
    const meter = $('cw-quality'), caption = $('cw-caption'), output = $('cw-text');
    const status = $('cw-status'), site = $('cw-site'), copy = $('cw-copy'), clear = $('cw-clear');
    let running = false, am, selected, hz, source, tone, bandwidth, decoder, rate, gaps;
    let identification, detected, revealed, revealPending, expiry, lastQuality, lineBreak, lastPaint;
    meter.setAttribute('aria-label',label('quality'));
    meter.dataset.help = label('help');
    copy.textContent = label('copy');
    clear.textContent = label('clear');

    function display() {
        const quality = decoder?.quality || 0;
        if (quality !== lastQuality) {
            meter.textContent = quality+' %';
            meter.style.setProperty('--rate-fill',quality+'%');
            meter.setAttribute('aria-valuenow',String(quality));
            lastQuality = quality;
        }
        const readout = quality ? decoder.wpm+' WPM · '+decoder.frequency+' Hz' :
            label(running ? 'waiting' : 'stopped');
        if (status.textContent !== readout) {
            status.textContent = readout;
            meter.dataset.helpDetail = readout;
        }
        const title = detected ? 'NDB · '+detected.id : hz ? radioFrequency(hz) : '';
        if (caption.textContent !== title) caption.textContent = title;
        const detail = detected ? (detected.confirmed ? detected.sites.join(' / ') : t('Unbestätigt')) : '';
        if (site.textContent !== detail) {
            site.textContent = detail;
            site.dataset.help = detail;
        }
        site.hidden = !detail;
    }

    function replace(text) {
        const follow = output.scrollTop + output.clientHeight >= output.scrollHeight-12;
        output.textContent = text.slice(-32000);
        if (follow) output.scrollTop = output.scrollHeight;
        copy.disabled = clear.disabled = !text;
    }

    function append(text) {
        if (lineBreak || !output.textContent) text = text.trimStart();
        replace(output.textContent+(lineBreak && output.textContent ? '\n' : '')+text);
        lineBreak = false;
        if (!revealed) revealPending = true;
    }

    function word(value) {
        if (!ndbFrequency(hz)) return;
        const match = identification.accept(value,decoder.now,stations(),am);
        if (!match) return;
        detected = match;
        lastPaint = -Infinity;
        if (am && !selected) {
            lineBreak = true;
            append(value);
        }
    }

    function reset() {
        clearTimeout(expiry);
        decoder = gaps = undefined;
        lastPaint = -Infinity;
        identification = new NdbIdentification(hz);
        lineBreak = true;
    }

    const menu = initContextMenu(output,$('cw-menu'),[copy,clear],(button,event) => {
        if (button === copy) {
            copyText(output.textContent).then(()=>onCopy(event,true),()=>onCopy(event,false));
        } else {
            reset();
            detected = null;
            replace('');
            display();
        }
    });
    replace('');
    display();

    return {
        get ndb() { return running && am && (selected || !!detected || revealed); },
        sync(state, receiver) {
            const nextAm = state.mode === 'AM';
            const active = state.playing && (state.mode === 'CW' || (nextAm && ndbFrequency(state.hz)));
            selected = state.tunedStation?.nav === 'NDB';
            if (!active && !running) return;
            const nextTone = Number($('cw-tone').value) || 600;
            const nextWidth = filterWidth($('bandwidth')) || 500;
            const changed = active && (state.hz !== hz || receiver !== source || nextAm !== am);
            if (!changed && active === running && tone === nextTone && bandwidth === nextWidth) return;
            if (changed) {
                hz = state.hz;
                source = receiver;
                am = nextAm;
                detected = null;
                replace('');
            }
            if (active && !running) detected = null;
            if (changed || !active) revealed = false;
            tone = nextTone;
            bandwidth = nextWidth;
            running = active;
            reset();
            menu.close();
            display();
        },
        receive(samples,sampleRate,gapCount) {
            if (!running || !samples?.length) return;
            const gap = typeof gapCount === 'boolean' ? gapCount : gaps != null && gapCount > gaps;
            if (gap || rate !== sampleRate) reset();
            rate = sampleRate;
            gaps = gapCount;
            decoder ??= new CwDecoder(rate,{ ndb:am, tone, bandwidth,
                onText:text=>{
                    // Beim freien Abstimmen in AM das Fenster erst bei einer
                    // erkannten Kennung oeffnen. Ausgewaehlte NDB direkt mitlesen.
                    if (!am || selected) append(am ? text.replace(/^ /,'\n') : text);
                }, onWord:word });
            decoder.push(samples);
            if (decoder.quality !== lastQuality || (decoder.quality && decoder.now-lastPaint >= 250)) {
                lastPaint = decoder.now;
                display();
                clearTimeout(expiry);
                if (decoder.quality) expiry = setTimeout(()=>{ reset(); display(); },2500);
            }
            if (revealPending) {
                revealPending = false;
                revealed = true;
                onFirstText();
            }
        }
    };
}
