import { HfdlAircraft } from '../hfdl/aircraft.js';
import { wireAdsbSort } from './sort.js';
import { language, locale, t } from '../i18n.js';
import { distanceKm } from '../locator.js';
import { initDirectory, airlineLabel } from './directory.js';
import { createAircraftLookup } from './metadata.js';
import { SymbolQuality } from './quality.js';
import { mt } from '../muf-text.js';
import { Aircraft } from './messages.js';

const lang=['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels={
    quality:['ADS-B-Signalqualität','ADS-B signal quality','Qualité du signal ADS-B','Qualità del segnale ADS-B','Calidad de señal ADS-B','ADS-B-signaalkwaliteit','Jakość sygnału ADS-B','Qualidade do sinal ADS-B'],
    training:['Anteil korrekt empfangener Trainingsbits im letzten gültigen HFDL-Rahmen.','Correct training bits in the last valid HFDL frame.','Bits de référence corrects de la dernière trame HFDL valide.','Bit di addestramento corretti nell’ultimo pacchetto HFDL valido.','Bits de entrenamiento correctos en la última trama HFDL válida.','Correcte trainingsbits in het laatste geldige HFDL-frame.','Poprawne bity treningowe w ostatniej prawidłowej ramce HFDL.','Bits de treino corretos na última trama HFDL válida.'],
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
    messageCount:[
        'Alle diesem Flugzeug zugeordneten Meldungen, auch solche ohne Klartext.',
        'All messages assigned to this aircraft, including those without readable text.',
        'Tous les messages associés à cet avion, y compris ceux sans texte lisible.',
        'Tutti i messaggi associati a questo aereo, anche quelli senza testo leggibile.',
        'Todos los mensajes asociados a esta aeronave, incluidos los que no tienen texto legible.',
        'Alle berichten voor dit vliegtuig, ook berichten zonder leesbare tekst.',
        'Wszystkie komunikaty przypisane do tego samolotu, także te bez czytelnej treści.',
        'Todas as mensagens associadas a esta aeronave, incluindo as que não têm texto legível.'
    ],
    direction:[
        '↓ Vom Flugzeug zur Bodenstation\n↑ Von der Bodenstation zum Flugzeug',
        '↓ Aircraft to ground station\n↑ Ground station to aircraft',
        '↓ De l’avion à la station au sol\n↑ De la station au sol à l’avion',
        '↓ Dall’aereo alla stazione di terra\n↑ Dalla stazione di terra all’aereo',
        '↓ Del avión a la estación terrestre\n↑ De la estación terrestre al avión',
        '↓ Van vliegtuig naar grondstation\n↑ Van grondstation naar vliegtuig',
        '↓ Z samolotu do stacji naziemnej\n↑ Ze stacji naziemnej do samolotu',
        '↓ Do avião para a estação terrestre\n↑ Da estação terrestre para o avião'
    ],
    messages:['Meldungen','Messages','Messages','Messaggi','Mensajes','Berichten','Komunikaty','Mensagens'],
    waiting:['Warte auf Flugzeuge…','Waiting for aircraft…','En attente d’avions…','In attesa di aerei…','Esperando aeronaves…','Wachten op vliegtuigen…','Oczekiwanie na samoloty…','A aguardar aeronaves…'],
    altitude:['Höhe','Altitude','Altitude','Quota','Altitud','Hoogte','Wysokość','Altitude'],
    flight:['Flug','Flight','Vol','Volo','Vuelo','Vlucht','Lot','Voo'],
    track:['Kurs','Track','Route','Rotta','Rumbo','Koers','Kurs','Rota'],
    ground:['Boden','Ground','Au sol','A terra','Suelo','Grond','Ziemia','Solo'],
    age:['Alter','Age','Âge','Età','Edad','Leeftijd','Wiek','Idade'],
    error:['Decoder gestoppt','Decoder stopped','Décodeur arrêté','Decoder fermo','Decodificador detenido','Decoder gestopt','Dekoder zatrzymany','Descodificador parado']
};
const text=key=>labels[key][lang];
const value=(n,unit,estimated)=>Number.isFinite(n) ? (estimated?'≈':'')+Math.round(n)+unit : '—';
const altitude=row=>row.ground ? text('ground') : value(row.altitude,' ft');
const track=row=>Number.isFinite(row.track) ? (row.estimatedTrack?'≈':'')+Math.round(row.track)%360+'°' : '—';

const km=new Intl.NumberFormat(locale,{maximumFractionDigits:1});
const pair=(n,unit,multiplier,metric,estimated)=>Number.isFinite(n) ?
    [value(n,unit,estimated),value(n*multiplier,metric,estimated)].join(' · ') : '—';
const coordinate=n=>n.toFixed(5)+'°';

export function aircraftInfo(row) {
    const position=Number.isFinite(row.lat) && Number.isFinite(row.lon) ?
        coordinate(row.lat)+', '+coordinate(row.lon) : '—';
    const distance=Number.isFinite(row.distance) ? km.format(row.distance)+' km' : '— km';
    const lines=[
        row.hfdl ? [row.call,row.icao,row.registration].filter(Boolean).join(' · ') || row.id :
            [row.call,row.id,row.details?.registration].filter(Boolean).join(' · '),
        airlineLabel(row.call,row.hfdl && row.call!==row.registration) || '—',
        row.ground ? text('ground') : pair(row.altitude,' ft',.3048,' m'),
        pair(row.speed,' kn',1.852,' km/h',row.estimatedSpeed),
        track(row)+' · '+distance,
        position
    ];
    if (row.reportText) lines.push('\n'+row.reportText);
    if (row.details) {
        const {manufacturer,type,code}=row.details;
        const model=[manufacturer,type].filter(Boolean).join(' ');
        if (model || code) lines.push([model,code].filter(Boolean).join(' · '));
    }
    return lines.join('\n');
}

const columns={
    flight:r=>r.call || r.id, altitude:r=>r.ground ? 0 : r.altitude,
    speed:r=>r.speed, track:r=>r.track, messages:r=>r.count, age:r=>-r.last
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
export function initAdsb({$, sort={}, persist=()=>{}, makeWorker, makeHfdlWorker, onSquitter, reveal, home, updateMap, openMap, isDemo=()=>false, metadata=createAircraftLookup()}) {
    const list=$('adsb-list'), status=$('adsb-status'), count=$('adsb-count');
    const station=$('adsb-channel'), jump=$('adsb-map');
    const elements=new Map(), meter=$('adsb-quality');
    meter.setAttribute('aria-label',text('quality'));
    let quality=new SymbolQuality();
    const closeDirectory=initDirectory($,sort,persist);
    let model=new Aircraft(), hfdl=false, demoChannel=false, lastSignal, messages=0;
    let worker,timer,frequency,pending=0,gap=false,lastGap,failed=false,rows=[];
    const caption=mt('title')+' · ADS-B / HFDL';
    jump.dataset.help=caption;
    jump.setAttribute('aria-label',caption);
    jump.addEventListener('click',()=>openMap());
    wireAdsbSort($,'flights',sort,render,persist);
    $('adsb-messages').dataset.help=text('messageCount');
    for (const [id,key] of [['adsb-flight','flight'],['adsb-track','track'],['adsb-altitude','altitude'],['adsb-messages','messages'],['adsb-age','age']]) {
        $(id).textContent=text(key);
    }
    function render() {
        const now=Date.now();
        rows=model.snapshot(now);
        const center=home();
        const demo=isDemo();
        for (const row of rows) {
            if (!demo && !hfdl) row.details=metadata.peek(row.id);
            if (center && row.lat!=null) row.distance=distanceKm(center,row.lat,row.lon);
        }
        const recent=lastSignal && now-lastSignal.at<=35000;
        const sample=hfdl ? {percent:recent ? lastSignal.percent : null,count:messages} : quality.read(now);
        const label=sample.percent==null ? '—' : sample.percent+' %';
        if (meter.textContent!==label) {
            meter.textContent=label;
            meter.setAttribute('aria-valuenow',String(sample.percent ?? 0));
            meter.setAttribute('aria-valuetext',label);
            meter.style.setProperty('--rate-fill',(sample.percent ?? 0)+'%');
        }
        meter.dataset.help=text(hfdl?'training':'metric')+'\n'+text('messages')+' · '+sample.count;
        updateMap(rows.slice(),Boolean(worker));
        const {key:sortKey,direction}=sort.flights ?? {};
        if (sortKey) rows.sort((a,b)=>compareFlights(a,b,sortKey,direction));
        count.textContent=worker ? String(rows.length) : '';
        status.textContent=failed ? text('error') : worker && hfdl ?
            [demo && t('Testsignal'),recent && lastSignal.bitRate+' bit/s',!messages && text('waiting')].filter(Boolean).join(' · ') :
            !frequency || rows.length ? '' :
            !worker ? '1090 / 978 MHz' : text('waiting');
        status.hidden=!status.textContent;
        const visible=new Set(rows.map(r=>r.id));
        for (const [id,button] of elements) {
            if (!visible.has(id)) { button.remove(); elements.delete(id); }
        }
        // Neue Flugzeuge unten anfuegen, damit die Zeile unter der Maus stabil bleibt.
        let previous=null;
        for (const row of rows) {
            const values=[row.call || row.id,altitude(row),value(row.speed,'',row.estimatedSpeed),
                track(row),String(row.count),Math.floor((now-row.last)/1000)+' s'];
            let button=elements.get(row.id);
            if (!button) {
                button=list.ownerDocument.createElement('button');
                button.type='button';
                button.className='adsb-row';
                button.dataset.aircraft=row.id;
                for (let i=0;i<values.length;i++) button.append(list.ownerDocument.createElement('span'));
                button.addEventListener('click',()=>{
                    const item=rows.find(item=>item.id===row.id);
                    if (item?.lat!=null) openMap(item);
                });
                elements.set(row.id,button);
                list.append(button);
            }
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
    function stop(keepFlights=false) {
        clearInterval(timer);
        worker?.terminate();
        worker=null;
        pending=0; gap=false; lastGap=undefined;
        if (keepFlights) model.changeChannel();
        else model.rows.clear();
        lastSignal=null;
        messages=0;
        quality=new SymbolQuality();
    }
    function fail(error) {
        console.error(hfdl?'HFDL':'ADS-B',error);
        stop(); failed=true; render();
    }

    return {
        bandwidthHz:2400000,
        requestDetails(id) {
            if (worker && !hfdl && !isDemo() && elements.has(id)) return metadata.lookup(id);
        },
        sync(state,active=state.playing) {
            const hf=state.mode==='HFDL';
            const hz=active && (hf || state.mode==='ADS-B') ? state.hz : 0;
            const demo=hf && isDemo();
            if (hz===frequency && hfdl===hf && demoChannel===demo) return;
            const keepFlights=Boolean(hz && worker && hf && hfdl && !demoChannel && !demo);
            stop(keepFlights);
            hfdl=hf;
            $('adsb-table').classList.toggle('hfdl',hf);
            $('adsb-messages').dataset.help=text('messageCount')+(hf ? '\n'+text('direction') : '');
            demoChannel=demo;
            if (!keepFlights) model=hf ? new HfdlAircraft() : new Aircraft();
            meter.setAttribute('aria-label',hf ? text('quality').replace('ADS-B','HFDL') : text('quality'));
            if (hz && !frequency) reveal();
            if (!hz) closeDirectory();
            frequency=hz;
            failed=false;
            const uat=Math.abs(hz-978e6)<=100000;
            station.textContent=hz && hf ? (hz/1e6).toLocaleString(locale,{maximumFractionDigits:6})+' MHz' : hz ? uat ? '978 · UAT' : Math.abs(hz-1090e6)<=100000 ? '1090 · ES' : '' : '';
            if (station.textContent) {
                try { worker=hf ? makeHfdlWorker() : makeWorker(); } catch(error) { fail(error); return; }
                const current=worker;
                worker.onmessage=({data})=>{
                    if (worker!==current) return;
                    pending--;
                    if (!data.length) return;
                    const now=Date.now(), center=home();
                    for (const {quality:score,...item} of data) {
                        if (hf) {
                            if (!demo && item.kind==='SPDU') onSquitter?.(item,hz,now);
                            lastSignal={at:now,percent:score,bitRate:item.bitRate};
                            messages++;
                            model.receive(item,now);
                        } else {
                            quality.add(score,now);
                            model.receive(item,now,center);
                        }
                    }
                };
                worker.onerror=worker.onmessageerror=error=>{ if (current===worker) fail(error); };
                timer=setInterval(render,500);
            }
            render();
        },
        receiveAudio(samples,rate,gaps) {
            if (!worker || !hfdl || !samples?.length) return;
            gap ||= typeof gaps==='boolean' ? gaps : lastGap!=null && gaps>lastGap;
            lastGap=gaps;
            if (pending>=128) { gap=true; return; }
            const copy=samples.slice();
            try {
                pending++;
                worker.postMessage({samples:copy,rate,gap},[copy.buffer]);
                gap=false;
            } catch(error) { fail(error); }
        },
        receiveSamples(block,rate) {
            if (!worker || hfdl || block.frequency!==frequency || rate<2e6) return;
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
