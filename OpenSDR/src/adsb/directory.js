import { wireAdsbSort } from './sort.js';
import airlines from './airlines.json' with {type:'json'};
import { language, locale, t } from '../i18n.js';

const lang=['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const title=['Fluggesellschaften','Airlines','Compagnies aériennes','Compagnie aeree','Aerolíneas','Luchtvaartmaatschappijen','Linie lotnicze','Companhias aéreas'][lang];
// HFDL verwendet auch zweistellige IATA-Codes. Mehrdeutige Zuordnungen auslassen.
let byIata;
function iataAirline(call) {
    const prefix=/^([A-Z0-9]{2}) *[0-9][A-Z0-9]{0,3}$/.exec(call)?.[1];
    if (!prefix || /^N\d|^\d\d/.test(prefix)) return;
    if (!byIata) {
        byIata=new Map();
        for (const airline of Object.values(airlines)) {
            const code=airline[0];
            if (code) byIata.set(code,byIata.has(code) ? null : airline);
        }
    }
    return byIata.get(prefix);
}

// Eine Flugkennung kann auch eine Registrierung oder ein taktisches Rufzeichen sein.
export function airlineLabel(call='',allowIata=false) {
    const match=/^([A-Z]{3}) *[0-9][A-Z0-9]{0,3}$/.exec(call);
    const airline=match ? airlines[match[1]] : allowIata && iataAirline(call);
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
const collator=new Intl.Collator(locale,{sensitivity:'base',numeric:true});
export function airlineSearch(text, source) {
    index ??= Object.entries(airlines).map(([icao,[iata,name,code]])=>{
        const country=countryName(code);
        return {icao,iata,name,country,key:normalize([icao,iata,name,country].join(' '))};
    });
    const tokens=normalize(text.trim()).split(/\s+/);
    const rows=source ?? index;
    return text.trim() ? rows.filter(row=>tokens.every(t=>row.key.includes(t))) : rows;
}

export function initDirectory($,sort={},persist=()=>{}) {
    const toggle=$('adsb-airlines'), table=$('adsb-table'), directory=$('adsb-directory');
    const filter=$('adsb-filter'), list=$('adsb-companies'), content=$('adsb-company-rows');
    toggle.setAttribute('aria-label',toggle.dataset.help=title);
    $('adsb-company-name').textContent=title;
    $('adsb-company-country').textContent=t('Land');
    sort.companies ??= {key:'icao',direction:1};
    let sorted;
    wireAdsbSort($,'companies',sort,()=>{ sorted=undefined; search(); },persist);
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
            row.setAttribute('role','row');
            row.setAttribute('aria-rowindex',String(i+2));
            row.dataset.help=labelFor(name,country);
            for (const value of [icao,iata || '—',name,country || '—']) {
                const span=doc.createElement('span');
                span.setAttribute('role','cell');
                span.textContent=value;
                row.append(span);
            }
            items.push(row);
        }
        content.style.paddingTop=first*height+'px';
        content.replaceChildren(...items);
    }
    function search() {
        // Den Index erst beim Oeffnen aufbauen und nur bei Spaltenwechsel neu sortieren.
        if (!sorted) {
            const {key,direction}=sort.companies;
            sorted=airlineSearch('');
            if (key!=='icao' || direction!==1) sorted=sorted.slice().sort((a,b)=>{
                if (!a[key] || !b[key]) return Number(!a[key])-Number(!b[key]) || collator.compare(a.icao,b.icao);
                return direction*collator.compare(a[key],b[key]) || collator.compare(a.icao,b.icao);
            });
        }
        rows=airlineSearch(filter.value,sorted);
        $('adsb-company-table').setAttribute('aria-rowcount',String(rows.length+1));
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
