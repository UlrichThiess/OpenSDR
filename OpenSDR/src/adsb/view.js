import { language, locale } from '../i18n.js';
import { distanceKm } from '../locator.js';
import { initDirectory, airlineName } from './directory.js';
import { createAircraftLookup } from './metadata.js';
import { SymbolQuality } from './quality.js';
import { mt } from '../muf-text.js';
import { Aircraft } from './messages.js';

const lang=['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels={
    quality:['ADS-B-Signalqualität','ADS-B signal quality','Qualité du signal ADS-B','Qualità del segnale ADS-B','Calidad de señal ADS-B','ADS-B-signaalkwaliteit','Jakość sygnału ADS-B','Qualidade do sinal ADS-B'],
    metric:[
        'Symboltrennung gültiger Meldungen in den letzten 5 s. Bei 1090ES zählt der Pulskontrast, bei UAT die Abweichung von den beiden Referenztönen. Keine Empfangsquote.',
        'Symbol separation of valid messages over 5 s. Pulse contrast for 1090ES, deviation from the two reference tones for UAT. This is not a reception rate.',
        'Séparation des symboles des messages valides sur 5 s. Contraste des impulsions en 1090ES, écart aux fréquences de référence en UAT.',
        'Separazione dei simboli nei messaggi validi degli ultimi 5 s. Contrasto degli impulsi per 1090ES, scostamento dai toni per UAT.',
        'Separación de símbolos en mensajes válidos durante 5 s. Contraste de pulsos en 1090ES, desviación de los tonos en UAT.',
        'Symboolscheiding van geldige berichten over 5 s. Pulscontrast bij 1090ES, afwijking van de referentietonen bij UAT.',
        'Rozróżnialność symboli w poprawnych komunikatach z ostatnich 5 s. Kontrast impulsów dla 1090ES, odchylenie od tonów dla UAT.',
        'Separação de símbolos em mensagens válidas nos últimos 5 s. Contraste de pulsos em 1090ES, desvio dos tons em UAT.'
    ],
    messages:['Meldungen','Messages','Messages','Messaggi','Mensajes','Berichten','Komunikaty','Mensagens'],
    waiting:['Warte auf Flugzeuge…','Waiting for aircraft…','En attente d’avions…','In attesa di aerei…','Esperando aeronaves…','Wachten op vliegtuigen…','Oczekiwanie na samoloty…','A aguardar aeronaves…'],
    altitude:['Höhe','Altitude','Altitude','Quota','Altitud','Hoogte','Wysokość','Altitude'],
    registration:['Kennzeichen','Registration','Immatriculation','Immatricolazione','Matrícula','Registratie','Rejestracja','Matrícula'],
    flight:['Flug','Flight','Vol','Volo','Vuelo','Vlucht','Lot','Voo'],
    track:['Kurs','Track','Route','Rotta','Rumbo','Koers','Kurs','Rota'],
    ground:['Boden','Ground','Au sol','A terra','Suelo','Grond','Ziemia','Solo'],
    age:['Alter','Age','Âge','Età','Edad','Leeftijd','Wiek','Idade'],
    error:['Decoder gestoppt','Decoder stopped','Décodeur arrêté','Decoder fermo','Decodificador detenido','Decoder gestopt','Dekoder zatrzymany','Descodificador parado']
};
const text=key=>labels[key][lang];
const value=(n,unit)=>Number.isFinite(n) ? Math.round(n)+unit : '—';
const altitude=row=>row.ground ? text('ground') : value(row.altitude,' ft');
const track=row=>Number.isFinite(row.track) ? Math.round(row.track)%360+'°' : '—';

const km=new Intl.NumberFormat(locale,{maximumFractionDigits:1});
const pair=(n,unit,multiplier,metric)=>[value(n,unit),value(n*multiplier,metric)].join(' · ');
const coordinate=n=>n.toFixed(5)+'°';

export function aircraftInfo(row) {
    const address=row.id.startsWith('~') ? row.id : 'ICAO '+row.id;
    const position=Number.isFinite(row.lat) && Number.isFinite(row.lon) ?
        coordinate(row.lat)+', '+coordinate(row.lon) : '—';
    const distance=Number.isFinite(row.distance) ? km.format(row.distance)+' km' : '— km';
    const lines=[
        [row.call,address].filter(Boolean).join(' · '),
        airlineName(row.call) || '—',
        row.ground ? text('ground') : pair(row.altitude,' ft',.3048,' m'),
        pair(row.speed,' kn',1.852,' km/h'),
        track(row)+' · '+distance,
        position
    ];
    if (row.details) {
        const {registration,manufacturer,type,code}=row.details;
        if (registration) lines.push(text('registration')+' · '+registration);
        const model=[manufacturer,type].filter(Boolean).join(' ');
        if (model || code) lines.push([model,code].filter(Boolean).join(' · '));
    }
    return lines.join('\n');
}

const columns={
    flight:r=>r.call || r.id, altitude:r=>r.ground ? 0 : r.altitude,
    speed:r=>r.speed, track:r=>r.track, age:r=>-r.last
};
export function compareFlights(a,b,key,direction) {
    const x=columns[key](a), y=columns[key](b);
    // Unbekannte Werte in beiden Richtungen zuletzt.
    if (x==null || y==null) return Number(x==null)-Number(y==null);
    const order=typeof x==='string' ? x.localeCompare(y) : x-y;
    return direction*order || a.id.localeCompare(b.id);
}

// Nur gepruefte Telegramme verlassen den Worker. Sichtbare Daten und
// Positionsalter auch dann aktualisieren, wenn keine Pakete mehr ankommen.
export function initAdsb({$, makeWorker, reveal, home, updateMap, openMap, isDemo=()=>false, metadata=createAircraftLookup()}) {
    const list=$('adsb-list'), status=$('adsb-status'), count=$('adsb-count');
    const station=$('adsb-channel'), jump=$('adsb-map');
    const elements=new Map(), meter=$('adsb-quality');
    meter.setAttribute('aria-label',text('quality'));
    let quality=new SymbolQuality(), sortKey, direction;
    const closeDirectory=initDirectory($);
    const model=new Aircraft();
    let worker,timer,frequency,pending=0,gap=false,lastGap,failed=false,rows=[];
    const caption=mt('title')+' · ADS-B';
    jump.dataset.help=caption;
    jump.setAttribute('aria-label',caption);
    jump.addEventListener('click',()=>openMap());
    for (const key of Object.keys(columns)) {
        const button=$('adsb-'+key);
        button.addEventListener('click',()=>{
            direction=sortKey===key ? -direction : 1;
            sortKey=key;
            for (const name of Object.keys(columns)) {
                const head=$('adsb-'+name);
                head.dataset.sort=key!==name ? '' : direction===1 ? 'asc' : 'desc';
                head.parentElement?.setAttribute('aria-sort',key!==name ? 'none' : direction===1 ? 'ascending' : 'descending');
            }
            render();
        });
    }
    for (const [id,key] of [['adsb-flight','flight'],['adsb-track','track'],['adsb-altitude','altitude'],['adsb-age','age']]) {
        $(id).textContent=text(key);
    }
    function render() {
        const now=Date.now();
        rows=model.snapshot(now);
        const center=home();
        const demo=isDemo();
        for (const row of rows) {
            if (!demo) row.details=metadata.peek(row.id);
            if (center && row.lat!=null) row.distance=distanceKm(center,row.lat,row.lon);
        }
        const sample=quality.read(now);
        const label=sample.percent==null ? '—' : sample.percent+' %';
        if (meter.textContent!==label) {
            meter.textContent=label;
            meter.setAttribute('aria-valuenow',String(sample.percent ?? 0));
            meter.setAttribute('aria-valuetext',label);
            meter.style.setProperty('--rate-fill',(sample.percent ?? 0)+'%');
        }
        meter.dataset.help=text('metric')+'\n'+text('messages')+' · '+sample.count;
        updateMap(rows.slice());
        if (sortKey) rows.sort((a,b)=>compareFlights(a,b,sortKey,direction));
        const positioned=rows.filter(row=>row.lat!=null);
        count.textContent=worker ? String(rows.length) : '';
        jump.disabled=!positioned.length;
        status.textContent=failed ? text('error') : !frequency || rows.length ? '' :
            !worker ? '1090 / 978 MHz' : text('waiting');
        status.hidden=!status.textContent;
        const visible=new Set(rows.map(r=>r.id));
        for (const [id,button] of elements) {
            if (!visible.has(id)) { button.remove(); elements.delete(id); }
        }
        // Neue Flugzeuge unten anfuegen, damit die Zeile unter der Maus stabil bleibt.
        let previous=null;
        for (const row of rows) {
            let button=elements.get(row.id);
            if (!button) {
                button=list.ownerDocument.createElement('button');
                button.type='button';
                button.className='adsb-row';
                button.dataset.aircraft=row.id;
                for (let i=0;i<5;i++) button.append(list.ownerDocument.createElement('span'));
                button.addEventListener('click',()=>{
                    const item=rows.find(item=>item.id===row.id);
                    if (item?.lat!=null) openMap(item);
                });
                elements.set(row.id,button);
                list.append(button);
            }
            const values=[row.call || row.id,altitude(row),value(row.speed,''),track(row),Math.floor((now-row.last)/1000)+' s'];
            values.forEach((v,i)=>{ if (button.children[i].textContent!==v) button.children[i].textContent=v; });
            const help=aircraftInfo(row);
            if (button.dataset.help!==help) button.dataset.help=help;
            if (sortKey) {
                const next=previous ? previous.nextElementSibling : list.firstElementChild;
                if (button!==next) list.insertBefore(button,next);
                previous=button;
            }
            button.setAttribute('aria-disabled',String(row.lat==null));
            button.classList.toggle('has-position',row.lat!=null);
        }
    }
    function stop() {
        clearInterval(timer);
        worker?.terminate();
        worker=null;
        pending=0; gap=false; lastGap=undefined;
        model.rows.clear();
        quality=new SymbolQuality();
    }
    function fail(error) {
        console.error('ADS-B',error);
        stop(); failed=true; render();
    }

    return {
        bandwidthHz:2400000,
        requestDetails(id) {
            if (worker && !isDemo() && elements.has(id)) return metadata.lookup(id);
        },
        sync(state,active=state.playing) {
            const hz=active && state.mode==='ADS-B' ? state.hz : 0;
            if (hz===frequency) return;
            stop();
            if (hz && !frequency) reveal();
            if (!hz) closeDirectory();
            frequency=hz;
            failed=false;
            const uat=Math.abs(hz-978e6)<=100000;
            station.textContent=hz ? uat ? '978 · UAT' : Math.abs(hz-1090e6)<=100000 ? '1090 · ES' : '' : '';
            if (station.textContent) {
                try { worker=makeWorker(); } catch(error) { fail(error); return; }
                const current=worker;
                worker.onmessage=({data})=>{
                    if (worker!==current) return;
                    pending--;
                    if (!data.length) return;
                    const now=Date.now(), center=home();
                    for (const {quality:score,...item} of data) {
                        quality.add(score,now);
                        model.receive(item,now,center);
                    }
                };
                worker.onerror=worker.onmessageerror=error=>{ if (current===worker) fail(error); };
                timer=setInterval(render,500);
            }
            render();
        },
        receiveSamples(block,rate) {
            if (!worker || block.frequency!==frequency || rate<2e6) return;
            // Bei Rueckstau verwerfen, keinen USB-Block festhalten.
            if (pending>=6) { gap=true; return; }
            const I=block.I.slice(), Q=block.Q.slice();
            const gaps=block.data?.rspGaps;
            gap ||= lastGap!=null && gaps!==lastGap;
            lastGap=gaps;
            try {
                pending++;
                worker.postMessage({I,Q,rate,width:this.bandwidthHz,uat:frequency<1e9,gap},[I.buffer,Q.buffer]);
                gap=false;
            } catch(error) { fail(error); }
        }
    };
}
