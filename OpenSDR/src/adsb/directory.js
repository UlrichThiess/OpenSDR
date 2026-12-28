import airlines from './airlines.json' with {type:'json'};
import { language, locale } from '../i18n.js';

const lang=['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const title=['Fluggesellschaften','Airlines','Compagnies aériennes','Compagnie aeree','Aerolíneas','Luchtvaartmaatschappijen','Linie lotnicze','Companhias aéreas'][lang];
// Eine Flugkennung kann auch eine Registrierung oder ein taktisches Rufzeichen sein.
export function airlineLabel(call='') {
    const match=/^([A-Z]{3}) *[0-9][A-Z0-9]{0,3}$/.exec(call);
    const airline=match && airlines[match[1]];
    if (airline) return labelFor(airline[1],countryName(airline[2]));
}

const regions=new Intl.DisplayNames(locale,{type:'region',fallback:'none'});
const countries=new Map();
function countryName(code) {
    if (!code) return '';
    if (!countries.has(code)) countries.set(code,regions.of(code) || '');
    return countries.get(code);
}
const labelFor=(name,country)=>country ? name+' · '+country : name;

const normalize=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toUpperCase();
let index;
export function airlineSearch(text) {
    index ??= Object.entries(airlines).map(([icao,[iata,name,code]])=>{
        const country=countryName(code);
        return {icao,iata,name,country,key:normalize([icao,iata,name,country].join(' '))};
    });
    const tokens=normalize(text.trim()).split(/\s+/);
    return text.trim() ? index.filter(row=>tokens.every(t=>row.key.includes(t))) : index;
}

export function initDirectory($) {
    const toggle=$('adsb-airlines'), table=$('adsb-table'), directory=$('adsb-directory');
    const filter=$('adsb-filter'), list=$('adsb-companies'), content=$('adsb-company-rows');
    toggle.setAttribute('aria-label',toggle.dataset.help=title);
    $('adsb-company-name').textContent=title;
    filter.placeholder='ICAO · IATA · '+title;
    filter.setAttribute('aria-label',title);

    // Die volle Hoehe bestimmt den Scrollbalken. Nur der sichtbare Ausschnitt
    // und ein kleiner Puffer werden beim Scrollen in die Seite eingesetzt.
    const height=26, buffer=6;
    let rows=[], first, end;
    function render() {
        if (directory.hidden) return;
        const top=Math.max(0,Math.floor(list.scrollTop/height));
        const start=Math.max(0,top-top%buffer-buffer);
        const limit=Math.min(rows.length,start+Math.ceil(list.clientHeight/height)+3*buffer);
        if (first===start && end===limit) return;
        first=start;
        end=limit;
        const doc=list.ownerDocument;
        const items=[];
        for (let i=first;i<end;i++) {
            const {icao,iata,name,country}=rows[i];
            const row=doc.createElement('div');
            row.className='adsb-company';
            row.style.height=height+'px';
            row.setAttribute('role','listitem');
            row.setAttribute('aria-posinset',String(i+1));
            row.setAttribute('aria-setsize',String(rows.length));
            row.dataset.help=labelFor(name,country);
            for (const value of [icao,iata || '—',row.dataset.help]) {
                const span=doc.createElement('span');
                span.textContent=value;
                row.append(span);
            }
            items.push(row);
        }
        content.style.paddingTop=first*height+'px';
        content.replaceChildren(...items);
    }
    function search() {
        rows=airlineSearch(filter.value);
        $('adsb-company-count').textContent=rows.length.toLocaleString(locale);
        list.scrollTop=0;
        content.style.height=rows.length*height+'px';
        first=undefined;
        render();
    }
    function show(open) {
        directory.hidden=!open;
        table.hidden=open;
        toggle.setAttribute('aria-expanded',String(open));
        if (open) { search(); filter.focus(); }
    }
    list.addEventListener('scroll',render,{passive:true});
    if (typeof ResizeObserver==='function') new ResizeObserver(render).observe(list);
    toggle.addEventListener('click',()=>show(directory.hidden));
    filter.addEventListener('input',search);
    directory.addEventListener('keydown',event=>{
        if (event.key!=='Escape') return;
        event.preventDefault();
        event.stopPropagation();
        if (filter.value) { filter.value=''; search(); }
        else { show(false); toggle.focus(); }
    });
    show(false);
    return ()=>show(false);
}
