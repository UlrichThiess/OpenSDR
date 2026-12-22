import { language, locale } from './i18n.js';
import { RttyDecoder, rttyProfiles, rttyProfile, rttyTones } from './rtty.js';
import { copyText } from './clipboard.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    demo:['Testsignal','Test signal','Signal de test','Segnale di prova','Señal de prueba','Testsignaal','Sygnał testowy','Sinal de teste'],
    waiting:['Warte auf RTTY','Waiting for RTTY','Attente RTTY','In attesa di RTTY','Esperando RTTY','Wachten op RTTY','Oczekiwanie na RTTY','A aguardar RTTY'],
    idle:['Angehalten','Stopped','Arrêté','Fermo','Detenido','Gestopt','Zatrzymano','Parado'],
    auto:['Auto','Auto','Auto','Auto','Auto','Auto','Auto','Auto'],
    normal:['Normal','Normal','Normale','Normale','Normal','Normaal','Normalna','Normal'],
    reverse:['Invertiert','Inverted','Inversée','Invertita','Invertida','Omgekeerd','Odwrócona','Invertida'],
    polarity:['Polarität','Polarity','Polarité','Polarità','Polaridad','Polariteit','Polaryzacja','Polaridade'],
    copy:['Kopieren','Copy','Copier','Copia','Copiar','Kopiëren','Kopiuj','Copiar'],
    clear:['Leeren','Clear','Effacer','Cancella','Borrar','Wissen','Wyczyść','Limpar']
};
const label = key => labels[key][lang];
const number = new Intl.NumberFormat(locale,{maximumFractionDigits:2});
const description = p => number.format(p.baud)+' Bd · '+p.shiftHz+' Hz';

// Pro Sitzung nur den aktuellen Empfang halten. Beim Stoppen bleibt der
// letzte Text zum Lesen und Kopieren stehen. Paketluecken trennen Zeichen.
export function initRtty({ $, onProfile, onCopy, onText, onReset }) {
    const profile = $('rtty-profile'), polarity = $('rtty-polarity'), caption = $('rtty-caption');
    const status = $('rtty-status'), tones = $('rtty-tones'), output = $('rtty-text');
    const copy = $('rtty-copy'), clear = $('rtty-clear');
    let active, running, source, hz, selected, decoder, rate, gaps;
    const setText = text => {
        const follow = output.scrollTop + output.clientHeight >= output.scrollHeight-12;
        output.textContent = text.slice(-32000);
        if (follow) output.scrollTop = output.scrollHeight;
        copy.disabled = clear.disabled = !text;
    };
    function updateStatus() {
        const sign = decoder?.lock;
        const text = !running ? label('idle') : !sign ? label('waiting') : label(sign>0 ? 'normal' : 'reverse');
        if (status.textContent !== text) {
            status.textContent = text;
            status.dataset.sync = String(Boolean(sign));
        }
    }
    function reset() {
        decoder = gaps = undefined;
        onReset();
        updateStatus();
    }
    function settings() {
        if (!active) return;
        selected = profile.value === 'auto' ? rttyProfile(hz) : rttyProfiles[Number(profile.value)];
        tones.textContent = rttyTones(selected).map(value=>number.format(value)).join(' / ')+' Hz';
        reset();
        onProfile(selected);
    }
    profile.replaceChildren(new Option('', 'auto'), ...rttyProfiles.map((p,i)=>new Option(description(p),String(i))));
    polarity.replaceChildren(...['auto','normal','reverse'].map(key=>new Option(label(key),key)));
    polarity.options[0].textContent = label('polarity')+' · '+label('auto');
    polarity.setAttribute('aria-label',label('polarity'));
    polarity.dataset.help = label('polarity')+' · '+[label('auto'),label('normal'),label('reverse')].join(' / ');
    profile.addEventListener('change',settings);
    polarity.addEventListener('change',reset);
    copy.textContent = label('copy');
    clear.textContent = label('clear');
    copy.addEventListener('click', event => {
        copyText(output.textContent).then(()=>onCopy(event,true),()=>onCopy(event,false));
    });
    clear.addEventListener('click',()=>{ setText(''); onReset(); });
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
                profile.options[0].textContent = label('auto')+' · '+description(preset);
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
                if (decoder) onReset();
                rate = sampleRate;
                decoder = new RttyDecoder(rate,selected,polarity.value);
            }
            const text = decoder.push(samples);
            if (text) {
                setText(output.textContent+text);
                onText(text);
            }
            updateStatus();
        }
    };
}
