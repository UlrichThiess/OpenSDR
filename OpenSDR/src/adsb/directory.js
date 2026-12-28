import airlines from './airlines.json' with {type:'json'};
import { language } from '../i18n.js';

const lang=['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const title=['Fluggesellschaften','Airlines','Compagnies aériennes','Compagnie aeree','Aerolíneas','Luchtvaartmaatschappijen','Linie lotnicze','Companhias aéreas'][lang];
const previous=['Zurück','Previous','Précédent','Indietro','Anterior','Vorige','Wstecz','Anterior'][lang];
const next=['Weiter','Next','Suivant','Avanti','Siguiente','Volgende','Dalej','Seguinte'][lang];
const hint=[
    '* Aus ICAO-Kürzel und Ziffern abgeleitet. Die gebuchte Flugnummer kann abweichen.',
    '* Inferred from ICAO code and digits. The booked flight number may differ.',
    '* Déduit du code OACI et des chiffres. Le numéro du billet peut différer.',
    '* Deducibile da codice ICAO e cifre. Il numero sul biglietto può differire.',
    '* Se deduce del código OACI y los dígitos. El número del billete puede ser distinto.',
    '* Afgeleid van de ICAO-code en cijfers. Het geboekte vluchtnummer kan afwijken.',
    '* Na podstawie kodu ICAO i cyfr. Numer lotu na bilecie może być inny.',
    '* Inferido do código ICAO e dos dígitos. O número no bilhete pode ser diferente.'
][lang];

// Eine Flugkennung kann auch eine Registrierung oder ein taktisches
// Rufzeichen sein. Nur bei reinen Ziffern eine IATA-Nummer vorschlagen.
export function flightIdentity(call='') {
    const match=/^([A-Z]{3}) *([0-9][A-Z0-9]{0,3})$/.exec(call);
    const airline=match && airlines[match[1]];
    if (!airline) return {};
    const [iata,company]=airline;
    const number=iata && /^\d+$/.test(match[2]) ? iata+match[2] : undefined;
    return {company,number};
}

const normalize=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toUpperCase();
let index;
export function airlineSearch(text) {
    index ??= Object.entries(airlines).map(([icao,[iata,name]])=>({icao,iata,name,key:normalize([icao,iata,name].join(' '))}));
    const tokens=normalize(text.trim()).split(/\s+/);
    return text.trim() ? index.filter(row=>tokens.every(t=>row.key.includes(t))) : index;
}

export function initDirectory($) {
    const toggle=$('adsb-airlines'), table=$('adsb-table'), directory=$('adsb-directory');
    const filter=$('adsb-filter'), list=$('adsb-companies'), back=$('adsb-back'), forward=$('adsb-next');
    const label=(el,s)=>el.setAttribute('aria-label',el.dataset.help=s);
    label(toggle,title);
    label(back,previous);
    label(forward,next);
    $('adsb-flight').dataset.help=hint;
    $('adsb-company-name').textContent=title;
    filter.placeholder='ICAO · IATA · '+title;
    filter.setAttribute('aria-label',title);
    const size=50;
    let offset=0;
    function page() {
        const rows=airlineSearch(filter.value);
        list.replaceChildren();
        const doc=list.ownerDocument;
        for (const {icao,iata,name} of rows.slice(offset,offset+size)) {
            const row=doc.createElement('div');
            row.className='adsb-company';
            for (const value of [icao,iata || '—',name]) {
                const span=doc.createElement('span');
                span.textContent=value;
                row.append(span);
            }
            list.append(row);
        }
        list.scrollTop=0;
        back.disabled=!offset;
        forward.disabled=offset+size>=rows.length;
        $('adsb-page').textContent=rows.length ? (offset+1)+'–'+Math.min(offset+size,rows.length)+' / '+rows.length : '0';
    }
    function show(open) {
        directory.hidden=!open;
        table.hidden=open;
        toggle.setAttribute('aria-expanded',String(open));
        if (open) { page(); filter.focus(); }
    }
    toggle.addEventListener('click',()=>show(directory.hidden));
    filter.addEventListener('input',()=>{ offset=0; page(); });
    directory.addEventListener('keydown',event=>{
        if (event.key!=='Escape') return;
        event.preventDefault();
        event.stopPropagation();
        if (filter.value) { filter.value=''; offset=0; page(); }
        else { show(false); toggle.focus(); }
    });
    back.addEventListener('click',()=>{ offset=Math.max(0,offset-size); page(); });
    forward.addEventListener('click',()=>{ offset+=size; page(); });
    show(false);
    return ()=>show(false);
}
