import { NavtexDecoder } from './decoder.js';
import { initContextMenu } from '../context-menu.js';
import { copyText } from '../clipboard.js';
import { radioFrequency } from '../frequency.js';
import { language, t } from '../i18n.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    copy:['Kopieren','Copy','Copier','Copia','Copiar','Kopiëren','Kopiuj','Copiar'],
    clear:['Leeren','Clear','Effacer','Cancella','Borrar','Wissen','Wyczyść','Limpar'],
    stopped:['Angehalten','Stopped','Arrêté','Fermo','Detenido','Gestopt','Zatrzymano','Parado'],
    waiting:['Warte auf NAVTEX','Waiting for NAVTEX','Attente NAVTEX','Attesa NAVTEX','Esperando NAVTEX','Wachten op NAVTEX','Oczekiwanie na NAVTEX','A aguardar NAVTEX'],
    sync:['Synchron','In sync','Synchronisé','Sincronizzato','Sincronizado','Synchroon','Synchronizacja','Sincronizado'],
    help:[
        'Die Qualität berücksichtigt die Trennung der beiden Töne und die Übereinstimmung der doppelt gesendeten Zeichen. Ohne Synchronisation fällt der Wert auf null.',
        'Quality reflects tone separation and agreement between duplicate characters. It drops to zero without synchronisation.',
        'La qualité reflète la séparation des tons et la concordance des caractères répétés. Elle tombe à zéro sans synchronisation.',
        'La qualità dipende dalla separazione dei toni e dalla corrispondenza dei caratteri ripetuti. Vale zero senza sincronizzazione.',
        'La calidad refleja la separación de tonos y la coincidencia entre caracteres repetidos. Sin sincronización baja a cero.',
        'De kwaliteit volgt de toonscheiding en overeenkomst tussen herhaalde tekens. Zonder synchronisatie is de waarde nul.',
        'Jakość zależy od separacji tonów i zgodności powtarzanych znaków. Bez synchronizacji spada do zera.',
        'A qualidade reflete a separação dos tons e a concordância dos caracteres repetidos. Sem sincronização desce a zero.'
    ]
};
const label = key => labels[key][lang];

export function initNavtex({$,reveal,onCopy}) {
    const meter = $('navtex-quality'), caption = $('navtex-caption'), status = $('navtex-status');
    const output = $('navtex-text'), copy = $('navtex-copy'), clear = $('navtex-clear');
    let running = false, source, hz, decoder, gaps, header = '', pending = '', previousQuality;
    meter.setAttribute('aria-label',label('help'));
    meter.dataset.help = label('help');
    copy.textContent = label('copy');
    clear.textContent = label('clear');

    function display() {
        const q = decoder?.quality || 0;
        if (previousQuality!==q) {
            meter.textContent = q+' %';
            meter.style.setProperty('--rate-fill',q+'%');
            meter.setAttribute('aria-valuenow',String(q));
            previousQuality = q;
        }
        // B1 allein identifiziert keinen Ort. Die Kopfzeile zeigt die
        // empfangene Meldungskennung, nie einen aus der Uhrzeit geratenen Sender.
        const title = source==='demo' ? t('Testsignal') : header || (hz ? radioFrequency(hz) : '');
        if (caption.textContent!==title) caption.textContent = title;
        const state = label(!running ? 'stopped' : decoder?.locked ? 'sync' : 'waiting');
        const text = state+' · 100 Bd · 170 Hz';
        if (status.textContent!==text) {
            status.textContent = text;
            status.dataset.sync = String(!!decoder?.locked);
        }
    }
    function replace(text) {
        const follow = output.scrollTop+output.clientHeight>=output.scrollHeight-12;
        output.textContent = text.slice(-32000);
        if (follow) output.scrollTop = output.scrollHeight;
        copy.disabled = clear.disabled = !text;
    }
    const menu = initContextMenu(output,$('navtex-menu'),[copy,clear],(button,event)=>{
        if (button===copy) copyText(output.textContent).then(()=>onCopy(event,true),()=>onCopy(event,false));
        else {
            pending = header = '';
            replace('');
            display();
        }
    });
    function reset() {
        decoder = gaps = undefined;
        pending = output.textContent ? '\n' : '';
        header = '';
    }
    replace('');
    display();
    return {
        sync(state,receiver,playing=state.playing) {
            const active = playing && state.mode==='NAVTEX';
            if (!active && !running) return;
            if (active===running && state.hz===hz && receiver===source) return;
            const opening = active && !running;
            if (active && (state.hz!==hz || source!==receiver)) replace('');
            running = active;
            if (active) {
                hz = state.hz;
                source = receiver;
            }
            reset();
            menu.close();
            display();
            if (opening) reveal();
        },
        receive(samples,rate,gapCount) {
            if (!running || !samples?.length) return;
            const gap = typeof gapCount==='boolean' ? gapCount : gaps!=null && gapCount>gaps;
            if (gap || (decoder && decoder.rate!==rate)) reset();
            gaps = gapCount;
            decoder ??= new NavtexDecoder(rate,ch=>{pending+=ch;});
            decoder.push(samples);
            if (pending) {
                // Auch wenn mehrere Zeichen im selben Audioblock ankommen.
                const previous = output.textContent;
                const recent = previous.slice(-16)+pending;
                for (const match of recent.matchAll(/ZCZC\s*([A-Z]{2}\d{2})/g)) header = match[1];
                replace((previous+pending).trimStart());
                pending = '';
            }
            display();
        }
    };
}
