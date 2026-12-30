import StanagWorker from './worker.js?worker&inline';
import { profiles } from './coding.js';
import { Output, formats } from './output.js';
import { initContextMenu } from '../context-menu.js';
import { copyText } from '../clipboard.js';
import { radioFrequency } from '../frequency.js';
import { language, locale, t } from '../i18n.js';
import { readLocal, writeLocal } from '../settings-storage.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    rate:['Datenrate','Data rate','Débit','Velocità','Velocidad','Datasnelheid','Przepływność','Taxa'],
    output:['Ausgabe','Output','Sortie','Uscita','Salida','Uitvoer','Wyjście','Saída'],
    copy:['Kopieren','Copy','Copier','Copia','Copiar','Kopiëren','Kopiuj','Copiar'],
    clear:['Leeren','Clear','Effacer','Cancella','Borrar','Wissen','Wyczyść','Limpar'],
    stopped:['Angehalten','Stopped','Arrêté','Fermo','Detenido','Gestopt','Zatrzymano','Parado'],
    waiting:['Warte…','Waiting…','En attente…','In attesa…','Esperando…','Wachten…','Oczekiwanie…','A aguardar…'],
    sync:['Synchron','In sync','Synchronisé','Sincronizzato','Sincronizado','Synchroon','Synchronizacja','Sincronizado'],
    frames:['Rahmen','Frames','Trames','Trame','Tramas','Frames','Ramki','Tramas'],
    short:['kurz','short','court','breve','corto','kort','krótki','curto'],
    long:['lang','long','long','lungo','largo','lang','długi','longo'],
    uncoded:['ohne FEC','no FEC','sans FEC','senza FEC','sin FEC','zonder FEC','bez FEC','sem FEC'],
    help:[
        'Übereinstimmung der Synchron- und Referenzzeichen. Ohne Synchronisation fällt der Wert auf null.',
        'Correlation of sync and reference symbols. Zero when out of sync.',
        'Corrélation des symboles de synchronisation et de référence. Zéro sans synchronisation.',
        'Correlazione dei simboli di sincronismo e riferimento. Zero senza sincronizzazione.',
        'Correlación de símbolos de sincronización y referencia. Cero sin sincronización.',
        'Overeenkomst van synchronisatie- en referentiesymbolen. Nul zonder synchronisatie.',
        'Zgodność symboli synchronizacji i odniesienia. Zero bez synchronizacji.',
        'Correlação dos símbolos de sincronização e referência. Zero sem sincronização.'
    ],
    auto:[
        'Auto prüft die Fehlerkorrektur. Bei langer Verschachtelung dauert das rund zehn Sekunden. Betriebsarten ohne FEC sind manuell wählbar.',
        'Auto checks error correction. Long interleaving takes about ten seconds. Select uncoded modes manually.',
        'Auto vérifie la correction des erreurs. Entrelacement long, environ dix secondes. Sélection manuelle sans FEC.',
        'Auto controlla la correzione degli errori. Circa dieci secondi con interleaving lungo. Selezione manuale senza FEC.',
        'Auto comprueba la corrección de errores. Unos diez segundos con entrelazado largo. Selección manual sin FEC.',
        'Auto controleert foutcorrectie. Lange interleaving duurt ongeveer tien seconden. Handmatige keuze zonder FEC.',
        'Auto sprawdza korekcję błędów. Długi przeplot zajmuje około dziesięciu sekund. Tryby bez FEC wybierane ręcznie.',
        'Auto verifica a correção de erros. Cerca de dez segundos com entrelaçamento longo. Seleção manual sem FEC.'
    ]
};
const label = key=>labels[key][lang];
const number = new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format;
const describe = key=>number(parseInt(key,10))+' bit/s · '+label({S:'short',L:'long',U:'uncoded'}[key.at(-1)]);

export function initStanag({$,reveal,onCopy}) {
    const meter=$('stanag-quality'), caption=$('stanag-caption'), status=$('stanag-status');
    const text=$('stanag-text'), copy=$('stanag-copy'), clear=$('stanag-clear');
    const profile=$('stanag-profile'), format=$('stanag-format');
    const output = new Output();
    const key='opensdr-stanag-v1', saved=readLocal(key);
    const save=()=>writeLocal(key,{profile:profile.value,format:format.value});
    let source,hz,running=false,worker,gaps;
    profile.labels[0].textContent=label('rate');
    format.labels[0].textContent=label('output');
    profile.dataset.help=label('auto');
    profile.add(new Option('Auto','auto'));
    for (const id of profiles) profile.add(new Option(describe(id),id));
    for (const [id,name] of Object.entries(formats)) format.add(new Option(name,id));
    if (profiles.includes(saved?.profile)) profile.value=saved.profile;
    if (Object.hasOwn(formats,saved?.format)) format.value=saved.format;
    copy.textContent=label('copy');
    clear.textContent=label('clear');
    meter.setAttribute('aria-label',label('help'));

    function render() {
        const follow=text.scrollTop+text.clientHeight>=text.scrollHeight-12;
        text.textContent=output.text(format.value);
        if (follow) text.scrollTop=text.scrollHeight;
        const auto=output.bytes.length ? 'Auto ('+formats[output.auto]+')' : 'Auto';
        if (format.options[0].text!==auto) format.options[0].text=auto;
        copy.disabled=!text.textContent;
        clear.disabled=!output.bytes.length && copy.disabled;
    }
    function display({locked,quality=0,frames=0,offsetHz,profile:id,bits}={}) {
        if (!locked) output.gap();
        if (locked && bits?.length) {
            output.append(bits);
            render();
        }
        const value=quality+' %';
        if (meter.textContent!==value) {
            meter.textContent=value;
            meter.style.setProperty('--rate-fill',quality+'%');
            meter.setAttribute('aria-valuenow',String(quality));
        }
        meter.dataset.help=label('help')+(locked ? '\n'+number(1800+offsetHz)+' Hz · '+number(frames)+' '+label('frames') : '');
        const auto=locked && id && profile.value==='auto' ? 'Auto ('+describe(id)+')' : 'Auto';
        if (profile.options[0].text!==auto) profile.options[0].text=auto;
        caption.textContent=source==='demo' ? t('Testsignal') : hz ? radioFrequency(hz) : '';
        status.dataset.sync=String(!!locked);
        status.textContent=label(!running ? 'stopped' : locked ? 'sync' : 'waiting')+' · '+number(2400)+' Bd'+
            (locked ? ' · '+number(frames)+' '+label('frames') : '');
    }
    const menu=initContextMenu(text,$('stanag-menu'),[copy,clear],(button,event)=>{
        if (button===copy) copyText(text.textContent).then(()=>onCopy(event,true),()=>onCopy(event,false));
        else { output.clear(); render(); }
    });
    function reset(clearText) {
        worker?.terminate();
        worker=gaps=undefined;
        if (clearText) { output.clear(); render(); }
        menu.close();
        display();
    }
    profile.addEventListener('change',()=>{save();reset(true);});
    format.addEventListener('change',()=>{save();render();});
    render();
    display();
    return {
        sync(state,receiver,playing=state.playing) {
            const active=playing && state.mode==='STANAG';
            if (!active && !running || active===running && state.hz===hz && receiver===source) return;
            const opening=active && !running;
            running=active;
            if (active) { hz=state.hz; source=receiver; }
            reset(active);
            if (opening) reveal();
        },
        receive(samples,rate,gapCount) {
            if (!running || !samples?.length) return;
            if (!worker) {
                const current=worker=new StanagWorker();
                current.onmessage=({data})=>{ if (worker===current) display(data); };
                current.onerror=event=>{
                    if (worker!==current) return;
                    console.warn('OpenSDR STANAG 4285',event.message);
                    reset(false);
                };
            }
            const gap=typeof gapCount==='boolean' ? gapCount : gaps!=null && gapCount>gaps;
            gaps=gapCount;
            const part=samples.slice();
            worker.postMessage({samples:part,rate,gap,profile:profile.value},[part.buffer]);
        }
    };
}
