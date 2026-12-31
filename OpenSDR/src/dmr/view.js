import { language, t } from '../i18n.js';
import { readLocal, writeLocal } from '../settings-storage.js';
import { radioFrequency } from '../frequency.js';

const lang=['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const captions={
    slot:['Wiedergabe','Playback','Écoute','Riproduzione','Reproducción','Weergave','Odtwarzanie','Reprodução'],
    voice:['Sprache','Voice','Voix','Voce','Voz','Spraak','Głos','Voz'],
    privacy:['Verschlüsselt','Encrypted','Chiffré','Cifrato','Cifrado','Versleuteld','Szyfrowane','Cifrado'],
    data:['Daten','Data','Données','Dati','Datos','Gegevens','Dane','Dados'],
    idle:['Frei','Idle','Libre','Libero','Libre','Vrij','Wolny','Livre'],
    start:['Ruf','Call','Appel','Chiamata','Llamada','Oproep','Połączenie','Chamada'],
    end:['Ende','End','Fin','Fine','Fin','Einde','Koniec','Fim'],
    waiting:['Warte…','Waiting…','Attente…','Attesa…','Esperando…','Wachten…','Oczekiwanie…','A aguardar…'],
    quality:['Übereinstimmung mit den vier Sollpegeln erkannter DMR-Symbole','Match to the four expected DMR symbol levels',
        'Concordance avec les quatre niveaux DMR','Corrispondenza ai quattro livelli DMR','Coincidencia con los cuatro niveles DMR',
        'Overeenkomst met de vier DMR-niveaus','Zgodność z czterema poziomami DMR','Concordância com os quatro níveis DMR'],
    choose:['Auto spielt den ersten offenen Sprachruf. Beide Zeitschlitze bleiben sichtbar.',
        'Auto plays the first clear call. Both slots stay visible.','Auto diffuse le premier appel en clair. Les deux créneaux restent visibles.',
        'Auto riproduce la prima chiamata in chiaro. Entrambi gli slot restano visibili.',
        'Auto reproduce la primera llamada en claro. Ambos intervalos siguen visibles.',
        'Auto speelt de eerste open oproep af. Beide tijdsloten blijven zichtbaar.',
        'Auto odtwarza pierwszą jawną rozmowę. Obie szczeliny pozostają widoczne.',
        'Auto reproduz a primeira chamada em claro. Os dois intervalos ficam visíveis.']
};
const text=key=>captions[key][lang];
const label=e=>e.source ? e.source+' → '+(e.group?'TG ':'ID ')+e.target : '';
const title=e=>e.direct?'DMO':'TS '+e.slot;
const set=(el,value)=>{ if (el.textContent!==value) el.textContent=value; };

export function initDmr({$,reveal,setSlot,isDemo}) {
    const key='opensdr-dmr-slot-v1', slot=$('dmr-slot'), meter=$('dmr-quality'), log=$('dmr-history');
    const rows=[$('dmr-one'),$('dmr-two')], slots=[null,null];
    const saved=readLocal(key);
    slot.value=['1','2'].includes(saved)?saved:'0';
    setSlot(Number(slot.value));
    slot.labels[0].textContent=text('slot');
    slot.dataset.help=text('choose');
    slot.addEventListener('change',()=>{
        setSlot(Number(slot.value));
        writeLocal(key,slot.value);
    });
    meter.setAttribute('aria-label',text('quality'));
    meter.dataset.help=text('quality');
    let running=false,timer,hz,quality;
    function render() {
        const now=Date.now();
        rows.forEach((row,i)=>{
            const event=slots[i];
            const active=event && now-event.at<1000;
            const [ts,ids,details]=row.children;
            set(ts,active?title(event):'TS '+(i+1));
            set(ids,active ? label(event)||text(event.kind) : running?text('waiting'):'—');
            set(details,active ? [event.cc!=null?'CC '+event.cc:'',event.privacy?text('privacy'):
                event.source?text(event.kind):'',event.emergency?'SOS':''].filter(Boolean).join(' · ') : '');
            row.classList.toggle('dmr-audible',!!(active && event.audible));
        });
        if (!slots.some(e=>e && now-e.at<1000)) quality=null;
        const percent=Math.round(quality||0);
        set(meter,quality==null?'—':percent+' %');
        meter.setAttribute('aria-valuenow',String(percent));
        meter.style.setProperty('--rate-fill',percent+'%');
    }
    render();
    return {
        sync(state,playing=state.playing) {
            const on=state.mode==='DMR' && playing;
            const caption=isDemo() ? t('Testsignal') : state.tunedStation?.station || radioFrequency(state.hz);
            set($('dmr-caption'),on ? caption : '');
            if (running===on && (!on || hz===state.hz)) return;
            running=on;
            hz=state.hz;
            slots.fill(null); quality=null;
            clearInterval(timer);
            if (on) {
                log.replaceChildren();
                timer=setInterval(render,150);
                reveal();
            }
            render();
        },
        receive(events) {
            if (!running) return;
            const now=Date.now();
            for (const e of events) {
                const prev=slots[e.slot-1];
                quality=quality==null?e.quality:.85*quality+.15*e.quality;
                const current=slots[e.slot-1]={...e,at:now};
                if (!e.source || e.kind==='end' || e.kind==='idle') continue;
                if (prev && prev.kind!=='end' && prev.kind!=='idle' && now-prev.at<1000 &&
                    label(prev)===label(e) && prev.privacy===e.privacy) continue;
                const entry=log.ownerDocument.createElement('div');
                entry.textContent=new Date(now).toISOString().slice(11,19)+' UTC · '+title(current)+' · '+label(e)+
                    (e.privacy?' · '+text('privacy'):e.kind==='data'?' · '+text('data'):'');
                log.prepend(entry);
                while (log.childElementCount>100) log.lastElementChild.remove();
            }
        }
    };
}
