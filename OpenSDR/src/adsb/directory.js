import airlines from './airlines.json' with {type:'json'};
import { language } from '../i18n.js';

const lang=['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const title=['Fluggesellschaften','Airlines','Compagnies aériennes','Compagnie aeree','Aerolíneas','Luchtvaartmaatschappijen','Linie lotnicze','Companhias aéreas'][lang];
const previous=['Zurück','Previous','Précédent','Indietro','Anterior','Vorige','Wstecz','Anterior'][lang];
const next=['Weiter','Next','Suivant','Avanti','Siguiente','Volgende','Dalej','Seguinte'][lang];
// Eine Flugkennung kann auch eine Registrierung oder ein taktisches Rufzeichen sein.
export function airlineName(call='') {
    const match=/^([A-Z]{3}) *[0-9][A-Z0-9]{0,3}$/.exec(call);
    return match ? airlines[match[1]]?.[1] : undefined;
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
