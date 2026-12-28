import { language } from '../i18n.js';
import { mt } from '../muf-text.js';
import { Aircraft } from './messages.js';

const lang=['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels={
    waiting:['Warte auf Flugzeuge…','Waiting for aircraft…','En attente d’avions…','In attesa di aerei…','Esperando aeronaves…','Wachten op vliegtuigen…','Oczekiwanie na samoloty…','A aguardar aeronaves…'],
    altitude:['Höhe','Altitude','Altitude','Quota','Altitud','Hoogte','Wysokość','Altitude'],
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

export function aircraftInfo(row) {
    return [
        [row.call,row.id].filter(Boolean).join(' · '),
        [altitude(row),value(row.speed,' kt'),track(row)].join(' · '),
        row.lat==null ? '' : row.lat.toFixed(5)+'°, '+row.lon.toFixed(5)+'°'
    ].filter(Boolean).join('\n');
}

// Nur gepruefte Telegramme verlassen den Worker. Sichtbare Daten und
// Positionsalter auch dann aktualisieren, wenn keine Pakete mehr ankommen.
export function initAdsb({$, makeWorker, reveal, home, updateMap, openMap}) {
    const list=$('adsb-list'), status=$('adsb-status'), count=$('adsb-count');
    const station=$('adsb-channel'), jump=$('adsb-map');
    const elements=new Map();
    const model=new Aircraft();
    let worker,timer,frequency,pending=0,gap=false,lastGap,failed=false,rows=[];
    const caption=mt('title')+' · ADS-B';
    jump.dataset.help=caption;
    jump.setAttribute('aria-label',caption);
    jump.addEventListener('click',()=>openMap());
    for (const [id,key] of [['adsb-flight','flight'],['adsb-track','track'],['adsb-altitude','altitude'],['adsb-age','age']]) {
        $(id).textContent=text(key);
    }
    function render() {
        const now=Date.now();
        rows=model.snapshot(now);
        updateMap(rows);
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
        for (const row of rows) {
            let button=elements.get(row.id);
            if (!button) {
                button=list.ownerDocument.createElement('button');
                button.type='button';
                button.className='adsb-row';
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
            button.dataset.help=aircraftInfo(row);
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
    }
    function fail(error) {
        console.error('ADS-B',error);
        stop(); failed=true; render();
    }

    return {
        bandwidthHz:2400000,
        sync(state,active=state.playing) {
            const hz=active && state.mode==='ADS-B' ? state.hz : 0;
            if (hz===frequency) return;
            stop();
            if (hz && !frequency) reveal();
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
                    for (const item of data) model.receive(item,now,center);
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
